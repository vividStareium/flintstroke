import { tr, language, lines, applyLanguage, type Language } from '../i18n'
import { localizeEditor } from '../i18n/monaco'
import { preserveScroll } from '../i18n/redraw'
import { html } from '../format'
import { wordmark, windowTitle } from '../brand'
import { bindLanguageMenu, languageButton } from '../i18n/menu'
import { layers, layoutLabels } from '../i18n/labels'
import { extract } from '../templates'
import { groups, matchExamples, samples, stats, type ExampleKey } from './example'
import { scratch } from './scratch'
import './page.css'

const root = document.getElementById('tour')!
const embedded = document.body.classList.contains('desktop-tour') && window.parent !== window
const pages = () => ({
  editor: tr('tour.try'),
  library: tr('common.library'),
  auto: tr('common.auto'),
  stats: tr('common.stats'),
})
type Page = keyof ReturnType<typeof pages>
let page: Page = 'editor',
  guiding = true
let scratchpad: ReturnType<typeof scratch> | undefined
let sample = 0,
  key = '',
  job = 0,
  search = ''
const settings = { mode: 0, layout: 0, rule: 0, scope: 0, qty: 0, plan: 0, part: 0, highlight: 1, follow: 1 }
const modes = () => [tr('common.copy'), tr('common.recall')]
const rules = () => [tr('common.strict'), tr('common.relaxed')]
const scopes = () => [tr('common.full'), tr('common.part'), tr('common.mixed')]
const amounts = [2, 4, 6, 10]
const strategy = () => [tr('auto.weak'), tr('auto.reviewAll'), tr('auto.speed')]
const pct = (k: ExampleKey) => ((1 - k.miss / k.n) * 100).toFixed(1) + '%'
const current = () => stats.find((s) => s.name === (key || 'X'))!
const lineCount = (code: string) => code.split('\n').length
const seq = (n: number) => String(n + 1).padStart(2, '0')
function focus(cls: string, when = true) {
  return cls + (when && guiding ? ' target' : '')
}
const pointer = `<svg class="guide-arrow" viewBox="0 0 20 16" aria-hidden="true" focusable="false">
  <path d="M1 5H10V1L19 8L10 15V11H1Z" fill="#e8b85c" stroke="#1b1f27" stroke-width="2" stroke-linejoin="round" paint-order="stroke fill"/>
</svg>`
function button(act: string, label: string, cls = '', active?: boolean) {
  const next = cls.split(' ').includes('target')
  return `<button type="button" class="${cls}" ${act ? 'data-act="' + html(act) + '"' : 'disabled'}${active === undefined ? '' : ' aria-pressed="' + active + '"'}${next ? ' aria-current="step"' : ''}>${label}${next ? pointer : ''}</button>`
}
function panel(cls: string, title: string, content: string) {
  return `<section class="frame ${cls}"><h2>${title}</h2><div class="body" data-scroll="${cls.split(' ')[0]}">${content}</div></section>`
}
function options(name: keyof typeof settings, labels: string[], disabled = false) {
  return `<div class="choices">${labels.map((label, index) => button(disabled ? '' : 'set:' + name + ':' + index, label, 'opt', settings[name] === index)).join('')}</div>`
}
function field(title: string, inner: string) {
  return `<div class="field"><h3>${title}</h3>${inner}</div>`
}
function header() {
  const tabs =
    page === 'editor'
      ? `<span>${tr('tour.try')}</span>`
      : `<nav>${(['library', 'auto', 'stats'] as Page[]).map((p) => button('page:' + p, pages()[p], focus('tab', p === 'stats' && page === 'library'), p === page)).join('')}
      ${button('', tr('common.history'), 'tab')}${button('', tr('common.data'), 'tab')}</nav>`
  const badge = page === 'editor' ? '' : `<span class="demo">${tr('tour.demo')}</span>`
  const exit = button('exit', tr('tour.exit'), 'plain')
  const actions = !guiding
    ? button('repeat', tr('tour.repeat'), 'plain')
    : page === 'editor'
      ? button('page:library', tr('common.next'), 'go target') + exit
      : page === 'auto'
        ? button('exit', tr('tour.finish'), 'go target')
        : exit
  const chrome = embedded
    ? `<div class="window-tools">
    <button data-act="frame:min" aria-label="${tr('common.minimize')}">─</button>
    <button data-act="frame:max" aria-label="${tr('common.maximize')}">□</button>
    <button data-act="frame:close" aria-label="${tr('common.close')}">×</button>
  </div>`
    : ''
  return `<header>${wordmark()}${tabs}<div class="actions">${badge}${languageButton()}${actions}</div>${chrome}</header>`
}
// Tokenize only the read-only C++ examples. Never interpolate the scratch buffer.
function codeView(text: string, from: number, to: number, accent = '') {
  const rows = text.split('\n').map((line, index) => {
    const number = index + 1,
      selected = number >= from && number <= to
    const content = (line.match(/\w+|\s+|./g) ?? [])
      .map((token) => {
        const style = /^(int|long|void|if|else|for|while|return)$/.test(token)
          ? 'kw'
          : /^(query|power|add|lower)$/.test(token)
            ? 'fn'
            : /^\d+$/.test(token)
              ? 'num'
              : ''
        const safe = Array.from(token, (c) =>
          accent && selected && c.toUpperCase() === accent ? '<mark>' + html(c) + '</mark>' : html(c),
        ).join('')
        return style ? `<span class="${style}">${safe}</span>` : safe
      })
      .join('')
    return `<div class="code-row ${selected ? 'selected' : ''} ${accent && selected && line.toUpperCase().split(accent).length > 2 ? 'dense' : ''}"><i>${number}</i><code>${content}</code></div>`
  })
  return `<div class="listing" data-scroll="listing" tabindex="0" aria-label="${tr('tour.example')}"><div>${rows.join('')}</div></div>`
}
function entries() {
  const list = samples
    .map((s, i) => {
      if (![s.name, s.category, s.text].some((t) => t.toLowerCase().includes(search.toLowerCase()))) return ''
      return button(
        'sample:' + i,
        `<b>${s.name}</b><span>C++ · ${s.category} · ${lines(lineCount(s.text))}</span>`,
        'entry',
        i === sample,
      )
    })
    .filter(Boolean)
  return `<h3>${tr('tour.algorithm')} <span>${list.length}</span></h3>${list.join('') || `<p>${tr('tour.empty')}</p>`}`
}
function library() {
  const s = samples[sample],
    n = lineCount(s.text),
    from = settings.part ? 2 : 1,
    to = settings.part ? n - 1 : n
  const range = tr('tour.rangeValue', { from, to }),
    size = extract(s.text, from, to).length
  const left = `<input id="search" type="search" placeholder="${tr('common.searchHint')}" aria-label="${tr('common.search')}" value="${html(search)}">
    <div class="entries" data-scroll="examples">${entries()}</div>${button('', tr('tour.new'), 'add')}`
  const center = `<div class="meta"><span>${tr('tour.name')}</span><b>${s.name}</b><small>C++</small><span class="range-label">${tr('tour.range')}</span>
    <div class="choices">${button('set:part:1', tr('tour.slice', { end: n - 1 }), 'opt', !!settings.part)}${button('set:part:0', tr('tour.entire', { n }), 'opt', !settings.part)}</div></div>
    <div class="code-box">${codeView(s.text, from, to)}<div class="caption">${tr('tour.selected')}　${range} · ${lines(to - from + 1)} / ${tr('units.characters', { count: size })}</div></div>`
  const checks = (
    [
      ['highlight', tr('common.highlight')],
      ['follow', tr('common.follow')],
    ] as const
  )
    .map(
      ([id, label]) =>
        `<label><input type="checkbox" data-pref="${id}" ${settings[id] ? 'checked' : ''} ${settings.mode ? 'disabled' : ''}>${label}</label>`,
    )
    .join('')
  const right =
    field(tr('common.mode'), options('mode', modes())) +
    field(tr('common.layout'), options('layout', Object.values(layoutLabels()), !!settings.mode)) +
    field(tr('common.matching'), options('rule', rules())) +
    `<div class="checks">${checks}</div><hr><div class="summary"><b>${tr('tour.current')}　${s.name}</b><span>${range} · ${modes()[settings.mode]} · ${rules()[settings.rule]}</span></div>` +
    button('', tr('common.start'), 'start')
  return (
    panel('templates blue', tr('tour.templates'), left) +
    panel('source teal', tr('tour.code'), center) +
    panel('prefs gold', tr('tour.setup'), right)
  )
}

