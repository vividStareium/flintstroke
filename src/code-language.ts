import registry from '../electron/code-languages.json'

export type CodeLanguage = keyof typeof registry
export const languages = Object.keys(registry) as CodeLanguage[]
export const isCodeLanguage = (value: unknown): value is CodeLanguage =>
  typeof value === 'string' && Object.hasOwn(registry, value)
// A v1 template/record was always trained with the C++ engine, regardless of file name.
export const languageOf = (item: { language?: CodeLanguage }): CodeLanguage =>
  isCodeLanguage(item.language) ? item.language : 'cpp'
export const codeLabel = (id: CodeLanguage) => registry[id].label
export const fileLanguage = (name: string) => {
  const suffix = /\.([a-z0-9]+)$/i.exec(name.trim())?.[1]?.toLowerCase()
  return (suffix && languages.find((id) => registry[id].extensions.includes(suffix))) || undefined
}
export function fenceLanguage(label: string) {
  const value = label.toLowerCase()
  return languages.find((id) => id === value || (registry[id].aliases as string[]).includes(value))
}
export function optionsFor<T extends { loose: boolean }>(options: T, item: { language?: CodeLanguage }): T {
  return languageOf(item) === 'cpp' || !options.loose ? options : { ...options, loose: false }
}
