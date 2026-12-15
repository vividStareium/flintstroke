import { practiceKinds as types } from './schema-v1'
import { optionsFor } from './code-language'
import { evidence, label, literal, mean, total, type Evidence } from './analysis'
import { practiceText, lineCount, type Template, type Task } from './templates'
import type { AppState, RecordMeta } from './records'

export const weights = [
  [50, 20, 20, 10],
  [75, 10, 10, 5],
  [25, 10, 55, 10],
  [60, 20, 15, 5],
  [65, 10, 20, 5],
  [10, 70, 10, 10],
]
export type Config = {
  goal: number
  mix: number[]
  unit: 'duration' | 'count' | 'forever'
  amount: number
  minutes: number
  scope: 'full' | 'part' | 'mixed'
  reviewKeys: boolean
  reviewTemplates: boolean
  pool: string
}
export const baseline: Config = {
  goal: 0,
  mix: weights[0],
  unit: 'duration',
  amount: 5,
  minutes: 15,
  scope: 'mixed',
  reviewKeys: true,
  reviewTemplates: true,
  pool: '',
}
export type Focus = { layer: number; key: string }
export interface Recommendation {
  focus?: string
  match?: { key: string; hits: number; median: number; n: number }
  coverage: number
  usesArrow: boolean
  combo?: string
  daysSince?: number
  practiced: boolean
}
export interface Picked extends Task {
  eta: number
  kind: string
  rationale: Recommendation
  type: number
  signature: string
}
export type Group = {
  jobs: Picked[]
  index: number
  spent: number
  cfg: Config
  focus?: Focus
  single?: boolean
}
export function redistribute(old: number[], index: number, value: number) {
  const previous = 100 - old[index],
    rest = 100 - value
  const scaled = old.map((n, i) =>
    i === index ? value : Math.floor(previous ? (n * rest) / previous : rest / 3),
  )
  let delta = 100 - total(scaled)
  for (let i = 0; delta > 0; i = (i + 1) % 4)
    if (i !== index) {
      scaled[i]++
      delta--
    }
  return scaled
}
export function habits(runs: RecordMeta[]) {
  const ratios: Record<string, [number, number]> = {}
  for (const r of runs)
    for (const [k, pair] of Object.entries(r.summary?.skips ?? {})) {
      const a = (ratios[k] ??= [0, 0])
      a[0] += pair[0]
      a[1] += pair[1]
    }
  return ratios
}
const map: Record<string, string> = {}
for (const [base, shift] of [
  ['1234567890-=', '!@#$%^&*()_+'],
  ["[]\\;',./`", '{}|:"<>?~'],
])
  for (let i = 0; i < base.length; i++) map[shift[i]] = base[i]
function modifiers(runs: RecordMeta[]) {
  const bySymbol = new Map<string, [number, number]>()
  for (const r of runs)
    for (const b of r.summary?.buckets ?? []) {
      if (b.layer !== 1 || !/^Shift(Left|Right)\+[^+]+$/.test(b.key)) continue
      const [side, code] = b.key.split('+')
      const name = label(code),
        counts = bySymbol.get(name) ?? [0, 0]
      counts[side === 'ShiftLeft' ? 0 : 1] += b.n
      bySymbol.set(name, counts)
    }
  return bySymbol
}
export function predict(
  text: string,
  ratios: ReturnType<typeof habits>,
  shifts = new Map<string, [number, number]>(),
) {
  const physical: string[] = [],
    ops: string[] = [],
    chords: string[] = []
  function add(c: string) {
    const key =
      c === '\n'
        ? 'Enter'
        : c === '\t'
          ? 'Tab'
          : c === ' '
            ? 'Space'
            : c === '→'
              ? '→'
              : (map[c] ?? c).toUpperCase()
    if (map[c] || /^[A-Z]$/.test(c)) {
      const [l, r] = shifts.get(key) ?? [0, 0]
      const sides = l + r === 0 ? ['LShift', 'RShift'] : l >= r ? ['LShift'] : ['RShift']
      for (const side of sides) {
        physical.push(side)
        chords.push(side + '+' + key)
      }
    }
    physical.push(key)
    ops.push(literal(c))
  }
  for (const c of text.replace(/\n[ \t]+/g, '\n')) {
    const pair = ratios[c]
    if (pair && pair[0] > pair[1]) add('→')
    else add(c)
  }
  return { text, ops: ' ' + ops.join(' ') + ' ', physical, chords }
}
function occurrences(input: ReturnType<typeof predict>, f: Focus) {
  if (f.layer === 0) return input.physical.filter((k) => k === label(f.key)).length
  if (f.layer === 1) return input.chords.filter((k) => k === label(f.key)).length
  return f.layer === 4 ? input.text.split(f.key).length - 1 : input.ops.split(' ' + f.key + ' ').length - 1
}
function pieces(item: Template, scope: Config['scope']) {
  const n = lineCount(item.text)
  const out: [number, number][] = []
  if (scope !== 'part') out.push([1, n])
  if (scope !== 'full' && n > 1) {
    const step = Math.max(1, Math.min(4, Math.floor(n / 2)))
    for (let a = 1; a <= n; a += step) out.push([a, Math.min(n, a + step - 1)])
  }
  return out
}
const day = 86400000
export const due = (days: number, latest: number, now: number) =>
  now - latest >= day * Math.min(30, 2 ** Math.min(5, Math.max(0, days - 1)))
