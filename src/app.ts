import { languageOf, optionsFor, codeLabel } from './code-language'
import { setEditorPreferences } from './editor'
import { scoreButton, shareScore } from './share-score'
import { errorText } from './i18n/errors'
import { applyLanguage, language, lines, tr, type Language } from './i18n'
import { localizeEditor } from './i18n/monaco'
import { feedbackLabels, layoutLabels, kindName, reasonFor } from './i18n/labels'
import { preserveScroll } from './i18n/redraw'
import { windowTitle } from './brand'
import { bindLanguageMenu, languageButton } from './i18n/menu'
import './theme.css'
import './work.css'
import './reports.css'
import './auto.css'
import './data.css'
import { dataPage, dataShell } from './data'
import { auto, autoShell, titleOf } from './auto'
import { advance, expired, type Group } from './schedule'
import { stats, statShell } from './stats'
import { historyPage, historyShell } from './history'
import { train, type Result } from './training'
import { time, pct, html } from './format'
import {
  header,
  frame,
  el,
  root,
  btn,
  getData,
  notice,
  storage,
  readable,
  type ViewName,
  type PageCtrl,
  type Context,
} from './ui'
import { library, libraryView } from './library'
import { practiceText, type Task, lineCount, condition } from './templates'
import { recordOf, records, type AppState, type RecordMeta } from './records'
import { splitShell, diffView } from './split'
import { firstTour, openTour } from './tutorial/host'

let task: Task,
  target = '',
  commentsOmitted = false,
  session: ReturnType<typeof train> | undefined
let state: 'work' | 'playing' | 'paused' | 'result' = 'work'
let page: PageCtrl = {},
  data: AppState,
  pb: RecordMeta | undefined
let result: RecordMeta | undefined
let resultId = '',
  draft: Task | undefined,
  group: Group | undefined
let activeView: ViewName = 'library'
// Tab order also defines Alt+1 … Alt+5. Resolve the title at render time.
type WorkspaceView = {
  shell: () => string
  mount: (ctx: Context, arg?: string, draft?: Task) => PageCtrl
}
const views: Record<ViewName, WorkspaceView> = {
  library: { shell: libraryView, mount: library },
  auto: { shell: autoShell, mount: auto },
  stats: { shell: statShell, mount: stats },
  history: { shell: historyShell, mount: historyPage },
  data: { shell: dataShell, mount: dataPage },
}
const tabs = Object.keys(views) as ViewName[]
const error = (e: unknown) => notice(errorText(e))
function dispose() {
  session?.dispose()
  session = undefined
  page.dispose?.()
  page = {}
}
async function go(view: ViewName = 'library', arg?: string) {
  if (page.discard && !(await page.discard())) return
  data = await getData()
  setEditorPreferences(data.editor)
  dispose()
  state = 'work'
  group = undefined
  const ctx: Context = {
    data,
    go,
    launch: start,
    series: (g) => {
      group = g
      start(g.jobs[0])
    },
  }
  activeView = view
  const { shell, mount } = views[view]
  const { top, right, status } = workspaceChrome()
  frame(top, shell(), right, status)
  page = mount(ctx, arg, draft)
  draft = undefined
}

function workspaceChrome() {
  const bytes = data.runs.reduce((n, r) => n + r.bytes, 0)
  const top = tabs
    .map((v) => btn('go:' + v, tr(`common.${v}`), 'tab ' + (v === activeView ? 'on' : '')))
    .join('')
  const right =
    languageButton() +
    btn('tutorial', tr('common.help'), 'tutorial-entry', `aria-label="${tr('common.tutorial')}"`)
  const status = `<div><span id="codeStatus">${activeView === 'library' ? 'C++' : 'Flintstroke'}</span>　<i></i>　<span class="green-text">●</span> ${tr('common.offline')}　<i></i>　<span id="count">${tr('units.templates', { count: data.templates.length })}</span> · ${tr('units.runs', { count: data.runs.length })}</div>
    <div>${btn('go:history', tr('common.replay') + '　' + readable(bytes) + ' / ' + data.capacity + ' MiB', 'usage')}　<i></i>　${tr('common.privacy')}</div>`
  return { top, right, status }
}
function switchLanguage(code: Language) {
  if (state !== 'work' || code === language) return
  applyLanguage(code)
  localizeEditor(code)
  document.title = windowTitle()
  void window.desktop.setLanguage(code).catch(() => notice(tr('common.languageError')))
  el('notice')?.remove()
  const { top, right, status } = workspaceChrome()
  root.querySelector('header')!.outerHTML = header(top, right)
  root.querySelector('footer')!.innerHTML = status
  preserveScroll(root, () => page.localize?.())
}

