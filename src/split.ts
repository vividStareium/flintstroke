import { referenceNotes } from './reference-notes'
import type { Note } from './comments'
import { codeLabel, type CodeLanguage } from './code-language'
import { editorSize } from './editor'
import { tr } from './i18n'
import { m, mountEditor, mono, type Editor } from './editor'
import type { Options } from './templates'
import type { Match } from './match'
import { el, btn } from './ui'

export const splitShell = (layout: string, lang: CodeLanguage) => `<div id="split" class="${layout}">
  <section><div class="split-label">${tr('practice.readOnly')} · ${codeLabel(lang)} <span id="browse"></span></div><div id="target"></div></section>
  <div id="resize"></div>
  <section><div class="split-label">${tr('practice.edit')}</div><div id="input"></div></section></div>`

export function paired(
  target: string,
  options: Options,
  input: Editor,
  signal: AbortSignal,
  lang: CodeLanguage,
  notes: Note[],
) {
  const host = el('target'),
    split = el('split'),
    grip = el('resize')
  const view = mountEditor(host, lang, target),
    model = view.getModel()!
  view.setValue(target)
  const reference = referenceNotes(view, notes, false)
  const lines = target.split('\n')
  const vertical = options.layout === 'rows'
  let scrollFree = false,
    pos = 1
  const size = () => {
    const small = innerWidth < 1280
    const opts = {
      ...editorSize(small ? 15 : 19, small ? 30 : 38),
      padding: { top: 16, bottom: 24 },
      lineDecorationsWidth: 18,
      lineNumbersMinChars: 3,
    }
    view.updateOptions(opts)
    input.updateOptions(opts)
    reference.layout(lines.length, view.getOption(m.editor.EditorOption.lineHeight))
  }
  size()
  view.updateOptions({
    readOnly: true,
    domReadOnly: true,
    tabIndex: -1,
    renderLineHighlight: 'none',
    ariaLabel: tr('practice.readOnly'),
    matchBrackets: 'never',
  })
  const shade = view.createDecorationsCollection()
  const scroll = () => {
    if (!scrollFree && options.follow)
      view.revealLineInCenterIfOutsideViewport(pos, m.editor.ScrollType.Immediate)
  }
  const follow = () => {
    scrollFree = false
    el('browse').innerHTML = ''
    scroll()
  }
  function browsing() {
    if (scrollFree || !options.follow) return
    scrollFree = true
    el('browse').innerHTML = btn('sync', tr('practice.sync'), 'active')
  }
  host.addEventListener('wheel', browsing, { signal, capture: true, passive: true })
  host.addEventListener(
    'mousedown',
    (e) => {
      e.preventDefault()
      browsing()
    },
    { signal, capture: true },
  )
  host.addEventListener('copy', (e) => e.preventDefault(), { signal, capture: true })
  input.onDidChangeModelContent(follow)
  input.onDidScrollChange((e) => {
    if (e.scrollTopChanged && options.follow && !scrollFree) {
      view.setScrollTop(
        e.scrollTop +
          view.getTopForLineNumber(pos) -
          input.getTopForLineNumber(input.getPosition()!.lineNumber),
      )
    }
  })
  grip.onpointerdown = (e) => {
    e.preventDefault()
    grip.setPointerCapture(e.pointerId)
  }
  grip.onpointermove = (e) => {
    if (!grip.hasPointerCapture(e.pointerId)) return
    const box = split.getBoundingClientRect()
    const r = vertical ? (e.clientY - box.top) / box.height : (e.clientX - box.left) / box.width
    split.style.setProperty('--split', Math.round(Math.min(0.78, Math.max(0.22, r)) * 100) + '%')
  }
  function update(match: Match) {
    const actual = input.getModel()!,
      caret = actual.getOffsetAt(input.getPosition()!)
    const offset =
      caret +
      match.missing.filter((g) => g.at < caret).reduce((n, g) => n + g.target.end - g.target.start, 0) -
      match.wrong.filter((w) => w.start < caret).reduce((n, w) => n + Math.min(w.end, caret) - w.start, 0)
    pos = model.getPositionAt(Math.max(0, offset)).lineNumber
    const ranges: m.editor.IModelDeltaDecoration[] = []
    if (options.highlight)
      ranges.push({
        range: new m.Range(pos, 1, pos, 1),
        options: { isWholeLine: true, className: 'region', linesDecorationsClassName: 'range-mark' },
      })
    if (options.dim) {
      let at = 0,
        shift = 0,
        offset = 0
      for (const [i, line] of actual.getLinesContent().entries()) {
        while (shift < match.missing.length && match.missing[shift].at < at) {
          const gap = match.missing[shift++]
          offset += target.slice(gap.target.start, gap.target.end).split('\n').length - 1
        }
        const n = i + 1 + offset
        if (n !== pos && line && lines[n - 1] === line)
          ranges.push({
            range: new m.Range(n, 1, n, line.length + 1),
            options: { inlineClassName: 'dimmed' },
          })
        at += line.length + 1
      }
    }
    shade.set(ranges)
    scroll()
  }
  return {
    size,
    update,
    follow,
    dispose() {
      reference.dispose()
      view.dispose()
      model.dispose()
    },
  }
}
export function diffView(target: string, actual: string, lang: CodeLanguage) {
  const original = m.editor.createModel(target, lang),
    modified = m.editor.createModel(actual, lang)
  const diff = m.editor.createDiffEditor(el('diff'), {
    theme: 'typetest',
    automaticLayout: true,
    readOnly: true,
    originalEditable: false,
    renderSideBySide: true,
    useInlineViewWhenSpaceIsLimited: false,
    ignoreTrimWhitespace: false,
    fontFamily: mono,
    fontSize: 16,
    lineHeight: 30,
    fontLigatures: false,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    renderOverviewRuler: false,
    contextmenu: false,
    stickyScroll: { enabled: false },
  })
  diff.setModel({ original, modified })
  return () => {
    diff.dispose()
    original.dispose()
    modified.dispose()
  }
}
