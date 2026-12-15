import { languageOf, codeLabel } from './code-language'
import { tr } from './i18n'
import { categoryName, layoutLabels, kindNames, presets, reasonFor } from './i18n/labels'
import { btn, el, field, notice, segments, storage, setOption, type Context, type PageCtrl } from './ui'
import { baseline, weights, redistribute, recommend, type Config, type Focus, type Picked } from './schedule'
import { html } from './format'
import { practiceText, lineCount } from './templates'
import { settings } from './library'
import { label } from './analysis'

export const autoShell =
  () => `<div class="work auto"><aside><div id="plan"></div><div class="start-auto"><div class="row">${btn('refresh', tr('auto.rebuild'))}${btn('begin', tr('auto.start'), 'primary')}</div>
  <p>${tr('auto.local')}</p></div></aside>
  <div id="queue"><div class="head"><h3>${tr('auto.queue')}　<small id="summary"></small></h3><span class="green-text chip">${tr('auto.yourCode')}</span>${btn('shuffle', tr('auto.shuffle'))}</div>
  <div id="jobs"></div></div><div id="custom" hidden></div></div>`
export const titleOf = (a: Picked) =>
  html(a.item.name) +
  ' v' +
  a.item.version +
  ' · ' +
  (a.from === 1 && a.to === lineCount(a.item.text) ? `${tr('common.whole')} ` : `${tr('common.section')} `) +
  'L' +
  a.from +
  '–' +
  a.to
const ids = (names: string[]) => Object.fromEntries(names.map((v, i) => [i, v]))
const eta = (n: number) =>
  n >= 60000
    ? (n / 60000).toFixed(1) + ` ${tr('auto.min')}`
    : Math.max(1, Math.round(n / 1000)) + ` ${tr('auto.seconds')}`
