import { tr } from './i18n'
import { html } from './format'
import './studio.css'

export function panel(id: string, title: string, inside: string, badge = '', icon = '◫') {
  const dialog = document.createElement('dialog')
  dialog.className = 'studio'
  dialog.id = id
  dialog.setAttribute('aria-labelledby', id + '-title')
  dialog.innerHTML = `<div class="panel-title"><b aria-hidden="true">${icon}</b><h2 id="${id}-title">${html(title)}</h2>${badge ? `<small>${html(badge)}</small>` : ''}<button data-action="close" aria-label="${tr('common.close')}">×</button></div>${inside}`
  dialog.addEventListener('click', (event) => {
    const b = (event.target as Element).closest<HTMLButtonElement>('[data-action]')
    if (b?.dataset.action) dialog.close(b.dataset.action)
  })
  const closed = new Promise<string>((resolve) =>
    dialog.addEventListener(
      'close',
      () => {
        resolve(dialog.returnValue)
        dialog.remove()
      },
      { once: true },
    ),
  )
  document.body.append(dialog)
  dialog.showModal()
  return { dialog, closed }
}
export const cancel = () => `<button data-action="close">${tr('common.cancel')}</button>`
