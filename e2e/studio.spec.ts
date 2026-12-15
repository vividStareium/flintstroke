import { test, expect, launch, profile, shots, real } from './desktop'
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page, ElectronApplication } from '@playwright/test'
import registry from '../electron/code-languages.json' with { type: 'json' }
const languages = Object.keys(registry)
const dir = shots('studio')
const click = (w: Page, key: string) => w.locator(`[data-do="${key}"]:visible`).first().click()
const action = (w: Page, key: string) => w.locator(`dialog [data-action="${key}"]`).click()
async function size(app: ElectronApplication, width: number) {
  await app.evaluate(
    ({ BrowserWindow }, width) =>
      BrowserWindow.getAllWindows()[0].setContentSize(width, width === 960 ? 640 : 900),
    width,
  )
}
async function shot(w: Page, name: string) {
  await w.waitForTimeout(150)
  await w.screenshot({ path: dir + name + '.png' })
  const errors = await w.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '.studio[open],.dialog-actions, .panel-title, .studio button, #meta .row, .recap .row, .empty > div, .share-button, .program, .sample-try',
      ),
    ]
      .filter(
        (n) =>
          n.offsetHeight &&
          (n.scrollWidth > n.clientWidth + 2 ||
            n.getBoundingClientRect().right > innerWidth + 1 ||
            (!n.closest('#sampleList') && n.getBoundingClientRect().bottom > innerHeight + 2)),
      )
      .map((n) => [n.id || n.className, n.innerText.slice(0, 30), n.scrollWidth - n.clientWidth]),
  )
  expect.soft(errors, name).toEqual([])
}
const state = (w: Page) => w.evaluate(() => window.desktop.store('state'))
test('v02 examples, scoped exercise, private score, settings, restart and history', async () => {
  test.setTimeout(115000)
  const root = profile()
  const { w, electron } = await launch(root, false, undefined, 'en-US')
  const errors: string[] = []
  w.on('pageerror', (e) => errors.push(e.message))
  try {
    await size(electron, 960)
    await shot(w, 'empty')
    await expect(w.locator('[data-do=exercise]')).toBeDisabled()
    await w.locator('#source').fill('// draft')
    await click(w, 'examples')
    await expect(w.locator('[data-sample]')).toHaveCount(20)
    await shot(w, 'examples')
    await w.locator('[data-sample=fenwick]').focus()
    await w.keyboard.press('End')
    await expect(w.locator('[data-sample=query]')).toHaveAttribute('aria-pressed', 'true')
    await w.keyboard.press('Home')
    await expect(w.locator('[data-sample=power]')).toHaveAttribute('aria-pressed', 'true')
    await w.locator('#sampleLang').selectOption('python')
    await expect(w.locator('[data-sample]')).toHaveCount(1)
    await shot(w, 'python')
    await action(w, 'try')
    await expect(w.locator('#codeStatus')).toHaveText('Python')
    await w.keyboard.type('def count_words(text):')
    await w.keyboard.press('Enter')
    await w.keyboard.type('counts')
    await expect.poll(() => real(w)).toContain('    counts')
    await shot(w, 'python-practice')
    expect((await state(w)).templates).toHaveLength(0)
    expect((await state(w)).runs).toHaveLength(0)
    await click(w, 'back')
    await expect(w.locator('#source')).toHaveValue('// draft')
    await click(w, 'new')
    if (await w.locator('dialog[open]').count()) await w.locator('dialog button[value=ok]').click()
    await click(w, 'examples')
    await w.locator('#sampleLang').selectOption('python')
    await action(w, 'add')
    await expect(w.locator('#program')).toHaveValue('python')
    await expect(w.locator('[data-do="loose:yes"]')).toBeDisabled()
    await size(electron, 1440)
    await shot(w, 'workbench')
    const folder = join(root, 'Code', 'User')
    mkdirSync(folder, { recursive: true })
    writeFileSync(
      join(folder, 'settings.json'),
      '{//settings\n"editor.fontFamily":"Consolas","editor.fontSize":18,"editor.tabSize":2,"editor.detectIndentation":false,"unrelated":"hidden",}',
    )
    expect(await w.evaluate(() => window.desktop.store('readEditor', false))).not.toHaveProperty('unrelated')
    await click(w, 'editor')
    await w.locator('#loadPrefs').click()
    await expect(w.locator('[name=tabSize]')).toHaveValue('2')
    await shot(w, 'settings')
    await action(w, 'save')
    await click(w, 'scope:part')
    await w.locator('#lo').fill('2')
    await w.locator('#hi').fill('3')
    await click(w, 'exercise')
    await shot(w, 'export')
    await action(w, 'save')
    const exercise = () => readdirSync(root).find((f) => f.endsWith('.flint'))
    await expect.poll(exercise).toBeTruthy()
    const file = join(root, exercise()!)
    const json = JSON.parse(readFileSync(file, 'utf8'))
    expect(json).toMatchObject({ language: 'python', from: 2, to: 3, options: { loose: false } })
    expect(json.source).not.toContain('def count_words')
    await w.locator('#files').setInputFiles(file)
    await expect(w.locator('#importExercise')).toBeVisible()
    await shot(w, 'import')
    await action(w, 'try')
    await expect(w.locator('#codeStatus')).toHaveText('Python')
    await click(w, 'back')
    await click(w, 'new')
    if (await w.locator('dialog[open]').count()) await w.locator('dialog button[value=ok]').click()
    await w.locator('#title').fill('private-name.ts')
    await expect(w.locator('#program')).toHaveValue('typescript')
    await w.locator('#source').fill('const total = 8 + 13;')
    await click(w, 'saveStart')
    await w.keyboard.type('const ', { delay: 157 })
    await w.keyboard.type('total', { delay: 49 })
    await w.waitForTimeout(740)
    await w.keyboard.type(' = 8 + 13;', { delay: 65 })
    await expect(w.locator('.result')).toBeVisible()
    await size(electron, 960)
    await shot(w, 'result')
    await click(w, 'scoreCard')
    await expect(w.locator('#showTitle')).not.toBeChecked()
    await shot(w, 'card-default')
    await w.locator('#showNick').check()
    await w.locator('#nick').fill('@demo')
    await w.locator('#showLength').check()
    await shot(w, 'card-custom')
    await w.locator('#scorePNG').click()
    await expect(w.locator('#shareScore .ok')).toBeVisible()
    const path = join(
      root,
      readdirSync(root).find((f) => f.endsWith('.png'))!,
    )
    const image = readFileSync(path)
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 630])
    const canvas = await w
      .locator('#shareScore canvas')
      .evaluate((el: HTMLCanvasElement) => el.toDataURL().split(',')[1])
    expect(image.equals(Buffer.from(canvas, 'base64'))).toBeTruthy()
    copyFileSync(path, dir + 'score.png')
    await w.locator('#copyScore').click()
    await expect.poll(() => readdirSync(root).includes('clipboard.png')).toBe(true)
    await shot(w, 'copied')
    await w.keyboard.press('Escape')
    await click(w, 'history')
    await expect(w.locator('#play [data-do=scoreCard]')).toBeEnabled()
    await shot(w, 'history')
    await click(w, 'scoreCard')
    await expect(w.locator('#showNick')).not.toBeChecked()
    await w.keyboard.press('Escape')
    expect((await state(w)).runs).toHaveLength(1)
    expect(errors).toEqual([])
  } finally {
    await electron.close()
  }
  const after = await launch(root)
  try {
    expect((await state(after.w)).runs[0].language).toBe('typescript')
    await click(after.w, 'editor')
    await expect(after.w.locator('[name=tabSize]')).toHaveValue('2')
  } finally {
    await after.electron.close()
  }
})
test('all language ids can finish a strict ghost trial without persisting', async ({ w }) => {
  test.setTimeout(90000)
  await click(w, 'loose:yes')
  for (const id of languages) {
    await w.locator('#program').selectOption(id)
    if (id !== 'cpp') await expect(w.locator('[data-do="loose:yes"]')).toBeDisabled()
    await w.locator('#source').fill('x = 1')
    await click(w, 'start')
    await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
    await w.keyboard.type('x = 1')
    await expect(w.locator('.result'), id).toBeVisible()
    await click(w, 'back')
    await expect(w.locator('#program')).toHaveValue(id)
  }
  await w.locator('#program').selectOption('cpp')
  await expect(w.locator('[data-do="loose:yes"]')).toHaveAttribute('aria-pressed', 'true')
  expect((await state(w)).runs.length).toBe(0)
})
for (const lang of ['ru', 'zh-CN'])
  test('compact dialogs in ' + lang, async () => {
    const { w, electron } = await launch(profile(), false, undefined, lang)
    try {
      await size(electron, 960)
      await shot(w, lang + '-empty')
      await click(w, 'examples')
      await shot(w, lang + '-examples')
      await w.keyboard.press('Escape')
      await click(w, 'editor')
      await shot(w, lang + '-settings')
      await w.keyboard.press('Escape')
      await w.locator('#program').selectOption('go')
      await w.locator('#source').fill('total := 10')
      await click(w, 'saveStart')
      await w.keyboard.type('total := 10', { delay: 110 })
      await expect(w.locator('.result')).toBeVisible()
      await click(w, 'scoreCard')
      await shot(w, lang + '-card')
      await w.keyboard.press('Escape')
      await click(w, 'history')
      await expect(w.locator('#play .recap')).toBeVisible()
      await shot(w, lang + '-history')
    } finally {
      await electron.close()
    }
  })
