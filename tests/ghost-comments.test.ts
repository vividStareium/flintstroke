import { describe, it, expect } from 'vitest'
import { align } from '../src/match'
import { project, visibleMoves } from '../src/projection'
import { compare } from '../src/cpp'
import { condition, defaults, revision, practiceText, type Task } from '../src/templates'
import { decodeExercise, encodeExercise } from '../src/flint'
import { recommend, baseline } from '../src/schedule'
import type { AppState } from '../src/records'

describe('consecutive structural closers', () => {
  for (const [target, real, closers] of [
    ['f(g(xx));', 'f(g())', '))'],
    ['f(g(x));', 'f(g())', '))'],
    ['f(a[bb]);', 'f(a[])', '])'],
    ['a[b[c[i]]]', 'a[b[c[]]]', ']]]'],
    ['up[u][j] = up[up[u][j - 1]][j - 1];', 'up[u][j] = up[up[u][j - ]]', ']]'],
    [
      'void f() {\n    if (x) {\n        x++;\n        y++;\n    }\n}',
      'void f() {\n    if (x) {\n        \n    }\n}',
      '}}',
    ],
    [
      'struct X {\n    void f() { // note\n        x();\n    }\n};',
      'struct X {\n    void f() { // note\n        x();}\n}',
      '}}',
    ],
  ]) {
    it('projects each layer once in ' + target, () => {
      const match = align(target, real, 0)
      const { moves, holes } = project(target, real, match)
      expect(match.wrong).toEqual([])
      expect(holes).toEqual([])
      expect(moves.map((m) => m.text).join('')).toBe(closers)
      expect(moves.every(({ at, target: to }) => real[at] === target[to])).toBe(true)
      expect(new Set(moves.map((m) => m.target)).size).toBe(closers.length)
    })
  }
  it('maps a nested suffix even in C++ loose mode', () => {
    const t = 'f( g( xy ));',
      s = 'f(g())'
    expect(project(t, s, compare(t, s, 4, true)).moves.map((m) => m.target)).toEqual([
      t.indexOf(')'),
      t.lastIndexOf(')'),
    ])
  })
})

const text = '// header\nint/**/value = 2; // end\n/* block\n   label */\n\nf();'
const original = revision({ name: 'unit.cpp', text, category: '' })
const skip = { ...original, practiceComments: false }
const task: Task = { item: skip, from: 1, to: 6, options: defaults }
describe('per-template C and C++ comments', () => {
  it('keeps existing behavior by default and separates only different targets', () => {
    expect(practiceText(original).text).toBe(text)
    expect(practiceText(skip).text).toBe('int value = 2;\n\nf();')
    expect(practiceText(skip).originalLines).toEqual([2, 5, 6])
    expect(practiceText(skip).notes.flatMap((x) => x.text.trim())).toEqual([
      '// header',
      '/**/  // end',
      '/* block',
      'label */',
    ])
    expect(condition(task)).not.toBe(condition({ ...task, item: original }))
    expect(condition({ ...task, from: 6 })).toBe(condition({ ...task, from: 6, item: original }))
    expect(revision({ ...original, practiceComments: false }, original).version).toBe(original.version)
    expect(practiceText({ ...skip, language: 'python' }).text).toBe(text)
    expect(practiceText({ ...skip, language: 'c' }).text).toBe('int value = 2;\n\nf();')
  })
  it('scans the whole file before slicing and skips all-comment ranges', () => {
    expect(practiceText(skip, 4, 6).text).toBe('f();')
    expect(practiceText(skip, 3, 4).text).toBe('')
    expect(practiceText({ ...skip, text: '/* one */\n  x(); //note\n  y();\n// last' }).text).toBe(
      'x();\ny();',
    )
    expect(practiceText({ ...skip, text: '/*a*/ int x;\nif (x) { // b\n    f();\n}' }).text).toBe(
      'int x;\nif (x) {\n    f();\n}',
    )
  })
  it('keeps literals, operators and token boundaries intact', () => {
    const src =
      'auto s = R"_("// } /*\n */ )_"; // abc\nconst char *url = "https://x/*"; // } \nint x = 1\'000; // n\na+/**/+b; // tail\nx /* a */ = y;'
    expect(practiceText({ ...skip, text: src }).text).toBe(
      'auto s = R"_("// } /*\n */ )_";\nconst char *url = "https://x/*";\nint x = 1\'000;\na+ +b;\nx = y;',
    )
  })
  it('exports only the effective exercise when comments are off', () => {
    const raw = encodeExercise(task)
    expect(raw).not.toContain('header')
    expect(raw).not.toContain('label')
    expect(decodeExercise(raw, 'preview').task).toMatchObject({
      from: 1,
      to: 3,
      item: { text: 'int value = 2;\n\nf();' },
    })
    expect(() => encodeExercise({ ...task, from: 3, to: 4 })).toThrow()
  })
  it('excludes skipped comments from drills and drops empty candidates', () => {
    const data: AppState = {
      templates: [skip],
      runs: [],
      options: defaults,
      record: true,
      capacity: 32,
      auto: {},
    }
    expect(recommend(data, baseline, { layer: 4, key: 'header' }).jobs).toHaveLength(0)
    expect(recommend(data, baseline, { layer: 4, key: 'value' }).jobs.length).toBeGreaterThan(0)
    expect(
      recommend({ ...data, templates: [{ ...skip, text: '// test\n/* next */' }] }, baseline).jobs,
    ).toHaveLength(0)
  })
})

it('never hides a closer behind extra real indentation or a missing cell', () => {
  const actual = { open: 0, at: 7, target: 16, text: '}', sourceLine: 3, start: 4, line: 3, column: 0 }
  expect(
    visibleMoves(
      [actual],
      (_, cut) => cut ?? 5,
      () => 0,
    ),
  ).toEqual([])
  expect(
    visibleMoves(
      [{ ...actual, start: 0 }],
      (_, cut) => cut ?? 1,
      () => 1,
    ),
  ).toEqual([])
  const aligned = { ...actual, start: 0 }
  expect(
    visibleMoves(
      [aligned],
      (_, cut) => cut ?? 1,
      () => 0,
    ),
  ).toEqual([aligned])
})

it('keeps escaped quotes and continued line comments apart', () => {
  const code = [
    "auto c = '/'; // char",
    'auto s = "x\\"//"; // string',
    '// skip \\',
    'skip too',
    'y();',
  ].join('\n')
  expect(practiceText({ ...skip, text: code }).text).toBe(
    ["auto c = '/';", 'auto s = "x\\"//";', 'y();'].join('\n'),
  )
})

it('does not introduce extra keystrokes inside empty arguments or before punctuation', () => {
  const src = 'f(/*no args*/);\ng(/*param*/x);\nint n/*count*/;\nx/* note */++;'
  expect(practiceText({ ...skip, text: src }).text).toBe('f();\ng(x);\nint n;\nx++;')
})

it('invalidates a cached selection after editing the text, language or comment flag', () => {
  const item = { ...skip }
  expect(practiceText(item).text).not.toContain('header')
  item.practiceComments = true
  expect(practiceText(item).text).toBe(text)
  item.practiceComments = false
  item.text = 'f(); // text'
  expect(practiceText(item).text).toBe('f();')
  item.language = 'python'
  expect(practiceText(item).text).toBe(item.text)
})

it('old templates opt in even when the property is missing', () => {
  const { practiceComments, ...legacy } = original
  expect(practiceText(legacy).text).toBe(text)
  expect(condition({ ...task, item: legacy })).toBe(condition({ ...task, item: original }))
})
