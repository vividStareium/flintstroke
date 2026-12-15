import { readFileSync } from 'node:fs'
import type { ElectronApplication, FrameLocator, Page } from '@playwright/test'
import { test, expect, launch, shots, profile } from './desktop'
import languages from '../locales/languages.json' with { type: 'json' }
type Language = keyof typeof languages
const supported = Object.keys(languages)

async function selectLanguage(view: Page | FrameLocator, code: Language) {
  await view.locator('.language-switch').click()
  await view.locator(`[data-language="${code}"]`).click()
  await expect(view.locator('html')).toHaveAttribute('lang', code)
}
async function flip(view: Page | FrameLocator, other: Language = 'en') {
  await selectLanguage(view, (await view.locator('html').getAttribute('lang')) === 'zh-CN' ? other : 'zh-CN')
}
const action = (w: Page, name: string) => w.locator(`[data-do="${name}"]:visible`).first().click()
const out = shots('i18n')
async function resize(e: ElectronApplication, width: number) {
  await e.evaluate(
    ({ BrowserWindow }, width) =>
      BrowserWindow.getAllWindows()[0].setContentSize(
        width,
        width === 960 ? 640 : width === 1200 ? 720 : 900,
      ),
    width,
  )
}

// Every fixture used for visual review contains English names and synthetic code.
// User-supplied Chinese strings are exercised separately, without screenshots.
async function capture(w: Page, electron: ElectronApplication, scene: string, tour = false) {
  const surface = tour ? w.frameLocator('#tutorial') : w
  const prefix = (await surface.locator('html').getAttribute('lang')) === 'ru' ? 'ru-' : ''
  for (const width of [1440, 960]) {
    await resize(electron, width)
    await w.waitForTimeout(180)
    const result = await surface.locator('body').evaluate((body) => {
      const visible = (el: HTMLElement) => el.offsetWidth && el.offsetHeight
      const nodes = Array.from(body.querySelectorAll<HTMLElement>('*')).filter(
        (el) => !el.closest('#language-menu,.language-switch,.monaco-editor') && visible(el),
      )
      const leaked = nodes
        .flatMap((n) =>
          [...n.childNodes]
            .filter((c) => c.nodeType === Node.TEXT_NODE)
            .map((c) => c.textContent ?? '')
            .concat(['placeholder', 'aria-label', 'title'].map((k) => n.getAttribute(k) ?? '')),
        )
        .filter((text) => /\p{Script=Han}|\{\{\w+\}\}/u.test(text))
      const clipped = nodes
        .filter(
          (n) =>
            n.matches(
              'button,header,footer,h2,h3,.row,.transport,.choices,.tab,.toolbar,.segments,.actions,.meta,.field,.detail-head',
            ) && n.scrollWidth > n.clientWidth + 2,
        )
        .map((n) => [n.id || n.className, n.innerText.slice(0, 32), n.scrollWidth - n.clientWidth])
      const h = body.querySelector('header')!
      const chevron = h.querySelector('.language-switch[aria-expanded=true] .chevron')
      const pointsUp = !chevron || new DOMMatrix(getComputedStyle(chevron).transform).d < 0
      const player = body.querySelector('#play')
      const hiddenControls = player
        ? [...player.querySelectorAll('#jumps, .transport, #timeline, #viewport > small')]
            .filter(
              (control) => control.getBoundingClientRect().bottom > player.getBoundingClientRect().bottom + 1,
            )
            .map((control) => control.id || control.className || control.tagName)
        : []
      return {
        leaked,
        clipped,
        pointsUp,
        hiddenControls,
        overflow: h.scrollWidth > innerWidth,
        height: h.offsetHeight,
      }
    })
    await w.screenshot({ path: out + prefix + width + '-' + scene + '.png' })
    if (scene === 'tour-menu') {
      await surface
        .locator('.language-switch')
        .screenshot({ path: out + prefix + width + '-tour-trigger.png' })
    }
    expect.soft(result.pointsUp, scene).toBe(true)
    expect.soft(result.hiddenControls, prefix + scene + ' height at ' + width).toEqual([])
    expect.soft(result.clipped, prefix + scene + ' width ' + width).toEqual([])
    expect.soft(result.leaked, scene).toEqual([])
    expect.soft(result.overflow, scene).toBe(false)
    expect.soft(result.height, scene).toBe(44)
  }
}
test('keeps text, selection, undo, metadata and literal Chinese content across switches', async ({ w }) => {
  await w.locator('#title').fill('模板库 <X>')
  await w.locator('#cat').fill('统计分析')
  await w.locator('#tags').fill('中文 算法')
  const code = '// 自动训练\nint x;'
  await w.locator('#source').fill(code)
  await w.locator('#source').evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(1, 5))
  await flip(w)
  await expect(w.locator('#source')).toHaveValue(code)
  expect(
    await w
      .locator('#source')
      .evaluate((node: HTMLTextAreaElement) => [node.selectionStart, node.selectionEnd]),
  ).toEqual([1, 5])
  await expect(w.locator('#title')).toHaveValue('模板库 <X>')
  await expect(w.locator('#cat')).toHaveValue('统计分析')
  await action(w, 'save')
  await w.locator('#draft .view-line').last().click()
  await w.keyboard.press('End')
  await w.keyboard.type('abc')
  await w.keyboard.press('Shift+ArrowLeft')
  await flip(w)
  await expect(w.locator('#draft .monaco-editor.focused')).toBeVisible()
  await w.keyboard.type('z')
  await expect(w.locator('#draft .view-lines')).toContainText('abz')
  await flip(w)
  await w.keyboard.press('Control+z')
  await expect(w.locator('#draft .view-lines')).toContainText('abc')
  await action(w, 'tutorial')
  const tour = w.frameLocator('#tutorial')
  await flip(tour)
  await tour.locator('[data-act=exit]').click()
  await expect(w.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(w.locator('#draft .view-lines')).toContainText('abc')
  const state = await w.evaluate(() => window.desktop.store('state'))
  expect(state.templates[0]).toMatchObject({
    text: code,
    name: '模板库 <X>',
    category: '统计分析',
    tags: ['中文', '算法'],
  })
})

