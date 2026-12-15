import { codeLabel, languageOf } from './code-language'
import { sourceHeading } from './templates'
import { scoreButton, shareScore } from './share-score'
import { errorText } from './i18n/errors'
import { tr, dateTime } from './i18n'
import { redraw } from './i18n/redraw'
import { el, field, btn, segments, readable, storage, modal, notice, type Context, type PageCtrl } from './ui'
import { timeline, reconstruct, type Replay } from './replay'
import { nameOf, modeOf, sourcePct } from './stats'
import { label } from './analysis'
import { feedbackLabels, kindName } from './i18n/labels'
import { records, type RecordMeta } from './records'
import { html, time, pct } from './format'
import { mountEditor, m } from './editor'

export const historyShell = () =>
  `<div class="work history"><div class="toolbar" id="capacity"></div><aside><div id="hf"></div><input id="hs" type="search" aria-label="${tr('history.filter')}" placeholder="${tr('history.search')}"><div id="runs"></div></aside><section id="play"></section></div>`
const tags = (x: RecordMeta) =>
  `<span class="chip">${modeOf(x)}</span><span class="chip">${x.auto ? tr('common.automatic') + ' · ' + html(kindName(x.auto)) : tr('common.manual')}</span>${x.complete ? '' : `<span class="chip red">${tr('history.incomplete')}</span>`}`
const edits = (x: RecordMeta) => {
  const count = x.summary?.edits ?? 0,
    all = x.summary?.mutations
  if (!all) return tr('units.edits', { count })
  const rate = (100 * count) / all
  return tr('history.editRate', { rate: rate > 0 && rate < 1 ? '<1' : Math.round(rate), count })
}
const info = (x: RecordMeta) => `<div class="metrics strip">
 <div>${tr('history.total')} ${time(x.elapsedMs + x.pausedMs)}<b class="amber">${time(x.elapsedMs)}</b>${tr('stats.active')} ${time(x.summary?.active ?? 0)} ${tr('history.gaps')} ${x.summary?.long ?? 0}</div>
 <div>${tr('history.output')}<b>${x.cpm ?? '—'} / ${x.noCopyCpm}</b>${tr('history.cpm')}</div>
 <div>${tr('history.speed')}<b class="blue">${x.manualCpm} CPM</b>${(x.manualCpm / 5).toFixed(1)} WPM</div>
 <div>${tr('common.physical')}<b>${x.kps?.toFixed(2) ?? '—'}</b>${tr('history.keyStats', { keys: x.physicalDowns, repeats: x.summary?.repeat ?? 0 })}</div>
 <div>${tr('stats.accuracy')}<b class="green-text">${pct(x.acc)} / ${pct(x.first)}</b>${tr('history.correction')} ${time(x.summary?.fix ?? 0)} ${tr('history.match')} ${x.progress}%</div>
 <div title="${tr('history.editHint')}">${tr('history.sources')}<b>${sourcePct(x)}</b>${edits(x)} ${tr('history.overlap')} ${x.summary?.overlaps ?? 0}</div>
 </div>`
