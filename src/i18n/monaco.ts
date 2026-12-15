import { language, type Language } from './index'
import { editorRuntime } from './editor-runtime'

// These modules must execute before editor contributions register their labels.
// Monaco's default strings are English when there is no message table.
const packs = import.meta.glob<string[]>('./editor-languages/*.ts', { eager: true, import: 'default' })

export function localizeEditor(code: Language) {
  const messages = packs[`./editor-languages/${code}.ts`]
  editorRuntime._VSCODE_NLS_MESSAGES = messages
  editorRuntime._VSCODE_NLS_LANGUAGE = messages ? code.toLowerCase() : 'en'
}
localizeEditor(language)
