import './i18n/monaco'
import { tr } from './i18n'
import '../node_modules/monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.css'
import * as m from 'monaco-editor/editor/editor.api'
import 'monaco-editor/editor/browser/coreCommands'
import 'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching'
import 'monaco-editor/editor/contrib/clipboard/browser/clipboard'
import 'monaco-editor/editor/contrib/comment/browser/comment'
import 'monaco-editor/editor/contrib/indentation/browser/indentation'
import 'monaco-editor/editor/contrib/linesOperations/browser/linesOperations'
import 'monaco-editor/editor/contrib/multicursor/browser/multicursor'
import 'monaco-editor/editor/contrib/wordOperations/browser/wordOperations'
import 'monaco-editor/editor/contrib/wordPartOperations/browser/wordPartOperations'
import 'monaco-editor/editor/contrib/find/browser/findController'
import Worker from 'monaco-editor/editor/editor.worker.js?worker'
// @ts-expect-error Monaco exports the grammar without a standalone declaration.
import { conf, language } from 'monaco-editor/languages/definitions/cpp/cpp'
import { basePreferences, cleanPreferences, indentation, type EditorPreferences } from './preferences'
import { languages, type CodeLanguage } from './code-language'
export { m }
let preferences = { ...basePreferences }
export const editorPreferences = () => ({ ...preferences })
export function setEditorPreferences(value: unknown) {
  preferences = cleanPreferences(value)
}
export function editorSize(fontSize: number, lineHeight: number) {
  const font = preferences.fontSize || fontSize
  return { fontSize: font, lineHeight: Math.max(font + 3, preferences.lineHeight || lineHeight) }
}
export function editingOptions(
  id: CodeLanguage,
  text: string,
  p: EditorPreferences = preferences,
): m.editor.IStandaloneEditorConstructionOptions {
  return {
    ...indentation(text, id, p),
    fontFamily: p.font || mono,
    cursorStyle: p.cursor as 'line' | 'block' | 'underline',
    autoIndent: p.indent ? 'full' : 'none',
    autoClosingBrackets: p.brackets ? 'languageDefined' : 'never',
    autoClosingQuotes: p.quotes ? 'languageDefined' : 'never',
  }
}
// Load only offline tokenizers, not language servers or suggestion providers.
const grammars = import.meta.glob(
  '../node_modules/monaco-editor/esm/vs/languages/definitions/*/{python,java,javascript,typescript,go,rust,csharp}.js',
  { eager: true },
) as Record<string, { conf: m.languages.LanguageConfiguration; language: m.languages.IMonarchLanguage }>
function grammar(id: string) {
  const rules = grammars[`../node_modules/monaco-editor/esm/vs/languages/definitions/${id}/${id}.js`]
  if (!rules) throw Error('Missing grammar ' + id)
  return rules
}
Object.assign(self, { MonacoEnvironment: { getWorker: () => new Worker() } })
for (const id of languages) {
  if (id === 'cpp' || id === 'plaintext') continue
  const files = id === 'c' ? { conf, language } : grammar(id)
  m.languages.register({ id })
  m.languages.setLanguageConfiguration(id, files.conf)
  m.languages.setMonarchTokensProvider(id, files.language)
}
m.languages.register({ id: 'cpp' })
m.languages.setLanguageConfiguration('cpp', {
  ...conf,
  indentationRules: {
    increaseIndentPattern: /^((?!\/\/).)*(\{[^}"']*|\([^)"]*|\[[^\]"]*)$/,
    decreaseIndentPattern: /^\s*[}\])]/,
  },
})
language.tokenizer.root.unshift(
  [/\b(int|bool|double|float|char|unsigned|long|short|vector|string|size_t|auto)\b/, 'type'],
  [/\b(?!(?:if|while|for|switch|return)\b)[a-zA-Z_]\w*(?=\s*\()/, 'function'],
  [/\b[A-Z]\w*/, 'type'],
  [/[+\-*/%&|^~=!<>]+/, 'operator'],
)
// Preserve C++ comment tokenization before operator matching.
language.tokenizer.root.unshift([/\/\/.*$/, 'comment'])
language.tokenizer.root.unshift([/\/\*/, 'comment', '@comment'])
m.languages.setMonarchTokensProvider('cpp', language)
m.editor.defineTheme('typetest', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: '', foreground: 'ABB2BF' },
    { token: 'identifier', foreground: 'ABB2BF' },
    { token: 'keyword', foreground: 'C678DD' },
    { token: 'type', foreground: 'E5C07B' },
    { token: 'function', foreground: '61AFEF' },
    { token: 'operator', foreground: '56B6C2' },
    { token: 'number', foreground: 'D19A66' },
    { token: 'string', foreground: '98C379' },
    { token: 'comment', foreground: '7F8797', fontStyle: 'italic' },
    { token: 'delimiter', foreground: 'ABB2BF' },
  ],
  colors: {
    'editor.background': '#282C34',
    'editor.foreground': '#ABB2BF',
    'editorCursor.foreground': '#E5C07B',
    'editor.lineHighlightBackground': '#2C313C',
    'editor.lineHighlightBorder': '#2C313C',
    'editorLineNumber.foreground': '#596274',
    'editorLineNumber.activeForeground': '#ABB2BF',
    'editorIndentGuide.background1': '#353B45',
    'editorIndentGuide.activeBackground1': '#414754',
    'editorBracketMatch.background': '#ABB2BF10',
    'editorBracketMatch.border': '#ABB2BF73',
    'editor.selectionBackground': '#3E4962',
    ...Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => ['editorBracketHighlight.foreground' + (i + 1), '#ABB2BF']),
    ),
    'editorBracketHighlight.unexpectedBracket.foreground': '#ABB2BF',
  },
})
export type Editor = m.editor.IStandaloneCodeEditor
export const mono = '"JetBrains Mono","Cascadia Code",Consolas,monospace'
export function sizes() {
  const small = innerWidth < 1280
  return {
    ...editorSize(small ? 17 : 20, small ? 32 : 38),
    padding: { top: innerHeight < 760 ? 24 : 60, bottom: 32 },
  }
}
export function mountEditor(host: HTMLElement, lang: CodeLanguage = 'cpp', reference = ''): Editor {
  return m.editor.create(host, {
    theme: 'typetest',
    language: lang,
    value: '',
    ...sizes(),
    ...editingOptions(lang, reference),
    fontLigatures: false,
    automaticLayout: true,
    ariaLabel: tr('practice.editor'),
    wordWrap: 'off',
    fontWeight: '400',
    detectIndentation: false,
    autoClosingOvertype: 'auto',
    autoClosingDelete: 'auto',
    bracketPairColorization: { enabled: false },
    matchBrackets: 'always',
    minimap: { enabled: false },
    overviewRulerLanes: 0,
    renderLineHighlight: 'all',
    renderWhitespace: 'none',
    cursorWidth: 2,
    cursorBlinking: 'solid',
    lineNumbersMinChars: 4,
    lineDecorationsWidth: 42,
    folding: false,
    glyphMargin: false,
    scrollBeyondLastLine: false,
    quickSuggestions: false,
    suggestOnTriggerCharacters: false,
    wordBasedSuggestions: 'off',
    inlineSuggest: { enabled: false },
    snippetSuggestions: 'none',
    tabCompletion: 'off',
    acceptSuggestionOnEnter: 'off',
    parameterHints: { enabled: false },
    hover: { enabled: 'off' },
    contextmenu: false,
    dragAndDrop: false,
    dropIntoEditor: { enabled: false },
    pasteAs: { enabled: false },
    stickyScroll: { enabled: false },
    links: false,
    occurrencesHighlight: 'off',
    selectionHighlight: false,
    scrollBeyondLastColumn: 3,
    renderValidationDecorations: 'off',
    editContext: false,
  })
}
