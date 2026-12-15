import { m, type Editor } from './editor'
import { delimiterLinks, type Match, type Span } from './match'
import type { CodeLanguage } from './code-language'
import { project, visibleMoves, referenceColumn, type Move } from './projection'
import { referenceNotes } from './reference-notes'
import type { Note } from './comments'

type Marker = Move & { column: number; active?: number; selected: boolean[]; head?: number }
type Row = { node: HTMLDivElement; key: string }
type ScreenLine = { cut?: number; skipped: number; markers: Marker[]; holes: number[] }

// Monaco owns all editing, selection and undo. Only reference rows have
// extra visual slots, with matching empty space outside the editable model.
export function createGhost(
  editor: Editor,
  target: string,
  enabled: boolean,
  notes: Note[] = [],
  loose = false,
  language: CodeLanguage = 'cpp',
) {
  const model = editor.getModel()!
  const host = editor.getDomNode()!
  const marks = editor.createDecorationsCollection()
  const solid = editor.createDecorationsCollection()
  let highlightedVersion = -1
  // Keep a physical closer as bright as its projected counterpart. Use
  // structural matches so text inside literals and comments keeps its theme.
  function highlightClosers(real: string) {
    if (highlightedVersion === model.getVersionId()) return
    highlightedVersion = model.getVersionId()
    const brackets: m.editor.IModelDeltaDecoration[] = []
    for (const [at, opener] of delimiterLinks(real, language)) {
      if (opener >= at || !')]}'.includes(real[at])) continue
      brackets.push({
        range: m.Range.fromPositions(model.getPositionAt(at), model.getPositionAt(at + 1)),
        options: {
          inlineClassName: 'ghost-solid',
          stickiness: m.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      })
    }
    solid.set(brackets)
  }
  const layer = document.createElement('div')
  const lines = target.split('\n'),
    starts: number[] = []
  let index = 0
  for (const line of lines) {
    starts.push(index)
    index += line.length + 1
  }
  const reference = referenceNotes(editor, enabled ? notes : [], true)
  const slots: (number | string)[] = []
  const visualLine: number[] = [0]
  for (let n = 0; n <= lines.length; n++) {
    if (n) {
      slots.push(n)
      visualLine.push(slots.length)
    }
    for (const text of reference.blocks.get(n) ?? []) slots.push(text)
  }
  const rows = new Map<number, Row>()
  const layout = new Map<number, ScreenLine>()
  let disposed = false,
    updating = false
  let previousLines = model.getLineCount()
  let previousScroll = 0
  const remember = editor.onKeyDown(() => {
    previousScroll = editor.getScrollTop()
  })
  // Monaco limits bottom padding to 1000 px. For longer templates keep one
  // empty scroll extent below the last physical line. It contains no glyphs.
  const extent: m.editor.IViewZone = {
    afterLineNumber: 1,
    heightInPx: 0,
    domNode: document.createElement('div'),
    suppressMouseDown: true,
  }
  let extentId: string | undefined
  function fitDocument(lineHeight: number) {
    const count = model.getLineCount()
    const padding = editor.getOption(m.editor.EditorOption.padding)
    reference.layout(count, lineHeight)
    const remaining = count > lines.length ? 0 : slots.length - visualLine[count]
    const space = 14 + (4 + remaining) * lineHeight
    const bottom = Math.min(space, 1000),
      extra = space - bottom
    if (padding.bottom !== bottom) editor.updateOptions({ padding: { top: padding.top, bottom } })
    if ((!extra && !extentId) || (extent.afterLineNumber === count && extent.heightInPx === extra)) return
    extent.afterLineNumber = count
    extent.heightInPx = extra
    editor.changeViewZones((access) => {
      if (!extra && extentId) {
        access.removeZone(extentId)
        extentId = undefined
      } else if (extentId) access.layoutZone(extentId)
      else extentId = access.addZone(extent)
    })
  }
  if (enabled) {
    layer.className = 'ghost-reference'
    layer.setAttribute('aria-hidden', 'true')
    host.appendChild(layer)
  }
  function state(number: number) {
    let value = layout.get(number)
    if (!value) {
      value = { skipped: 0, markers: [], holes: [] }
      layout.set(number, value)
    }
    return value
  }
  function lineAt(offset: number) {
    let lo = 0,
      hi = starts.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (starts[mid] <= offset) lo = mid
      else hi = mid
    }
    return lo + 1
  }
  function used(n: number, cut?: number) {
    if (n > model.getLineCount()) return 0
    const length = cut ?? model.getLineLength(n)
    if (!loose || !length || n > lines.length) return length
    return referenceColumn(lines[n - 1], model.getLineContent(n).slice(0, length))
  }
  function drawLine(n: number, row: Row) {
    const info = layout.get(n)
    const real = n <= model.getLineCount() ? model.getLineContent(n) : ''
    const line = lines[n - 1]
    const cut = info?.cut ?? real.length
    const skip = info?.skipped ?? 0
    const from = Math.min(line.length, used(n, cut) + skip)
    const key = JSON.stringify([real.slice(0, cut), from, info])
    if (row.key === key) return
    row.key = key
    const content = document.createDocumentFragment()
    // Transparent spacers are sized using the editor font, including tabs,
    // CJK and variable-width fallback glyphs. They are never editable text.
    const prefix = real.slice(0, cut)
    if (prefix) {
      const spacer = document.createElement('span')
      spacer.className = 'ghost-space'
      spacer.dataset.prefix = prefix
      content.appendChild(spacer)
    }
    let pos = from
    function gray(to: number) {
      if (to <= pos) return
      const span = document.createElement('span')
      span.className = 'ghost-inline'
      const text = line.slice(pos, to)
      const pending = /^[ \t]*[)\]}]+;?[ \t]*$/.test(line) || /^[ \t]*;[ \t]*$/.test(text)
      if (pending) span.classList.add('ghost-pending')
      span.textContent = text
      content.appendChild(span)
      pos = to
    }
    for (const marker of info?.markers ?? []) {
      if (marker.column < pos) continue
      gray(marker.column)
      for (let j = 0; j < marker.text.length; j++) {
        const span = document.createElement('span')
        const head = marker.head
        span.className =
          (j === 0 ? 'ghost-pair' : 'ghost-tail') +
          (marker.active === j ? ' ghost-current' : '') +
          (marker.selected[j] ? ' ghost-selected' : '') +
          (head === j
            ? ' ghost-head-start'
            : head === j + 1 && j + 1 === marker.text.length
              ? ' ghost-head-end'
              : '')
        span.textContent = marker.text[j]
        span.dataset.offset = String(marker.at + j)
        content.appendChild(span)
      }
      pos += marker.text.length
    }
    gray(line.length)
    const note = reference.inline.get(n)
    if (note) {
      const label = document.createElement('span')
      label.className = 'reference-comment'
      label.textContent = '  ' + note
      content.appendChild(label)
    }
    for (const col of info?.holes ?? []) {
      const gap = document.createElement('span')
      gap.className = 'missing-cell'
      gap.dataset.prefix = real.slice(0, col)
      content.appendChild(gap)
    }
    row.node.replaceChildren(content)
  }
  function draw() {
    if (!enabled || disposed || updating) return
    const box = editor.getLayoutInfo()
    const lineHeight = editor.getOption(m.editor.EditorOption.lineHeight)
    const top = editor.getOption(m.editor.EditorOption.padding).top - editor.getScrollTop()
    const first = Math.max(1, Math.floor(-top / lineHeight))
    const last = Math.min(slots.length, Math.ceil((box.height - top) / lineHeight) + 1)
    const left = editor.getScrollLeft()
    layer.style.left = box.contentLeft + 'px'
    layer.style.right = box.verticalScrollbarWidth + 'px'
    for (const [n, row] of rows)
      if (n < first || n > last) {
        row.node.remove()
        rows.delete(n)
      }
    for (let n = first; n <= last; n++) {
      const slot = slots[n - 1]
      let row = rows.get(n)
      if (!row) {
        const node = document.createElement('div')
        node.className = 'ghost-row'
        if (typeof slot === 'number') node.dataset.line = String(slot)
        else {
          node.classList.add('reference-comment')
          node.textContent = slot
        }
        row = { node, key: '' }
        rows.set(n, row)
        layer.appendChild(node)
      }
      const y = top + (n - 1) * lineHeight
      row.node.style.transform = 'translate(' + -left + 'px,' + y + 'px)'
      if (typeof slot === 'number') drawLine(slot, row)
    }
  }

  // Hit-test the real offset, including the after-edge of a closer. Selection
  // and clipboard commands still run against the original Monaco model.
  function pick(e: MouseEvent) {
    if (e.button !== 0) return
    const node = (e.target as Element).closest<HTMLElement>('[data-offset]')
    if (!node) return
    e.preventDefault()
    e.stopPropagation()
    const box = node.getBoundingClientRect(),
      at = Number(node.dataset.offset)
    const point = model.getPositionAt(at + Number(e.clientX >= box.x + box.width / 2))
    const start = e.shiftKey ? editor.getSelection()!.getSelectionStart() : point
    editor.focus()
    editor.setSelection(m.Selection.fromPositions(start, point))
    editor.revealPositionInCenterIfOutsideViewport(point, m.editor.ScrollType.Immediate)
  }
  layer.addEventListener('mousedown', pick)
  const scroll = editor.onDidScrollChange(draw)
  const resize = editor.onDidLayoutChange(draw)
  function update(match: Match, real: string, errors: Span[], showGap: (at: number) => boolean) {
    if (disposed) return
    updating = true
    const dec: m.editor.IModelDeltaDecoration[] = []
    function mark(start: number, end: number, cls: string) {
      dec.push({
        range: m.Range.fromPositions(model.getPositionAt(start), model.getPositionAt(end)),
        options: {
          inlineClassName: cls,
          stickiness: m.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      })
    }
    for (const err of errors) mark(err.start, err.end, 'wrong')
    if (enabled) {
      layout.clear()
      highlightClosers(real)
      const projection = project(target, real, match, loose)
      for (const at of projection.holes) {
        const p = model.getPositionAt(at),
          line = state(p.lineNumber)
        line.skipped++
        if (showGap(at)) line.holes.push(p.column - 1)
      }
      // Never hide a physical suffix unless drawLine can actually paint it.
      const moves = visibleMoves(
        projection.moves.map((move) => {
          const p = model.getPositionAt(move.at),
            line = lineAt(move.target)
          return {
            ...move,
            sourceLine: p.lineNumber,
            start: p.column - 1,
            line,
            column: move.target - starts[line - 1],
          }
        }),
        used,
        (line) => layout.get(line)?.skipped ?? 0,
      )
      const cursor = model.getOffsetAt(editor.getPosition()!)
      const selections = editor.getSelections() ?? []
      const selected = selections
        .filter((s) => !s.isEmpty())
        .map((s) => ({
          start: model.getOffsetAt(s.getStartPosition()),
          end: model.getOffsetAt(s.getEndPosition()),
        }))
      const hidden: Span[] = []
      const active =
        moves.find((move) => cursor === move.at || cursor === move.open + 1) ??
        moves.find((move) => cursor === move.at + 1 || cursor === move.open)
      for (const move of moves) {
        const { line: n, column, sourceLine, start } = move
        const source = state(sourceLine)
        source.cut ??= start
        const end = move.at + move.text.length
        const cells = move.text
          .split('')
          .map((_, i) => selected.some((s) => s.start <= move.at + i && move.at + i < s.end))
        const head =
          selections.length === 1 &&
          sourceLine === n &&
          cells.some(Boolean) &&
          cursor >= move.at &&
          cursor <= end
            ? cursor - move.at
            : undefined
        const current =
          move === active
            ? 0
            : active && move.at <= active.open && active.open < end
              ? active.open - move.at
              : undefined
        state(n).markers.push({ ...move, column, active: current, selected: cells, head })
        if (cells.some(Boolean)) hidden.push({ start: move.at, end })
        mark(move.at, end, 'ghost-source')
        if (move === active) mark(move.open, move.open + 1, 'ghost-current')
      }
      // Monaco paints its selection behind the original, now transparent,
      // suffix. Render only the real parts that did not move there, leaving
      // all reference cells unselected. The actual selection is unchanged.
      host.classList.toggle('ghost-selection', hidden.length > 0)
      if (hidden.length)
        for (const range of selected) {
          let at = range.start
          for (const part of hidden) {
            if (part.end <= at) continue
            if (part.start >= range.end) break
            if (part.start > at) mark(at, part.start, 'ghost-real-selected')
            at = part.end
          }
          if (at < range.end) mark(at, range.end, 'ghost-real-selected')
        }
      const font = editor.getOption(m.editor.EditorOption.fontInfo)
      fitDocument(font.lineHeight)
      // Enter can temporarily move the previous end-of-file extent between
      // two physical lines. Resolve the real caret before the next frame.
      if (previousLines !== model.getLineCount()) {
        previousLines = model.getLineCount()
        const y = editor.getTopForLineNumber(editor.getPosition()!.lineNumber)
        const height = editor.getLayoutInfo().height
        const top = editor.getScrollTop()
        if (y < top || y + font.lineHeight > top + height) {
          const fits = y >= previousScroll && y + font.lineHeight <= previousScroll + height
          editor.setScrollTop(
            fits ? previousScroll : Math.max(0, y - height / 2),
            m.editor.ScrollType.Immediate,
          )
        }
      }
      // Reserve four visible rows below the real caret during input. Manual
      // scrolling calls draw() only and is never pulled back by this policy.
      const y = editor.getTopForLineNumber(editor.getPosition()!.lineNumber)
      const box = editor.getLayoutInfo()
      const minimum =
        y + Math.min(box.height, 5 * font.lineHeight + box.horizontalScrollbarHeight) - box.height
      if (minimum > editor.getScrollTop()) editor.setScrollTop(minimum, m.editor.ScrollType.Immediate)
      editor.applyFontInfo(layer)
      layer.style.lineHeight = font.lineHeight + 'px'
      layer.style.tabSize = String(model.getOptions().tabSize)
    }
    marks.set(dec)
    updating = false
    draw()
  }
  return {
    update,
    dispose() {
      disposed = true
      host.classList.remove('ghost-selection')
      scroll.dispose()
      resize.dispose()
      remember.dispose()
      layer.removeEventListener('mousedown', pick)
      layer.remove()
      reference.dispose()
      if (extentId) editor.changeViewZones((access) => access.removeZone(extentId!))
      solid.clear()
      marks.clear()
      rows.clear()
    },
  }
}