bindLanguageMenu(root, switchLanguage)

const back = () => btn('back', group ? tr('practice.endBack') : tr('practice.changeBack'))
const recall = () => task.options.mode === 'recall'
const rule = () => (task.options.loose ? tr('common.relaxed') : tr('common.strict'))
const mode = () =>
  recall()
    ? tr('common.recall')
    : task.options.layout === 'ghost'
      ? tr('practice.ghost')
      : layoutLabels()[task.options.layout]
const pauseBtn = (paused = false) =>
  (paused
    ? ''
    : recall()
      ? btn('submit', tr('practice.submit'), 'active')
      : task.options.feedback === 'end'
        ? btn('submit', tr('practice.check'))
        : '') +
  btn('pause', paused ? tr('practice.resume') : `<span class="bars"></span>　${tr('common.pause')}`) +
  btn('retry', tr('practice.retry'))
const heading = (paused = false) =>
  back() +
  '<i></i><span class="badge ' +
  (paused ? 'amber' : '') +
  '">' +
  (paused ? tr('practice.paused') : mode()) +
  '</span><span class="hint">' +
  (recall()
    ? tr('practice.hidden')
    : html(task.item.name) +
      ' · v' +
      task.item.version +
      ' · L' +
      task.from +
      '–' +
      task.to +
      ' · ' +
      feedbackLabels()[task.options.feedback] +
      (commentsOmitted ? ' · ' + tr('studio.codeOnly') : '')) +
  '</span>' +
  (group
    ? `<span class="chip series">${tr('common.automatic')} ` +
      (group.index + 1) +
      (group.cfg.unit === 'count' ? '/' + group.jobs.length : '') +
      ' · ' +
      html(kindName(task.kind!)) +
      ' <span id="remaining"></span></span>'
    : '')

