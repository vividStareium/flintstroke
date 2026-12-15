import { describe, expect, it } from 'vitest'
import { summarize } from '../src/session'

describe('训练计时', () => {
  it('从首个编辑计时，过滤暂停，在首次匹配后冻结', () => {
    expect(summarize([
      { t: 10, kind: 'move' },
      { t: 1000, kind: 'edit' },
      { t: 2000, kind: 'pause' },
      { t: 2800, kind: 'pause' },
      { t: 3000, kind: 'edit', done: true },
      { t: 5000, kind: 'resume' },
      { t: 6500, kind: 'edit', done: true },
      { t: 9000, kind: 'move' },
    ])).toEqual({ elapsedMs: 2500, physicalDowns: 0, complete: true })
  })

  it('保留首个编辑的按键，排除自动连发、暂停中及结束后的按键', () => {
    expect(summarize([
      { t: 10, kind: 'down', code: 'KeyX' },
      { t: 11, kind: 'edit' },
      { t: 300, kind: 'down', code: 'ArrowRight' },
      { t: 400, kind: 'down', code: 'ArrowRight', repeat: true },
      { t: 500, kind: 'pause' },
      { t: 700, kind: 'down', code: 'KeyX' },
      { t: 800, kind: 'resume' },
      { t: 1000, kind: 'edit', done: true },
      { t: 1400, kind: 'down', code: 'Enter' },
    ]).physicalDowns).toBe(2)
  })

  it('不把训练期间正常的长停顿从成绩中扣掉', () => {
    expect(summarize([{ t: 0, kind: 'edit' }, { t: 20000, kind: 'move' }]).elapsedMs).toBe(20000)
  })

  it('阅读、预览、空白阶段的失焦与恢复不启动计时', () => {
    expect(summarize([
      { t: 10, kind: 'pause' }, { t: 1000, kind: 'resume' }, { t: 12000, kind: 'move' },
    ])).toEqual({ elapsedMs: 0, physicalDowns: 0, complete: false })
  })
})
