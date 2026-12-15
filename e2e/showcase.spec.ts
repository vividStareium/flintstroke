import { expect, launch, profile, shots, test } from './desktop'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// The README animation uses these same frames from a real, isolated desktop run.
// Set FLINTSTROKE_FRAMES to a new output directory to capture a sequence at 5 fps.
test('complete the built-in prefix sum with paired brackets and share a sample card', async () => {
  const { w, electron } = await launch(profile(), false, undefined, 'en-US')
  const output = process.env.FLINTSTROKE_FRAMES
  let index = 0
  const frame = async (copies = 1) => {
    if (!output) return
    await w.waitForTimeout(85)
    const image = await w.screenshot()
    for (let i = 0; i < copies; i++)
      writeFileSync(join(output, String(++index).padStart(4, '0') + '.png'), image)
  }
  const type = async (line: string) => {
    for (const ch of line) {
      if (ch === ']' || ch === ')') await w.keyboard.press('ArrowRight')
      else await w.keyboard.type(ch)
      await frame()
    }
  }
  try {
    if (output) mkdirSync(output, { recursive: true })
    await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1120, 700))
    await w.locator('[data-do=examples]:visible').first().click()
    await w.locator('[data-sample=prefix]').click()
    await frame(8)
    await w.locator('dialog [data-action=try]').click()
    await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
    await frame(5)
    await type('vector<long long> prefix(n + 1);')
    await w.keyboard.press('Enter')
    await type('for (int i = 0; i < n; ++i) {')
    await w.keyboard.press('Enter')
    await frame(3)
    await type('prefix[i + 1] = prefix[i] + a[i];')
    await expect(w.locator('.result')).toBeVisible()
    await frame(10)
    await w.locator('[data-do=scoreCard]').click()
    await expect(w.locator('#showTitle')).toBeChecked()
    await frame(12)
  } finally {
    await electron.close()
  }
})
test('review a repeated edit and prepare a drill from saved code', async () => {
  const { w, electron } = await launch(profile(), false, undefined, 'en-US')
  const click = (key: string) => w.locator(`[data-do="${key}"]:visible`).first().click()
  try {
    const lines = Array.from({ length: 12 }, (_, i) => `dp[${i}] += a[${i}];`)
    await w.locator('#title').fill('Update a row.cpp')
    await w.locator('#source').fill(lines.join('\n'))
    await click('saveStart')
    await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
    for (const [i, line] of lines.entries()) {
      if (i) await w.keyboard.press('Enter')
      if (i === 4) {
        await w.keyboard.type('x')
        await w.keyboard.press('Backspace')
      }
      for (const ch of line) {
        if (ch === ']') {
          await w.waitForTimeout(115)
          await w.keyboard.press('ArrowRight')
        } else await w.keyboard.type(ch, { delay: 21 })
      }
    }
    await expect(w.locator('.success')).toBeVisible()
    await click('history')
    await w.locator('#film .view-lines').waitFor()
    await click('go:stats')
    await click('key:ArrowRight')
    await expect(w.locator('#evidence')).toContainText('→')
    await w.screenshot({ path: shots('showcase') + 'stats.png' })
    await click('go:auto')
    await expect(w.locator('#jobs')).toContainText('Update a row')
    await w.screenshot({ path: shots('showcase') + 'auto.png' })
  } finally {
    await electron.close()
  }
})
