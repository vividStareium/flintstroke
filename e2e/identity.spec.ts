import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test, expect, launch, shots, profile } from './desktop'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

test('窗口、工作台、教程和训练区共用正式标志，查看数据时能读到英文名与版本', async () => {
  const { w, electron } = await launch(profile(), true)
  try {
    const out = shots('identity')
    const info = await electron.evaluate(({ app, BrowserWindow }) => ({
      name: app.getName(),
      version: app.getVersion(),
      title: BrowserWindow.getAllWindows()[0].getTitle(),
    }))
    console.log('App', info)
    expect(info).toEqual({ name: '钻字取火', version, title: '钻字取火 · Flintstroke' })
    await expect(w).toHaveTitle(info.title)
    const capture = async (page: typeof w | ReturnType<typeof w.frameLocator>, name: string) => {
      for (const [width, height] of [
        [1440, 900],
        [960, 640],
      ]) {
        await electron.evaluate(
          ({ BrowserWindow }, [x, y]) => BrowserWindow.getAllWindows()[0].setContentSize(x, y),
          [width, height],
        )
        const header = page.locator('header')
        await expect(header.locator('.brand')).toHaveText(info.name)
        await expect(header.locator('.brand')).toHaveAttribute('title', `钻字取火 · Flintstroke ${version}`)
        await expect(header.locator('.brand img')).toHaveJSProperty('complete', true)
        await w.waitForTimeout(200)
        const actual = await header.evaluate((h) => {
          const img = h.querySelector<HTMLImageElement>('.brand img')!
          const r = img.getBoundingClientRect()
          return {
            h: h.getBoundingClientRect().height,
            width: innerWidth,
            visible: img.naturalWidth > 0,
            size: [r.width, r.height],
            left: r.x,
            overflow: h.scrollWidth > innerWidth,
            brand: getComputedStyle(img.parentElement!).fontSize,
          }
        })
        expect(actual).toEqual({
          h: 44,
          width,
          visible: true,
          size: [24, 24],
          left: name === 'tutorial' ? (width === 960 ? 12 : 17) : 24,
          overflow: false,
          brand: '15px',
        })
        await w.screenshot({ path: out + width + '-' + name + '.png' })
      }
    }
    const t = w.frameLocator('#tutorial')
    await t.locator('[data-act="page:library"]').click()
    await capture(t, 'tutorial')
    await t.locator('[data-act="exit"]').click()
    await capture(w, 'library')
    await w.locator('[data-do="go:data"]').click()
    await expect(w.locator('.about small')).toHaveText(`Flintstroke ${version}`)
    await expect(w.locator('#preview')).toHaveText('请选择备份包或恢复前自动保存的 .bak 文件')
    await capture(w, 'data')
    await w.locator('[data-do="go:library"]').click()
    await w.getByLabel('模板内容').fill('int x;')
    await w.keyboard.press('Control+Enter')
    await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
    await w.keyboard.type('int ')
    await capture(w, 'training')
    await w.keyboard.type('x;')
    await expect(w.locator('.success')).toBeVisible()
  } finally {
    await electron.close()
  }
})

test('旧版的示例模板、训练记录和离线备份可以跨名称使用', async () => {
  const previous = resolve('release/TypeTest-1.1/TypeTest.exe')
  test.skip(!existsSync(previous), '需要保留的 1.1 版本')
  const dir = profile()
  let { w, electron } = await launch(dir, false, previous)
  try {
    expect(await electron.evaluate(({ app }) => app.getVersion())).toBe('1.1.0')
    await w.getByLabel('模板内容').fill('int x;')
    await w.locator('[data-do=saveStart]').click()
    await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
    await w.keyboard.type('int x;', { delay: 30 })
    await expect(w.locator('.success')).toBeVisible()
    const before = await w.evaluate(() => window.desktop.store('state'))
    const old = await w.evaluate(() => window.desktop.store('archive'))
    expect(before.templates).toHaveLength(1)
    expect(before.runs).toHaveLength(1)
    await electron.close()
    ;({ w, electron } = await launch(dir, true))
    await expect(w.locator('#tutorial')).toHaveCount(0)
    expect(await w.evaluate(() => window.desktop.store('state'))).toEqual(before)
    const current = await w.evaluate(() => window.desktop.store('archive'))
    await electron.close()
    // A clean install must accept the old backup, and the old app must
    // still recognize a backup produced by the renamed version.
    for (const [file, legacy] of [
      [old.file, undefined],
      [current.file, previous],
    ] as const) {
      ;({ w, electron } = await launch(profile(), false, legacy))
      await w.locator('[data-do="go:data"]').click()
      await w.locator('#backup').setInputFiles(file)
      await expect(w.locator('#preview')).toContainText('已校验')
      await w.locator('[data-do=restore]').click()
      await w.getByText('确认恢复', { exact: true }).click()
      await expect(w.locator('#saved')).toContainText('恢复完成')
      const state = await w.evaluate(() => window.desktop.store('state'))
      expect(state.templates).toEqual(before.templates)
      expect(state.runs).toEqual(before.runs)
      if (!legacy) await electron.close()
    }
  } finally {
    await electron.close()
  }
})
