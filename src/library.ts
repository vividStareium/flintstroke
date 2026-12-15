import {
  languageOf,
  languages,
  fileLanguage,
  optionsFor,
  codeLabel,
  isCodeLanguage,
  type CodeLanguage,
} from './code-language'
import { supportsComments } from './comments'
import { examples } from './examples'
import { showExamples, shareExercise, openExercise } from './exercise-dialog'
import { editPreferences } from './preferences-dialog'
import { editorSize, editingOptions } from './editor'
import { defaultCategory } from './schema-v1'
import { errorText } from './i18n/errors'
import { tr, lines, locale } from './i18n'
import { redraw } from './i18n/redraw'
import { categoryName, feedbackLabels, layoutLabels } from './i18n/labels'
import { m, mountEditor, type Editor } from './editor'
import { html, time } from './format'
import {
  condition,
  practiceText,
  lineCount,
  parseImports,
  revision,
  type Options,
  type Task,
  type Template,
} from './templates'
import { records, type AppState } from './records'
import {
  el,
  field,
  btn,
  storage,
  notice,
  modal,
  segments,
  setOption,
  type Context,
  type PageCtrl,
} from './ui'

export function settings(o: Options, lang: CodeLanguage = 'cpp') {
  const strictOnly = lang !== 'cpp'
  const matches = segments(
    'loose',
    { no: tr('common.strict'), yes: tr('common.relaxed') },
    o.loose ? 'yes' : 'no',
  )
  const recall = o.mode === 'recall'
  return `<div class="group"><h3>${tr('library.settings')} <small>${tr('library.remember')}</small></h3>
    <label>${tr('common.mode')}</label>${segments('mode', { copy: tr('common.copy'), recall: tr('common.recall') }, o.mode)}
    <fieldset aria-describedby="feedback-hint" ${recall ? 'disabled' : ''}><label>${tr('common.layout')}</label>${segments('layout', layoutLabels(), o.layout)}
    <label>${tr('library.feedback')}</label>${segments('feedback', feedbackLabels(), o.feedback)}</fieldset>
    <small class="feedback-hint" id="feedback-hint" role="status">${recall ? tr('library.recallHint') : tr(`library.${o.feedback}Hint`)}</small>
    <label>${tr('common.matching')}</label>${strictOnly ? matches.replace('data-do="loose:yes"', 'disabled data-do="loose:yes" title="' + tr('studio.only') + '"') : matches}
    <small class="${strictOnly ? 'strict-only' : ''}">${strictOnly ? tr('studio.only') : o.loose ? tr('library.looseHint') : tr('library.strictHint')}</small>
    <hr>
    ${(
      [
        ['follow', tr('common.follow')],
        ['highlight', tr('common.highlight')],
        ['dim', tr('library.dim')],
      ] as const
    )
      .map(
        ([key, title]) =>
          `<label class="check">${title}<input type="checkbox" data-pref="${key}" ${o[key] ? 'checked' : ''} ${recall ? 'disabled' : ''}></label>`,
      )
      .join('')}
    <label class="check">${tr('library.pasteGuard')}<span class="green-text">${tr('library.enabled')}</span></label>
    </div>`
}

export function libraryView(meta = '', draft = '') {
  return `<div id="library" class="work">
    <aside id="listSide">
      <div class="row"><button data-do="new">${tr('common.new')}</button><button data-do="import">${tr('library.import')}</button>
      ${btn('fold', '«', 'fold')}</div>
      <button class="example-entry" data-do="examples"><span aria-hidden="true">◫</span> ${tr('studio.examples')} <b>${examples.length}</b> ›</button>
      <input id="files" type="file" multiple hidden>
      <input id="search" type="search" placeholder="${tr('library.searchShortcut')}" aria-label="${tr('common.search')}" title="${tr('library.searchBy')}">
      <div id="filters"></div>
      <h4>${tr('library.list')} ${btn('sort', tr('library.recent'), 'link')}</h4>
      <div id="list"></div>
    </aside>
    <section id="edit"><div id="meta">${meta}</div>
      <div id="range"></div>
      <div id="draft">${draft}</div>
      <div id="sourceTip">${tr('library.formats')} <span id="versionTip">${tr('library.versions')}</span></div>
      <div id="compact">${btn('fold', '☰', 'unfold')}<span id="brief"></span>${btn('settings', tr('library.compact'))}${btn('start', tr('common.start'), 'primary')}</div>
    </section>
    <aside id="prefs">
      <div id="settings"></div><div id="personal"></div>
      <div id="go">${btn('start', tr('common.start'), 'primary', 'title="Ctrl+Enter"')}<small>${tr('library.startHint')}</small></div>
    </aside></div>`
}

