import { tr, dateTime } from './i18n'
import { redraw } from './i18n/redraw'
import { errorText } from './i18n/errors'
import { btn, el, field, notice, storage, readable, modal, type Context, type PageCtrl } from './ui'
import { html } from './format'
import { edition } from './brand'

const help = () => [
  [tr('data.recording'), tr('data.recordingHelp')],
  [tr('data.editing'), tr('data.editingHelp')],
  [tr('data.scoring'), tr('data.scoringHelp')],
  [tr('data.storage'), tr('data.storageHelp')],
]
const keys = () => [
  ['Ctrl + Enter', tr('data.start')],
  ['Esc', tr('data.escape')],
  ['Ctrl + R', tr('data.restart')],
  ['Enter', tr('data.enter')],
  ['Ctrl + S', tr('data.save')],
  ['Ctrl + K', tr('data.search')],
  ['Alt + 1 ~ 5', tr('data.tabs')],
  ['Space', tr('data.play')],
  ['Tab / Shift + Tab', tr('data.indent')],
]
export const dataShell = () => `<div class="work data" data-scroll="data"><section>
  <div class="card"><h3>${tr('data.local')} <span id="checked"></span></h3><div class="row"><code id="location"></code>${btn('folder', tr('data.folder'))}</div>
    <div id="sizes"></div></div>
  <div class="card"><h3>${tr('data.export')} <small>${tr('data.destination')}</small></h3>
    <label><input type="checkbox" id="templates" checked>${tr('data.templates')} <small id="source"></small></label>
    <label><input type="checkbox" id="results" checked>${tr('data.results')} <small id="stats"></small></label>
    <label><input type="checkbox" id="replays" checked>${tr('data.replays')} <small id="events"></small></label>
    <hr><div class="row">${btn('archive', tr('data.download'), 'primary')}${btn('sources', tr('data.sources'))}</div>
    <p id="saved"></p></div>
  <div class="card"><h3>${tr('data.restore')}${btn('pickBackup', tr('data.choose'))}</h3>
    <input type="file" accept=".zip,.bak" id="backup" hidden>
    <div id="preview">${tr('data.hint')}</div>
    <label class="choice"><input type="radio" name="how" value="merge" checked><span>${tr('data.merge')}<small>${tr('data.mergeHelp')}</small></span></label>
    <label class="choice"><input type="radio" name="how" value="replace" id="replace"><span>${tr('data.replace')}<small>${tr('data.replaceHelp')}</small></span></label>
    ${btn('restore', tr('data.preview'), 'primary', 'disabled')}</div>
  </section><section>
  <div class="card"><h3 class="about">${tr('data.guide')} <small>${edition}</small></h3>${help()
    .map(([h, p], i) => `<div class="help color${3 - i}"><b>${i + 1} · ${h}</b><p>${p}</p></div>`)
    .join('')}</div>
  <div class="card"><h3>${tr('data.shortcuts')}</h3>${keys()
    .map(([k, v]) => `<div class="hotkey"><kbd>${k}</kbd>${v}</div>`)
    .join('')}</div>
  </section></div>`
