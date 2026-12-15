import { bucketCategories } from './schema-v1'
import type { RecordMeta } from './records'
import type { InputEventRecord as Event } from './events'

export const pauseLimit = 2000
const mod = /^(Shift|Control|Alt|Meta)(Left|Right)$/
const labels: Record<string, string> = {
  ShiftLeft: 'LShift',
  ShiftRight: 'RShift',
  ControlLeft: 'LCtrl',
  ControlRight: 'RCtrl',
  AltLeft: 'LAlt',
  AltRight: 'RAlt',
  ArrowRight: '→',
  ArrowLeft: '←',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Backspace: 'Bksp',
  CapsLock: 'Caps',
  MetaLeft: 'Win',
  BracketLeft: '[',
  BracketRight: ']',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
}
export function label(key: string) {
  return key
    .split('+')
    .map((k) => (Object.hasOwn(labels, k) ? labels[k] : k.replace(/^(Key|Digit)/, '')))
    .join('+')
}
export const literal = (k: string) => (k === ' ' ? 'Space' : k === '\n' ? 'Enter' : label(k))
export type Bucket = {
  layer: number
  key: string
  n: number
  timing: number[]
  hold: number
  holds: number
  flight: number
  flights: number
  errors: number
  fix: number
  portions: number
  category: string
}
export interface Summary {
  buckets: Bucket[]
  long: number
  idle: number
  fix: number
  repeat: number
  overlaps: number
  edits: number
  mutations: number
  skips: Record<string, [number, number]>
  stability: number | null
  active: number
  attempts: number
}
export const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const mean = (xs: number[]) => (xs.length ? total(xs) / xs.length : 0)
export const quantile = (xs: number[], p = 0.5) => {
  if (!xs.length) return 0
  const a = xs.toSorted((a, b) => a - b),
    i = (a.length - 1) * p
  return a[Math.floor(i)] + (i % 1) * (a[Math.ceil(i)] - a[Math.floor(i)])
}
function category(code: string) {
  if (mod.test(code)) return bucketCategories.modifier
  if (/^(Arrow|Home|End|Page|Backspace|Delete|Tab|Enter|Escape)/.test(code)) return bucketCategories.editing
  if (/^Key/.test(code)) return bucketCategories.letter
  if (/^Digit/.test(code)) return bucketCategories.digit
  return bucketCategories.symbol
}
type Hit = {
  code: string
  action: string
  char: string
  time: number
  hold?: number
  flight?: number
  dt?: number
  fix: number
  error: boolean
  over?: string
  edited?: boolean
  break: boolean
  command: boolean
}
export function analyze(events: Event[], elapsed: number): Summary {
  const map = new Map<string, Bucket>(),
    held = new Map<string, Hit>()
  const hits: Hit[] = [],
    skips: Summary['skips'] = {}
  let previous: Hit | undefined,
    repeat = 0,
    idle = 0,
    long = 0,
    edits = 0,
    overlaps = 0,
    attempts = 0
  let mutations = 0
  let correcting: Hit | undefined,
    firstEdit = false
  for (const e of events) {
    const code = e.code ?? ''
    if (e.kind === 'pause' || e.kind === 'resume') {
      held.clear()
      previous = undefined
      correcting = undefined
      continue
    }
    if (e.kind === 'up') {
      const h = held.get(code)
      if (h) h.hold = e.t - h.time
      held.delete(code)
    }
    if (e.kind === 'down') {
      if (e.repeat) {
        repeat++
        continue
      }
      const gap = previous ? e.t - previous.time : 0
      const cut = !previous || gap >= pauseLimit
      if (gap >= pauseLimit && firstEdit) {
        idle += gap
        long++
        correcting = undefined
      }
      const h: Hit = {
        code,
        action: e.action ?? code,
        char: e.key ?? code,
        time: e.t,
        error: e.correct === false,
        fix: 0,
        dt: cut ? undefined : gap,
        over: e.over,
        break: cut,
        command: /Control|Alt|Meta/.test(e.action ?? ''),
      }
      if (e.correct === false) {
        correcting ??= h
        attempts++
      }
      held.set(code, h)
      previous = h
      hits.push(h)
    }
    if (e.kind === 'edit') {
      firstEdit = true
      mutations++
      if (e.source === 'undo' || e.source === 'reuse' || e.changes?.some((c) => c.rangeLength > 0)) edits++
      if (e.correct !== undefined) attempts++
      if (previous) {
        previous.edited = true
        if (e.correct === false) {
          previous.error = true
          correcting ??= previous
        }
      }
      if (correcting && e.correct === true) {
        correcting.fix += Math.max(0, e.t - correcting.time)
        correcting = undefined
      }
    }
  }
  function add(layer: number, key: string, group: Hit[], category: string, latency?: number, part = 1) {
    const id = layer + '|' + key
    let b = map.get(id)
    if (!b) {
      b = {
        key,
        layer,
        category,
        n: 0,
        timing: [],
        holds: 0,
        hold: 0,
        flight: 0,
        flights: 0,
        errors: 0,
        fix: 0,
        portions: 0,
      }
      map.set(id, b)
    }
    b.n++
    if (latency !== undefined) b.timing.push(Math.round(latency))
    const last = group.at(-1)!
    if (last.hold !== undefined) {
      b.hold += last.hold
      b.holds++
    }
    if (last.flight !== undefined) {
      b.flight += last.flight
      b.flights++
    }
    if (group.some((h) => h.error)) b.errors++
    b.fix += total(group.map((h) => h.fix)) * part
    b.portions += part
  }
  const seq: Hit[] = [],
    chars: Hit[] = []
  const intervals: number[] = []
  for (const [i, h] of hits.entries()) {
    if (h.break) {
      seq.length = 0
      chars.length = 0
    }
    if (h.dt !== undefined) {
      intervals.push(h.dt)
      const hold = hits[i - 1].hold
      if (hold !== undefined) {
        h.flight = h.dt - hold
        if (h.flight < 0) overlaps++
      }
    }
    if (h.over && !h.edited) {
      const pair = (skips[h.over] ??= [0, 0])
      pair[h.code === 'ArrowRight' ? 0 : 1]++
    }
    add(0, h.code, [h], category(h.code), h.dt)
    if (mod.test(h.code)) continue
    if (h.action.includes('+'))
      add(1, h.action, [h], h.command ? bucketCategories.command : bucketCategories.chord, h.dt)
    seq.push(h)
    if (seq.length > 5) seq.shift()
    for (let k = 2; k <= seq.length; k++) {
      const group = seq.slice(-k)
      const name = group.map((x) => literal(x.char)).join(' ')
      const dt = h.time - group[0].time
      // Split each transition across the overlapping windows within its layer.
      add(2, name, group, bucketCategories.keys(k), dt, 1 / (4 * (k - 1)))
      if (group.some((x) => category(x.code) === bucketCategories.editing || x.command)) {
        add(
          3,
          group.map((x) => (x.command ? label(x.action) : literal(x.char))).join(' '),
          group,
          bucketCategories.steps(k),
          dt,
          1 / (4 * (k - 1)),
        )
      }
    }
    if (h.char.length !== 1 || h.command) {
      chars.length = 0
      continue
    }
    chars.push(h)
    if (chars.length > 9) chars.shift()
    const text = chars.map((x) => x.char).join('')
    const piece = text.match(
      /(?:return|struct|vector|while|for|int|auto|bool|long|size_t|#include|const|void|if|else|using|std::|cin|cout|[+\-&|=<>]{2,3}|\[[\w]\]|\([\w]\)|\w\+\+|\w--|;\s*\w|,\s*\w|[a-zA-Z_]\w{2,7}[(\[;, ])$/,
    )?.[0]
    if (piece) {
      const group = chars.slice(-piece.length)
      add(4, piece, group, bucketCategories.characters(piece.length), h.time - group[0].time)
      chars.length = 0
    }
  }
  const avg = mean(intervals)
  const stability =
    avg && intervals.length > 1
      ? 100 / (1 + Math.sqrt(mean(intervals.map((x) => (x - avg) ** 2))) / avg)
      : null
  const buckets = [...map.values()].sort((a, b) => a.layer - b.layer || a.key.localeCompare(b.key))
  return {
    buckets,
    skips,
    repeat,
    overlaps,
    long,
    idle: Math.min(elapsed, idle),
    fix: Math.min(elapsed, total(hits.map((h) => h.fix))),
    mutations,
    active: Math.max(0, elapsed - idle),
    edits,
    attempts,
    stability,
  }
}

export type Evidence = Bucket & {
  median: number
  p90: number
  trend: number | null
  loss: number
  extra: number
  rate: number
  enough: boolean
  latest: number
  days: number
}
export function evidence(runs: RecordMeta[], layer: number) {
  const rows = new Map<string, Bucket & { latest: number; days: number; prior: number }>()
  const population: number[] = [],
    similar = new Map<string, number[]>()
  for (const r of runs.toSorted((a, b) => a.started - b.started)) {
    for (const b of r.summary?.buckets ?? []) {
      if (b.layer !== layer) continue
      let a = rows.get(b.key)
      if (!a) {
        a = {
          ...b,
          timing: [],
          prior: 0,
          n: 0,
          hold: 0,
          holds: 0,
          flight: 0,
          flights: 0,
          errors: 0,
          fix: 0,
          portions: 0,
          days: 0,
          latest: 0,
        }
        rows.set(b.key, a)
      }
      if (a.latest && a.latest !== r.started) a.prior = a.timing.length
      if (new Date(a.latest).toDateString() !== new Date(r.started).toDateString()) a.days++
      a.latest = r.started
      for (const k of ['n', 'hold', 'holds', 'flight', 'flights', 'errors', 'fix', 'portions'] as const)
        a[k] += b[k]
      if (!similar.has(b.category)) similar.set(b.category, [])
      for (const ms of b.timing) {
        a.timing.push(ms)
        population.push(ms)
        similar.get(b.category)!.push(ms)
      }
    }
  }
  const baseline = quantile(population)
  const cat = new Map([...similar].map(([k, xs]) => [k, quantile(xs)]))
  const result: Evidence[] = []
  for (const a of rows.values()) {
    const median = quantile(a.timing),
      p90 = quantile(a.timing, 0.9)
    const before = a.prior >= 5 ? quantile(a.timing.slice(0, a.prior)) : null
    const trend =
      before === null || a.prior === a.timing.length ? null : quantile(a.timing.slice(a.prior)) - before
    const peer = cat.get(a.category) ?? baseline
    const ref = baseline * 0.25 + peer * 0.5 + (before ?? peer) * 0.25
    const extra = median - ref,
      rate = a.errors / a.n
    const enough = a.n >= 10 && a.timing.length >= 8
    const loss = enough ? Math.max(0, extra) * a.portions + Math.max(a.fix, rate * a.portions * ref) : 0
    result.push({ ...a, median, p90, trend, rate, loss, extra, enough })
  }
  return result.sort((a, b) => Number(b.enough) - Number(a.enough) || b.loss - a.loss || b.n - a.n)
}

export function score(run: RecordMeta, runs: RecordMeta[]) {
  const valid = run.complete && run.elapsedMs > 0
  const before = runs
    .filter((x) => x.complete && x.group === run.group && x.elapsedMs > 0 && x.started < run.started)
    .sort((a, b) => a.started - b.started)
  const penalty = 1 / (1 + before.filter((x) => run.started - x.started < 86400000).length)
  const reference = before[0]?.elapsedMs ?? run.elapsedMs
  return {
    version: 1,
    standard: valid ? Math.round((1000 * run.targetSize * 200) / run.elapsedMs) : null,
    personal: valid ? Math.round((1000 * reference) / run.elapsedMs) : null,
    reference,
    penalty,
    tentative: !before.length,
  }
}
export function rating(runs: RecordMeta[]) {
  const completed = runs.filter((r) => r.complete && r.elapsedMs > 0)
  let weight = 0,
    standard = 0,
    personal = 0,
    tentative = 0
  for (const run of completed) {
    const s = run.scores ?? score(run, runs)
    weight += s.penalty
    standard += s.standard! * s.penalty
    personal += s.personal! * s.penalty
    if (s.tentative) tentative++
  }
  return {
    standard: weight ? Math.round(standard / weight) : null,
    personal: weight ? Math.round(personal / weight) : null,
    weight: completed.length ? weight / completed.length : 0,
    tentative,
  }
}
