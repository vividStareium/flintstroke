import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unzipSync } from 'fflate'
import { expect, it } from 'vitest'
import { fileLanguage, fenceLanguage, languageOf, languages, optionsFor } from '../src/code-language'
import { examples } from '../src/examples'
import { compare } from '../src/cpp'
import { condition, defaults, revision, type Task } from '../src/templates'
import { cleanPreferences, convertIndentation, basePreferences, indentation } from '../src/preferences'
import { cardData, cardTitle, hidden, rhythm } from '../src/card-data'
import { decodeExercise, encodeExercise, maxExerciseBytes } from '../src/flint'
import { recordOf } from '../src/records'
import type { Result } from '../src/training'

const require = createRequire(import.meta.url)
const { openStore } = require('../electron/store.cjs')
const { unpack } = require('../electron/archive.cjs')
const item = revision({
  text: '// private first\r\n    left = 3\r\n    right = 4\r\n// private last',
  name: 'private.py',
  category: 'private',
  tags: ['private'],
})
const task: Task = { item, from: 2, to: 3, options: { ...defaults, layout: 'columns', loose: true } }

it('keeps examples opt-in with one starter per basic language', () => {
  expect(examples.filter((x) => x.language === 'cpp')).toHaveLength(12)
  expect(
    examples
      .map((x) => x.language)
      .filter((x) => x !== 'cpp')
      .sort(),
  ).toEqual(languages.filter((x) => x !== 'cpp' && x !== 'plaintext').sort())
  expect(new Set(examples.map((x) => x.id)).size).toBe(20)
  expect(examples.every((x) => x.text.trim().length > 0)).toBe(true)
})
it('recognizes extensions, aliases and old versions independently of UI language', () => {
  expect(fileLanguage('APP.TSX')).toBe('typescript')
  expect(fileLanguage('header.h')).toBe('cpp')
  expect(fileLanguage('app.c')).toBe('c')
  expect(fenceLanguage('C#')).toBe('csharp')
  expect(fenceLanguage('rs')).toBe('rust')
  expect(fenceLanguage('constructor')).toBeUndefined()
  const v1 = { ...item, language: undefined }
  expect(languageOf(v1)).toBe('cpp')
  expect(revision({ ...v1, name: 'demo.py' }, v1).version).toBe(1)
  expect(revision(item, v1).version).toBe(2)
  expect(condition({ ...task, item: v1 })).toBe(condition({ ...task, item: { ...v1, language: 'cpp' } }))
  expect(condition(task)).not.toBe(condition({ ...task, item: v1 }))
})
it('does not inherit C++ loose matching or change the saved preference', () => {
  expect(compare('x = 1', 'x=1', 3, true).done).toBe(true)
  for (const lang of languages.filter((x) => x !== 'cpp')) {
    expect(optionsFor(task.options, { language: lang }).loose).toBe(false)
    expect(compare('x = 1', 'x=1', 3, true, undefined, lang).done).toBe(false)
  }
  expect(task.options.loose).toBe(true)
})
it('round trips only the chosen lines and normalizes original coordinates locally', () => {
  const wire = encodeExercise(task)
  expect(wire).not.toContain('private')
  expect(wire).not.toContain(item.id)
  const data = decodeExercise('\uFEFF' + wire, 'opened')
  expect(data).toMatchObject({
    from: 2,
    to: 3,
    task: {
      item: { text: '    left = 3\n    right = 4', language: 'python', name: 'opened' },
      from: 1,
      to: 2,
      options: { ...task.options, loose: false },
    },
  })
  expect(data.task.item.id).not.toBe(item.id)
})
it('rejects unsupported versions, malformed ranges and untrusted settings before import', () => {
  const base = JSON.parse(encodeExercise(task))
  for (const change of [
    { format: 'other' },
    { language: 'constructor' },
    { version: 2 },
    { from: 0 },
    { to: 4 },
    { source: '\0x\nfoo' },
    { source: '\n' },
    { options: task.options },
    { options: { ...defaults, mode: 'execute' } },
    { options: { ...defaults, follow: 'yes' } },
  ]) {
    expect(() => decodeExercise(JSON.stringify({ ...base, ...change }), 'test')).toThrow()
  }
  expect(() => decodeExercise('界'.repeat(Math.ceil(maxExerciseBytes / 3)), 'test')).toThrow()
  expect(() => encodeExercise({ ...task, from: 4, to: 6 })).toThrow()
})
it('applies bounded editor preferences and only converts unambiguous indentation', () => {
  const p = cleanPreferences({
    font: 'x; url(y)',
    cursor: 'block',
    fontSize: 600,
    lineHeight: 18,
    tabSize: 2,
    imported: true,
  })
  expect(p).toEqual({ ...basePreferences, cursor: 'block', lineHeight: 18, tabSize: 2 })
  expect(indentation('func run() {}', 'go', p)).toEqual({ insertSpaces: false, tabSize: 2 })
  expect(indentation('if n:\n    return n', 'python', p)).toEqual({ insertSpaces: true, tabSize: 4 })
  expect(convertIndentation('f(){\r\n    x();\r\n}', 'cpp', p)).toBe('f(){\r\n  x();\r\n}')
  expect(convertIndentation('f(){\n    a\n\tb\n}', 'cpp', p)).toBeNull()
  expect(convertIndentation('R"(x\n    y)"', 'cpp', p)).toBeNull()
  expect(convertIndentation('if x:\n\tpass', 'python', p)).toBeNull()
  expect(convertIndentation('    plain', 'plaintext', p)).toBeNull()
})
it('keeps a private score independent of source, local identifiers and raw events', () => {
  const result: Result = {
    events: [],
    complete: true,
    actual: item.text,
    elapsedMs: 2788,
    pausedMs: 0,
    output: 10,
    physicalDowns: 12,
    cpm: 215,
    kps: 4,
    acc: 1,
    progress: 100,
  }
  const row = recordOf(task, result, item.text)
  expect(row.personalBest).toBe(false)
  const data = cardData(row, hidden)
  expect(data).toMatchObject({
    time: '00:02.7',
    seconds: 2.7,
    best: false,
    details: '',
    title: '',
    rates: [],
  })
  for (const value of ['private', row.id, row.itemId, 'timeline', 'actual', 'events'])
    expect(JSON.stringify(data)).not.toContain(value)
  expect(cardTitle({ ...row, sourceTitle: undefined })).toBe('')
  expect(cardTitle({ ...row, name: 'C:\\private\\x' })).toBe('')
  expect(cardTitle({ ...row, name: 'Title' })).toBe('Title')
  const auto = revision({ ...item, name: '' })
  expect(cardTitle(recordOf({ ...task, item: auto }, result, item.text))).toBe('')
  expect(recordOf(task, { ...result, elapsedMs: 2700 }, item.text, [row]).personalBest).toBe(true)
  expect(recordOf({ ...task, to: 2 }, { ...result, elapsedMs: 900 }, item.text, [row]).personalBest).toBe(
    false,
  )
  expect(
    rhythm({
      ...row,
      timeline: [
        [0, 0],
        [25, 400],
        [100, 2300],
      ],
    }),
  ).toHaveLength(3)
})
it('restores language-specific snippets from a v1 backup alongside legacy C++', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flint-archive-'))
  const a = openStore(join(dir, 'a.db')),
    b = openStore(join(dir, 'b.db'))
  try {
    a.saveTemplates([
      item,
      revision({ text: 'fn main() {}', category: '', name: 'one.rs' }),
      { ...revision({ text: 'f();', category: '', name: 'old' }), language: undefined },
    ])
    expect(a.state()).not.toHaveProperty('editor')
    a.config('editor', { ...basePreferences, tabSize: 2 })
    b.config('editor', { ...basePreferences, tabSize: 8 })
    const backup = unpack(a.archive.make())
    expect(backup.meta.settings).not.toHaveProperty('editor')
    b.archive.restore(backup, true)
    expect(b.state().editor.tabSize).toBe(8)
    expect(b.state().templates.map(languageOf).sort()).toEqual(['cpp', 'python', 'rust'])
    const keys = Object.keys(unzipSync(b.archive.sources()))
    expect(keys.map((k) => k.replace(/^\d+-/, '')).sort()).toEqual(['old.cpp', 'one.rs', 'private.py'])
  } finally {
    a.close()
    b.close()
  }
})
it('opens the public exercise as a self-contained snippet', () => {
  const raw = readFileSync('docs/examples/prefix-step.flint', 'utf8')
  const { from, to, task } = decodeExercise(raw, 'prefix-step')
  expect([from, to, task.from, task.to]).toEqual([2, 4, 1, 3])
  expect(task.item.text).toBe(
    examples
      .find((x) => x.id === 'prefix')!
      .text.split('\n')
      .slice(1)
      .join('\n'),
  )
})
