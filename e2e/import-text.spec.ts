import { expect, test } from './desktop'

test('unregistered UTF-8 source can be practiced as text while binary files are skipped', async ({ w }) => {
  await w.locator('#files').setInputFiles([
    { name: 'demo.lua', mimeType: 'text/plain', buffer: Buffer.from('return 42') },
    { name: 'bad.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([0, 255, 2, 6]) },
  ])
  await expect(w.locator('.imports label')).toHaveCount(1)
  await expect(w.locator('.imports label')).toContainText('demo.lua')
  await w.getByText('确认导入', { exact: true }).click()
  await expect(w.locator('#program')).toHaveValue('plaintext')
  await w.locator('[data-do=start]:visible').first().click()
  await expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
  await w.keyboard.type('return 42')
  await expect(w.locator('.result')).toBeVisible()
  await expect
    .poll(async () => (await w.evaluate(() => window.desktop.store('state'))).runs[0]?.language)
    .toBe('plaintext')
})