for (const lang of ['en', 'ru'] as const) {
  const ru = lang === 'ru'
  test(lang + ' first launch, all five guided actions and switching mid-tour', async () => {
    const folder = profile()
    const { w, electron } = await launch(folder, true, undefined, ru ? 'ru-RU' : 'en-US')
    try {
      const tour = w.frameLocator('#tutorial')
      await expect(tour.locator('html')).toHaveAttribute('lang', lang)
      await expect(tour.locator('.monaco-editor.focused')).toBeVisible()
      await w.keyboard.type('fr')
      await w.keyboard.press('ArrowLeft')
      await flip(tour, lang)
      await expect(tour.locator('html')).toHaveAttribute('lang', 'zh-CN')
      await expect(tour.locator('.monaco-editor.focused')).toBeVisible()
      await w.keyboard.type('o')
      await flip(tour, lang)
      await expect(tour.locator('.view-lines')).toContainText('for')
      for (const step of ['editor', 'library', 'heat', 'key', 'auto']) {
        const next = tour.locator('.target')
        if (step === 'key' || step === 'auto') {
          const text = await next.innerText()
          await flip(tour, lang)
          await flip(tour, lang)
          await expect(next).toHaveText(text)
        }
        await expect(next).toBeInViewport()
        await expect(tour.locator('.guide-arrow')).toHaveCount(1)
        await capture(w, electron, 'tour-' + step, true)
        if (step === 'auto') {
          await tour.locator('.language-switch').click()
          await capture(w, electron, 'tour-menu', true)
          await w.keyboard.press('Escape')
          await expect(next).toBeVisible()
        }
        await next.click()
      }
      await expect(w.locator('#tutorial')).toHaveCount(0)
      await expect(w.locator('.brand')).toHaveText('Flintstroke')
      await expect(w.locator('#source')).toHaveValue('')
      const state = await w.evaluate(() => window.desktop.store('state'))
      expect([state.templates.length, state.runs.length]).toEqual([0, 0])
    } finally {
      await electron.close()
    }
    const again = await launch(folder, true, undefined, 'zh-CN')
    try {
      await expect(again.w.locator('html')).toHaveAttribute('lang', lang)
      await expect(again.w.locator('#tutorial')).toHaveCount(0)
    } finally {
      await again.electron.close()
    }
  })

  test(lang + ' practice, result, analytics, replay, queue and backup preview', async () => {
    test.setTimeout(90000)
    const { w, electron } = await launch()
    const click = (id: string) => action(w, id)
    try {
      await flip(w, lang)
      await expect(w.locator('#source')).toHaveAttribute('aria-label', ru ? 'Код шаблона' : 'Template code')
      await capture(w, electron, 'empty')
      await w.locator('#title').fill('Increment.cpp')
      await w.locator('#source').fill('x++;')
      await click('go:stats')
      await capture(w, electron, 'discard')
      await w.locator('dialog [value=cancel]').click()
      await click('saveStart')
      await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
      await expect(w.locator('.language-switch')).toHaveCount(0)
      await w.keyboard.type('x++', { delay: 60 })
      await capture(w, electron, 'training')
      await w.keyboard.press('Escape')
      await capture(w, electron, 'pause')
      await w.keyboard.press('Escape')
      await w.keyboard.type(';')
      await expect(w.locator('.success')).toBeVisible()
      await capture(w, electron, 'result')
      await click('history')
      await expect(w.locator('#film .monaco-editor')).toBeVisible()
      await click('prev')
      const stamp = await w.locator('#stamp').innerText()
      await flip(w, lang)
      await flip(w, lang)
      await expect(w.locator('#stamp')).toHaveText(stamp)
      await capture(w, electron, 'history')
      await click('go:stats')
      await click('layer:0')
      await w.locator('#period').selectOption('7')
      await flip(w, lang)
      await flip(w, lang)
      await expect(w.locator('#period')).toHaveValue('7')
      await capture(w, electron, 'stats')
      await click('go:library')
      await w.locator('#files').setInputFiles({
        name: 'Fenwick.cpp',
        mimeType: 'text/plain',
        buffer: readFileSync('tests/fixtures/fenwick.cpp'),
      })
      await w.locator('dialog [value=ok]').click()
      await click('scope:part')
      await w.locator('#lo').fill('7')
      await w.locator('#hi').fill('10')
      await click('settings')
      await flip(w, lang)
      await flip(w, lang)
      await expect(w.locator('#lo')).toHaveValue('7')
      await capture(w, electron, 'library')
      await w.locator('.language-switch').click()
      await capture(w, electron, 'menu')
      await w.keyboard.press('Escape')
      await expect(w.locator('#prefs')).toBeVisible()
      await click('go:auto')
      await click('unit:count')
      await click('qty:5')
      await click('remove:0')
      const queue = w.locator('#jobs b.grow')
      const before = await queue.allTextContents()
      await flip(w, lang)
      await flip(w, lang)
      expect(await queue.allTextContents()).toEqual(before)
      await capture(w, electron, 'auto')
      await click('go:data')
      await expect(w.locator('#checked')).toContainText(ru ? 'Офлайн' : 'Offline')
      await capture(w, electron, 'data')
      await w
        .locator('#backup')
        .setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('invalid') })
      await expect(w.locator('#preview')).toContainText(ru ? 'Ошибка проверки' : 'Verification failed')
      await flip(w, lang)
      await expect(w.locator('#preview')).toContainText('校验失败')
      await flip(w, lang)
      await expect(w.locator('#preview')).toContainText(ru ? 'Ошибка проверки' : 'Verification failed')
      await click('archive')
      await expect(w.locator('#saved')).toContainText(ru ? 'Сохранено' : 'Exported')
      const file = (await w.locator('#saved').innerText()).split('　').at(-1)!
      await w.locator('#backup').setInputFiles(file)
      await expect(w.locator('#preview')).toContainText(ru ? 'проверен' : 'verified')
      await w.locator('#templates').uncheck()
      await flip(w, lang)
      await flip(w, lang)
      await expect(w.locator('#templates')).not.toBeChecked()
      await expect(w.locator('#preview')).toContainText(ru ? 'проверен' : 'verified')
      await click('restore')
      await expect(w.locator('dialog')).toContainText(
        ru ? 'Объединить с резервной копией' : 'Merge this backup',
      )
      await capture(w, electron, 'merge')
      await w.locator('dialog [value=ok]').click()
      await expect(w.locator('#saved')).toContainText(ru ? 'Готово' : 'Restored')
    } finally {
      await electron.close()
    }
  })

  test(lang + ' automatic practice, split views, Recall and mismatch review', async () => {
    const { w, electron } = await launch(undefined, false, undefined, ru ? 'ru-RU' : 'en-GB')
    const click = (id: string) => action(w, id)
    try {
      await click('go:auto')
      await capture(w, electron, 'auto-empty')
      await click('go:library')
      await resize(electron, 1440)
      await w.locator('#source').fill('x++;')
      await w.locator('#title').fill('Increment.cpp')
      await click('save')
      await w.locator('#draft .monaco-editor').waitFor()
      for (const layout of ['columns', 'rows']) {
        await click('layout:' + layout)
        await click('start')
        await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
        await capture(w, electron, layout)
        await click('back')
        await resize(electron, 1440)
      }
      await click('mode:recall')
      await click('start')
      await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
      await w.keyboard.type('y++;')
      await w.keyboard.press('Control+Enter')
      await expect(w.locator('#diff')).toBeVisible()
      await capture(w, electron, 'diff')
      await click('back')
      await resize(electron, 1440)
      await click('mode:copy')
      await click('layout:ghost')
      await click('go:auto')
      await click('unit:count')
      await click('qty:3')
      await click('begin')
      await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
      await w.keyboard.type('x++;', { delay: 50 })
      await expect(w.locator('.success')).toBeVisible()
      await capture(w, electron, 'auto-result')
      await click('go:stats')
      await click('go:history')
      await expect(w.locator('#film .monaco-editor')).toBeVisible()
      await capture(w, electron, 'auto-history')
      await flip(w, lang)
      await expect(w.locator('#runs')).toContainText('自动')
      await flip(w, lang)
      await expect(w.locator('#runs')).toContainText(ru ? 'Авто' : 'Auto')
    } finally {
      await electron.close()
    }
  })
}
test('keyboard-only language switching, native errors and local Monaco find labels', async () => {
  const folder = profile()
  for (const [ui, expected, destination] of [
    ['en', 'Find', 'ru'],
    ['ru', 'Найти', 'zh-CN'],
    ['zh-CN', '查找', 'en'],
  ] as const) {
    const { w, electron } = await launch(folder, false, undefined, 'en-US')
    try {
      await expect(w.locator('html')).toHaveAttribute('lang', ui)
      await action(w, 'new')
      await w.locator('#source').fill('int x;')
      await action(w, 'save')
      await w.locator('#draft .view-line').first().click()
      await w.keyboard.press('Control+f')
      const find = w.getByRole('dialog').getByRole('textbox', { name: expected })
      await expect(find).toBeVisible()
      await w.keyboard.press('Escape')
      const switcher = w.locator('.language-switch')
      await switcher.focus()
      await w.keyboard.press('ArrowDown')
      await w.keyboard.press('Home')
      await expect(w.locator('#language-menu button').first()).toBeFocused()
      await w.keyboard.press('ArrowUp')
      await expect(w.locator('#language-menu button').last()).toBeFocused()
      await w.keyboard.press('Escape')
      await expect(switcher).toBeFocused()
      await expect(w.locator('html')).toHaveAttribute('lang', ui)
      await w.keyboard.press('Space')
      await w.keyboard.press('Tab')
      await expect(w.getByRole('menu')).toHaveCount(0)
      await expect(w.locator('[data-do=tutorial]')).toBeFocused()
      await switcher.focus()
      await w.keyboard.press('Enter')
      const menu = w.getByRole('menu')
      await expect(menu.getByRole('menuitemradio')).toHaveCount(supported.length)
      await expect(menu.locator('[aria-checked=true]')).toBeFocused()
      await w.keyboard.press('End')
      await expect(menu.getByRole('menuitemradio').last()).toBeFocused()
      await w.keyboard.press('Home')
      for (let i = 0; i < supported.indexOf(destination); i++) await w.keyboard.press('ArrowDown')
      await expect(menu.locator(`[data-language="${destination}"]`)).toBeFocused()
      await w.keyboard.press(ui === 'ru' ? 'Space' : 'Enter')
      await expect(menu).toHaveCount(0)
      await expect(switcher).toBeFocused()
      await expect(w.locator('html')).toHaveAttribute('lang', destination)
      await action(w, 'go:data')
      const report = await w.evaluate(() => window.desktop.store('inspect', new ArrayBuffer(0)))
      expect(report).toMatchObject({ storeError: 'invalidBackup' })
    } finally {
      await electron.close()
    }
  }
})