function overview() {
  const cell = (label: string, value: string, detail: string) =>
    `<div><span>${label}</span><div><strong>${value}</strong>${detail}</div></div>`
  return panel(
    'overview blue',
    tr('tour.overview'),
    cell(tr('tour.speed'), '68 <small>WPM</small>', `<span class="positive">${tr('tour.week')}</span>`) +
      cell(tr('tour.time'), `42 <small>${tr('auto.min')}</small>`, `<span>${tr('tour.sets')}</span>`) +
      cell(tr('tour.accuracy'), '<em>96.4%</em>', `<span>${tr('tour.goal')}</span>`),
  )
}
function breakdown() {
  const summary = groups.map((rows, i) => (i === 0 ? current() : rows[0]))
  const rows = summary
    .map(
      (k, i) =>
        `<tr class="${!i && key ? 'linked' : ''}"><th scope="row">${layers()[i]}</th><td><code>${html(k.name)}</code></td><td>${k.n}</td><td>${k.median} ms</td><td>${pct(k)}</td></tr>`,
    )
    .reverse()
    .join('')
  return panel(
    'breakdown teal',
    tr('tour.layers'),
    `<table><thead><tr><th>${tr('tour.layer')}</th><th>${tr('tour.exampleHeading')}</th><th>${tr('stats.samples')}</th><th>${tr('stats.medianTime')}</th><th>${tr('common.accuracy')}</th></tr></thead><tbody>${rows}</tbody></table>`,
  )
}
const keyboard = [
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '⌫'],
  ['Tab', ...'QWERTYUIOP', '[', ']', '\\'],
  ['Caps', ...'ASDFGHJKL', ';', "'", 'Enter'],
  ['Shift', ...'ZXCVBNM', ',', '.', '/', 'Shift'],
]
function heatmap() {
  const rows = keyboard
    .map(
      (row) =>
        `<div class="key-row">${row
          .map((k) => {
            const datum = stats.find((s) => s.name === k)
            const tone = !datum ? 'blank' : datum.median > 205 ? 'slow' : datum.median > 130 ? 'warm' : 'fast'
            return button(
              datum ? 'key:' + k : '',
              html(k),
              focus(
                'cap ' +
                  tone +
                  (['Tab', 'Caps', 'Enter', 'Shift'].includes(k) ? ' long' : '') +
                  (k === key ? ' chosen' : ''),
                !key && k === 'X',
              ),
              k === key,
            )
          })
          .join('')}</div>`,
    )
    .join('')
  const item = current(),
    center = 152,
    diff = item.median - center
  const bar = (label: string, duration: number, cls: string) =>
    `<div>${label} ${duration} ms<div class="track"><div class="${cls}" style="width:${duration / 2.5}%"></div></div></div>`
  const names = Array.from(new Set(matchExamples(item.name, 'full').map((q) => q.item.name))).join(
    tr('common.and'),
  )
  const detail = !key
    ? `<div class="pending"><b>${tr('tour.details')}</b><span>${tr('tour.click')}</span></div>`
    : `<div class="key-info">
      <div class="detail-head"><strong>${key}</strong><div><b>${key}　${tr('stats.samples')} ${item.n}　${tr('tour.median')} <em>${item.median} ms</em></b>
       <span>${tr(diff > 0 ? 'tour.slower' : 'tour.faster', { ms: Math.abs(diff) })} · ${tr('common.accuracy')} ${pct(item)} · ${names}</span></div></div>
      <div class="comparisons">${bar(tr('tour.average'), center, 'mean')}${bar(`${tr('tour.chosen')} ` + key, item.median, diff > 0 ? 'slower' : 'mean')}<span>P90　${item.p90} ms</span></div>
      ${button('page:auto', tr('stats.target'), focus('special'))}
    </div>`
  return panel(
    'heat gold',
    tr('tour.map'),
    `<div class="legend">${tr('tour.keyMedian')}<span>${tr('tour.fast')}　<i></i>　${tr('tour.slow')}</span></div><div class="keyboard">${rows}</div>${detail}`,
  )
}
function statsPage() {
  return overview() + breakdown() + heatmap()
}

