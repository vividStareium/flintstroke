import { describe, expect, it, afterEach } from 'vitest'
import { applyLanguage, dateTime, lines, locale, tr } from '../src/i18n'
import { categoryName, kindName, reasonFor } from '../src/i18n/labels'
import { errorText, StorageError } from '../src/i18n/errors'
import { isLanguage, resources, supported } from '../src/i18n/resources'
import { baseline, recommend } from '../src/schedule'
import { defaults, revision, TemplateError } from '../src/templates'
import { html } from '../src/format'
import type { AppState } from '../src/records'

afterEach(() => applyLanguage('zh-CN'))

describe('localization contract', () => {
  it('bundles the catalogs for each registered language', () => {
    expect(isLanguage('constructor')).toBe(false)
    expect(isLanguage(null)).toBe(false)
    expect(supported).toEqual(expect.arrayContaining(['en', 'zh-CN', 'ru']))
    for (const code of supported) {
      applyLanguage(code)
      expect(resources[code].translation).toHaveProperty('native')
      expect(tr('common.library')).toEqual(resources[code].translation.common.library)
      expect(tr('tour.selectX', { start: '', end: '' })).not.toContain('{{')
    }
  })

  it('uses locale-specific plurals and timestamp formats', () => {
    applyLanguage('en')
    expect(lines(0)).toBe('0 lines')
    expect(lines(1)).toBe('1 line')
    expect(lines(2)).toBe('2 lines')
    expect(tr('units.lastSeen', { count: 1 })).toBe('Last seen 1 day ago')
    expect(locale()).toBe('en-US')
    const timestamp = Date.UTC(2026, 11, 15, 8, 30)
    const english = dateTime(timestamp)
    applyLanguage('zh-CN')
    expect(lines(1)).toBe('1 行')
    expect(lines(25)).toBe('25 行')
    expect(dateTime(timestamp)).not.toBe(english)
    applyLanguage('ru')
    expect(locale()).toBe('ru-RU')
    expect([1, 2, 5, 11, 21, 22, 25].map(lines)).toEqual([
      '1 строка',
      '2 строки',
      '5 строк',
      '11 строк',
      '21 строка',
      '22 строки',
      '25 строк',
    ])
    expect(tr('units.lastSeen', { count: 12 })).toBe('Последний раз 12 дней назад')
  })

  it('preserves persisted categories, task choices and scoring conditions', () => {
    const data: AppState = {
      templates: [revision({ name: '训练设置', category: '', text: 'x++;' })],
      runs: [],
      auto: {},
      capacity: 32,
      record: true,
      options: defaults,
    }
    const pick = () => recommend(data, baseline, undefined, () => 0.25, 100).jobs[0]
    const choice = pick()
    const explanation = reasonFor(choice)
    expect(explanation).toContain('覆盖')
    applyLanguage('en')
    expect(pick()).toEqual(choice)
    expect(reasonFor(choice)).toContain('Covers')
    expect(kindName(choice.kind)).not.toEqual(choice.kind)
    expect(categoryName(choice.item.category)).toBe('Uncategorized')
    expect(categoryName('统计分析')).toBe('统计分析')
    expect(choice.item.name).toBe('训练设置')
    expect(choice.item.category).toBe('未分类')
    applyLanguage('ru')
    expect(pick()).toEqual(choice)
    expect(reasonFor(choice)).toContain('Охватывает')
    expect(categoryName(choice.item.category)).toBe('Без категории')
    expect(html(reasonFor({ ...choice, rationale: { ...choice.rationale, focus: '<tag>&' } }))).toContain(
      '&lt;tag&gt;&amp;',
    )
  })

  it('renders error codes in the current language without exposing native errors', () => {
    const err = new StorageError('conflict')
    expect(errorText(err)).toContain('正文不同')
    applyLanguage('en')
    expect(errorText(err)).toContain('different code')
    expect(errorText(new TemplateError('outside'))).toContain('Range')
    expect(errorText(new Error('private file path'))).not.toContain('private file path')
  })
})