test('language menu and feedback follow the current option in the library and auto planner', async () => {
  test.setTimeout(90000)
  const { w, electron } = await launch()
  try {
    const menu = w.getByRole('menu')
    const trigger = w.locator('.language-switch')
    const hint = w.locator('#feedback-hint')
    const modes = ['block', 'live', 'line', 'end']
    await w.locator('#title').fill('Fenwick.cpp')
    await w.locator('#source').fill(readFileSync('tests/fixtures/fenwick.cpp', 'utf8'))
    await action(w, 'save')
    await action(w, 'scope:part')
    await w.locator('#lo').fill('7')
    await w.locator('#hi').fill('10')
    for (const lang of supported as Language[]) {
      const messages = JSON.parse(readFileSync('locales/' + lang + '/library.json', 'utf8'))
      await selectLanguage(w, lang)
      await expect(trigger).toHaveText(languages[lang].badge)
      await trigger.click()
      await expect(menu.locator('[aria-checked=true]')).toHaveAttribute('lang', lang)
      await expect(menu.getByRole('menuitemradio')).toHaveCount(supported.length)
      const b = await trigger.boundingBox(),
        m = await menu.boundingBox()
      expect(Math.abs(b!.x + b!.width - m!.x - m!.width)).toBeLessThan(1)
      await w.locator('#title').click()
      await expect(menu).toHaveCount(0)
      for (const width of [1440, 1200, 960]) {
        await resize(electron, width)
        if (width === 960) await action(w, 'settings')
        const heights: number[] = []
        for (const f of [...modes, 'recall']) {
          await action(w, f === 'recall' ? 'mode:recall' : 'feedback:' + f)
          await expect(hint).toHaveText(messages[f + 'Hint'])
          await expect(hint).toBeInViewport()
          const size = await hint.evaluate((el) => [el.clientHeight, el.scrollWidth - el.clientWidth])
          heights.push(size[0])
          expect.soft(size[1], lang + ' ' + width + ' ' + f).toBeLessThanOrEqual(1)
          if ((width === 1440 && lang === 'zh-CN') || f === 'line' || f === 'end') {
            await w.screenshot({ path: out + lang + '-' + width + '-hint-' + f + '.png' })
          }
        }
        expect.soft([...new Set(heights)], lang + ' ' + width + ' hint heights').toEqual([34])
        await expect(w.locator('[data-do="feedback:line"]')).toBeDisabled()
        await action(w, 'mode:copy')
        if (width === 960) {
          const overflow = await w.locator('#prefs').evaluate((el) => el.scrollHeight - el.clientHeight)
          expect.soft(overflow, lang + ' compact settings').toBeLessThanOrEqual(1)
          await trigger.click()
          await expect(hint).toBeHidden()
          await w.keyboard.press('Escape')
          await expect(hint).toBeVisible()
          await action(w, 'settings')
        }
      }
      await resize(electron, 1440)
    }
    await selectLanguage(w, 'ru')
    await action(w, 'go:auto')
    await action(w, 'custom')
    await action(w, 'feedback:line')
    await expect(hint).toContainText('строк')
    await selectLanguage(w, 'zh-CN')
    await expect(hint).toContainText('离开')
    await action(w, 'feedback:end')
    await expect(hint).toContainText('Ctrl+Enter')
    await selectLanguage(w, 'en')
    await expect(hint).toContainText('Ctrl+Enter')
  } finally {
    await electron.close()
  }
})
