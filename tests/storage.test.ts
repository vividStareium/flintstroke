import { expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { defaults, practiceText, condition, revision } from '../src/templates'
const { openStore } = createRequire(import.meta.url)('../electron/store.cjs')
it('重启后模板可读，更新不会修改旧版本', () => {
  const p = join(mkdtempSync(join(tmpdir(), 'typetest-unit-')), 'test.db')
  let store = openStore(p)
  const first = {
    name: 'A',
    id: 'a',
    version: 1,
    category: '',
    tags: [],
    text: 'a();',
    star: false,
    updated: 1,
  }
  store.saveTemplates([first])
  store.close()
  store = openStore(p)
  expect(store.state().templates).toEqual([first])
  store.saveTemplates([{ ...first, text: 'b();', version: 2 }])
  expect(store.version('a', 1).text).toBe('a();')
  expect(store.state().templates[0].text).toBe('b();')
  store.removeTemplate('a')
  expect(store.state().templates).toEqual([])
  expect(store.version('a', 2).text).toBe('b();')
  store.close()
})

it('每份模板的注释开关和本轮目标随备份恢复，重启不会改原文和版本', () => {
  const { unpack } = createRequire(import.meta.url)('../electron/archive.cjs')
  const folder = mkdtempSync(join(tmpdir(), 'flintstroke-comments-'))
  const path = join(folder, 'origin.db')
  const first = revision({ name: 'A.cpp', category: '', text: '// head\nf(); // tail' })
  const other = revision({ name: 'B.c', category: '', text: 'x(); // other' })
  let store = openStore(path)
  const restored = openStore(join(folder, 'restored.db'))
  try {
    store.saveTemplates([first, other])
    const item = { ...first, practiceComments: false }
    store.saveTemplates([item])
    store.close()
    store = openStore(path)
    expect(store.version(item.id, 1)).toEqual(item)
    expect(store.version(other.id, 1).practiceComments).toBe(true)
    expect(() => store.saveTemplates([{ ...item, practiceComments: 0 }])).toThrow()
    const task = { item, from: 1, to: 2, options: defaults }
    const payload = { target: practiceText(item).text, events: [] }
    const run = {
      id: 'attempt',
      started: 1,
      itemId: item.id,
      version: 1,
      options: defaults,
      group: condition(task),
      name: 'A',
      from: 1,
      to: 2,
      elapsedMs: 1234,
      complete: true,
      timeline: [],
      created: { manual: 4, auto: 0, reuse: 0, unknown: 0 },
      commentsOmitted: true,
      targetLines: 1,
    }
    store.saveRun(run, payload)
    restored.archive.restore(unpack(store.archive.make()), true)
    expect(restored.version(first.id, 1)).toEqual(item)
    expect(restored.state().runs[0]).toMatchObject(run)
    expect(restored.replay(run.id)).toEqual({ target: 'f();', events: [] })
  } finally {
    store.close()
    restored.close()
  }
})
