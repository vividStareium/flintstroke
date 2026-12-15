import { type Task, type Options, revision, lineCount } from './templates'
import { examples, type Example } from './examples'
import { codeLabel, languageOf, optionsFor, languages } from './code-language'
import { encodeExercise, decodeExercise, maxExerciseBytes } from './flint'
import { tr, lines } from './i18n'
import { layoutLabels } from './i18n/labels'
import { html } from './format'
import { storage, notice } from './ui'
import { mountEditor, m } from './editor'
import { panel, cancel } from './dialog'

const practice = () => `<button data-action="try" class="primary">${tr('studio.try')}</button>`
const add = () => `<button data-action="add">${tr('studio.add')}</button>`
const chars = (value: string) => tr('units.chars', { count: value.length })
function preview(dialog: HTMLDialogElement) {
  const editor = mountEditor(dialog.querySelector<HTMLElement>('.code-preview')!)
  const model = editor.getModel()!
  editor.updateOptions({
    readOnly: true,
    domReadOnly: true,
    tabIndex: -1,
    fontSize: 13,
    lineHeight: 20,
    padding: { top: 10, bottom: 10 },
    lineNumbersMinChars: 3,
    lineDecorationsWidth: 8,
    renderLineHighlight: 'none',
    ariaLabel: tr('library.code'),
  })
  return {
    show(job: Task, offset = 0) {
      m.editor.setModelLanguage(model, languageOf(job.item))
      editor.updateOptions({ lineNumbers: (n) => String(n + offset) })
      editor.setValue(job.item.text)
      editor.setScrollTop(0)
      editor.layout()
    },
    dispose() {
      editor.dispose()
      model.dispose()
    },
  }
}
export async function showExamples(options: Options) {
  const cppCount = examples.filter((row) => row.language === 'cpp').length
  const otherCount = examples.length - cppCount
  const name = (s: Example) => tr(`studio.${s.id}`)
  const levels = [tr('studio.level'), tr('studio.easy'), tr('studio.medium'), tr('studio.hard')]
  const { dialog, closed } = panel(
    'examples',
    tr('studio.examples'),
    `
 <div class="gallery"><aside>
 <div class="selectors"><select id="sampleLang" aria-label="${tr('studio.program')}"><option value="">${tr('studio.all')}</option>
 ${languages
   .filter((id) => id !== 'plaintext')
   .map((id) => `<option value="${id}">${codeLabel(id)}</option>`)
   .join('')}<option value="other">${tr('studio.other')}</option></select>
 <select id="sampleLevel" aria-label="${levels[0]}">${levels.map((s, i) => `<option value="${i}">${s}</option>`).join('')}</select></div>
 <div class="pills"><button data-filter="">${tr('common.all')} ${examples.length}</button><button data-filter="cpp">C++ ${cppCount}</button><button data-filter="other">${tr('studio.other')} ${otherCount}</button></div>
 <div id="sampleList" role="group" aria-label="${tr('studio.examples')}"></div></aside>
 <section><div id="sampleMeta"></div><div class="code-preview"></div></section></div>
 <div class="dialog-actions"><small>${tr('studio.exampleTip')}</small>${add()}${practice()}</div>`,
    `${examples.length} · C++ ${cppCount} + ${otherCount}`,
  )
  const language = dialog.querySelector<HTMLSelectElement>('#sampleLang')!,
    level = dialog.querySelector<HTMLSelectElement>('#sampleLevel')!,
    list = dialog.querySelector<HTMLElement>('#sampleList')!
  const viewer = preview(dialog)
  let chosen: Task | undefined
  function show(row: Example) {
    const item = revision({ name: name(row), language: row.language, category: '', text: row.text })
    chosen = {
      item,
      from: 1,
      to: lineCount(row.text),
      options: { ...optionsFor(options, item) },
      sample: row.id,
    }
    for (const button of list.querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.dataset.sample === row.id))
    dialog.querySelector('#sampleMeta')!.innerHTML =
      `<strong>${name(row)}</strong><span class="chip">${codeLabel(row.language)}</span><span class="amber">${levels[row.level]}</span><small>${lines(chosen.to)} · ${chars(row.text)}</small>`
    viewer.show(chosen)
  }
  function draw() {
    const lang = language.value
    const rows = examples.filter(
      (s) =>
        (lang === 'other' ? s.language !== 'cpp' : !lang || lang === s.language) &&
        (!+level.value || s.level === +level.value),
    )
    dialog
      .querySelectorAll<HTMLButtonElement>('[data-filter]')
      .forEach((b) => b.classList.toggle('active', b.dataset.filter === lang))
    list.replaceChildren()
    let group = ''
    for (const row of rows) {
      const section = row.language === 'cpp' ? 'C++' : tr('studio.other')
      if (section !== group) {
        const h = document.createElement('h3')
        h.textContent = group = section
        list.append(h)
      }
      const b = document.createElement('button')
      b.dataset.sample = row.id
      b.innerHTML = `<b>${name(row)}</b><span>${codeLabel(row.language)}</span><small>${levels[row.level]} · ${lines(lineCount(row.text))}</small>`
      b.onclick = () => show(row)
      list.append(b)
    }
    const none = !rows.length
    dialog.querySelectorAll<HTMLButtonElement>('.dialog-actions button').forEach((b) => (b.disabled = none))
    dialog.querySelector<HTMLElement>('.code-preview')!.hidden = none
    if (none) {
      chosen = undefined
      dialog.querySelector('#sampleMeta')!.textContent = tr('studio.empty')
    } else show(rows.find((s) => s.id === 'fenwick') ?? rows[0])
    list.scrollTop = 0
    list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }
  language.onchange = draw
  level.onchange = draw
  dialog.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(
    (b) =>
      (b.onclick = () => {
        language.value = b.dataset.filter!
        level.value = '0'
        draw()
      }),
  )
  list.onkeydown = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const buttons = [...list.querySelectorAll('button')]
    const index = buttons.findIndex((b) => b.getAttribute('aria-pressed') === 'true')
    const b =
      buttons[
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? buttons.length - 1
            : (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      ]
    b?.focus()
    b?.click()
  }
  draw()
  const answer = await closed
  viewer.dispose()
  if (chosen && (answer === 'add' || answer === 'try')) return { job: chosen, save: answer === 'add' }
}

