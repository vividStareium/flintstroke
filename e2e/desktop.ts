import { test as base, expect, _electron, type Page } from '@playwright/test'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Keep synthetic SQLite profiles and Chromium caches inside each test's
// output directory. Playwright removes them on success, even after restarts.
export function profile() {
  const dir = base.info().outputPath('profiles')
  mkdirSync(dir, { recursive: true })
  return mkdtempSync(join(dir, 'app-'))
}

export async function launch(
  folder = profile(),
  showTutorial = false,
  executablePath = process.env.TYPETEST_EXE,
  systemLanguage = 'zh-CN',
) {
  const electron = await _electron.launch({
    executablePath,
    args: executablePath ? [] : ['.'],
    env: { ...process.env, TYPETEST_TEST_DIR: folder, TYPETEST_SYSTEM_LANGUAGE: systemLanguage },
  })
  // The editor must receive only Playwright input. Keep the test window
  // away from the user's desktop, including when checking a 1.0 upgrade.
  await electron.evaluate(({ app, BrowserWindow }) => {
    function background(win: Electron.BrowserWindow) {
      win.setFocusable(false)
      win.setSkipTaskbar(true)
      win.webContents.setBackgroundThrottling(false)
      win.setIgnoreMouseEvents(true)
      win.setOpacity(0)
    }
    for (const win of BrowserWindow.getAllWindows()) background(win)
    app.on('browser-window-created', (_, win) => background(win))
  })
  const w = await electron.firstWindow()
  if (executablePath) {
    const info = await electron.evaluate(({ app }) => ({
      packaged: app.isPackaged,
      path: app.getAppPath(),
      folder: app.getPath('userData'),
    }))
    const expected = join(dirname(executablePath), 'resources', 'app')
    if (!info.packaged || resolve(info.path) !== expected || resolve(info.folder) !== resolve(folder))
      throw Error('未加载指定的独立版本或隔离目录')
    await w.waitForURL('file://**/dist/index.html')
    if (fileURLToPath(w.url()) !== join(expected, 'dist', 'index.html'))
      throw Error('页面来源与打包目录不一致')
  }
  w.on('pageerror', (err) => console.error(err))
  const renderer = await w.context().newCDPSession(w)
  await renderer.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await electron.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setContentSize(1440, 900)
    // Chromium throttles frame callbacks on a hidden window. Keep the
    // compositor active without intercepting OS mouse or keyboard input.
    win.showInactive()
    if (win.isFocused() || win.isFocusable() || win.getOpacity() !== 0) throw Error('测试窗口未隔离')
  })
  await w.locator('#library').waitFor({ state: 'attached' })
  if (!showTutorial && (await w.locator('#tutorial').count())) {
    await w.frameLocator('#tutorial').locator('[data-act=exit]').click()
    await w.locator('#tutorial').waitFor({ state: 'detached' })
  }
  return { w, electron }
}

export const test = base.extend<{ w: Page }>({
  w: async ({}, use) => {
    const { w, electron } = await launch()
    try {
      await use(w)
    } finally {
      await electron.close()
    }
  },
})
export { expect }
export const shots = (group: string) =>
  (process.env.TYPETEST_SHOTS || 'test-results/shots') + '/' + group + '/'
export async function smallWindow(w: Page) {
  const app = w.context().pages()[0]
  await app.setViewportSize({ width: 960, height: 640 })
}

export async function start(w: Page, text: string) {
  const source = w.getByLabel('模板内容')
  await source.fill(text)
  await expect(source).toHaveValue(text)
  const begin = w.getByRole('button', { name: '开始训练', exact: true })
  await expect(begin).toBeEnabled()
  await begin.click()
  await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
}
export const real = (w: Page) =>
  w.locator('#input .view-lines .view-line').evaluateAll((nodes) =>
    nodes
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((n) => {
        const copy = n.cloneNode(true) as HTMLElement
        copy.querySelectorAll('.ghost-inline').forEach((el) => el.remove())
        return (copy.textContent || '').replaceAll('\u00a0', ' ').replaceAll('\u200b', '')
      })
      .join('\n'),
  )
