import { align, normalizeStrict, type Match } from './match'
import { tokens } from './cpp-tokens'
export function lex(text: string) {
  return Array.from(normalizeStrict(text).matchAll(tokens), (m) => m[0])
}
export function equivalent(target: string, actual: string) {
  if (!target.trim()) return false
  const a = lex(target),
    b = lex(actual)
  return a.length === b.length && a.every((v, i) => v === b[i])
}

function compact(s: string) {
  const offsets: number[] = []
  let text = ''
  for (const hit of s.matchAll(tokens)) {
    for (let i = 0; i < hit[0].length; i++) offsets.push(hit.index + i)
    text += hit[0]
  }
  offsets.push(s.length)
  return { offsets, text }
}
export function compare(
  target: string,
  actual: string,
  caret: number,
  loose: boolean,
  previous?: Match,
  language: import('./code-language').CodeLanguage = 'cpp',
): Match {
  if (!loose || language !== 'cpp') return align(target, actual, caret, previous, language)
  if (equivalent(target, actual)) return { done: true, wrong: [], missing: [] }
  const a = compact(target),
    b = compact(actual)
  if (a.text === b.text) return align(target, actual, caret, previous)
  const at = b.offsets.findIndex((i) => i >= caret)
  const condensed = align(a.text, b.text, at, previous)
  if (!condensed.done) {
    return {
      done: false,
      pairs: condensed.pairs?.map((p) => ({
        open: b.offsets[p.open],
        at: b.offsets[p.at],
        target: a.offsets[p.target],
      })),
      wrong: condensed.wrong.map((w) => ({ start: b.offsets[w.start], end: b.offsets[w.end - 1] + 1 })),
      missing: condensed.missing.map((g) => ({
        at: b.offsets[g.at],
        target: { start: a.offsets[g.target.start], end: a.offsets[g.target.end - 1] + 1 },
      })),
    }
  }
  return align(target, actual, caret, previous)
}