function setup(job: Task) {
  const o = job.options
  return [
    codeLabel(languageOf(job.item)),
    o.mode === 'recall' ? tr('common.recall') : layoutLabels()[o.layout],
    o.loose ? tr('common.relaxed') : tr('common.strict'),
  ].join(' · ')
}
export async function openExercise(file: File) {
  try {
    if (file.size > maxExerciseBytes) throw Error()
    const { task, from, to } = decodeExercise(
      await file.text(),
      file.name.replace(/\.flint$/i, '') || tr('studio.unknown'),
    )
    const { dialog, closed } = panel(
      'importExercise',
      tr('studio.import'),
      `<section class="file-body">
    <div class="safe-box">${tr('studio.readonly')}</div>
    <div class="file-details"><b>${html(task.item.name)}</b><span>L${from}–${to} · ${chars(task.item.text)}</span><span>${setup(task)}</span></div>
    <div class="code-preview"></div></section><div class="dialog-actions">${cancel()}<i></i>${add()}${practice()}</div>`,
      '.flint',
    )
    const viewer = preview(dialog)
    viewer.show(task, from - 1)
    const action = await closed
    viewer.dispose()
    if (action === 'try' || action === 'add') return { job: task, save: action === 'add' }
  } catch {
    notice(tr('studio.invalid'))
  }
}
export async function shareExercise(job: Task) {
  const full = { ...job, from: 1, to: lineCount(job.item.text) }
  const partial = job.to !== full.to || job.from !== 1
  const { dialog, closed } = panel(
    'exportExercise',
    tr('studio.export'),
    `
   <section class="file-body">
   ${partial ? `<label class="file-choice"><input type="radio" name="scope" value="part" checked> ${tr('studio.part')} · L${job.from}–${job.to}</label>` : ''}
   <label class="file-choice"><input type="radio" name="scope" value="full" ${partial ? '' : 'checked'}> ${tr('studio.full')} · ${lines(full.to)}</label>
   <small>${setup(job)}</small><pre></pre>
   <div class="warn-box">${tr('studio.contains')} ${tr('studio.preview')}</div></section>
   <div class="dialog-actions">${cancel()}<i></i><button data-action="save" class="primary">${tr('studio.saveFile')}</button></div>`,
    '.flint',
    '↥',
  )
  let payload = ''
  function refresh() {
    const selected = dialog.querySelector<HTMLInputElement>('input:checked')!.value === 'part' ? job : full
    try {
      payload = encodeExercise(selected)
      dialog.querySelector('pre')!.textContent = JSON.parse(payload).source
    } catch {
      payload = ''
      dialog.querySelector('pre')!.textContent = tr('studio.invalid')
    }
    dialog.querySelector<HTMLButtonElement>('[data-action=save]')!.disabled = !payload
  }
  dialog.onchange = refresh
  refresh()
  if ((await closed) === 'save' && payload && (await storage('writeExercise', payload)))
    notice(tr('studio.saved'))
}