export function dataPage(ctx: Context): PageCtrl {
  let disposed = false
  let file: File | undefined
  let report:
    | {
        imported: number
        added: number
        bytes: number
        replays: number
        versions: number
        templates: number
        runs: number
        created: number
        over: boolean
        capacity: number
        overwrite: boolean
        partial: boolean
      }
    | undefined
  const trigger = () => document.querySelector<HTMLButtonElement>('[data-do="restore"]')!
  const exportButton = () => document.querySelector<HTMLButtonElement>('[data-do="archive"]')!
  const path = storage('path')
  const displayPath = () =>
    void path.then((s) => {
      if (disposed) return
      el('location').textContent = s.dir + '\\typetest.db'
      el('checked').innerHTML = `<small class="green-text">${tr('data.status')}</small>`
      el('sizes').innerHTML =
        `<div>${tr('data.versions')}<b>${s.versions}</b></div><div>${tr('data.runs')}<b>${ctx.data.runs.length}</b></div><div>${tr('data.events')}<b>${readable(s.events)} / ${ctx.data.capacity} MiB</b></div><div>${tr('data.size')}<b>${readable(s.dbSize)}</b></div>`
      for (const key of ['source', 'stats', 'events']) el(key).textContent = readable(s[key])
    })
  let fault: unknown
  let saved: (() => string) | undefined
  function renderPreview() {
    if (fault) {
      el('preview').textContent = tr('data.failed') + ' ' + errorText(fault, tr('data.invalid'))
      return
    }
    if (!file || !report) return
    el('preview').innerHTML =
      `<b>${html(file.name)}</b> ${tr('data.valid')}<p>${tr('data.previewTotals', { templates: report.templates, runs: report.runs, replays: report.replays })}</p>` +
      (report.over ? `<p class="red">${tr('data.over')}</p>` : '')
    trigger().disabled = report.over
  }
  async function inspect() {
    report = undefined
    fault = undefined
    trigger().disabled = true
    el('preview').textContent = tr('data.hint')
    if (!file) return
    const f = file,
      replace = field('replace').checked
    try {
      const result = await storage('inspect', await f.arrayBuffer(), replace)
      if (disposed || f !== file || replace !== field('replace').checked) return
      report = result
      renderPreview()
    } catch (e) {
      if (disposed || f !== file || replace !== field('replace').checked) return
      fault = e
      renderPreview()
    }
  }
  function bind() {
    displayPath()
    field('backup').onchange = () => {
      file = field('backup').files?.[0]
      void inspect()
      field('backup').value = ''
    }
    for (const element of document.querySelectorAll<HTMLInputElement>('[name=how]'))
      element.onchange = inspect
    function select() {
      const enable = field('results').checked
      field('replays').disabled = !enable
      exportButton().disabled = !enable && !field('templates').checked
    }
    field('results').onchange = select
    field('templates').onchange = select
    select()
  }
  bind()
  return {
    localize() {
      const replace = field('replace').checked
      redraw(el('backup').closest('main')!, dataShell(), ['templates', 'results', 'replays', 'backup'])
      if (replace) field('replace').checked = true
      bind()
      renderPreview()
      if (saved) el('saved').textContent = saved()
    },
    async act(cmd) {
      if (cmd === 'folder') {
        const err = await storage('folder')
        if (err) notice(tr('native.operationFailed'))
      }
      if (cmd === 'archive' || cmd === 'sources') {
        const args = {
          templates: field('templates').checked,
          results: field('results').checked,
          replays: field('replays').checked && field('results').checked,
        }
        const result = await storage(cmd, args)
        if (result && !disposed) {
          saved = () => `${tr('data.exported')} ` + readable(result.bytes) + '　' + result.file
          el('saved').textContent = saved()
        }
      }
      if (cmd === 'pickBackup') field('backup').click()
      if (cmd === 'restore' && report && file) {
        const s = report,
          danger = s.overwrite
        const ok = await modal(
          danger ? tr('data.confirmReplace') : tr('data.confirmMerge'),
          `<div class="manifest">
        <b>${html(file.name)} · Schema v1</b>
        <p>${tr('data.created')} ${dateTime(s.created)}</p>
        <p>${tr('data.addVersions')} ${s.imported}　${tr('data.skipped')} ${s.versions - s.imported}</p>
        <p>${tr('data.addRuns')} ${s.added}　${tr('data.skipped')} ${s.runs - s.added}</p>
        <p>${tr('data.addReplays')} ${s.replays} · ${readable(s.bytes)}</p></div>
        <p class="${danger ? 'red' : 'green-text'}">${danger ? tr('data.replaceWarning') : tr('data.mergeNotice')}${tr('data.before')}</p>`,
          tr('data.confirm'),
          danger,
        )
        if (!ok) return
        trigger().disabled = true
        try {
          const restored = await storage('restore', danger)
          await ctx.go('data')
          el('saved').textContent = `${tr('data.restored')} ` + restored.bak
          notice(tr('data.summary', { versions: restored.imported, runs: restored.added }))
        } finally {
          if (!disposed) trigger().disabled = false
        }
      }
    },
    dispose() {
      disposed = true
      void storage('clearPreview')
    },
  }
}
