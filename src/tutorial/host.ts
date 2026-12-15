import { tr, language, isLanguage, type Language } from '../i18n'
import type { AppState } from '../records'

const seen = 'typetest.tour.completed'
export function firstTour(data: AppState) {
  if (data.templates.length || data.runs.length) {
    localStorage.setItem(seen, '1')
    return false
  }
  return localStorage.getItem(seen) !== '1'
}

// Swap the full page while leaving the user's editor, draft and selection alive.
// The isolated HTML entry has no IPC bridge and receives no workbench data.
export function openTour(
  workspace: HTMLElement,
  onLanguage: (code: Language) => void,
  closeWindow: () => void,
) {
  const previous = document.activeElement as HTMLElement | null
  const container = document.createElement('iframe')
  container.id = 'tutorial'
  container.title = tr('common.tutorial')
  container.src = './tutorial.html?lang=' + encodeURIComponent(language)
  const controller = new AbortController()
  const { signal } = controller
  function leave() {
    if (signal.aborted) return
    controller.abort()
    container.remove()
    workspace.inert = false
    workspace.style.visibility = ''
    if (previous && previous !== document.body && previous.isConnected)
      previous.focus({ preventScroll: true })
    else workspace.querySelector<HTMLElement>('#source,[data-do=tutorial]')?.focus({ preventScroll: true })
    localStorage.setItem(seen, '1')
  }
  window.addEventListener(
    'message',
    (e) => {
      if (e.source !== container.contentWindow) return
      if (e.data?.type === 'tour:language' && isLanguage(e.data.language)) {
        onLanguage(e.data.language)
        container.title = tr('common.tutorial')
        return
      }
      switch (e.data) {
        case 'tour:min':
          window.desktop.frame('min')
          break
        case 'tour:max':
          window.desktop.frame('max')
          break
        case 'tour:done':
          leave()
          break
        case 'tour:close':
          leave()
          closeWindow()
          break
      }
    },
    { signal },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault()
        leave()
      }
    },
    { signal },
  )
  workspace.inert = true
  workspace.style.visibility = 'hidden'
  document.body.appendChild(container)
}