function featureCost(e: Evidence, goal: number) {
  if (goal === 3) return e.rate * e.n * 100 + e.fix
  if (goal === 2) return Math.max(0, e.extra) * e.portions
  return e.loss * (goal === 4 && e.layer === 3 ? 3 : 1)
}
export function recommend(
  data: AppState,
  cfg: Config,
  focus?: Focus,
  rng: () => number = Math.random,
  now = Date.now(),
  exclude: string[] = [],
) {
  const { options } = data
  const rows = data.runs.filter((r) => r.options.mode === options.mode)
  const ratios = habits(rows)
  const shifts = modifiers(rows)
  const skills = [0, 1, 2, 3, 4].flatMap((layer) => evidence(rows, layer).filter((b) => b.enough))
  const weak = skills.sort((a, b) => featureCost(b, cfg.goal) - featureCost(a, cfg.goal)).slice(0, 40)
  const overdue = cfg.reviewKeys
    ? skills.filter((e) => e.layer > 0 && due(e.days, e.latest, now)).slice(0, 50)
    : []
  const msPerChar =
    mean(
      rows
        .filter((r) => r.complete && r.elapsedMs > 0)
        .slice(0, 30)
        .map((r) => r.elapsedMs / r.targetSize),
    ) || 220
  const choices: {
    item: Template
    from: number
    to: number
    eta: number
    signature: string
    rank: number[]
    rationale: Recommendation
    raw: string
  }[] = []
  const seen = new Set<string>()
  let dueCount = 0
  for (const item of data.templates) {
    if ((cfg.pool === '*' && !item.star) || (cfg.pool && cfg.pool !== '*' && cfg.pool !== item.category))
      continue
    const history = rows
      .filter((r) => r.itemId === item.id && r.version === item.version && r.complete)
      .sort((a, b) => b.started - a.started)
    const days = new Set(history.map((r) => new Date(r.started).toDateString())).size
    const review = cfg.reviewTemplates && history.length > 0 && due(days, history[0].started, now)
    if (review) dueCount++
    for (const [from, to] of pieces(item, cfg.scope)) {
      const { text: raw, omitted } = practiceText(item, from, to)
      const signature = [item.id, item.version, from, to].join('/')
      if (!raw || seen.has(raw) || exclude.includes(signature)) continue
      const input = predict(raw, ratios, shifts)
      const past = history.filter((r) => r.from === from && r.to === to && !!r.commentsOmitted === omitted)
      // Navigation and editor commands cannot reliably be read off the source text.
      // Use observations for the same version and range when they are available.
      const observed = new Map<string, number>()
      for (const r of past.slice(0, 5))
        for (const b of r.summary?.buckets ?? []) {
          const id = b.layer + '|' + b.key
          observed.set(id, (observed.get(id) ?? 0) + b.n)
        }
      function expected(f: Focus) {
        const count = observed.get(f.layer + '|' + f.key)
        if (count) return count / Math.min(5, past.length)
        return occurrences(input, f)
      }
      if (focus && !expected(focus)) continue
      seen.add(raw)
      const eta = mean(past.slice(0, 5).map((r) => r.elapsedMs)) || raw.length * msPerChar
      const names = new Set(input.ops.trim().split(' ')).size
      const match = weak
        .map((e) => ({ e, n: expected(e) }))
        .filter((b) => b.n)
        .sort(
          (a, b) => (featureCost(b.e, cfg.goal) * b.n) / b.e.n - (featureCost(a.e, cfg.goal) * a.n) / a.e.n,
        )[0]
      const combo = overdue.find(expected)
      const cost = match ? (featureCost(match.e, cfg.goal) * match.n) / match.e.n : 0
      const last = history[0]?.started
      const rest = last && now - last < 3600000 ? 0.38 : 1
      const cover = names / Math.sqrt(Math.max(raw.length, 20))
      const rationale: Recommendation = {
        focus: focus ? (focus.layer <= 1 ? label(focus.key) : focus.key) : undefined,
        match: match
          ? {
              key: match.e.layer <= 1 ? label(match.e.key) : match.e.key,
              hits: Number(match.n.toFixed(1)),
              median: Math.round(match.e.median),
              n: match.e.n,
            }
          : undefined,
        coverage: names,
        usesArrow: input.ops.includes('→'),
        combo: combo?.key,
        daysSince: review ? Math.floor((now - last) / day) : undefined,
        practiced: past.length > 0,
      }
      choices.push({
        item,
        from,
        to,
        eta,
        raw,
        signature,
        rank: [
          cost / Math.max(1, Math.sqrt(eta / 1000)),
          (review ? 3 : 0) + (combo ? 2 : 0),
          cover * (cfg.goal === 2 ? 1 / Math.sqrt(eta) : 1),
          cover / (1 + past.length),
        ].map((x) => x * rest),
        rationale,
      })
    }
  }
  const jobs: Picked[] = []
  let estimate = 0
  const max = cfg.unit === 'count' ? cfg.amount : cfg.unit === 'forever' ? 5 : 16
  const cumulative = types.map((_, i) => rows.filter((r) => r.auto === types[i]).length)
  const used = new Set<string>()
  while (choices.length && jobs.length < max) {
    if (cfg.unit === 'duration' && estimate >= cfg.minutes * 60000) break
    const available = choices.filter((c) => !used.has(c.signature))
    if (!available.length) {
      if (cfg.unit !== 'count') break
      used.clear()
      continue
    }
    const last = jobs.at(-1)?.item.id
    const other = available.filter((c) => c.item.id !== last)
    let pool = other.length ? other : available
    const typesAvailable = [0, 1, 2, 3].filter((i) => cfg.mix[i] > 0 && pool.some((c) => c.rank[i] > 0))
    const priority = (i: number) => (cfg.mix[i] * (1 + total(cumulative))) / 100 - cumulative[i]
    const type = typesAvailable.sort((a, b) => priority(b) - priority(a))[0] ?? 2
    const ranked = pool
      .map((c) => ({ c, value: c.rank[type] * (0.95 + rng() * 0.1) }))
      .sort((a, b) => b.value - a.value)
    const { item, from, to, eta, signature, rationale } = ranked[0].c
    jobs.push({
      item,
      from,
      to,
      options: { ...optionsFor(options, item) },
      eta,
      kind: types[type],
      rationale,
      type,
      signature,
    })
    used.add(signature)
    cumulative[type]++
    estimate += eta
  }
  return { jobs, ratios, dueCount, overdue: overdue.length, estimate }
}
export const expired = (g: Group) => g.cfg.unit === 'duration' && g.spent >= g.cfg.minutes * 60000
export function advance(g: Group, data: AppState) {
  if (g.single || (g.cfg.unit === 'count' && g.index + 1 >= g.jobs.length)) return false
  if (g.index + 1 >= g.jobs.length) {
    const input = { ...data, options: g.jobs[g.index].options }
    const batch = recommend(input, g.cfg, g.focus).jobs
    if (batch.length > 1 && batch[0].signature === g.jobs[g.index].signature) batch.push(batch.shift()!)
    g.jobs.push(...batch)
  }
  return g.index + 1 < g.jobs.length
}
