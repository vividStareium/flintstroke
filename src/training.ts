import { tr } from './i18n'
import { m, mountEditor, sizes } from './editor'
import { normalizeStrict } from './match'
import type { CodeLanguage } from './code-language'
import { compare } from './cpp'
import { defaults, type Options } from './templates'
import { paired } from './split'
import { notice } from './ui'
import type { Note } from './comments'
import { createGhost } from './ghost'
import { SessionClock, type Op } from './session'
import { classify, judgment, type InputEventRecord } from './events'

export interface Result {
  elapsedMs: number
  physicalDowns: number
  cpm: number | null
  kps: number | null
  acc: number | null
  progress: number
  pausedMs: number
  events: InputEventRecord[]
  complete: boolean
  output: number
  actual: string
}

export function train(
  host: HTMLElement,
  target: string,
  show: (r: Result) => void,
  onPause: () => void,
  onFinish: (r: Result) => void,
  opts: Options = defaults,
  lang: CodeLanguage = 'cpp',
  notes: Note[] = [],
) {
  const editor = mountEditor(host, lang, target)
  const model = editor.getModel()!
  model.setEOL(m.editor.EndOfLineSequence.LF)
  const clock = new SessionClock()
  const events: InputEventRecord[] = []
  const controller = new AbortController(),
    signal = controller.signal
  const started = performance.now()
  const now = () => Math.round((performance.now() - started) * 10) / 10
  const recall = opts.mode === 'recall'
  const panes =
    !recall && opts.layout !== 'ghost' ? paired(target, opts, editor, signal, lang, notes) : undefined
  if (!opts.highlight) editor.updateOptions({ renderLineHighlight: 'none' })
  let history: string = '',
    match = compare(target, '', 0, opts.loose, undefined, lang),
    paused = false,
    finished = false
  const view = createGhost(editor, target, !recall && !panes, recall ? [] : notes, opts.loose, lang)
  let pendingPaint = false
  let pauseAt = 0,
    pausedMs = 0,
    lastKey = '',
    forced: Op['source'],
    keyTime = -10000
  let clipboard: string | undefined
  const tag = crypto.randomUUID()
  const held = new Set<string>()
  let attempts = 0,
    hits = 0,
    version = model.getAlternativeVersionId()
  function record(op: InputEventRecord) {
    if (op.correct !== undefined) {
      attempts++
      if (op.correct) hits++
    }
    clock.accept(op)
    events.push(op)
  }
  function read(): Result {
    const stats = clock.snapshot(now())
    const seconds = stats.elapsedMs / 1000
    const output = match.done
      ? target.length
      : Math.max(
          0,
          Math.min(target.length - 1, history.length - match.wrong.reduce((n, w) => n + w.end - w.start, 0)),
        )
    return {
      ...stats,
      cpm: seconds ? Math.round((60 * output) / seconds) : null,
      kps: seconds ? stats.physicalDowns / seconds : null,
      acc: attempts ? hits / attempts : null,
      progress: Math.floor((output * 100) / target.length),
      events,
      pausedMs,
      output,
      actual: history,
    }
  }
  function redraw() {
    if (signal.aborted || finished) return
    const current = editor.getPosition()!.lineNumber
    const visible = (at: number) =>
      !recall &&
      opts.feedback !== 'end' &&
      (opts.feedback !== 'line' || model.getPositionAt(at).lineNumber !== current)
    view.update(
      match,
      history,
      match.wrong.filter((w) => visible(w.start)),
      visible,
    )
    panes?.update(match)
    show(read())
  }
  function requestPaint() {
    if (pendingPaint) return
    pendingPaint = true
    queueMicrotask(() => {
      pendingPaint = false
      redraw()
    })
  }
  function pause() {
    if (paused || finished || signal.aborted) return
    paused = true
    held.clear()
    lastKey = ''
    forced = undefined
    pauseAt = now()
    record({ kind: 'pause', t: pauseAt })
    host.inert = true
    show(read())
    onPause()
  }
  function resume() {
    if (!paused || finished) return
    const t = now()
    pausedMs += t - pauseAt
    record({ kind: 'resume', t })
    paused = false
    host.inert = false
    editor.focus()
    show(read())
  }
  function active() {
    return !paused && !finished && editor.hasTextFocus()
  }
  function onKey(e: KeyboardEvent) {
    if (!active()) return
    if (e.key === 'Escape' && e.type === 'keydown') {
      e.preventDefault()
      e.stopPropagation()
      pause()
      return
    }
    const t = now()
    if (e.type === 'keyup') {
      if (!held.has(e.code)) return
      held.delete(e.code)
      record({ kind: 'up', t, code: e.code, key: e.key })
      return
    }
    // A fast Enter followed by punctuation can beat Monaco's background
    // tokenizer. Bring just the active line up to date before auto-pairing.
    if ('([{"\''.includes(e.key) || e.key === 'Enter') {
      const tokens = (model as typeof model & { tokenization?: { forceTokenization(line: number): void } })
        .tokenization
      tokens?.forceTokenization(editor.getPosition()!.lineNumber)
    }
    lastKey = e.key
    keyTime = t
    const ctrl = e.ctrlKey || e.metaKey
    const reuse =
      (e.shiftKey && e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) ||
      (ctrl && e.key.toLowerCase() === 'v') ||
      (e.shiftKey && e.key === 'Insert')
    forced = reuse ? 'reuse' : undefined
    held.add(e.code)
    const at = model.getOffsetAt(editor.getPosition()!)
    const over =
      history[at] && ')]}\'"'.includes(history[at]) && (e.key === history[at] || e.key === 'ArrowRight')
        ? history[at]
        : undefined
    const op: InputEventRecord = {
      kind: 'down',
      t,
      code: e.code,
      key: e.key,
      repeat: e.repeat,
      over,
      at,
      action: [...held]
        .filter((k) => /^(Shift|Control|Alt|Meta)/.test(k) && k !== e.code)
        .concat(e.code)
        .join('+'),
    }
    if (
      !recall &&
      opts.feedback === 'block' &&
      !ctrl &&
      !e.altKey &&
      !e.isComposing &&
      e.key.length === 1 &&
      !over &&
      editor.getSelections()?.length === 1 &&
      editor.getSelection()?.isEmpty() &&
      !/[\s(){}[\]'"]/.test(e.key)
    ) {
      if (
        match.missing.some((g) => g.at === at) &&
        !match.wrong.length &&
        judgment(target, history, { rangeOffset: at, rangeLength: 0, text: e.key }, match, e.key) === false
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        op.correct = false
        op.attempt = e.key
        op.at = at + 1
        lastKey = ''
        host.animate([{ boxShadow: 'inset 0 3px #e06c75' }, { boxShadow: 'none' }], { duration: 360 })
        notice(tr('practice.blocked'))
      }
    }
    record(op)
  }
  const capture = { capture: true, signal }
  host.addEventListener('keydown', onKey, capture)
  host.addEventListener('keyup', onKey, capture)
  // A private format travels with the real selection. Identical plain text
  // copied from the reference or another application is still external.
  const mime = 'application/x-typetest-session'
  function copy(e: ClipboardEvent) {
    if (!active() || !e.clipboardData) return
    e.preventDefault()
    e.stopImmediatePropagation()
    const selections = editor.getSelections() ?? []
    const lines = selections.every((s) => s.isEmpty())
    const selected = selections
      .map((s) => (lines ? model.getLineContent(s.startLineNumber) + '\n' : model.getValueInRange(s)))
      .join(lines ? '' : '\n')
    if (!selected) return
    clipboard = selected
    e.clipboardData.setData('text/plain', selected)
    e.clipboardData.setData(mime, tag + (lines ? 'L' : 'S'))
    if (e.type === 'cut') {
      editor.pushUndoStop()
      if (lines) editor.trigger('keyboard', 'editor.action.deleteLines', null)
      else
        editor.executeEdits(
          'cut',
          selections.map((range) => ({ range, text: '' })),
        )
      editor.pushUndoStop()
    }
  }
  host.addEventListener('copy', copy, capture)
  host.addEventListener('cut', copy, capture)
  host.addEventListener(
    'paste',
    (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!active() || !e.clipboardData || !clipboard) return
      const mark = e.clipboardData.getData(mime)
      if (
        ![tag + 'L', tag + 'S'].includes(mark) ||
        e.clipboardData.getData('text/plain').replaceAll('\r\n', '\n') !== clipboard
      )
        return
      forced = 'reuse'
      editor.trigger('keyboard', 'paste', {
        text: clipboard,
        pasteOnNewLine: mark === tag + 'L',
        multicursorText: null,
      })
      forced = undefined
    },
    capture,
  )
  host.addEventListener(
    'drop',
    (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    capture,
  )
  window.addEventListener('blur', pause, { signal })
  window.addEventListener(
    'resize',
    () => {
      if (panes) panes.size()
      else editor.updateOptions(sizes())
      requestPaint()
    },
    { signal },
  )
  editor.onDidBlurEditorText(() =>
    queueMicrotask(() => {
      if (!editor.hasTextFocus()) pause()
    }),
  )
  editor.onDidChangeCursorSelection((e) => {
    if (!active()) return
    record({
      t: now(),
      kind: 'move',
      selection: [e.selection, ...e.secondarySelections].map((s) => [
        model.getOffsetAt(s.getSelectionStart()),
        model.getOffsetAt(s.getPosition()),
      ]),
    })
    if (!recall) requestPaint()
  })
  editor.onDidChangeModelContent((e) => {
    if (!active() || signal.aborted) return
    const t = now(),
      changes = e.changes.map(({ rangeOffset, rangeLength, text }) => ({ rangeOffset, rangeLength, text }))
    const next = model.getValue(m.editor.EndOfLinePreference.LF)
    const entry = classify(
      changes,
      t - keyTime < 600 ? lastKey : '',
      e.isUndoing || e.isRedoing ? 'undo' : forced,
    )
    const correct =
      opts.loose && /^[ \t]$/.test(entry.attempt)
        ? undefined
        : judgment(target, history, changes.at(-1)!, match, entry.attempt)
    const at = changes[0].rangeOffset + changes[0].text.length
    history = next
    match = compare(target, history, at, opts.loose, match, lang)
    const beforeVersion = version
    version = model.getAlternativeVersionId()
    const edit: InputEventRecord = {
      t,
      kind: 'edit',
      changes,
      correct,
      at,
      ...entry,
      done: match.done && !recall,
      beforeVersion,
      version,
      undo: e.isUndoing ? 'undo' : e.isRedoing ? 'redo' : undefined,
    }
    record(edit)
    edit.progress = read().progress
    // Monaco publishes the content event before assigning the restored undo-stack ID.
    if (edit.undo)
      queueMicrotask(() => {
        if (!signal.aborted && version === edit.version)
          edit.version = version = model.getAlternativeVersionId()
      })
    forced = undefined
    lastKey = ''
    if (edit.done) {
      finished = true
      const result = read()
      queueMicrotask(() => {
        if (!signal.aborted) onFinish(result)
      })
    } else requestPaint()
  })
  editor.focus()
  redraw()
  const timer = setInterval(() => {
    if (!paused && !finished) show(read())
  }, 100)
  return {
    pause,
    resume,
    read,
    follow: () => panes?.follow(),
    submit() {
      if (paused || finished || !history.trim()) return
      finished = true
      onFinish({ ...read(), complete: match.done })
    },
    dispose() {
      controller.abort()
      clearInterval(timer)
      clipboard = undefined
      view.dispose()
      panes?.dispose()
      editor.dispose()
      model.dispose()
    },
  }
}
export const prepare = (s: string) => normalizeStrict(s).replace(/^\n+/, '')
