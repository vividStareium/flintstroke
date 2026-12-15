import { m, type Editor } from './editor'
import type { Note } from './comments'

// Both reference layouts keep the same line numbers and offsets as the code.
// An editor zone only reserves height. It never adds a cursor stop or text.
export function referenceNotes(editor: Editor, notes: Note[], overlay: boolean) {
  const inline = new Map<number, string>()
  const blocks = new Map<number, string[]>()
  for (const note of notes) {
    if (!note.standalone) inline.set(note.line, note.text)
    else {
      const rows = blocks.get(note.line) ?? []
      rows.push(note.text)
      blocks.set(note.line, rows)
    }
  }
  const zones = new Map<number, string>()
  let previousCount = -1,
    previousHeight = 0
  function layout(count: number, height: number) {
    if (!blocks.size || (count === previousCount && height === previousHeight)) return
    previousCount = count
    previousHeight = height
    editor.changeViewZones((access) => {
      for (const [after, rows] of blocks) {
        const id = zones.get(after)
        if (id) {
          access.removeZone(id)
          zones.delete(after)
        }
        // In the ghost view rows beyond the model are in the scroll extent.
        if (overlay && after >= count) continue
        const domNode = document.createElement('div')
        if (!overlay) {
          domNode.className = 'reference-comment'
          domNode.textContent = rows.join('\n')
          editor.applyFontInfo(domNode)
          domNode.style.lineHeight = height + 'px'
          domNode.style.tabSize = String(editor.getModel()!.getOptions().tabSize)
        }
        zones.set(
          after,
          access.addZone({
            afterLineNumber: after,
            heightInLines: rows.length,
            domNode,
            suppressMouseDown: true,
          }),
        )
      }
    })
  }
  if (!overlay && inline.size) {
    const decorations: m.editor.IModelDeltaDecoration[] = []
    for (const [n, text] of inline) {
      const end = editor.getModel()!.getLineMaxColumn(n)
      decorations.push({
        range: new m.Range(n, end, n, end),
        options: {
          showIfCollapsed: true,
          after: {
            content: '  ' + text,
            inlineClassName: 'reference-comment',
            cursorStops: m.editor.InjectedTextCursorStops.None,
          },
        },
      })
    }
    editor.createDecorationsCollection(decorations)
  }
  function dispose() {
    if (zones.size)
      editor.changeViewZones((access) => {
        for (const id of zones.values()) access.removeZone(id)
      })
  }
  return { blocks, inline, layout, dispose }
}
