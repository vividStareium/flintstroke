import { tr } from './i18n'
import { layers, layoutLabels, feedbackLabels } from './i18n/labels'
import { evidence, rating, label, mean, total, type Evidence } from './analysis'
import { btn, el, field, segments, type Context, type PageCtrl } from './ui'
import { html, pct, time } from './format'
import { records, type RecordMeta } from './records'

export const statShell = () => `<div class="work analytics"><div class="toolbar" id="filterBar"></div>
  <div class="inside" data-scroll="stats"><div id="cards"></div><div class="insights">
  <section class="card tablebox"><div class="head"><h3>${tr('stats.layers')}</h3><div id="layers"></div></div>
  <div id="sorting"></div><div class="table-scroll" id="evidence"></div><small>${tr('stats.note')}</small></section>
  <section class="card heatbox"><div class="head"><h3>${tr('stats.map')}</h3><div id="heat"></div></div>
  <p>${tr('stats.mapHint')}</p><div id="board"></div><p>${tr('stats.hatched')}　<span class="green-text">${tr('stats.fast')}</span>　${tr('stats.normal')}　<span class="amber">${tr('stats.slow')}</span>　<span class="red">${tr('stats.hot')}</span></p><div id="proof"></div></section>
  </div></div></div>`
export const nameOf = (r: RecordMeta) =>
  html(r.name) +
  ' v' +
  r.version +
  ' · L' +
  r.from +
  '–' +
  r.to +
  (r.commentsOmitted ? ' · ' + tr('studio.codeOnly') : '')
export const modeOf = (r: RecordMeta) =>
  r.options.mode === 'recall' ? tr('common.blind') : layoutLabels()[r.options.layout]
export const sourcePct = (r: RecordMeta) =>
  [r.created.manual, r.created.auto, r.created.reuse, r.created.unknown]
    .map((x) => Math.round((x / Math.max(1, total(Object.values(r.created)))) * 100))
    .join('/') + '%'
const board = [
  'Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace',
  'Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash',
  'CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter',
  'ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight ArrowUp',
  'ControlLeft MetaLeft AltLeft Space AltRight ControlRight ArrowLeft ArrowDown ArrowRight',
]
const modes = () => ({ copy: tr('stats.copy'), recall: tr('stats.recall'), both: tr('stats.compare') })
const sortNames = () => ({
  loss: tr('stats.sortLoss'),
  median: tr('stats.median'),
  p90: 'P90',
  rate: tr('stats.error'),
  n: tr('stats.sampleSize'),
})
const heatTypes = () => ({
  extra: tr('stats.extra'),
  rate: tr('stats.error'),
  n: tr('stats.frequency'),
  loss: tr('stats.loss'),
})
const ms = (x?: number | null) => (x == null ? '—' : Math.round(x) + ' ms')
const dec = (n: number) => n.toFixed(1)
const smalls = (xs: (number | null)[]) =>
  xs.some((x) => x !== null) ? mean(xs.filter((x): x is number => x !== null)) : null