export function library(ctx: Context, activeId?: string, draft?: Task): PageCtrl {
  const { data } = ctx,
    o = data.options
  let lang: CodeLanguage = 'cpp',
    manualLanguage = false,
    practiceComments = true,
    canStart = false
  const actualOptions = () => optionsFor(o, { language: lang })
  let current: Template | undefined,
    editor: Editor | undefined,
    star = false,
    dirty = false
  let filter = '',
    sortName = false,
    choose = false,
    lo = 1,
    hi = 1
  let highlight: m.editor.IEditorDecorationsCollection | undefined
  const files = field('files')
  const code = () => editor?.getValue() ?? field('source').value
  const text = () => (current && code() === current.text.replace(/\r\n?/g, '\n') ? current.text : code())
  const range = () => [choose ? lo : 1, choose ? hi : lineCount(code())]
  const task = (item: Template): Task => ({
    item,
    options: { ...optionsFor(o, item) },
    from: range()[0],
    to: range()[1],
  })
  function closeEditor() {
    if (editor) {
      const model = editor.getModel()
      editor.dispose()
      model?.dispose()
      editor = undefined
      highlight = undefined
    }
  }
  function drawList() {
    el('count').textContent = tr('units.templates', { count: data.templates.length })
    const rows = data.templates
    const q = field('search').value.toLowerCase()
    const groups = ['', '★', ...new Set(rows.map((t) => t.category))]
    const belongs = (t: Template, g: string) => (g === '★' ? t.star : !g || t.category === g)
    el('filters').innerHTML = groups
      .map((g, i) =>
        btn(
          'filter:' + i,
          (g ? (g === '★' ? tr('library.favorite') : html(categoryName(g))) : tr('common.all')) +
            ' ' +
            rows.filter((t) => belongs(t, g)).length,
          g === filter ? 'active' : '',
        ),
      )
      .join('')
    const filtered = rows.filter(
      (t) =>
        belongs(t, filter) &&
        [t.name, codeLabel(languageOf(t)), t.text, t.tags.join(' ')].join(' ').toLowerCase().includes(q),
    )
    if (sortName) filtered.sort((a, b) => a.name.localeCompare(b.name, locale()))
    el('list').innerHTML =
      filtered
        .map((t) => {
          const rec = records(
            data.runs,
            condition({ item: t, from: 1, to: lineCount(t.text), options: o }),
          ).best
          return btn(
            'pick:' + t.id,
            `<b>${html(t.name)}</b><small>v${t.version}　${t.star ? '★' : '☆'}</small>
      <small>${codeLabel(languageOf(t))} · ${html(categoryName(t.category))} · ${lines(lineCount(t.text))}</small><small>${rec ? 'PB ' + time(rec.elapsedMs) : '—'}</small>`,
            'entry ' + (t.id === current?.id ? 'selected' : ''),
          )
        })
        .join('') ||
      `<p class="center">${rows.length ? tr('library.noMatches') : `${tr('library.empty')}<br>${tr('library.emptyHint')}`}</p>`
  }
  function drawRange() {
    el('range').innerHTML =
      `<span>${tr('library.range')}</span>${segments('scope', { all: tr('common.whole'), part: tr('library.custom') }, choose ? 'part' : 'all')}
      <input aria-label="${tr('library.from')}" id="lo" type="number" min="1" value="${lo}" ${choose ? '' : 'disabled'}>${tr('library.to')}
      <input aria-label="${tr('library.end')}" id="hi" type="number" min="1" value="${hi}" ${choose ? '' : 'disabled'}>
      <span id="size"></span>${btn('selection', tr('library.selection'))}`
    field('lo').oninput = () => {
      lo = Number(field('lo').value)
      update()
    }
    field('hi').oninput = () => {
      hi = Number(field('hi').value)
      update()
    }
  }
  function update() {
    el('codeStatus').textContent = codeLabel(lang)
    el('versionTip').textContent = current
      ? tr('library.newVersion') + (current.version + 1) + ' · ' + tr('library.versions')
      : tr('library.saveHint')
    const [a, b] = range()
    const toggle = field('practiceComments')
    toggle.disabled = !supportsComments(lang)
    toggle.checked = toggle.disabled || practiceComments
    toggle.parentElement!.title = toggle.disabled ? tr('studio.commentsOnlyC') : tr('studio.commentsHint')
    let selected = '',
      omitted = false
    try {
      const selection = practiceText({ text: code(), language: lang, practiceComments }, a, b)
      selected = selection.text
      omitted = selection.omitted
    } catch {
      /* invalid number while editing */
    }
    canStart = !!selected
    const count = lineCount(code())
    if (!choose) {
      lo = 1
      hi = count
      field('lo').value = '1'
      field('hi').value = String(hi)
    }
    el('size').textContent = !code().trim()
      ? '—'
      : selected
        ? `${lines(omitted ? lineCount(selected) : b - a + 1)} · ${tr('units.chars', { count: selected.length })}`
        : omitted
          ? tr('studio.emptyCode')
          : tr('library.invalid')
    el('brief').textContent =
      `${o.mode === 'copy' ? layoutLabels()[o.layout] : tr('common.blind')} · ${actualOptions().loose ? tr('common.relaxedShort') : tr('common.strictShort')} · L${a}–${b}${omitted ? ' · ' + tr('studio.codeOnly') : ''}`
    for (const b of document.querySelectorAll<HTMLButtonElement>(
      '[data-do="start"],[data-do="saveStart"],[data-do="exercise"]',
    ))
      b.disabled = !canStart
    el('range').querySelector<HTMLButtonElement>('[data-do="selection"]')!.disabled = !code().trim()
    const save = el('meta').querySelector<HTMLButtonElement>('[data-do="save"]')!
    save.disabled = !code().trim()
    save.textContent = dirty ? tr('library.saveDirty') : tr('common.quickSave')
    if (highlight) {
      const spans: m.editor.IModelDeltaDecoration[] = []
      if (choose && selected)
        for (const [x, y, cls] of [
          [1, a - 1, 'faded'],
          [a, b, 'region'],
          [b + 1, count, 'faded'],
        ] as const)
          if (y >= x)
            spans.push({
              range: new m.Range(x, 1, y, editor!.getModel()!.getLineMaxColumn(y)),
              options: {
                isWholeLine: true,
                inlineClassName: cls === 'faded' ? cls : undefined,
                className: cls === 'region' ? cls : undefined,
                linesDecorationsClassName: cls === 'region' ? 'range-mark' : undefined,
              },
            })
      highlight.set(spans)
    }
    const pb =
      selected && current && lang === languageOf(current) && current.text === text()
        ? records(data.runs, condition(task(current)))
        : null
    el('personal').innerHTML =
      `<h3>${tr('library.records')} <small>${tr('units.times', { count: pb?.count ?? 0 })}</small></h3>
      <div class="stats"><div>${tr('common.timePb')}<b class="amber">${pb?.best ? time(pb.best.elapsedMs) : '—'}</b></div>
      <div>${tr('common.manualPb')}<b>${pb?.manual ? pb.manual.manualCpm + ' CPM' : '—'}</b></div></div>`
  }
  function drawPrefs() {
    el('settings').innerHTML = settings(actualOptions(), lang)
    el('settings').onchange = (e) => {
      const input = e.target as HTMLInputElement
      if (input.dataset.pref) Object.assign(o, { [input.dataset.pref]: input.checked })
      void storage('config', 'options', o)
    }
  }
  function changeLanguage(id: CodeLanguage) {
    lang = id
    if (editor) {
      m.editor.setModelLanguage(editor.getModel()!, id)
      editor.updateOptions(editingOptions(lang, code()))
    }
    field('program').value = id
    drawPrefs()
  }
  function bindMeta() {
    el('meta').oninput = (e) => {
      const id = (e.target as HTMLElement).id
      if (id === 'program' || id === 'practiceComments') return
      if (id === 'title' && !manualLanguage && !current) {
        const inferred = fileLanguage(field('title').value)
        if (inferred && inferred !== lang) changeLanguage(inferred)
      }
      change()
    }
    field('practiceComments').onchange = async () => {
      practiceComments = field('practiceComments').checked
      if (current) current.practiceComments = practiceComments
      update()
      drawList()
      if (current) {
        try {
          await storage('saveTemplates', [current])
        } catch (e) {
          notice(errorText(e))
        }
      }
    }
    field('program').onchange = () => {
      const id = field('program').value
      if (!isCodeLanguage(id)) return
      manualLanguage = true
      changeLanguage(id)
      change()
    }
  }
  const change = () => {
    dirty = true
    update()
  }
  const metadata = (
    t?: Template,
  ) => `<div class="row"><input id="title" aria-label="${tr('library.title')}" value="${html(t?.name ?? '')}" placeholder="${tr('library.titleHint')}">
      <input id="cat" aria-label="${tr('library.category')}" list="cats" value="${html(t?.category === defaultCategory ? '' : (t?.category ?? ''))}" placeholder="${tr('common.uncategorized')}">
      <datalist id="cats">${[...new Set(data.templates.map((t) => t.category))]
        .filter((c) => c !== defaultCategory)
        .map((s) => `<option value="${html(s)}"></option>`)
        .join('')}</datalist>
      <span class="version">v${t?.version ?? 1}</span>
      ${btn('star', star ? '★' : '☆', 'mark', `title="${tr('common.favorites')}"`)}${btn('save', tr('common.quickSave'), 'active')}${t ? btn('remove', tr('library.delete'), 'red') : ''}</div>
      <div class="row"><input id="tags" aria-label="${tr('library.tags')}" value="${html(t?.tags.join('  ') ?? '')}" placeholder="${tr('library.tagsHint')}">
      <label class="comment-option"><input id="practiceComments" type="checkbox">${tr('studio.comments')}</label>
      <label class="program"><span aria-hidden="true">‹/›</span><select id="program" aria-label="${tr('studio.program')}" title="${tr('studio.program')}">${languages.map((id) => `<option value="${id}" ${id === lang ? 'selected' : ''}>${id === 'plaintext' ? tr('studio.text') : codeLabel(id)}</option>`).join('')}</select></label>
      ${btn('exercise', '↥ .flint', 'flint-export', `title="${tr('studio.export')}" aria-label="${tr('studio.export')}"`)}
      ${btn('editor', '⚙', 'gear', `title="${tr('studio.editor')}" aria-label="${tr('studio.editor')}"`)}</div>`
  const pasteArea =
    () => `<div class="paste empty"><h2>${tr('library.pasteTitle')}</h2><p>${tr('library.pasteHint')}</p>
       <textarea aria-label="${tr('library.code')}" placeholder="${tr('library.codeHint')}" id="source" spellcheck="false"></textarea>
       <div>${btn('saveStart', tr('library.saveStart'), 'primary')}${btn('start', tr('library.try'))}${btn('examples', '◫　' + tr('studio.tryExample') + ' (' + examples.length + ')', 'sample-try')}</div><small>${tr('studio.exampleTip')}</small></div>`
  function localize() {
    const folded = el('library').classList.contains('folded')
    const expanded = el('prefs').classList.contains('expanded')
    const markup = libraryView(metadata(current), editor ? '' : pasteArea())
    redraw(el('library').parentElement!, markup, [
      'files',
      'search',
      'title',
      'tags',
      'cat',
      editor ? 'draft' : 'source',
    ])
    el('library').classList.toggle('folded', folded)
    el('prefs').classList.toggle('expanded', expanded)
    if (sortName) el('listSide').querySelector('[data-do="sort"]')!.textContent = tr('library.sortName')
    bindMeta()
    bindDrop()
    editor?.updateOptions({ ariaLabel: tr('library.editor') })
    drawRange()
    drawList()
    drawPrefs()
    update()
  }
  function open(t?: Template, draft = '') {
    closeEditor()
    current = t
    lang = t ? languageOf(t) : 'cpp'
    manualLanguage = false
    star = !!t?.star
    practiceComments = t?.practiceComments !== false
    dirty = false
    choose = false
    const empty = !t && !draft
    el('meta').innerHTML = metadata(t)
    bindMeta()
    drawRange()
    el('draft').innerHTML = empty ? pasteArea() : ''
    if (empty) {
      field('source').oninput = change
      field('source').focus()
    } else {
      editor = mountEditor(el('draft'), lang, t?.text ?? draft)
      editor.updateOptions({
        ...editorSize(16, 33),
        padding: { top: 8, bottom: 12 },
        ariaLabel: tr('library.editor'),
        lineDecorationsWidth: 20,
      })
      editor.setValue(t?.text ?? draft)
      highlight = editor.createDecorationsCollection()
      editor.onDidChangeModelContent(change)
    }
    drawList()
    drawPrefs()
    update()
  }
  async function discard() {
    return (
      !dirty ||
      (!code().trim() && !current) ||
      (await modal(
        tr('library.discardTitle'),
        `<p>${tr('library.discardBody')}</p>`,
        tr('library.discard'),
        true,
      ))
    )
  }
  function item() {
    return revision(
      {
        text: text(),
        language: lang,
        practiceComments,
        name: field('title').value,
        category: field('cat').value,
        tags: field('tags').value.split(/[,，\s]+/),
        star,
      },
      current,
    )
  }
  async function save(begin = false) {
    const t = item(),
      job = task(t)
    await storage('saveTemplates', [t])
    data.templates = [t, ...data.templates.filter((x) => x.id !== t.id)]
    if (begin) ctx.launch(job)
    else {
      open(t)
      notice(tr('library.saved') + t.version)
    }
  }
  async function load(files: File[]) {
    if (!files.length) return
    if (files.some((f) => /\.flint$/i.test(f.name))) {
      if (files.length !== 1) return notice(tr('studio.separate'))
      const choice = await openExercise(files[0])
      if (choice) await accept(choice)
      return
    }
    if (!(await discard())) return
    const items = parseImports(
      await Promise.all(
        files.map(async (file) => {
          let text = ''
          try {
            text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
          } catch {
            // Skip unreadable or non-UTF-8 files in a mixed batch.
          }
          return { name: file.name, category: defaultCategory, text }
        }),
      ),
    )
    if (!items.length) return notice(tr('library.noCode'))
    const ok = await modal(
      tr('library.importTitle'),
      `<p>${tr('library.duplicate')}</p><input id="category" placeholder="${tr('library.batchCategory')}">
      <div class="imports">${items.map((t, i) => `<label><input type="checkbox" data-index="${i}" checked>${html(t.name)}　${codeLabel(languageOf(t))} · ${lines(lineCount(t.text))}</label>`).join('')}</div>`,
      tr('library.confirmImport'),
    )
    if (!ok) return
    const selected = items.filter(
      (_, i) => document.querySelector<HTMLInputElement>(`[data-index="${i}"]`)?.checked,
    )
    if (!selected.length) return
    const cat = field('category').value.trim()
    if (cat) for (const t of selected) t.category = cat
    await storage('saveTemplates', selected)
    data.templates.unshift(...selected)
    filter = ''
    field('search').value = ''
    open(selected[0])
  }
  files.onchange = () => {
    void load([...(files.files ?? [])])
    files.value = ''
  }
  function bindDrop() {
    el('library').ondragover = (e) => e.preventDefault()
    el('library').ondrop = (e) => {
      e.preventDefault()
      void load([...(e.dataTransfer?.files ?? [])])
    }
  }
  bindDrop()
  field('search').oninput = drawList
  open(activeId === 'new' ? undefined : (data.templates.find((t) => t.id === activeId) ?? data.templates[0]))
  if (draft?.returnTo) {
    const prev = draft.returnTo
    open(prev.item)
    if (editor) editor.setValue(prev.text)
    else field('source').value = prev.text
    field('title').value = prev.name
    field('cat').value = prev.category
    field('tags').value = prev.tags
    star = prev.star
    practiceComments = prev.practiceComments !== false
    el('meta').querySelector('[data-do=star]')!.textContent = star ? '★' : '☆'
    changeLanguage(prev.lang)
    dirty = prev.dirty
    choose = prev.choose
    lo = prev.from
    hi = prev.to
    drawRange()
    update()
  } else if (draft) {
    if (!current) {
      practiceComments = draft.item.practiceComments !== false
      field('source').value = draft.item.text
      changeLanguage(languageOf(draft.item))
      manualLanguage = true
      field('title').value = draft.item.name
      field('tags').value = draft.item.tags.join(' ')
      field('cat').value = draft.item.category === defaultCategory ? '' : draft.item.category
      dirty = true
    }
    lo = draft.from
    hi = draft.to
    choose = lo > 1 || hi < lineCount(code())
    drawRange()
    update()
  }
  async function accept({ job, save }: { job: Task; save: boolean }) {
    if (!save) {
      const returnTo = {
        item: current,
        text: code(),
        name: field('title').value,
        tags: field('tags').value,
        category: field('cat').value,
        star,
        practiceComments,
        lang,
        from: lo,
        to: hi,
        choose,
        dirty,
      }
      return ctx.launch({ ...job, returnTo })
    }
    if (!(await discard())) return
    await storage('saveTemplates', [job.item])
    data.templates.unshift(job.item)
    filter = ''
    field('search').value = ''
    open(job.item)
  }
  async function act(command: string, button?: HTMLButtonElement) {
    el('notice')?.remove()
    const [key, v] = command.split(':')
    if (!canStart && ['start', 'saveStart', 'exercise'].includes(key)) return
    if (key === 'examples') {
      const chosen = await showExamples(o)
      if (chosen) await accept(chosen)
    } else if (key === 'exercise') {
      await shareExercise(task(item()))
    } else if (key === 'editor') {
      const converted = await editPreferences(code(), lang)
      if (editor) editor.updateOptions({ ...editingOptions(lang, code()), ...editorSize(16, 33) })
      if (converted && (await discard())) {
        const oldLang = lang,
          oldComments = practiceComments
        const originalName = field('title').value
        open()
        field('title').value = originalName
        field('source').value = converted
        practiceComments = oldComments
        changeLanguage(oldLang)
        manualLanguage = true
        change()
        notice(tr('studio.converted'))
      }
    } else if (['mode', 'layout', 'feedback', 'loose'].includes(key)) {
      if (key === 'loose') o.loose = v === 'yes'
      else setOption(o, key, v)
      drawPrefs()
      update()
      drawList()
      await storage('config', 'options', o)
    } else if (key === 'new' || key === 'pick') {
      if (await discard()) open(data.templates.find((t) => t.id === v))
    } else if (key === 'save' || key === 'saveStart') await save(key === 'saveStart')
    else if (key === 'start') {
      if (!code().trim()) return
      if (current && dirty) {
        await save(true)
        return
      }
      const t = current ?? item()
      ctx.launch(task(t))
    } else if (key === 'import') files.click()
    else if (key === 'scope') {
      choose = v === 'part'
      drawRange()
      update()
    } else if (key === 'selection') {
      const sel = editor?.getSelection(),
        input = field('source') as unknown as HTMLTextAreaElement
      lo = sel?.startLineNumber ?? lineCount(code().slice(0, input.selectionStart))
      hi = sel
        ? sel.endLineNumber - Number(sel.endColumn === 1 && sel.endLineNumber > lo)
        : lineCount(code().slice(0, Math.max(input.selectionStart, input.selectionEnd - 1)))
      choose = true
      drawRange()
      update()
    } else if (key === 'star') {
      star = !star
      button!.textContent = star ? '★' : '☆'
      if (current) {
        current.star = star
        await storage('saveTemplates', [current])
        drawList()
      } else dirty = true
    } else if (key === 'filter') {
      filter = ['', '★', ...new Set(data.templates.map((t) => t.category))][Number(v)]
      drawList()
    } else if (key === 'sort') {
      sortName = !sortName
      button!.textContent = sortName ? tr('library.sortName') : tr('library.recent')
      drawList()
    } else if (
      key === 'remove' &&
      current &&
      (await modal(
        tr('library.removeTitle', { name: current.name, interpolation: { escapeValue: false } }),
        `<p>${tr('library.removeBody')}</p>`,
        tr('common.confirmDelete'),
        true,
      ))
    ) {
      await storage('removeTemplate', current.id)
      data.templates = data.templates.filter((t) => t.id !== current?.id)
      open(data.templates[0])
    } else if (key === 'settings') el('prefs').classList.toggle('expanded')
    else if (key === 'fold') el('library').classList.toggle('folded')
  }
  return {
    act,
    localize,
    discard,
    dispose: closeEditor,
    key: (e) => {
      if (e.key === 'Escape') el('prefs').classList.remove('expanded')
      if (!e.ctrlKey) return
      const key = e.key.toLowerCase()
      if (['k', 's', 'enter'].includes(key)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (key === 'k') {
          el('library').classList.remove('folded')
          field('search').focus()
        } else if (code().trim()) void act(key === 's' ? 'save' : 'start').catch((e) => notice(errorText(e)))
      }
    },
  }
}