function start(job: Task) {
  const selection = practiceText(job.item, job.from, job.to)
  if (!selection.text) return
  target = selection.text
  commentsOmitted = selection.omitted
  dispose()
  task = { ...job, options: optionsFor(job.options, job.item) }
  result = undefined
  state = 'playing'
  pb = records(data.runs, condition(task)).best
  frame(
    heading(),
    recall() || task.options.layout === 'ghost'
      ? '<div id="input"></div>'
      : splitShell(task.options.layout, languageOf(task.item)),
    pauseBtn(),
  )
  if (pb && !recall()) el('bar').innerHTML = `<div id="pb" title="${tr('practice.pb')}"></div>`
  el('codeStatus').textContent = codeLabel(languageOf(task.item))
  el('strict').textContent = rule()
  if (recall()) el('acc-label').textContent = tr('practice.characters')
  session = train(
    el('input'),
    target,
    metrics,
    paused,
    finish,
    task.options,
    languageOf(task.item),
    selection.notes,
  )
}
const vals = (r: Result) => [String(r.cpm ?? '—'), r.kps?.toFixed(2) ?? '—', pct(r.acc)]
function metrics(r: Result) {
  const [c, k, a] = vals(r)
  const blind = recall() && state !== 'result'
  el('cpm').textContent = blind
    ? r.elapsedMs
      ? String(Math.round((60000 * r.events.reduce((n, e) => n + (e.manual ?? 0), 0)) / r.elapsedMs))
      : '—'
    : c
  el('kps').textContent = k
  el('acc').textContent = blind ? String(r.actual.length) : a
  el('bar').style.setProperty('--done', blind ? '0%' : r.progress + '%')
  el('progress').textContent = blind ? lines(lineCount(r.actual)) : r.progress + '%'
  el('time').textContent = time(r.elapsedMs)
  if (group && el('remaining') && group.cfg.unit === 'duration')
    el('remaining').textContent =
      ` ${tr('practice.remaining')} ` +
      time(Math.max(0, group.cfg.minutes * 60000 - group.spent - r.elapsedMs))
  el('status').textContent =
    state === 'paused'
      ? tr('practice.paused')
      : state === 'result'
        ? r.complete
          ? tr('practice.complete')
          : tr('practice.checked')
        : r.elapsedMs
          ? tr('practice.recording')
          : tr('practice.ready')
  el('status').className = state === 'paused' ? 'amber' : ''
  el('bar').className = state === 'result' && r.complete ? 'green' : ''
  if (el('pb') && pb)
    el('pb').style.left = (pb.timeline.findLast(([, ms]) => ms <= r.elapsedMs)?.[0] ?? 0) + '%'
}
function paused() {
  state = 'paused'
  const r = session!.read()
  metrics(r)
  el('left').innerHTML = heading(true)
  el('actions').innerHTML = pauseBtn(true)
  root.querySelector('main')!.insertAdjacentHTML(
    'beforeend',
    `<div id="shade"><div role="dialog" aria-label="${tr('practice.pauseTitle')}" class="panel">
    <div class="circle"><span class="bars"></span></div><h2>${tr('practice.pauseTitle')}</h2><p>${tr('practice.pauseHint')}</p>
    <div class="stats"><div>${tr('practice.elapsed')}<b>${time(r.elapsedMs)}</b></div>${recall() ? `<div>${tr('practice.typed')}<b>` + r.actual.length + '</b></div>' : `<div>${tr('practice.progress')}<b>` + r.progress + `%</b></div><div>${tr('practice.accuracy')}<b>` + pct(r.acc) + '</b></div>'}</div>
    ${group ? `<details><summary>${tr('practice.queue')}</summary>` + group.jobs.map((a, i) => '<p>' + (i + 1) + ' · ' + (recall() ? tr('practice.concealed') : titleOf(a)) + '</p>').join('') + '</details>' : ''}
    ${btn('resume', tr('practice.resumeKey'), 'primary')}<div class="row">${btn('retry', tr('practice.restart'))}${btn('back', group ? tr('practice.endSet') : tr('practice.change'))}</div>
    </div></div>`,
  )
  root.querySelector<HTMLButtonElement>('[data-do="resume"]')!.focus()
}
function resume() {
  result = undefined
  state = 'playing'
  el('shade').remove()
  el('left').innerHTML = heading()
  el('actions').innerHTML = pauseBtn()
  session!.resume()
}
function finish(r: Result) {
  dispose()
  state = 'result'
  const [c, k, a] = vals(r)
  const rec = recordOf(
    group ? { ...task, reason: reasonFor(group.jobs[group.index]) } : task,
    r,
    target,
    data.runs,
  )
  const saved =
    data.templates.some((t) => t.id === task.item.id) || data.runs.some((r) => r.itemId === task.item.id)
  result = rec
  resultId = saved ? rec.id : ''
  if (saved) {
    data.runs.unshift(rec)
    storage('saveRun', rec, { events: r.events, target })
      .then((n) => {
        rec.bytes = n
        if (data.record && !n) notice(tr('practice.full'))
      })
      .catch(error)
  }
  const best = records(data.runs, rec.group)
  const stats = saved
    ? `${tr('common.timePb')}　${best.best ? time(best.best.elapsedMs) : '—'}　　 ${tr('common.manualPb')}　${best.manual ? best.manual.manualCpm + ' CPM' : '—'}`
    : tr('practice.unsaved')
  if (group) group.spent += r.elapsedMs
  const more = group && advance(group, data)
  const next = more && group ? group.jobs[group.index + 1] : undefined
  const controls = group
    ? (next ? btn('next', tr('practice.next'), 'primary') : '') +
      btn('retry', tr('practice.repeat')) +
      btn('go:stats', tr('practice.endStats')) +
      btn('go:auto', tr('practice.backAuto'))
    : btn('retry', tr('practice.restart'), 'primary') +
      (saved ? btn('history', tr('practice.view')) : '') +
      btn('back', tr('practice.change'))
  const score = rec.scores
  const groupInfo = group
    ? `<p class="series">${tr('practice.setProgress', { n: group.index + 1, kind: kindName(task.kind!), time: time(group.spent) })}</p>
    ${expired(group) ? `<p class="amber">${tr('practice.timeUp')}</p>` : ''}
    ${next ? `<p class="next">${tr('practice.upNext')}　` + titleOf(next) + ' · ' + html(reasonFor(next)) + '</p>' : `<p>${tr('practice.allDone')}</p>`}`
    : ''
  frame(
    back() + `<i></i>${tr('practice.result')}`,
    r.complete
      ? `<div class="panel result">
    <span class="success">✓　${task.options.loose ? tr('practice.relaxedDone') : tr('practice.strictDone')}</span>
    <p>${tr('practice.duration')}</p><div class="big">${time(r.elapsedMs)}</div>
    <p>${recall() ? tr('practice.recallDone') : tr('practice.autoStop')} · ${lines(lineCount(target))} · ${rule()}</p>
    <div class="stats"><div>${tr('practice.output')}<b>${c}</b><small>${tr('practice.outputHint')}</small></div><div>${tr('common.physical')}<b>${k}</b><small>${tr('practice.repeatHint')}</small></div>
    <div>${tr('practice.accuracy')}<b>${a}</b><small>${tr('practice.accuracyHint')}</small></div></div>
    <div class="detail">${tr('practice.resultHint', { keys: r.physicalDowns, time: time(r.pausedMs) })}</div>
    <p>${stats}　${saved && score.standard ? `${tr('practice.standard')} ` + score.standard + ` ${tr('practice.growth')} ` + score.personal + (score.tentative ? tr('practice.provisional') : '') : ''}</p>${groupInfo}<div class="row">${controls}</div>
    </div>`
      : `<div class="compare"><h2>${mode()} ${tr('practice.diff')}</h2>
      <p class="red">${tr('practice.notExact')}　${saved ? tr('practice.saved') : tr('practice.trial')}</p>
      <div class="row"><b>${tr('practice.original')}</b><b>${tr('practice.input')}</b></div><div id="diff"></div>${groupInfo}<div class="row">${controls}</div></div>`,
  )
  el('actions').innerHTML = scoreButton(rec)
  if (!r.complete) page.dispose = diffView(target, r.actual, languageOf(task.item))
  el('codeStatus').textContent = codeLabel(languageOf(task.item))
  el('strict').textContent = rule()
  metrics(r)
}
function tutorial() {
  if (state !== 'work' || root.inert) return
  openTour(
    root,
    switchLanguage,
    () => void act('close', root.querySelector<HTMLButtonElement>('[data-do=close]')!).catch(error),
  )
}
async function act(command: string, b: HTMLButtonElement) {
  if (command === 'tutorial') {
    tutorial()
    return
  }
  if (['min', 'max', 'close'].includes(command)) {
    if (command === 'close' && page.discard && !(await page.discard())) return
    window.desktop.frame(command)
    return
  }
  if (command.startsWith('go:')) return go(command.slice(3) as ViewName)
  if (state === 'work') return page.act?.(command, b)
  if (command === 'scoreCard' && state === 'result' && result?.complete)
    return shareScore(result, task.sample)
  if (command === 'history') return go('history', resultId)
  if (command === 'next' && group) return start(group.jobs[++group.index])
  if (command === 'back') {
    if (group) return go('auto')
    const id = data.templates.find((t) => t.id === task.item.id)?.id
    draft =
      (!id && data.runs.some((r) => r.itemId === task.item.id)) ||
      (id && !data.templates.some((t) => t.id === id && t.version === task.item.version))
        ? undefined
        : task
    await go('library', id ?? 'new')
  } else if (command === 'retry') start(task)
  else if (command === 'resume' || (command === 'pause' && state === 'paused')) resume()
  else if (command === 'pause') session?.pause()
  else if (command === 'submit') session?.submit()
  else if (command === 'sync') session?.follow()
}
root.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button')
  if (b?.dataset.do) void act(b.dataset.do, b).catch(error)
})
root.addEventListener('mousedown', (e) => {
  if ((e.target as Element).closest('header button,#browse button')) e.preventDefault()
})
document.addEventListener(
  'keydown',
  (e) => {
    if (root.inert || e.repeat || e.isComposing || document.querySelector('dialog[open]')) return
    if (state === 'work') {
      const dest = tabs[Number(e.key) - 1]
      if (e.altKey && dest) {
        e.preventDefault()
        e.stopImmediatePropagation()
        void go(dest)
        return
      }
      page.key?.(e)
      return
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'r') {
      e.preventDefault()
      e.stopImmediatePropagation()
      start(task)
    } else if (
      state === 'playing' &&
      e.ctrlKey &&
      e.key === 'Enter' &&
      (recall() || task.options.feedback === 'end')
    ) {
      e.preventDefault()
      e.stopImmediatePropagation()
      session?.submit()
    } else if (
      state === 'paused' &&
      (e.key === 'Escape' ||
        (e.key === 'Enter' && (document.activeElement as HTMLElement)?.dataset.do === 'resume'))
    ) {
      e.preventDefault()
      resume()
    } else if (state === 'result' && e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault()
      if (group) {
        if (!group.jobs[group.index + 1]) void go('auto')
        else start(group.jobs[++group.index])
      } else start(task)
    }
  },
  true,
)
window.addEventListener('unhandledrejection', (e) => error(e.reason))
document.title = windowTitle()
void go()
  .then(() => {
    if (firstTour(data)) tutorial()
  })
  .catch(error)
