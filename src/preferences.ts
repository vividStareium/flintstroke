import type { CodeLanguage } from './code-language'

export const basePreferences = {
  font: '',
  fontSize: 0,
  lineHeight: 0,
  tabSize: 4,
  spaces: true,
  follow: true,
  indent: true,
  brackets: true,
  quotes: true,
  cursor: 'line',
}
export type EditorPreferences = typeof basePreferences
export const cursors = ['line', 'block', 'underline']
export function cleanPreferences(input: unknown): EditorPreferences {
  const opts = { ...basePreferences }
  if (!input || typeof input !== 'object') return opts
  const p = input as Record<string, unknown>
  if (typeof p.font === 'string' && p.font.length <= 160 && !/[<>{}\\;\x00-\x1F]/.test(p.font))
    opts.font = p.font.trim()
  if (typeof p.cursor === 'string' && cursors.includes(p.cursor)) opts.cursor = p.cursor
  for (const key of ['spaces', 'follow', 'indent', 'brackets', 'quotes'] as const) {
    if (typeof p[key] === 'boolean') opts[key] = p[key]
  }
  for (const [key, min, max] of [
    ['tabSize', 1, 8],
    ['fontSize', 12, 32],
    ['lineHeight', 16, 64],
  ] as const) {
    const value = p[key]
    if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max)
      opts[key] = value
  }
  return opts
}

export function indentation(text: string, lang: CodeLanguage, p: EditorPreferences) {
  if (!p.follow) return { tabSize: p.tabSize, insertSpaces: p.spaces }
  const indents = Array.from(text.matchAll(/^([ \t]+)\S/gm), (hit) => hit[1])
  const tabs = indents.filter((x) => x[0] === '\t').length
  if ((tabs && tabs >= indents.length / 2) || (!indents.length && lang === 'go'))
    return { tabSize: p.tabSize, insertSpaces: false }
  const widths = indents.filter((x) => !x.includes('\t')).map((x) => x.length)
  const fallback = lang === 'javascript' || lang === 'typescript' ? 2 : 4
  // Prefer the shortest indent when all deeper lines use the same step.
  const shortest = widths.reduce((a, b) => Math.min(a, b), Infinity)
  const unit =
    shortest <= 8 && widths.every((w) => w % shortest === 0)
      ? shortest
      : ([4, 2].find((n) => widths.length && widths.every((w) => w % n === 0)) ?? fallback)
  return { tabSize: unit, insertSpaces: true }
}

// Never reindent mixed whitespace, continuations with partial indents, or
// languages/literals where leading whitespace may be part of the contents.
export function convertIndentation(text: string, lang: CodeLanguage, p: EditorPreferences) {
  if (lang === 'plaintext' || /"""|'''|`|R"|@"|r#+"/.test(text)) return null
  const old = indentation(text, lang, basePreferences)
  if (lang === 'python' && !old.insertSpaces) return null
  const from = old.insertSpaces ? ' '.repeat(old.tabSize) : '\t'
  const to = p.spaces ? ' '.repeat(p.tabSize) : '\t'
  if (from === to) return null
  const pieces = text.split(/(\r\n|\r|\n)/)
  for (let i = 0; i < pieces.length; i += 2) {
    const line = pieces[i]
    if (!line.trim()) continue
    const prefix = line.match(/^[ \t]*/)![0]
    const count = prefix.length / from.length
    if (!Number.isInteger(count) || from.repeat(count) !== prefix) return null
    pieces[i] = to.repeat(count) + line.slice(prefix.length)
  }
  const result = pieces.join('')
  return result === text ? null : result
}
