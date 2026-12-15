import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { expect, it } from 'vitest'

it('rejects broken contributions without falling back silently', () => {
  // Damage a disposable copy only. The checker runs from the same entry point as CI.
  const cwd = mkdtempSync(join(tmpdir(), 'flintstroke-catalog-'))
  const check = () =>
    spawnSync(process.execPath, [resolve('scripts/check-i18n.mjs')], { cwd, encoding: 'utf8' })
  try {
    cpSync('locales', join(cwd, 'locales'), { recursive: true })
    mkdirSync(join(cwd, 'src/i18n'), { recursive: true })
    mkdirSync(join(cwd, 'electron'))
    cpSync('src/i18n/i18next.d.ts', join(cwd, 'src/i18n/i18next.d.ts'))
    expect(check().status).toBe(0)
    const registryPath = join(cwd, 'locales/languages.json')
    const registry = JSON.parse(readFileSync(registryPath, 'utf8'))
    registry.ru.badge = registry.en.badge
    writeFileSync(registryPath, JSON.stringify(registry))
    const unitsPath = join(cwd, 'locales/ru/units.json')
    const units = JSON.parse(readFileSync(unitsPath, 'utf8'))
    delete units.lines_few
    writeFileSync(unitsPath, JSON.stringify(units))
    const path = join(cwd, 'locales/zh-CN/common.json')
    const messages = JSON.parse(readFileSync(path, 'utf8'))
    delete messages.library
    messages.targetLang = '切换到 {{wrongName}}'
    messages.help = '<b>帮助</b>'
    messages.anotherKey = '额外词条'
    messages.cancel = ' '
    writeFileSync(path, JSON.stringify(messages).replace('{', '{"close":"关闭",'))
    writeFileSync(join(cwd, 'src/example.ts'), "export const title = '训练'")
    const result = check()
    expect(result.status).toBe(1)
    for (const issue of [
      'missing library',
      'missing lines_few',
      'expected a unique short language badge',
      'duplicate key close',
      'expected placeholders language',
      'use plain text',
      'unexpected anotherKey',
      'expected a nonempty string',
      'move user-facing text to locales',
    ]) {
      expect(result.stderr).toContain(issue)
    }
  } finally {
    // This directory is created here, with no path supplied by the caller.
    if (dirname(resolve(cwd)) === resolve(tmpdir()) && basename(cwd).startsWith('flintstroke-catalog-')) {
      rmSync(cwd, { recursive: true })
    }
  }
})
