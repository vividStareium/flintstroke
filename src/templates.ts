import { fenceLanguage, fileLanguage, languageOf, optionsFor, type CodeLanguage } from './code-language'
import { skipComments, sourceLines, type CommentPolicy, type Note } from './comments'
import { defaultCategory } from './schema-v1'
export class TemplateError extends Error {
  constructor(readonly code: 'missingCode' | 'outside') {
    super(code)
  }
}
import { normalizeStrict } from './match'

export type Template = CommentPolicy & {
  id: string
  name: string
  version: number
  text: string
  category: string
  tags: string[]
  star: boolean
  updated: number
}
export type Source = CommentPolicy & { name: string; category: string; text: string }
export type Options = {
  layout: 'ghost' | 'columns' | 'rows'
  mode: 'copy' | 'recall'
  feedback: 'block' | 'live' | 'line' | 'end'
  loose: boolean
  follow: boolean
  highlight: boolean
  dim: boolean
}
export const defaults: Options = {
  layout: 'ghost',
  mode: 'copy',
  feedback: 'live',
  loose: false,
  follow: true,
  highlight: true,
  dim: true,
}
export type Task = {
  returnTo?: {
    item?: Template
    text: string
    name: string
    tags: string
    category: string
    star: boolean
    lang: CodeLanguage
    practiceComments?: boolean
    from: number
    to: number
    choose: boolean
    dirty: boolean
  }
  sample?: import('./examples').ExampleId
  item: Template
  from: number
  to: number
  options: Options
  reason?: string
  kind?: string
}

export const sourceHeading = (text: string) => text.trim().split(/\r?\n/)[0].slice(0, 36)
export function revision(input: Source & { tags?: string[]; star?: boolean }, previous?: Template): Template {
  const { name, text, category } = input
  if (!text.trim()) throw new TemplateError('missingCode')
  const language = input.language ?? (previous ? languageOf(previous) : (fileLanguage(name) ?? 'cpp'))
  const same = previous?.text === text && languageOf(previous) === language
  return {
    language,
    practiceComments: input.practiceComments ?? previous?.practiceComments ?? true,
    name: name.trim() || sourceHeading(text),
    category: category.trim() || defaultCategory,
    tags: [...new Set(input.tags?.map((s) => s.trim()).filter(Boolean))],
    star: !!input.star,
    id: previous?.id ?? crypto.randomUUID(),
    version: (previous?.version ?? 0) + (same ? 0 : 1),
    text,
    updated: Date.now(),
  }
}
export function practiceText(item: CommentPolicy & { text: string }, from = 1, to?: number) {
  const lines = sourceLines(item)
  const end = to ?? lines.length
  if (!Number.isInteger(from) || !Number.isInteger(end) || from < 1 || end < from || end > lines.length)
    throw new TemplateError('outside')

  const originalLines: number[] = []
  const code: string[] = []
  const notes: Note[] = []
  for (let n = from; n <= end; n++) {
    const row = lines[n - 1]
    if (!row.standalone && (code.length || row.code.trim())) {
      originalLines.push(n)
      code.push(row.code)
    }
    if (row.comment !== undefined)
      notes.push({ line: code.length, standalone: !!row.standalone, text: row.comment })
  }
  while (code.length && !code.at(-1)!.trim()) {
    code.pop()
    originalLines.pop()
  }
  let common = code[0]?.match(/^[ \t]*/)![0] ?? ''
  for (const line of code) if (line.trim()) while (!line.startsWith(common)) common = common.slice(0, -1)
  const text = normalizeStrict(code.map((s) => s.slice(common.length)).join('\n'))
  for (const note of notes) {
    note.line = Math.min(note.line, code.length)
    if (note.standalone && note.text.startsWith(common)) note.text = note.text.slice(common.length)
  }
  return { text, notes, originalLines, omitted: notes.length > 0 }
}
export function extract(text: string, from = 1, to?: number) {
  return practiceText({ text }, from, to).text
}
export function parseImports(files: Source[]) {
  const result: Template[] = []
  for (const f of files) {
    // An unregistered source extension is fine. Keep binary data and exercise
    // envelopes out of the generic text path.
    if (!f.text.trim() || /[\x00-\x08\x0b\x0e-\x1f]/.test(f.text) || /\.flint$/i.test(f.name)) continue
    if (!/\.md$/i.test(f.name)) {
      result.push(revision({ ...f, language: f.language ?? fileLanguage(f.name) ?? 'plaintext' }))
    } else {
      let count = 0
      for (const m of f.text.matchAll(
        /^[ \t]*(`{3,}|~{3,})[ \t]*([a-z0-9+#-]*)[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*\r?$/gim,
      )) {
        const language = fenceLanguage(m[2]) ?? 'plaintext'
        if (m[3].trim())
          result.push(
            revision({
              ...f,
              language,
              name: f.name.replace(/\.md$/i, '') + ' · ' + ++count,
              text: m[3],
            }),
          )
      }
    }
  }
  return result
}
export function condition(t: Task) {
  const { mode, layout, feedback, loose } = optionsFor(t.options, t.item)
  const assist =
    mode === 'copy'
      ? [t.options.highlight, layout !== 'ghost' && t.options.follow, layout !== 'ghost' && t.options.dim]
          .map(Number)
          .join('')
      : ''
  return [
    t.item.id,
    t.item.version,
    t.from,
    t.to,
    mode,
    mode === 'copy' ? layout : 'blind',
    mode === 'copy' ? feedback : 'end',
    loose ? 'loose' : 'strict',
    assist,
    ...(skipComments(t.item) && practiceText(t.item, t.from, t.to).omitted ? ['code-only'] : []),
    ...(languageOf(t.item) === 'cpp' ? [] : [languageOf(t.item)]),
  ].join('/')
}
export const lineCount = (code: string) => code.replace(/\r\n?/g, '\n').split('\n').length