function autoPage() {
  const k = current(),
    scope = (['full', 'part', 'mixed'] as const)[settings.scope]
  const jobs = matchExamples(k.name, scope, amounts[settings.qty], [1, 5, 2][settings.plan])
  if (job >= jobs.length) job = 0
  const numberOf = (text: string) => text.toUpperCase().split(k.name).length - 1
  const data = jobs.map((j) => {
    const text = extract(j.item.text, j.from, j.to)
    const full = j.from === 1 && j.to === lineCount(j.item.text)
    return {
      ...j,
      full,
      count: numberOf(text),
      size: j.to - j.from + 1,
      unit: full ? tr('common.full') : tr('common.part'),
    }
  })
  const chosen = data[job],
    total = data.reduce((a, j) => a + j.count, 0)
  const eta = Math.round(jobs.reduce((sum, j) => sum + j.eta, 0) / 1000)
  const keys = [...new Set([k.name, 'X', 'I'])]
    .map((name) => {
      const info = stats.find((s) => s.name === name)!
      return button('key:' + name, `${name} · ${info.median} ms`, 'weak', name === k.name)
    })
    .join('')
  const plan =
    field(
      tr('tour.strategy'),
      button(
        'set:plan:0',
        `<b>${tr('auto.weak')}</b><span class="pill">${tr('tour.target')} ${k.name}</span><span>${tr('tour.priority')}</span>`,
        'opt first',
        settings.plan === 0,
      ) +
        `<div class="choices">${strategy()
          .slice(1)
          .map((title, i) => button('set:plan:' + (i + 1), title, 'opt', settings.plan === i + 1))
          .join('')}</div>`,
    ) +
    field(
      tr('tour.amount'),
      options(
        'qty',
        amounts.map((n) => tr('units.items', { count: n })),
      ),
    ) +
    field(tr('tour.scope'), options('scope', scopes())) +
    field(tr('tour.keys'), `<div class="weak-keys">${keys}</div>`) +
    field(tr('common.mode'), options('mode', modes())) +
    `<div class="plan-info">${tr('tour.summary', { key: k.name, n: jobs.length })}<span>${tr('tour.timeEstimate')} ${eta >= 60 ? Math.floor(eta / 60) + ` ${tr('tour.roughMin')} ` : ''}${eta % 60} ${tr('auto.seconds')}</span></div>` +
    button('', tr('tour.start'), 'start')
  const queue = data
    .map((d, i) => {
      const clue =
        d.full && d.item.id === samples[0].id && k.name === 'X'
          ? tr('tour.decrease')
          : d.full && d.item.id === samples[1].id && k.name === 'X'
            ? tr('tour.increase')
            : tr('tour.clue', { from: d.from, to: d.to, count: d.count, key: k.name })
      return button(
        'job:' + i,
        `<div class="job-head"><span>${seq(i)}</span><b>${d.item.name}</b><small>C++ · ${d.unit} · ${lines(d.size)}</small><span class="pill">${tr('tour.keyCount', { key: k.name, n: d.count })}</span></div>
      <div class="reason"><b>${tr('tour.reason')}</b><span>${tr('tour.cluePrefix', { key: k.name, ms: k.median, why: clue, interpolation: { escapeValue: false } })}</span></div>`,
        'job',
        job === i,
      )
    })
    .join('')
  const preview = `<div class="code-box"><div class="file"><b>${seq(job)} · ${chosen.item.name}</b><span>${chosen.unit} · ${tr('tour.lineRange', { from: chosen.from, to: chosen.to })}</span><em>${tr('tour.red')} ${k.name}</em></div>
    ${codeView(chosen.item.text, chosen.from, chosen.to, k.name)}<div class="caption">${tr('tour.total', { n: jobs.length, key: k.name, hits: total })}</div></div>`
  return (
    panel('plan blue', tr('tour.plan'), plan) +
    panel('queue gold', tr('tour.queue', { key: k.name }), queue) +
    panel('preview teal', tr('tour.preview'), preview)
  )
}
// The comparisons share the row with the action. On very short windows there
// may be too little space below the button for the full arrow movement.
let arrowObserver: ResizeObserver | undefined
function fitSpecialArrow() {
  const button = root.querySelector<HTMLElement>('.special.target')
  const detail = button?.closest<HTMLElement>('.key-info')
  if (!button || !detail) return
  const fit = () => {
    const room = detail.getBoundingClientRect().bottom - button.getBoundingClientRect().bottom
    const mode = room < 30 ? 'inset' : room < 36 ? 'compact' : 'normal'
    if (button.dataset.cue !== mode) button.dataset.cue = mode
  }
  fit()
  arrowObserver = new ResizeObserver(fit)
  arrowObserver.observe(detail)
  arrowObserver.observe(detail.querySelector('.detail-head')!)
}
function show(keepFocus = '') {
  document.title = windowTitle() + ' · ' + tr('common.tutorial')
  arrowObserver?.disconnect()
  arrowObserver = undefined
  scratchpad?.dispose()
  scratchpad = undefined
  const view =
    page === 'editor'
      ? panel('scratch blue', tr('tour.scratch'), '<div id="editor"></div>')
      : page === 'library'
        ? library()
        : page === 'stats'
          ? statsPage()
          : autoPage()
  const emphasis = { start: '<b>', end: '</b>', interpolation: { escapeValue: false } }
  const hint = !guiding
    ? tr('tour.revisit')
    : page === 'editor'
      ? tr('tour.notSaved')
      : page === 'library'
        ? tr('tour.selectStats', emphasis)
        : page === 'auto'
          ? tr('tour.selectFinish', emphasis) + ' ' + (embedded ? tr('tour.back') : tr('tour.end'))
          : key
            ? tr('tour.selectAuto', emphasis)
            : tr('tour.selectX', emphasis)
  root.className = guiding ? 'guiding' : 'finished'
  root.innerHTML = header() + `<main class="${page}">${view}</main><footer role="status">${hint}</footer>`
  if (page === 'editor') scratchpad = scratch(document.getElementById('editor')!)
  if (page === 'stats' && guiding && key) fitSpecialArrow()
  if (keepFocus) {
    const control = Array.from(root.querySelectorAll<HTMLElement>('[data-act]')).find(
      (el) => el.dataset.act === keepFocus,
    )
    control?.focus({ preventScroll: true })
    control?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  if (page === 'auto') {
    root.querySelector('.job[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
    root.querySelector('.preview .selected')?.scrollIntoView({ block: 'nearest' })
  }
}
function leave() {
  if (embedded) {
    scratchpad?.dispose()
    arrowObserver?.disconnect()
    window.parent.postMessage('tour:done', '*')
    return
  }
  guiding = false
  page = 'library'
  search = ''
  show()
}
function switchLanguage(code: Language) {
  applyLanguage(code)
  localizeEditor(language)
  if (embedded) window.parent.postMessage({ type: 'tour:language', language }, '*')
  if (scratchpad) {
    document.title = windowTitle() + ' · ' + tr('common.tutorial')
    root.querySelector('header')!.outerHTML = header()
    root.querySelector('.scratch h2')!.textContent = tr('tour.scratch')
    root.querySelector('footer')!.textContent = tr('tour.notSaved')
    scratchpad.localize()
  } else preserveScroll(root, () => show())
}

bindLanguageMenu(root, switchLanguage)
root.addEventListener('click', (event) => {
  const act = (event.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act
  if (!act) return
  const [command, id, value] = act.split(':')
  if (embedded && command === 'frame') {
    window.parent.postMessage('tour:' + id, '*')
    return
  }
  if (command === 'exit') {
    leave()
    return
  }
  if (command === 'repeat') {
    guiding = true
    page = 'editor'
    sample = job = 0
    key = search = ''
    for (const k of Object.keys(settings) as (keyof typeof settings)[])
      settings[k] = ['highlight', 'follow'].includes(k) ? 1 : 0
  }
  if (command === 'page') {
    page = id as Page
    if (page === 'stats') key = ''
    job = 0
  }
  if (command === 'sample') {
    sample = +id
    settings.part = 0
  }
  if (command === 'key') {
    key = id
    job = 0
  }
  if (command === 'job') job = +id
  if (command === 'set') {
    settings[id as keyof typeof settings] = +value
    job = 0
  }
  show(command === 'page' || command === 'repeat' ? '' : act)
})
root.addEventListener('input', (event) => {
  const el = event.target as HTMLInputElement
  if (el.id === 'search') {
    search = el.value
    root.querySelector('.entries')!.innerHTML = entries()
  }
  if (el.dataset.pref) settings[el.dataset.pref as 'follow' | 'highlight'] = Number(el.checked)
})
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Escape' && guiding && !event.isComposing) {
      event.preventDefault()
      leave()
    }
  },
  true,
)
show()
