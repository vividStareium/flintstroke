import { languageOf, optionsFor, type CodeLanguage } from './code-language'
import { sourceHeading, condition, practiceText, type Task, type Template, type Options } from './templates'
import type { Result } from './training'
import type { InputEventRecord } from './events'
import { analyze, score, type Summary } from './analysis'

export type RecordMeta = {
  language?: CodeLanguage
  personalBest?: boolean
  sourceTitle?: boolean
  id: string
  started: number
  itemId: string
  version: number
  name: string
  from: number
  to: number
  options: Options
  group: string
  auto?: string
  reason?: string
  complete: boolean
  elapsedMs: number
  physicalDowns: number
  acc: number | null
  kps: number | null
  cpm: number | null
  commentsOmitted?: boolean
  targetLines?: number
  targetSize: number
  output: number
  progress: number
  pausedMs: number
  star: boolean
  bytes: number
  created: { manual: number; auto: number; reuse: number; unknown: number }
  manualCpm: number
  noCopyCpm: number
  first: number | null
  timeline: [number, number][]
  summary: Summary
  scores: ReturnType<typeof score>
}
export interface AppState {
  editor?: import('./preferences').EditorPreferences
  templates: Template[]
  runs: RecordMeta[]
  capacity: number
  record: boolean
  options: Options
  auto: Record<string, unknown>
}
export function attribution(events: InputEventRecord[]) {
  const created = { manual: 0, auto: 0, reuse: 0, unknown: 0 }
  type Origin = keyof typeof created
  type Delta = { offset: number; removed: Origin[]; added: Origin[] }
  type Step = { before: number; after: number; deltas: Delta[] }
  const undo: Step[] = [],
    redo: Step[] = []
  let provenance: Origin[] = []
  function splice(offset: number, length: number, add: Origin[]) {
    if (add.length < 10000) return provenance.splice(offset, length, ...add)
    const old = provenance.slice(offset, offset + length)
    provenance = provenance.slice(0, offset).concat(add, provenance.slice(offset + length))
    return old
  }
  for (const e of events) {
    if (e.kind !== 'edit' || !e.changes) continue
    if (e.undo && e.version !== undefined) {
      const isUndo = e.undo === 'undo'
      const [from, to] = isUndo ? [undo, redo] : [redo, undo]
      const index = from.findLastIndex((step) => (isUndo ? step.before : step.after) === e.version)
      if (index >= 0) {
        while (from.length > index) {
          const step = from.pop()!
          for (const d of isUndo ? [...step.deltas].reverse() : step.deltas) {
            if (isUndo) splice(d.offset, d.added.length, d.removed)
            else splice(d.offset, d.removed.length, d.added)
          }
          to.push(step)
        }
        continue
      }
      undo.length = 0
    }
    redo.length = 0
    const deltas: Delta[] = []
    let used = false
    for (const c of e.changes) {
      const labels: (keyof typeof created)[] = Array(c.text.length).fill(
        e.source === 'manual' ? 'auto' : e.source === 'undo' ? 'unknown' : (e.source ?? 'unknown'),
      )
      if (e.source === 'manual' && e.attempt) {
        const i = c.text.indexOf(e.attempt)
        if (i >= 0) {
          labels[i] = used ? 'reuse' : 'manual'
          used = true
        }
      }
      const removed = splice(c.rangeOffset, c.rangeLength, labels)
      deltas.push({ offset: c.rangeOffset, removed, added: labels })
    }
    if (e.version !== undefined && e.beforeVersion !== undefined)
      undo.push({ before: e.beforeVersion, after: e.version, deltas })
  }
  for (const name of provenance) created[name]++
  return created
}
export function recordOf(task: Task, r: Result, target: string, rows: RecordMeta[] = []): RecordMeta {
  const { item, from, to } = task
  const options = optionsFor(task.options, item)
  const created = attribution(r.events)
  const edits = r.events.filter((e) => e.kind === 'edit')
  const seen = new Set<number>()
  let missed = 0,
    started = edits[0]?.t ?? 0,
    paused = 0,
    pause = 0,
    size = 0
  const timeline: [number, number][] = []
  for (const e of r.events) {
    if (e.kind === 'pause') pause = e.t
    if (e.kind === 'resume') paused += Math.max(0, e.t - Math.max(started, pause))
    if (e.correct !== undefined && e.at !== undefined && !seen.has(e.at)) {
      seen.add(e.at)
      if (!e.correct) missed++
    }
    if (e.kind === 'edit') {
      for (const c of e.changes ?? []) size += c.text.length - c.rangeLength
      const pct = e.progress ?? Math.min(100, Math.floor((100 * size) / target.length))
      if (pct > (timeline.at(-1)?.[0] ?? -1)) timeline.push([pct, Math.round(e.t - started - paused)])
    }
  }
  const rate = r.elapsedMs ? 60000 / r.elapsedMs : 0
  const record = {
    language: languageOf(item),
    id: crypto.randomUUID(),
    started: Date.now() - Math.round(r.elapsedMs + r.pausedMs),
    itemId: item.id,
    name: item.name,
    version: item.version,
    from,
    to,
    options: { ...options },
    group: condition(task),
    auto: task.kind,
    reason: task.reason,
    complete: r.complete,
    elapsedMs: r.elapsedMs,
    acc: r.acc,
    physicalDowns: r.physicalDowns,
    kps: r.kps,
    cpm: r.cpm,
    progress: r.progress,
    output: r.output,
    commentsOmitted: practiceText(item, from, to).omitted,
    targetLines: target.split('\n').length,
    targetSize: target.length,
    pausedMs: r.pausedMs,
    created,
    manualCpm: Math.round(rate * created.manual),
    noCopyCpm: Math.round(rate * Math.max(0, r.output - created.reuse)),
    first: seen.size ? 1 - missed / seen.size : null,
    timeline,
    star: false,
    bytes: 0,
    summary: analyze(r.events, r.elapsedMs),
  } as RecordMeta
  const prior = records(rows, record.group).best
  record.sourceTitle = item.name === sourceHeading(item.text)
  record.personalBest = !!prior && r.complete && r.elapsedMs > 0 && r.elapsedMs < prior.elapsedMs
  record.scores = score(record, rows)
  return record
}
export function records(rows: RecordMeta[], group: string) {
  const applicable = rows.filter((r) => r.complete && r.elapsedMs > 0 && r.group === group)
  return {
    count: applicable.length,
    best: applicable.toSorted((a, b) => a.elapsedMs - b.elapsedMs)[0],
    manual: applicable
      .filter((r) => !r.created?.reuse && !r.created?.unknown && r.manualCpm > 0)
      .toSorted((a, b) => b.manualCpm - a.manualCpm || a.elapsedMs - b.elapsedMs)[0],
  }
}
