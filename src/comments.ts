import { tokens } from './cpp-tokens'
import { languageOf, type CodeLanguage } from './code-language'

export type CommentPolicy = { language?: CodeLanguage; practiceComments?: boolean }
export const supportsComments = (lang: CodeLanguage) => lang === 'cpp' || lang === 'c'

// A standalone note follows this many practice lines (zero means a header).
// Inline notes follow the code on this line, never occupying editable columns.
export type Note = { line: number; standalone: boolean; text: string }
export type SourceLine = { code: string; comment?: string; standalone?: boolean }

// Preserve a separator when the source has one, or when removing it would
// fuse two tokens (int/**/value, +/**/+). Avoid making f(/*hint*/) into f( ).
function joinCode(left: string, right: string) {
  if (!left.trim()) return left + right.trimStart()
  if (!right.trim()) return left + right
  if (/[ \t]$/.test(left) || /^[ \t]/.test(right)) return left.trimEnd() + ' ' + right.trimStart()
  const joined = left + right
  for (const token of joined.matchAll(tokens)) {
    if (token.index >= left.length) break
    if (token.index + token[0].length > left.length) return left + ' ' + right
  }
  return joined
}

function splitComments(text: string): SourceLine[] {
  const lines = text.split('\n')
  const spans = new Map<number, [number, number][]>()
  let line = 0,
    start = 0
  // Scan before slicing. A range may start in a block comment or raw literal.
  for (const match of text.matchAll(tokens)) {
    const token = match[0]
    if (!token.startsWith('//') && !token.startsWith('/*')) continue
    while (start + lines[line].length < match.index) start += lines[line++].length + 1
    let column = match.index - start
    for (const [i, part] of token.split('\n').entries()) {
      if (i) {
        start += lines[line++].length + 1
        column = 0
      }
      const ranges = spans.get(line) ?? []
      ranges.push([column, column + part.length])
      spans.set(line, ranges)
    }
  }
  return lines.map((raw, n) => {
    const ranges = spans.get(n)
    if (!ranges) return { code: raw }
    let code = '',
      pos = 0
    const notes: string[] = []
    for (const [a, b] of ranges) {
      const before = raw.slice(pos, a)
      code = pos === 0 ? before : joinCode(code, before)
      notes.push(raw.slice(a, b))
      pos = b
    }
    code = joinCode(code, raw.slice(pos)).trimEnd()
    return code ? { code, comment: notes.join('  ') } : { code: '', comment: raw, standalone: true }
  })
}

// Cache per template for the scheduler, which can inspect many overlapping
// ranges. Editing the source invalidates the entry. No data goes to disk.
const cache = new WeakMap<object, { text: string; skip: boolean; lines: SourceLine[] }>()
export function sourceLines(item: CommentPolicy & { text: string }): SourceLine[] {
  const skip = skipComments(item)
  const old = cache.get(item)
  if (old?.text === item.text && old.skip === skip) return old.lines
  const text = item.text.replace(/\r\n?/g, '\n')
  const lines = skip ? splitComments(text) : text.split('\n').map((code) => ({ code }))
  cache.set(item, { text: item.text, skip, lines })
  return lines
}
export const skipComments = (item: CommentPolicy) =>
  item.practiceComments === false && supportsComments(languageOf(item))
