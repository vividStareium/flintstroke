import { tr } from './i18n'
import { editorPreferences, setEditorPreferences, mono } from './editor'
import { storage } from './ui'
import { cancel, panel } from './dialog'
import {
  basePreferences,
  cleanPreferences,
  convertIndentation,
  indentation,
  type EditorPreferences,
} from './preferences'
import type { CodeLanguage } from './code-language'

const flags = ['follow', 'spaces', 'indent', 'brackets', 'quotes'] as const
const numbers = ['fontSize', 'lineHeight', 'tabSize'] as const
export async function editPreferences(text: string, lang: CodeLanguage) {
  const { dialog, closed } = panel(
    'editorSettings',
    tr('studio.editor'),
    `
 <div class="editor-body">
 <div class="pref-grid">
 <label>${tr('studio.font')}<input name="font" maxlength="160" placeholder="Consolas"></label>
 <label>${tr('studio.size')}<input name="fontSize" type="number" min="12" max="32" placeholder="${tr('studio.auto')}"></label>
 <label>${tr('studio.line')}<input name="lineHeight" type="number" min="16" max="64" placeholder="${tr('studio.auto')}"></label>
 <label>${tr('studio.cursor')}<select name="cursor"><option value="line">${tr('studio.cursorLine')}</option><option value="block">${tr('studio.block')}</option><option value="underline">${tr('studio.underline')}</option></select></label>
 <label>${tr('studio.tabSize')}<input type="number" name="tabSize" min="1" max="8" required></label>
 <label class="check">${tr('studio.spaces')}<input name="spaces" type="checkbox"></label>
 </div>
 <section class="pref-flags">${flags
   .filter((k) => k !== 'spaces')
   .map((k) => `<label class="check">${tr(`studio.${k}`)}<input name="${k}" type="checkbox"></label>`)
   .join('')}</section>
 <div class="pref-sample"><pre></pre><button id="variant" title="${tr('studio.convertNote')}">${tr('studio.convert')}</button></div>
 <section class="editor-import"><div><button id="loadPrefs">${tr('studio.importVS')}</button><button id="pickPrefs" title="${tr('studio.chooseFile')}">${tr('studio.choose')}</button></div>
 <small role="status">${tr('studio.editOnly')}</small></section>
 </div>
 <div class="dialog-actions"><button id="defaults">${tr('studio.reset')}</button><i></i>${cancel()}<button data-action="save" class="primary">${tr('studio.apply')}</button></div>`,
    '',
    '⚙',
  )
  const control = (key: keyof EditorPreferences) => dialog.querySelector<HTMLInputElement>(`[name="${key}"]`)!
  const info = dialog.querySelector<HTMLElement>('[role=status]')!
  const variant = dialog.querySelector<HTMLButtonElement>('#variant')!
  const read = () =>
    cleanPreferences(
      Object.fromEntries(
        (Object.keys(basePreferences) as (keyof EditorPreferences)[]).map((key) => {
          const el = control(key)
          return [
            key,
            el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value,
          ]
        }),
      ),
    )
  const preview = () => {
    const p = read()
    const size = p.fontSize || 15
    const ind = indentation(text, lang, p)
    const sample = dialog.querySelector('pre')!
    sample.style.fontFamily = p.font || mono
    sample.style.fontSize = size + 'px'
    sample.style.lineHeight = Math.max(size + 3, p.lineHeight || 20) + 'px'
    sample.style.tabSize = String(ind.tabSize)
    sample.textContent =
      'for (int i = 0; i < n; ++i)\n' + (ind.insertSpaces ? ' '.repeat(ind.tabSize) : '\t') + 'a[i] += x;'
    const invalid = numbers.some((key) => !control(key).checkValidity())
    variant.disabled = invalid || p.follow || !text.trim()
    dialog.querySelector<HTMLButtonElement>('[data-action=save]')!.disabled = invalid
  }
  const write = (p: EditorPreferences, highlight?: EditorPreferences) => {
    for (const k of Object.keys(p) as (keyof EditorPreferences)[]) {
      const el = control(k)
      if (el.type === 'checkbox') el.checked = !!p[k]
      else el.value = String(p[k] || '')
      el.closest('label')!.classList.toggle('changed', !!highlight && p[k] !== highlight[k])
    }
    preview()
  }
  let converted: string | undefined
  variant.onclick = () => {
    const value = convertIndentation(text, lang, read())
    if (!value) {
      info.textContent = tr('studio.noChange')
      return
    }
    converted = value
    dialog.close('save')
  }
  const load = async (pick: boolean) => {
    try {
      const imported = await storage('readEditor', pick)
      if (!imported || !dialog.open) return
      const before = read()
      const {
        fontFamily: font,
        fontSize,
        lineHeight,
        tabSize,
        insertSpaces: spaces,
        detectIndentation: follow,
        cursorStyle: cursor,
      } = imported
      const flags: Partial<EditorPreferences> = {}
      if (typeof imported.autoIndent === 'string') flags.indent = imported.autoIndent !== 'none'
      if (typeof imported.autoClosingBrackets === 'string')
        flags.brackets = imported.autoClosingBrackets !== 'never'
      if (typeof imported.autoClosingQuotes === 'string')
        flags.quotes = imported.autoClosingQuotes !== 'never'
      const values = Object.entries({
        font,
        fontSize,
        lineHeight,
        tabSize,
        spaces,
        follow,
        cursor,
        ...flags,
      }).filter(([_, v]) => v !== undefined)
      const valid = values.filter(
        ([key, value]) => cleanPreferences({ [key]: value })[key as keyof EditorPreferences] === value,
      )
      if (!valid.length) {
        info.textContent = tr('studio.noPrefs')
        return
      }
      const p = cleanPreferences({ ...before, ...Object.fromEntries(valid) })
      write(p, before)
      info.textContent = tr('studio.detected') + ' · ' + valid.length + '　' + tr('studio.review')
    } catch {
      info.textContent = tr('studio.noPrefs')
    }
  }
  write(editorPreferences())
  dialog.oninput = preview
  dialog.querySelector<HTMLButtonElement>('#loadPrefs')!.onclick = () => void load(false)
  dialog.querySelector<HTMLButtonElement>('#pickPrefs')!.onclick = () => void load(true)
  dialog.querySelector<HTMLButtonElement>('#defaults')!.onclick = () => {
    write(basePreferences)
    info.textContent = tr('studio.editOnly')
  }
  if ((await closed) === 'save') {
    const result = read()
    await storage('config', 'editor', result)
    setEditorPreferences(result)
    return converted
  }
}
