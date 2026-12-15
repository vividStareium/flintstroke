import type { RecordMeta } from './records'
import { codeLabel, languageOf } from './code-language'
import { findExample } from './examples'
import { time, pct, tenths } from './format'
import { lines, locale, tr } from './i18n'
import { layoutLabels } from './i18n/labels'

export type Visibility = { title: boolean; nickname: string; date: boolean; length: boolean }
export const hidden: Visibility = { title: false, nickname: '', date: false, length: false }

// Derive a coarse progress rate, not a series of times of individual keypresses.
// The timeline records only new high-water marks. A flat interval includes edits and thinking time.
export function rhythm(run: Pick<RecordMeta, 'timeline' | 'elapsedMs' | 'targetSize'>) {
  const { timeline, elapsedMs, targetSize } = run
  if (elapsedMs < 1000 || timeline.length < 3 || !Number.isFinite(elapsedMs)) return []
  const count = Math.min(32, Math.max(3, Math.floor(elapsedMs / 1000)))
  const values = Array<number>(count).fill(0)
  let last = 0
  for (const entry of timeline) {
    if (!Array.isArray(entry)) continue
    const [progress, t] = entry
    if (!Number.isFinite(t) || !Number.isFinite(progress) || t < 0 || progress <= last) continue
    const bin = Math.min(count - 1, Math.floor((t * count) / elapsedMs))
    const next = Math.min(progress, 100)
    values[bin] += ((next - last) * targetSize) / 100
    last = next
  }
  if (!last) return []
  return values.map((_, i) => {
    const local = values.slice(Math.max(0, i - 1), i + 2)
    return Math.round((local.reduce((sum, v) => sum + v, 0) * 60000 * count) / (elapsedMs * local.length))
  })
}
const safe = (value: string) =>
  value
    .trim()
    .replace(/[\x00-\x1f]/g, ' ')
    .slice(0, 60)
// No renderer receives the template, paths, replay, raw timeline or user profile.
export function cardTitle(run: RecordMeta, sampleId?: string) {
  const sample = findExample(sampleId)
  if (sample) return tr(`studio.${sample.id}`)
  return run.sourceTitle !== false || /[\\/\r\n]/.test(run.name) ? '' : safe(run.name)
}
export function cardData(run: RecordMeta, visible: Visibility, sampleId?: string) {
  const sample = findExample(sampleId)
  const mode =
    run.options.mode === 'recall'
      ? tr('common.recall')
      : tr('common.copy') + ' · ' + layoutLabels()[run.options.layout]
  const name = cardTitle(run, sampleId)
  return {
    title: visible.title ? safe(name) : '',
    sample: !!sample && visible.title,
    details: [
      safe(visible.nickname),
      visible.date ? new Date(run.started).toLocaleDateString(locale()) : '',
      visible.length
        ? tr('units.chars', { count: run.targetSize }) +
          ' · ' +
          lines(run.targetLines ?? run.to - run.from + 1)
        : '',
    ]
      .filter(Boolean)
      .join('   ·   '),
    language: codeLabel(languageOf(run)),
    mode: mode + ' · ' + (run.options.loose ? tr('common.relaxedShort') : tr('common.strictShort')),
    complete:
      run.options.mode === 'recall'
        ? tr('practice.recallDone')
        : run.options.loose
          ? tr('practice.relaxedDone')
          : tr('practice.strictDone'),
    best: run.personalBest === true,
    time: time(run.elapsedMs),
    seconds: tenths(run.elapsedMs) / 10,
    acc: pct(run.acc),
    cpm: String(run.cpm ?? '—'),
    kps: run.kps?.toFixed(2) ?? '—',
    rates: rhythm(run),
  }
}
export type CardData = ReturnType<typeof cardData>
