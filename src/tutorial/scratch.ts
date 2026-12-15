import { tr } from '../i18n'
import { mountEditor, mono, m } from '../editor'

const guide = ['for (int i = 0; i < n; ++i) {', '    sum += a[i];', '}']

// Hint text lives outside Monaco. It never moves the caret or becomes copyable.
// This free-typing sample has no evaluator, event recorder, timer or persistence.
export function scratch(host: HTMLElement) {
  const editor = mountEditor(host)
  const ghost = document.createElement('div')
  ghost.className = 'practice-guide'
  ghost.setAttribute('aria-hidden', 'true')
  ghost.style.fontFamily = mono
  host.appendChild(ghost)
  const hints = guide.map((text) => {
    const span = document.createElement('span')
    const number = document.createElement('i')
    ghost.append(number, span)
    return { span, number, text }
  })
  const model = editor.getModel()!
  function render() {
    const first = editor.getScrolledVisiblePosition({ lineNumber: 1, column: 1 })
    if (!first) {
      ghost.hidden = true
      return
    }
    ghost.hidden = false
    const { fontSize, typicalHalfwidthCharacterWidth: cell } = editor.getOption(
      m.editor.EditorOption.fontInfo,
    )
    const { lineNumbersLeft, lineNumbersWidth } = editor.getLayoutInfo()
    ghost.style.fontSize = fontSize + 'px'
    ghost.style.lineHeight = first.height + 'px'
    for (const [index, { number, span, text }] of hints.entries()) {
      const exists = model.getLineCount() > index
      const typed = exists ? model.getLineContent(index + 1) : ''
      const top = first.top + index * first.height + 'px'
      number.style.top = span.style.top = top
      number.style.left = lineNumbersLeft + 'px'
      number.style.width = lineNumbersWidth + 'px'
      number.textContent = exists ? '' : String(index + 1)
      const suffix = text.startsWith(typed) ? text.slice(typed.length) : ''
      if (span.textContent !== suffix) span.textContent = suffix
      span.style.left = first.left + typed.length * cell + 'px'
    }
  }
  function fit() {
    const compact = innerWidth < 1100
    const lineHeight = compact ? 34 : 41
    const top = Math.max(22, Math.floor((host.clientHeight - lineHeight * 5) / 2))
    editor.updateOptions({
      fontSize: compact ? 16 : 18,
      lineHeight,
      padding: { top, bottom: 10 },
      lineNumbersMinChars: 4,
      lineDecorationsWidth: 40,
      ariaLabel: tr('tour.free'),
      fontWeight: '500',
    })
    editor.layout()
    render()
  }
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(host)
  editor.onDidChangeModelContent(render)
  editor.onDidScrollChange(render)
  editor.onDidLayoutChange(render)
  editor.focus()
  return {
    localize: fit,
    dispose() {
      observer.disconnect()
      editor.dispose()
      model.dispose()
      ghost.remove()
    },
  }
}