function option(value: string, label: string) {
  return `<option value="${html(value)}">${label}</option>`
}
function cards(rows: RecordMeta[], group: string) {
  const complete = rows.filter((r) => r.complete && r.elapsedMs > 0)
  const r = rating(complete)
  const groups = [...new Map(complete.map((x) => [x.group, x])).values()]
  const pb = records(rows, group)
  const sum = (fn: (x: RecordMeta) => number) => total(rows.map(fn))
  const duration = sum((x) => x.elapsedMs),
    rate = duration ? 60000 / duration : 0
  const manual = sum((x) => x.created.manual),
    output = sum((x) => x.output - x.created.reuse)
  const n = sum((x) => total(Object.values(x.created)))
  const source = (['manual', 'auto', 'reuse', 'unknown'] as const).map((key) =>
    n ? Math.round((sum((x) => x.created[key]) / n) * 100) : 0,
  )
  const trend = complete
    .slice(0, 12)
    .reverse()
    .map((x) => x.scores?.personal ?? 1000)
  const lo = Math.min(...trend),
    hi = Math.max(...trend)
  const spark = trend
    .map((s, i) =>
      [(i / Math.max(1, trend.length - 1)) * 100, 33 - (30 * (s - lo)) / Math.max(1, hi - lo)].join(','),
    )
    .join(' ')
  return `<div class="card"><h3>${tr('stats.standard')} <small>${tr('stats.base')}</small></h3>
    <div class="score amber">${r.standard ?? '—'}<small>${tr('stats.weight')} ${r.weight.toFixed(2)}×</small></div>
    <div class="meter"><div style="width:${Math.min((r.standard ?? 0) / 16, 100)}%"></div></div>
    <p>${tr('stats.scale')}</p></div>
    <div class="card"><h3>${tr('stats.growth')} <small>${tr('units.samples', { count: r.tentative })}</small></h3>
    <div class="score green-text">${r.personal ?? '—'}<svg viewBox="0 0 100 36"><polyline points="${spark}" stroke="currentColor" stroke-width="2" fill="none"/></svg></div>
    <code>${tr('stats.growthFormula')}</code>
    <p>${tr('stats.stability')} ${smalls(rows.map((x) => x.summary?.stability ?? null))?.toFixed(1) ?? '—'}</p></div>
    <div class="card"><h3>${tr('stats.records')}</h3>
    <select id="groups" aria-label="${tr('stats.conditions')}">${groups.map((x) => option(x.group, nameOf(x) + ' · ' + modeOf(x) + ' · ' + (x.options.loose ? tr('common.relaxedShort') : tr('common.strictShort')) + ' · ' + (x.options.mode === 'recall' ? tr('stats.manualSubmit') : feedbackLabels()[x.options.feedback]))).join('') || option('', tr('stats.none'))}</select>
    <div class="stats"><div>${tr('common.timePb')}<b class="amber">${pb.best ? time(pb.best.elapsedMs) : '—'}</b></div><div>${tr('common.manualPb')}<b>${pb.manual ? pb.manual.manualCpm + ' CPM' : '—'}</b></div></div>
    <small>${tr('stats.better')}</small></div>
    <div class="card"><h3>${tr('stats.efficiency')} <small>${tr('stats.active')} ${time(sum((x) => x.summary?.active ?? 0))}</small></h3>
    <div class="metrics"><div>${tr('stats.typedSpeed')}<b>${rate ? Math.round(manual * rate) + ' / ' + dec((manual * rate) / 5) : '—'}</b></div>
    <div>${tr('stats.kps')}<b>${rate ? ((sum((x) => x.physicalDowns) * rate) / 60).toFixed(2) : '—'}</b></div>
    <div>${tr('stats.nonCopy')}<b>${rate ? Math.round(rate * output) : '—'}</b></div>
    <div>${tr('stats.accuracy')}<b>${pct(smalls(rows.map((x) => x.acc)))} / ${pct(smalls(rows.map((x) => x.first)))}</b></div></div>
    <div class="parts">${source.map((x) => `<div style="width:${x}%"></div>`).join('')}</div>
    <small>${tr('stats.typed')} ${source[0]}% · ${tr('common.automatic')} ${source[1]}% · ${tr('stats.reuse')} ${source[2]}% · ${tr('stats.unknown')} ${source[3]}%</small></div>`
}
export function stats(ctx: Context): PageCtrl {
  const { runs } = ctx.data
  let mode = 'copy',
    layer = 2,
    heat: keyof ReturnType<typeof heatTypes> = 'extra',
    sort: keyof ReturnType<typeof sortNames> = 'loss'
  let group = '',
    selected = '',
    enough = false,
    which = 'copy'
  let rows: RecordMeta[] = [],
    details: Evidence[] = [],
    keys: Evidence[] = []
  let chosen: Evidence | undefined
  const renderFilter = () => {
    const all = [...new Map(runs.map((r) => [r.itemId, r.name])).entries()]
    el('filterBar').innerHTML = `<div id="chooseMode"></div>
    <select id="filterName" aria-label="${tr('stats.template')}">${option('', tr('stats.allTemplates') + all.length + ')') + all.map(([id, n]) => option(id, html(n))).join('')}</select>
    <select id="period" aria-label="${tr('stats.period')}"><option value="30">${tr('stats.month')}</option><option value="7">${tr('stats.week')}</option><option value="0">${tr('stats.allTime')}</option></select>
    <select id="rule" aria-label="${tr('stats.match')}"><option value="all">${tr('stats.allRules')}</option><option value="strict">${tr('common.strict')}</option><option value="loose">${tr('common.relaxed')}</option></select>
    <span class="blue tip">${tr('stats.tip')}</span>`
    el('filterBar').onchange = refresh
  }
  function refresh() {
    el('chooseMode').innerHTML = segments('statmode', modes(), mode)
    const period = Number(field('period').value),
      id = field('filterName').value,
      rule = field('rule').value
    const selectedRows = runs.filter(
      (r) =>
        (!id || r.itemId === id) &&
        (!period || r.started > Date.now() - period * 86400000) &&
        (rule === 'all' || r.options.loose === (rule === 'loose')),
    )
    const actual = mode === 'both' ? which : mode
    rows = selectedRows.filter((r) => r.options.mode === actual)
    if (!rows.some((r) => r.group === group && r.complete))
      group = rows.find((r) => r.complete && r.elapsedMs)?.group ?? ''
    if (mode === 'both') {
      el('cards').innerHTML = ['copy', 'recall']
        .map((v) => {
          const subset = selectedRows.filter((x) => x.options.mode === v),
            s = rating(subset)
          return `<div class="card wide"><h3>${v === 'copy' ? tr('common.guided') : tr('common.blind')} · ${tr('units.times', { count: subset.length })} ${btn('which:' + v, tr('stats.inspect'), v === which ? 'active' : '')}</h3><div class="stats"><div>${tr('stats.completed')}<b>${subset.filter((x) => x.complete).length}</b></div>
          <div>${tr('stats.standard')}<b>${s.standard ?? '—'}</b></div><div>${tr('stats.growth')}<b>${s.personal ?? '—'}</b></div><div>${tr('common.accuracy')}<b>${pct(smalls(subset.map((x) => x.acc)))}</b></div></div></div>`
        })
        .join('')
    } else {
      el('cards').innerHTML = cards(rows, group)
      field('groups').value = group
      field('groups').onchange = () => {
        group = field('groups').value
        refresh()
      }
    }
    keys = evidence(rows, 0)
    selected = ''
    renderTable()
    keyboard()
  }
  function renderTable() {
    el('layers').innerHTML = segments(
      'layer',
      Object.fromEntries(layers().map((name, i) => [i, name])),
      String(layer),
    )
    el('sorting').innerHTML =
      segments('sort', sortNames(), sort) +
      `<label class="check">${tr('stats.enoughOnly')}　<input id="enough" type="checkbox" ` +
      (enough ? 'checked' : '') +
      '></label>'
    field('enough').onchange = () => {
      enough = field('enough').checked
      renderTable()
    }
    details = evidence(rows, layer)
      .filter((a) => !enough || a.enough)
      .sort((a, b) => Number(b.enough) - Number(a.enough) || b[sort] - a[sort])
    el('evidence').innerHTML =
      `<table><thead><tr><th>${tr('stats.feature')}</th><th>${tr('stats.samples')}</th><th>${tr('stats.medianP90')}</th><th>${tr('stats.holdFlight')}</th><th>${tr('stats.error')}</th><th>${tr('stats.trend')}</th><th>${tr('stats.loss')}</th><th>${tr('stats.action')}</th></tr></thead><tbody>${details
        .slice(0, 250)
        .map(
          (b, i) => `<tr class="${b.enough ? '' : 'insufficient'}">
      <td title="${html(b.key)}">${btn('row:' + i, html(layer <= 1 ? label(b.key) : b.key), 'link')}</td><td>${b.n}</td>
      <td>${b.timing.length ? Math.round(b.median) + ' / ' + Math.round(b.p90) : '—'}</td>
      <td>${b.holds ? Math.round(b.hold / b.holds) : '—'} / ${b.flights ? Math.round(b.flight / b.flights) : '—'}</td>
      <td class="${b.rate ? 'red' : ''}">${pct(b.rate)}</td>
      <td class="${(b.trend ?? 0) > 0 ? 'red' : 'green-text'}">${b.enough && b.trend != null ? (b.trend > 0 ? '+' : '') + Math.round(b.trend) : '—'}</td>
      <td class="amber">${b.enough ? dec(b.loss / 1000) + 's' : tr('stats.notEnough')}</td>
      <td>${btn('practice:' + i, tr('stats.drill'))}</td></tr>`,
        )
        .join('')}</tbody></table>` +
      (!details.length
        ? `<p class="center">${tr('stats.empty')}<br>${tr('stats.emptyHint')}</p>`
        : `<p>${tr('stats.units')}</p>`)
  }
  function proof(b?: Evidence) {
    chosen = b
    const box = el('proof')
    if (!b) {
      box.innerHTML = `<p>${tr('stats.minimum')}</p>`
      return
    }
    const examples = rows
      .filter((x) => x.summary?.buckets.some((t) => t.key === b.key && t.layer === b.layer))
      .slice(0, 2)
    box.innerHTML = `<h3 class="amber">${html(b.layer <= 1 ? label(b.key) : b.key)} <small>${b.enough ? tr('stats.enough') : tr('stats.notEnough')}　n=${b.n}</small></h3>
      <div class="metrics"><div>${tr('stats.medianTime')}<b>${ms(b.timing.length ? b.median : null)}</b></div><div>P90<b>${ms(b.timing.length ? b.p90 : null)}</b></div>
      <div>${tr('stats.averageHold')}<b>${ms(b.holds ? b.hold / b.holds : null)}</b></div><div>${tr('stats.error')}<b>${pct(b.rate)}</b></div></div>
      <p>${examples.map(nameOf).join(tr('common.and'))}</p>
      <div class="row"><small>${b.enough ? `${tr('stats.estimatedLoss')} ` + dec(b.loss / 1000) + ' s' : tr('stats.unranked')}</small>${btn('practice:selected', tr('stats.target'), 'active')}</div>`
  }
  function keyboard() {
    el('heat').innerHTML = segments('heat', heatTypes(), heat)
    if (!selected) selected = keys[0]?.key ?? ''
    const max = Math.max(1, ...keys.filter((k) => k.enough).map((k) => k[heat]))
    el('board').innerHTML = board
      .map(
        (line) =>
          '<div>' +
          line
            .split(' ')
            .map((key) => {
              const sample = keys.find((x) => x.key === key)
              const val = sample ? sample[heat] / max : 0
              const cls = !sample?.enough
                ? 'sparse'
                : val > 0.65
                  ? 'hot'
                  : val > 0.24
                    ? 'warm'
                    : val < 0
                      ? 'cool'
                      : ''
              return btn(
                'key:' + key,
                html(label(key)),
                cls + (key === selected ? ' picked' : ''),
                `style="flex:${key === 'Space' ? 5 : label(key).length >= 4 ? 1.6 : 1}" title="${key} · n=${sample?.n ?? 0}"`,
              )
            })
            .join('') +
          '</div>',
      )
      .join('')
    proof(keys.find((x) => x.key === selected))
  }
  renderFilter()
  refresh()
  return {
    localize() {
      const filters = ['period', 'filterName', 'rule'].map((id) => [id, field(id).value])
      const key = selected,
        proofItem = chosen
      el('filterBar').closest('main')!.innerHTML = statShell()
      renderFilter()
      for (const [id, value] of filters) field(id).value = value
      refresh()
      selected = key
      keyboard()
      if (proofItem) proof(proofItem)
    },
    act(cmd) {
      const [op, v] = cmd.split(':')
      if (op === 'statmode') {
        mode = v
        refresh()
      }
      if (op === 'which') {
        which = v
        refresh()
      }
      if (op === 'layer') {
        layer = Number(v)
        renderTable()
      }
      if (op === 'sort') {
        sort = v as typeof sort
        renderTable()
      }
      if (op === 'heat') {
        heat = v as typeof heat
        keyboard()
      }
      if (op === 'key') {
        selected = v
        keyboard()
      }
      if (op === 'practice') {
        const b = v === 'selected' ? chosen : details[Number(v)]
        if (b) return ctx.go('auto', JSON.stringify({ key: b.key, layer: b.layer }))
      }
      if (op === 'row') {
        proof(details[Number(v)])
        el('proof').scrollIntoView({ block: 'nearest' })
      }
    },
  }
}
