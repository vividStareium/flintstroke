import { isCodeLanguage, languageOf, optionsFor } from './code-language'
import { extract, practiceText, lineCount, revision, type Options, type Task } from './templates'

export const maxExerciseBytes = 2 * 1024 * 1024
type Fields = Record<string, unknown>
function valid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid exercise')
}
const fields = (value: unknown): value is Fields =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
function trainingOptions(input: unknown): Options {
  valid(fields(input))
  const { layout, mode, feedback, loose, follow, highlight, dim } = input
  valid(layout === 'ghost' || layout === 'rows' || layout === 'columns')
  valid(mode === 'copy' || mode === 'recall')
  valid(feedback === 'block' || feedback === 'live' || feedback === 'line' || feedback === 'end')
  valid(typeof loose === 'boolean' && typeof follow === 'boolean')
  valid(typeof highlight === 'boolean' && typeof dim === 'boolean')
  return { layout, mode, feedback, loose, follow, highlight, dim }
}

// Export only the selected lines. Original coordinates are informational.
// Names, local paths, category, tags, identifiers and input history stay local.
export function encodeExercise({ item, from, to, options }: Task) {
  const selection = practiceText(item, from, to)
  valid(selection.text)
  const source = selection.omitted
    ? selection.text
    : item.text
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .slice(from - 1, to)
        .join('\n')
  const json =
    JSON.stringify(
      {
        format: 'flintstroke',
        version: 1,
        language: languageOf(item),
        from: selection.omitted ? 1 : from,
        to: selection.omitted ? selection.originalLines.length : to,
        source,
        options: trainingOptions(optionsFor(options, item)),
      },
      null,
      2,
    ) + '\n'
  valid(new TextEncoder().encode(json).length <= maxExerciseBytes)
  return json
}
export function decodeExercise(raw: string, title: string) {
  valid(new TextEncoder().encode(raw).length <= maxExerciseBytes)
  const doc: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))
  valid(fields(doc) && doc.format === 'flintstroke' && doc.version === 1)
  const { language, from, to, source } = doc
  valid(isCodeLanguage(language) && typeof source === 'string' && !source.includes('\0') && extract(source))
  valid(typeof from === 'number' && Number.isSafeInteger(from) && from > 0)
  valid(typeof to === 'number' && Number.isSafeInteger(to) && to - from + 1 === lineCount(source))
  const item = revision({ name: title, text: source, language, category: '' })
  const options = trainingOptions(doc.options)
  valid(!options.loose || language === 'cpp')
  return { from, to, task: { item, from: 1, to: lineCount(source), options } satisfies Task }
}