function chart(data: ReturnType<typeof timeline>, duration: number) {
  const speed = Array<number>(50).fill(0),
    marks: string[] = []
  for (const p of data) {
    const pos = Math.min(100, (100 * p.t) / duration)
    if (p.e.kind === 'down' && !p.e.repeat) speed[Math.min(49, Math.floor(pos / 2))]++
    const kind =
      p.e.correct === false
        ? 'mistake'
        : p.long
          ? 'long'
          : p.e.source === 'reuse' && p.e.kind === 'edit'
            ? 'reuse'
            : p.e.kind === 'pause'
              ? 'break'
              : ''
    if (kind) marks.push(`<i class="${kind}" style="left:${pos}%"></i>`)
  }
  const mx = Math.max(1, ...speed)
  const points = speed.map((s, i) => [(i * 1000) / 49, 78 - (s * 64) / mx].join(',')).join(' ')
  return `<svg viewBox="0 0 1000 80" preserveAspectRatio="none"><polygon points="0,80 ${points} 1000,80" fill="#61afef19"/><polyline points="${points}" stroke="#61afef" stroke-width="2" fill="none"/></svg>${marks.join('')}<div id="needle"></div>`
}
const source = () => ({
  manual: tr('stats.typed'),
  reuse: tr('history.reused'),
  auto: tr('history.generated'),
  undo: tr('history.undo'),
  unknown: tr('stats.unknown'),
})
const action = () => ({
  edit: tr('history.edit'),
  move: tr('history.cursor'),
  up: tr('history.up'),
  down: tr('history.down'),
  pause: tr('common.pause'),
  resume: tr('history.resume'),
})
function player(replay: Replay, r: RecordMeta): PageCtrl {
  const { events } = replay
  const points = timeline(events),
    duration = Math.max(1, r.elapsedMs, points.at(-1)?.t ?? 0)
  const errors = points.flatMap((p, i) => (p.e.correct === false ? [i] : []))
  const longs = points.flatMap((p, i) => (p.long ? [i] : []))
  const reused = points.flatMap((p, i) => (p.e.kind === 'edit' && p.e.source === 'reuse' ? [i] : []))
  const jump = (id: string, text: string, items: number[], cls: string) =>
    btn(id, text + ' (' + items.length + ')', cls, items.length ? '' : 'disabled')
  const playerMarkup =
    () => `<div class="toolbar" id="event"></div><div id="film"></div><div class="transport">
    ${btn('prev', tr('history.prev'))}${btn('toggle', tr('history.play'), 'primary')}${btn('step', tr('history.next'))}<div id="speed"></div>
    <div id="jumps">${jump('errors', tr('history.errors'), errors, 'red')}${jump('longs', tr('history.long'), longs, 'amber')}${jump('reuse', tr('history.reusedJump'), reused, 'blue')}<small class="shortcuts">${tr('history.shortcuts')}</small></div>
    <code id="stamp"></code></div>
    <div id="timeline" aria-label="${tr('history.timeline')}">${chart(points, duration)}</div>
    <small>${tr('history.keyRate')}　　<span class="red">${tr('history.errorDot')}</span>　　<span class="amber">${tr('history.pauseDot')}</span>　　${tr('history.legend')}</small>`
  el('viewport').innerHTML = playerMarkup()
  const editor = mountEditor(el('film'), languageOf(r), replay.target),
    model = editor.getModel()!
  editor.updateOptions({
    readOnly: true,
    domReadOnly: true,
    ariaLabel: tr('history.readOnly'),
    fontSize: 17,
    lineHeight: 33,
    lineDecorationsWidth: 16,
    padding: { top: 14, bottom: 14 },
    cursorBlinking: 'solid',
    renderLineHighlight: 'all',
  })
  const marker = editor.createDecorationsCollection()
  let i = -1,
    ms = 0,
    rate = 1,
    timer = 0,
    last = 0
  function speed() {
    el('speed').innerHTML = segments(
      'speed',
      { '0.5': '0.5×', '1.0': '1×', '2.0': '2×', '4.0': '4×' },
      rate.toFixed(1),
    )
  }
  function render(n: number, at = points[n]?.t ?? 0) {
    ms = at
    el('needle').style.left = (ms * 100) / duration + '%'
    el('stamp').textContent = time(ms) + ' / ' + time(duration)
    if (n === i && el('event').textContent) return
    i = n
    const { text, selection } = reconstruct(events, n)
    if (text !== model.getValue()) model.setValue(text)
    editor.setSelections(
      selection.map(([a, b]) => m.Selection.fromPositions(model.getPositionAt(a), model.getPositionAt(b))),
    )
    const pos = editor.getPosition()!
    editor.revealPositionInCenterIfOutsideViewport(pos)
    const p = points[n],
      e = p?.e
    marker.set([
      {
        range: m.Range.fromPositions(pos),
        options: { showIfCollapsed: true, beforeContentClassName: 'replay-cursor', isWholeLine: false },
      },
      {
        range: m.Range.fromPositions(pos),
        options: { isWholeLine: true, className: e?.correct === false ? 'bad-line' : 'region' },
      },
    ])
    const number = (v?: number) => (v == null ? '—' : Math.round(v) + 'ms')
    el('event').innerHTML = `<span>${tr('history.event', { index: n + 1, total: events.length })}</span>
      <span class="amber">${e ? action()[e.kind] : ''} ${html(label(e?.action ?? e?.code ?? p?.down?.action ?? ''))}</span>
      <span>${tr('history.delay')} ${number(p?.dt)}　${tr('history.hold')} ${number(p?.hold)}　${tr('history.flight')} ${number(p?.flight)}</span>
      <span class="${e?.correct === false ? 'red' : 'green-text'}">${e?.correct === false ? tr('history.error') : e?.source ? source()[e.source] : ''}</span>`
  }
  function stop() {
    clearInterval(timer)
    timer = 0
    if (el('viewport')) el('viewport').querySelector('[data-do="toggle"]')!.textContent = tr('history.play')
  }
  function toggle() {
    if (timer) {
      stop()
      return
    }
    if (i === points.length - 1) render(-1, 0)
    el('viewport').querySelector('[data-do="toggle"]')!.textContent = tr('history.pause')
    last = performance.now()
    timer = window.setInterval(() => {
      const now = performance.now(),
        t = Math.min(duration, ms + (now - last) * rate)
      last = now
      let n = i
      while (n + 1 < points.length && points[n + 1].t <= t) n++
      render(n, t)
      if (t >= duration) stop()
    }, 32)
  }
  function jumpTo(arr: number[]) {
    stop()
    render(arr.find((x) => x > i) ?? arr[0])
  }
  speed()
  render(points.length - 1, duration)
  function bindTimeline() {
    el('timeline').onclick = (e) => {
      stop()
      const box = el('timeline').getBoundingClientRect()
      const t = duration * Math.max(0, Math.min(1, (e.clientX - box.left) / box.width))
      render(
        points.findLastIndex((p) => p.t <= t),
        t,
      )
    }
  }
  bindTimeline()
  return {
    localize() {
      redraw(el('viewport'), playerMarkup(), ['film'])
      bindTimeline()
      editor.updateOptions({ ariaLabel: tr('history.readOnly') })
      if (timer) el('viewport').querySelector('[data-do=toggle]')!.textContent = tr('history.pause')
      speed()
      render(i, ms)
    },
    act(cmd) {
      if (cmd === 'toggle') toggle()
      if (cmd === 'prev' || cmd === 'step') {
        stop()
        render(Math.max(-1, Math.min(points.length - 1, i + (cmd === 'prev' ? -1 : 1))))
      }
      if (cmd === 'errors') jumpTo(errors)
      if (cmd === 'longs') jumpTo(longs)
      if (cmd === 'reuse') jumpTo(reused)
      if (cmd.startsWith('speed:')) {
        rate = Number(cmd.slice(6))
        speed()
      }
    },
    key(e) {
      if (['INPUT', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return
      if (e.code === 'Space' && (e.target as HTMLElement)?.matches('.language-switch')) return
      if (e.code === 'Space') {
        e.preventDefault()
        toggle()
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        e.stopImmediatePropagation()
        stop()
        render(Math.max(-1, Math.min(points.length - 1, i + (e.key === 'ArrowLeft' ? -1 : 1))))
      }
    },
    dispose() {
      stop()
      editor.dispose()
      model.dispose()
    },
  }
}

export function historyPage(ctx: Context, active?: string): PageCtrl {
  let filter = 'all',
    current: RecordMeta | undefined,
    playback: PageCtrl | undefined,
    disposed = false
  const { data } = ctx,
    { runs } = data
  const used = runs.reduce((n, r) => n + r.bytes, 0),
    starred = runs.reduce((n, r) => n + (r.star ? r.bytes : 0), 0),
    limit = data.capacity * 1048576
  const bar = (n: number) => (100 * n) / Math.max(limit, 1)
  const reload = () => ctx.go('history', current?.id)
  function capacity() {
    el('capacity').innerHTML =
      `<label class="check">${tr('history.record')}　<input id="record" type="checkbox" ${data.record ? 'checked' : ''}></label>
    <span>${tr('history.limit')}</span><select id="limit" aria-label="${tr('history.capacity')}">${[0, 1, 4, 8, 16, 32, 64, 128, 256, 512].map((n) => `<option value="${n}" ${data.capacity === n ? 'selected' : ''}>${n} MiB</option>`).join('')}</select>
    <div class="grow">${tr('history.used')} ${readable(used)} / ${data.capacity} ${tr('history.snapshots')}　<small>${tr('history.protected')} ${readable(starred)}</small>
      <div class="meter"><div style="width:${bar(starred)}%"></div><div style="width:${bar(used - starred)}%"></div></div></div>
    ${btn('clear', tr('history.clear'))}<small>${!limit || starred >= limit ? tr('history.full') : tr('history.keep')}</small>`
    field('limit').onchange = async () => {
      const n = Number(field('limit').value)
      try {
        if (starred > n * 1048576) return notice(tr('history.over'))
        if (
          used > n * 1048576 &&
          !(await modal(
            tr('history.reduce'),
            `<p>${tr('history.reduceHint')}</p>`,
            tr('history.apply'),
            true,
          ))
        )
          return
        await storage('config', 'capacity', n)
        await reload()
      } catch (e) {
        notice(errorText(e))
      } finally {
        if (!disposed) field('limit').value = String(data.capacity)
      }
    }
    field('record').onchange = () => {
      data.record = field('record').checked
      void storage('config', 'record', data.record)
    }
  }
  capacity()
  function list() {
    el('hf').innerHTML = segments(
      'hf',
      {
        all: tr('common.all'),
        star: tr('history.starFilter'),
        replay: tr('history.available'),
        recall: tr('common.blind'),
        auto: tr('common.automatic'),
      },
      filter,
    )
    const q = field('hs').value.toLowerCase()
    const visible = runs.filter(
      (x) =>
        (filter === 'all' ||
          (filter === 'replay' && x.bytes) ||
          (filter === 'star' && x.star) ||
          (filter === 'recall' && x.options.mode === 'recall') ||
          (filter === 'auto' && x.auto)) &&
        (x.name + modeOf(x) + (x.auto ? tr('common.automatic') + kindName(x.auto) : tr('common.manual')))
          .toLowerCase()
          .includes(q),
    )
    el('runs').innerHTML =
      visible
        .map(
          (x) => `<button class="run ${current === x ? 'selected' : ''}" data-do="run:${x.id}">
      <b>${nameOf(x)}</b><span class="amber">${x.star ? '★' : '☆'}</span><div>${tags(x)}</div>
      <code>${time(x.elapsedMs)}　${x.cpm ?? '—'} CPM　${pct(x.acc)}</code>
      <small>${dateTime(x.started)} · ${x.bytes ? readable(x.bytes) : tr('history.summary')}</small></button>`,
        )
        .join('') || `<p class="center">${tr('history.noMatches')}</p>`
  }
  const recap = (
    x: RecordMeta,
  ) => `<div class="recap"><div><h3>${nameOf(x)} · ${codeLabel(languageOf(x))}</h3><div>${tags(x)}<span class="chip">${x.options.loose ? tr('common.relaxedShort') : tr('common.strictShort')} · ${x.options.mode === 'copy' ? feedbackLabels()[x.options.feedback] : tr('history.submit')}</span>
    ${records(runs, x.group).best?.id === x.id ? `<span class="chip amber">${tr('history.timePb')}</span>` : ''}</div></div><div class="row">
      ${scoreButton(x)}${btn('star', x.star ? tr('history.star') : tr('history.unstar'), x.star ? 'active' : '')}${x.bytes ? btn('export', tr('history.export')) + btn('forget', tr('history.forget')) : ''}${btn('erase', tr('history.erase'), 'red')}${btn('again', tr('history.again'), 'primary')}</div></div>
      ${info(x)}<div id="viewport"></div>`
  const emptyReplay = () => `<p class="center">${tr('history.missing')}<br>${tr('history.retained')}</p>`
  function localize() {
    const search = field('hs')
    search.placeholder = tr('history.search')
    search.setAttribute('aria-label', tr('history.filter'))
    capacity()
    list()
    if (!current) {
      void show()
      return
    }
    el('codeStatus').textContent = codeLabel(languageOf(current))
    redraw(el('play'), recap(current), ['viewport'])
    if (playback) playback.localize?.()
    else el('viewport').innerHTML = emptyReplay()
  }
  async function show(x?: RecordMeta) {
    playback?.dispose?.()
    playback = undefined
    current = x
    list()
    if (!x) {
      el('play').innerHTML = `<p class="center">${tr('history.empty')}</p>`
      return
    }
    el('codeStatus').textContent = codeLabel(languageOf(x))
    el('play').innerHTML = recap(x)
    const replay: Replay | null = x.bytes ? await storage('replay', x.id) : null
    if (disposed || current !== x) return
    if (replay) playback = player(replay, x)
    else el('viewport').innerHTML = emptyReplay()
  }
  field('hs').oninput = list
  void show(runs.find((r) => r.id === active) ?? runs[0])
  return {
    localize,
    async act(cmd, b) {
      const [op, v] = cmd.split(':')
      if (op === 'hf') {
        filter = v
        list()
        return
      }
      if (op === 'run') return show(runs.find((x) => x.id === v))
      const r = current
      if (!r) return
      if (op === 'scoreCard' && r.complete) {
        if (r.sourceTitle !== undefined) return shareScore(r)
        // Older records did not distinguish a user title from an automatic source excerpt.
        const original = await storage('version', r.itemId, r.version)
        if (disposed || current !== r) return
        return shareScore({ ...r, sourceTitle: !original || r.name === sourceHeading(original.text) })
      }
      if (op === 'again') {
        const item = await storage('version', r.itemId, r.version)
        if (!item) return notice(tr('history.missingTemplate'))
        ctx.launch({
          item: { ...item, practiceComments: !r.commentsOmitted },
          from: r.from,
          to: r.to,
          options: r.options,
        })
        return
      }
      if (op === 'export') {
        const payload = await storage('replay', r.id)
        if (!payload) return notice(tr('history.missingReplay'))
        await storage('exportReplay', { run: r, ...payload })
        return
      }
      if (op === 'star') {
        await storage('changeRun', r.id, 'star')
        return reload()
      }
      const choice =
        op === 'forget'
          ? [tr('history.deleteReplay'), tr('history.keepStats'), 'forget']
          : op === 'erase'
            ? [tr('history.deleteRun'), tr('history.deleteRunHint'), 'delete']
            : op === 'clear'
              ? [tr('history.clearAll'), tr('history.keepFavorites'), 'clean']
              : null
      if (choice) {
        if (await modal(choice[0], '<p>' + choice[1] + '</p>', tr('common.confirmDelete'), true)) {
          await storage('changeRun', r.id, choice[2])
          await reload()
        }
        return
      }
      playback?.act?.(cmd, b)
    },
    key: (e) => playback?.key?.(e),
    dispose() {
      disposed = true
      playback?.dispose?.()
    },
  }
}
