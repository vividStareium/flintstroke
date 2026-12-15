import { language, tr, type Language } from './index'
import { isLanguage, languages, supported } from './resources'

const trigger = '.language-switch'
const globe = `<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.15">
  <circle cx="8" cy="8" r="6.5"/><ellipse cx="8" cy="8" rx="3" ry="6.5"/>
  <path d="M2 6h12M2 10h12"/></svg>`
const chevron = `<svg class="chevron" aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m1.5 3.25 3.5 3.5 3.5-3.5"/></svg>`

export function languageButton() {
  const { name, badge } = languages[language]
  const title = tr('common.targetLang', { language: name })
  return `<button type="button" class="language-switch" aria-label="${title}" title="${title}"
    aria-haspopup="menu" aria-expanded="false">${globe}<span>${badge}</span>${chevron}</button>`
}

// Shared by both renderer entries. Each owns its menu, focus and listeners.
// Keep the popup outside the draggable title bar and the editor's scroll area.
export function bindLanguageMenu(root: HTMLElement, select: (code: Language) => void) {
  let dismiss: ((restore?: boolean) => void) | undefined

  function open(button: HTMLButtonElement) {
    const previous = document.activeElement
    const menu = document.createElement('div')
    menu.id = 'language-menu'
    menu.setAttribute('role', 'menu')
    menu.setAttribute('aria-label', button.title)
    const items = supported.map((code) => {
      const { name, badge } = languages[code]
      const item = document.createElement('button')
      item.type = 'button'
      item.tabIndex = -1
      item.setAttribute('role', 'menuitemradio')
      item.setAttribute('aria-checked', String(code === language))
      item.lang = code
      item.dataset.language = code
      item.textContent = name
      const short = document.createElement('span')
      short.setAttribute('aria-hidden', 'true')
      short.textContent = badge
      item.append(short)
      menu.append(item)
      return item
    })
    const controller = new AbortController()
    const { signal } = controller
    const close = (restore = true) => {
      if (signal.aborted) return
      controller.abort()
      dismiss = undefined
      menu.remove()
      button.setAttribute('aria-expanded', 'false')
      button.removeAttribute('aria-controls')
      if (restore) {
        const target =
          previous instanceof HTMLElement && previous.isConnected && previous !== document.body
            ? previous
            : button
        target.focus({ preventScroll: true })
      }
    }
    dismiss = close
    const place = () => {
      const box = button.getBoundingClientRect()
      menu.style.top = box.bottom + 6 + 'px'
      menu.style.right = innerWidth - box.right + 'px'
    }
    function choose(code: Language) {
      close()
      if (code === language) return
      const focused = document.activeElement === button
      select(code)
      if (focused) root.querySelector<HTMLButtonElement>(trigger)?.focus({ preventScroll: true })
    }
    button.setAttribute('aria-expanded', 'true')
    button.setAttribute('aria-controls', menu.id)
    document.body.append(menu)
    place()
    items[supported.indexOf(language)].focus()
    window.addEventListener('resize', place, { signal })
    window.addEventListener('blur', () => close(false), { signal })
    document.addEventListener(
      'pointerdown',
      (event) => {
        const target = event.target as Node
        if (!menu.contains(target) && !button.contains(target)) close(false)
      },
      { capture: true, signal },
    )
    menu.addEventListener(
      'click',
      (event) => {
        const code = (event.target as Element).closest('button')?.dataset.language
        if (isLanguage(code)) choose(code)
      },
      { signal },
    )
    // Capture Escape before the tutorial's exit shortcut. Tab resumes the
    // title bar's normal tab order, including Shift+Tab.
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.isComposing) return
        event.stopImmediatePropagation()
        if (event.key === 'Tab') {
          close(false)
          button.focus({ preventScroll: true })
          return
        }
        const at = items.indexOf(document.activeElement as HTMLButtonElement)
        const last = items.length - 1
        const destinations: Record<string, number> = {
          Home: 0,
          End: last,
          ArrowDown: at === last ? 0 : at + 1,
          ArrowUp: at <= 0 ? last : at - 1,
        }
        if (Object.hasOwn(destinations, event.key)) {
          event.preventDefault()
          items[destinations[event.key]].focus()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          close()
        }
      },
      { capture: true, signal },
    )
  }

  root.addEventListener('mousedown', (event) => {
    if ((event.target as Element).closest(trigger)) event.preventDefault()
  })
  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>(trigger)
    if (!button) return
    if (dismiss) dismiss()
    else open(button)
  })
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const button = (event.target as Element).closest<HTMLButtonElement>(trigger)
    if (!button || dismiss) return
    event.preventDefault()
    open(button)
  })
}
