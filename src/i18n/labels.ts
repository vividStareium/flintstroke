import { tr } from './index'
import { defaultCategory, practiceKinds } from '../schema-v1'
import type { Picked } from '../schedule'

export const categoryName = (category: string) =>
  category === defaultCategory ? tr('common.uncategorized') : category

export const layoutLabels = () => ({
  ghost: tr('common.ghost'),
  columns: tr('common.columns'),
  rows: tr('common.rows'),
})
export const feedbackLabels = () => ({
  block: tr('common.block'),
  live: tr('common.live'),
  line: tr('common.lineEnd'),
  end: tr('common.finish'),
})
export const layers = () => [
  tr('stats.keys'),
  tr('stats.chords'),
  tr('stats.sequences'),
  tr('stats.commands'),
  tr('stats.snippets'),
]
export const presets = () => [
  tr('auto.balanced'),
  tr('auto.weak'),
  tr('auto.speed'),
  tr('auto.accuracy'),
  tr('auto.edits'),
  tr('auto.reviewAll'),
  tr('auto.custom'),
]
export const kindNames = () => [
  tr('auto.targeted'),
  tr('auto.spaced'),
  tr('auto.general'),
  tr('auto.explore'),
]
export const kindName = (kind: string) => kindNames()[practiceKinds.findIndex((id) => id === kind)] ?? kind

// Produces plain text. Callers escape it once at the HTML boundary.
export function reasonFor({ rationale: r, type }: Picked) {
  const plain = { escapeValue: false }
  const parts: string[] = []
  if (r.focus) parts.push(tr('auto.targetReason', { key: r.focus, interpolation: plain }))
  if (type === 1) {
    if (r.combo) parts.push(tr('auto.comboDue', { key: r.combo, interpolation: plain }))
    else if (r.daysSince !== undefined) parts.push(tr('units.lastSeen', { count: r.daysSince }))
  }
  if (type === 2) parts.push(tr('auto.generalReason'))
  if (type === 3) parts.push(r.practiced ? tr('auto.rare') : tr('auto.newPart'))
  parts.push(
    r.match
      ? tr('auto.matchReason', { ...r.match, interpolation: plain })
      : tr('units.coverage', { count: r.coverage }),
  )
  if (r.usesArrow) parts.push(tr('auto.usesArrow'))
  return parts.join(' · ')
}
