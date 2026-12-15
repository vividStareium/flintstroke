import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const { languagePreference } = createRequire(import.meta.url)('../electron/language.cjs')
const folder = () => mkdtempSync(join(tmpdir(), 'flintstroke-language-'))

it('uses the first supported OS language on a new profile, then remembers explicit choices', () => {
  const dir = folder()
  expect(languagePreference(folder(), ['zh-Hant-TW']).current).toBe('zh-CN')
  expect(languagePreference(folder(), ['und', 'zh-Hans']).current).toBe('zh-CN')
  expect(languagePreference(folder(), ['und']).current).toBe('en')
  expect(languagePreference(folder(), ['und', 'ru_RU', 'en']).current).toBe('ru')
  const preference = languagePreference(dir, ['en-GB', 'zh'])
  expect(preference.current).toBe('en')
  preference.select('zh-CN')
  expect(languagePreference(dir, ['en-US']).current).toBe('zh-CN')
  expect(() => preference.select('../xx')).toThrow()
  expect(languagePreference(dir, ['en-US']).current).toBe('zh-CN')
})

it('keeps the Chinese interface when upgrading an existing profile', () => {
  const dir = folder()
  writeFileSync(join(dir, 'typetest.db'), '')
  const preference = languagePreference(dir, ['en-US'])
  expect(preference.current).toBe('zh-CN')
  preference.select('en')
  expect(languagePreference(dir, ['zh-CN']).current).toBe('en')
})
