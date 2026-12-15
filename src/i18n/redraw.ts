// Keep stateful controls (especially Monaco) connected during a language
// change. Everything else is rendered from the same controller state as usual.
// Only explicitly named controls move. User text is never scanned for labels.
export function redraw(host: Element, markup: string, keep: string[] = []) {
  const fragment = document.createElement('template')
  fragment.innerHTML = markup
  const previous = [...host.childNodes]
  const pairs = keep.map((id) => {
    const current = host.querySelector<HTMLElement>('#' + id)
    const slot = fragment.content.querySelector<HTMLElement>('#' + id)
    if (!current || !slot) throw Error('Missing persistent control ' + id)
    return { current, slot }
  })
  host.append(fragment.content)
  for (const { current, slot } of pairs) {
    for (const name of ['aria-label', 'placeholder', 'title']) {
      if (slot.hasAttribute(name)) current.setAttribute(name, slot.getAttribute(name)!)
    }
    slot.parentElement!.moveBefore(current, slot)
    slot.remove()
  }
  for (const child of previous) if (!pairs.some((pair) => pair.current === child)) child.remove()
}

export function preserveScroll(view: Element, render: () => void) {
  const position = [...view.querySelectorAll<HTMLElement>('[id], [data-scroll]')]
    .filter((el) => el.scrollLeft || el.scrollTop)
    .map((el) => ({
      selector: el.id ? '#' + CSS.escape(el.id) : '[data-scroll="' + CSS.escape(el.dataset.scroll!) + '"]',
      top: el.scrollTop,
      left: el.scrollLeft,
    }))
  render()
  for (const { selector, top, left } of position) view.querySelector(selector)?.scrollTo({ top, left })
}
