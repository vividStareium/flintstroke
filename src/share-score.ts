import { html } from './format'
import type { RecordMeta } from './records'
import { tr } from './i18n'
import { findExample } from './examples'
import { cardData, cardTitle } from './card-data'
import { paintScore, ready } from './score-canvas'
import { cancel, panel } from './dialog'
import { btn, storage } from './ui'

const cardIcon =
  '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><rect x="1" y="2.5" width="14" height="11" rx="2"/><path d="M3.5 10 6.5 7l2 2 4-3.5"/></svg>'
export const scoreButton = (r: RecordMeta) =>
  btn(
    'scoreCard',
    cardIcon + tr('studio.card'),
    'share-button',
    r.complete ? '' : `disabled title="${tr('studio.noCard')}"`,
  )

export async function shareScore(run: RecordMeta, sampleId?: string) {
  if (!run.complete) return
  await ready()
  const sample = findExample(sampleId)
  const title = cardTitle(run, sampleId)
  const { dialog, closed } = panel(
    'shareScore',
    tr('studio.card'),
    `<div class="score-preview">
  <section><div class="image-box"><canvas width="1200" height="630" aria-label="${tr('studio.card')}"></canvas><small>1200 × 630 · PNG</small></div>
  <div class="safe-box">${tr('studio.private')}</div></section>
  <section class="card-options">
  <h3>${tr('studio.display')}</h3>
  <label><input id="showTitle" type="checkbox" ${sample ? 'checked' : ''} ${title ? '' : 'disabled'}>${sample ? tr('studio.sampleName') : tr('studio.title')}<small>${html(title || tr('studio.unknown'))}</small></label>
  <label><input id="showNick" type="checkbox">${tr('studio.nickname')}<input id="nick" type="text" maxlength="24" placeholder="@handle" disabled></label>
  <label><input id="showDate" type="checkbox">${tr('studio.date')}</label>
  <label><input id="showLength" type="checkbox">${tr('studio.length')}</label>
  <small>${tr('studio.recordTip')}</small></section>
 </div>
 <div class="dialog-actions">${cancel()}<small role="status"></small><button id="copyScore">${tr('studio.copyImage')}</button><button id="scorePNG" class="primary">${tr('studio.saveImage')}</button></div>`,
    '1200 × 630 PNG',
    cardIcon,
  )
  const canvas = dialog.querySelector('canvas')!
  const status = dialog.querySelector<HTMLElement>('[role=status]')!
  const input = (id: string) => dialog.querySelector<HTMLInputElement>('#' + id)!
  const render = () => {
    status.textContent = ''
    const nick = input('nick')
    nick.disabled = !input('showNick').checked
    const data = cardData(
      run,
      {
        title: input('showTitle').checked,
        nickname: nick.disabled ? '' : nick.value,
        date: input('showDate').checked,
        length: input('showLength').checked,
      },
      sample?.id,
    )
    paintScore(canvas, data)
  }
  dialog.oninput = render
  render()
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('#copyScore,#scorePNG')]
  for (const b of buttons)
    b.onclick = async () => {
      buttons.forEach((item) => (item.disabled = true))
      try {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
        if (!blob) throw Error()
        const done = await storage(b.id, await blob.arrayBuffer())
        status.className = done ? 'ok' : ''
        status.textContent = !done
          ? tr('studio.cancelled')
          : b.id === 'scorePNG'
            ? tr('studio.saved')
            : tr('studio.copied')
      } catch {
        status.className = 'bad'
        status.textContent = tr('studio.failure')
      } finally {
        buttons.forEach((item) => (item.disabled = false))
      }
    }
  await closed
}