export function auto(ctx: Context, arg?: string): PageCtrl {
  const { data } = ctx,
    o = data.options
  let focus: Focus | undefined = arg ? JSON.parse(arg) : undefined
  const cfg: Config = { ...baseline, ...data.auto }
  let jobs: Picked[] = []
  const ratios = () =>
    cfg.mix
      .map(
        (x, i) =>
          `<label class="weight color${i}">${kindNames()[i]}<input type="range" aria-label="${kindNames()[i]}${tr('auto.weight')}" min="0" max="100" value="${x}" data-index="${i}"><code>${x}%</code></label>`,
      )
      .join('')
  function controls() {
    el('plan').innerHTML =
      `<h3>${tr('auto.plan')} <span class="chip green-text">${tr('auto.offline')}</span></h3>
    <hr>${tr('auto.goal')}
    <div id="goals">${presets()
      .map((v, i) => btn('goal:' + i, v, i === cfg.goal ? 'active' : ''))
      .join('')}</div>
    <div class="row">${tr('auto.mix')}　${btn('reset', tr('auto.reset'), 'link blue')}</div>
    <div id="bands">${cfg.mix.map((v, i) => `<div class="color${i}" style="width:${v}%"></div>`).join('')}</div>
    <div id="ratios">${ratios()}</div>
    <small>${tr('auto.mixHelp')}</small><hr>${tr('auto.length')}
    ${segments('unit', { duration: tr('auto.duration'), count: tr('auto.count'), forever: tr('auto.forever') }, cfg.unit)}
    <div class="row">${
      cfg.unit === 'forever'
        ? `<small>${tr('auto.foreverHint')}</small>`
        : (cfg.unit === 'duration' ? [10, 15, 25] : [3, 5, 10])
            .map((n) =>
              btn(
                'qty:' + n,
                cfg.unit === 'duration' ? n + ` ${tr('auto.min')}` : tr('units.items', { count: n }),
                (cfg.unit === 'duration' ? cfg.minutes : cfg.amount) === n ? 'active' : '',
              ),
            )
            .join('') +
          `<input id="qty" type="number" aria-label="${tr('auto.amount')}" min="1" max="180" value="${cfg.unit === 'duration' ? cfg.minutes : cfg.amount}">`
    }</div>
    <p>${tr('auto.timeHint')}</p>
    <hr>${tr('auto.scope')}
    ${segments('granular', { full: tr('common.full'), part: tr('common.part'), mixed: tr('common.mixed') }, cfg.scope)}
    <div class="row"><select id="pool" aria-label="${tr('auto.pool')}"><option value="">${tr('auto.all')}</option><option value="*">${tr('auto.onlyStars')}</option>
      ${[...new Set(data.templates.map((t) => t.category))].map((v) => `<option value="${html(v)}">${html(categoryName(v))}</option>`).join('')}</select>
      ${btn('custom', (o.mode === 'recall' ? tr('common.blind') : layoutLabels()[o.layout]) + ' · ' + (o.loose ? tr('common.relaxedShort') : tr('common.strictShort')) + `　${tr('auto.change')}`)}</div>
    <div id="learned"><label class="check">${tr('auto.keyReview')} <small id="kc"></small><input id="kr" type="checkbox" ${cfg.reviewKeys ? 'checked' : ''}></label>
    <label class="check">${tr('auto.review')} <small id="tc"></small><input id="tr" type="checkbox" ${cfg.reviewTemplates ? 'checked' : ''}></label>
    <hr><b class="amber">${tr('auto.habits')}</b><p id="habits"></p></div>`
    field('pool').value = cfg.pool
    field('pool').onchange = () => {
      cfg.pool = field('pool').value
      refresh()
    }
    if (el('qty'))
      field('qty').onchange = () => {
        const n = Math.max(1, Math.min(180, Math.floor(Number(field('qty').value))))
        if (cfg.unit === 'duration') cfg.minutes = n
        else cfg.amount = n
        controls()
        refresh()
      }
    for (const [id, key] of [
      ['kr', 'reviewKeys'],
      ['tr', 'reviewTemplates'],
    ] as const)
      field(id).onchange = () => {
        cfg[key] = field(id).checked
        refresh()
      }
    el('ratios').oninput = (e) => {
      const target = e.target as HTMLInputElement
      cfg.mix = redistribute(cfg.mix, Number(target.dataset.index), Number(target.value))
      cfg.goal = 6
      for (const [i, node] of [...el('ratios').querySelectorAll('input')].entries()) {
        node.value = String(cfg.mix[i])
        node.nextElementSibling!.textContent = cfg.mix[i] + '%'
        ;(el('bands').children[i] as HTMLElement).style.width = cfg.mix[i] + '%'
      }
    }
    el('ratios').onchange = () => {
      controls()
      refresh()
    }
  }
  function render() {
    el('summary').textContent = jobs.length
      ? tr('auto.estimate', {
          tasks: tr('units.tasks', { count: jobs.length }),
          time: eta(jobs.reduce((s, j) => s + j.eta, 0)),
        })
      : tr('units.tasks', { count: 0 })
    const focusBar = focus
      ? `<div class="row focusbar">${tr('auto.focus')} ${html(focus.layer <= 1 ? label(focus.key) : focus.key)}${btn('unfocus', tr('auto.clear'))}</div>`
      : ''
    el('jobs').innerHTML =
      focusBar +
      (jobs
        .map((job, i) => {
          const { text, originalLines } = practiceText(job.item, job.from, job.to)
          const preview = text.split('\n').slice(0, 3)
          return `<article class="card color${job.type}"><div class="row"><strong class="amber">#${i + 1}</strong>
        <span class="chip">${kindNames()[job.type]}</span><b class="grow">${codeLabel(languageOf(job.item))} · ${titleOf(job)}</b><small>${tr('auto.eta')} ${eta(job.eta)}</small>
        ${btn('one:' + i, tr('auto.one'), 'active')}${btn('swap:' + i, tr('auto.swap'))}${btn('remove:' + i, tr('auto.remove'))}</div>
        <p>${tr('auto.why')}　${html(reasonFor(job))}</p><pre>${preview.map((s, n) => '<em>' + originalLines[n] + '</em>' + html(s)).join('\n')}</pre></article>`
        })
        .join('') ||
        `<div class="center"><h2>${tr('auto.empty')}</h2><p>${tr('auto.emptyHint')}</p>
      <div>${btn('go:library', tr('auto.import'), 'primary')}　${btn('relax', tr('auto.relax'))}</div></div>`)
    ;(document.querySelector('[data-do="begin"]') as HTMLButtonElement).disabled = !jobs.length
  }
  let plan: ReturnType<typeof recommend>
  function describePlan() {
    el('kc').textContent = plan.overdue + ` ${tr('auto.keysDue')}`
    el('tc').textContent = plan.dueCount + ` ${tr('auto.itemsDue')}`
    el('habits').textContent =
      Object.entries(plan.ratios)
        .map(([c, [right, typed]]) =>
          tr('auto.skipRate', {
            key: c,
            rate: Math.round((100 * right) / (typed + right)),
            count: right + typed,
            interpolation: { escapeValue: false },
          }),
        )
        .join(' · ') || tr('auto.cold')
  }
  function refresh() {
    plan = recommend(data, cfg, focus)
    jobs = plan.jobs
    describePlan()
    void storage('config', 'auto', cfg)
    render()
  }
  function begin(single?: number) {
    if (!jobs.length) return
    const picked = single === undefined ? jobs : [jobs[single]]
    ctx.series({ cfg, focus, jobs: picked, index: 0, spent: 0, single: single !== undefined })
  }
  function custom() {
    el('custom').innerHTML = settings(o) + btn('finishCustom', tr('auto.done'), 'primary')
    el('custom').onchange = (e) => {
      const input = e.target as HTMLInputElement
      if (input.dataset.pref) Object.assign(o, { [input.dataset.pref]: input.checked })
      void storage('config', 'options', o)
      controls()
      refresh()
    }
  }
  controls()
  refresh()
  return {
    localize() {
      const expanded = !el('custom').hidden
      el('plan').closest('main')!.innerHTML = autoShell()
      controls()
      describePlan()
      render()
      if (expanded) {
        custom()
        el('custom').hidden = false
      }
    },
    act(cmd) {
      const [action, v] = cmd.split(':'),
        i = Number(v)
      if (action === 'begin') return begin()
      if (action === 'one') return begin(i)
      if (action === 'remove') {
        jobs.splice(i, 1)
        render()
        return
      }
      if (action === 'swap') {
        const alternatives = recommend(
          data,
          { ...cfg, unit: 'count', amount: 1 },
          focus,
          Math.random,
          Date.now(),
          jobs.map((j) => j.signature),
        )
        if (!alternatives.jobs.length) return notice(tr('auto.noSwap'))
        jobs[i] = alternatives.jobs[0]
        render()
        return
      }
      if (action === 'custom') {
        custom()
        el('custom').hidden = false
        return
      }
      if (action === 'finishCustom') {
        el('custom').hidden = true
        return
      }
      if (['mode', 'layout', 'feedback', 'loose'].includes(action)) {
        if (action === 'loose') o.loose = v === 'yes'
        else setOption(o, action, v)
        void storage('config', 'options', o)
        custom()
      }
      if (action === 'unfocus') focus = undefined
      if (action === 'relax') {
        cfg.pool = ''
        focus = undefined
      }
      if (action === 'reset') {
        cfg.mix = [...weights[0]]
        cfg.goal = 0
      }
      if (action === 'goal') {
        cfg.goal = i
        cfg.mix = [...(weights[i] ?? cfg.mix)]
      }
      if (action === 'unit') cfg.unit = v as Config['unit']
      if (action === 'qty') {
        if (cfg.unit === 'duration') cfg.minutes = i
        else cfg.amount = i
      }
      if (action === 'granular') cfg.scope = v as Config['scope']
      controls()
      refresh()
    },
    key(e) {
      if (e.key === 'Escape') el('custom').hidden = true
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault()
        begin()
      }
    },
  }
}
