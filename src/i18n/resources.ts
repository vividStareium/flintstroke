import type { Resource } from 'i18next'
import languages from '../../locales/languages.json'

export type Language = keyof typeof languages
export const supported = Object.keys(languages) as Language[]
export function isLanguage(code: unknown): code is Language {
  return typeof code === 'string' && Object.hasOwn(languages, code)
}

// Every locale ships in the bundle. Loading a screen never needs the network.
const files = import.meta.glob<Record<string, string>>('../../locales/*/*.json', {
  import: 'default',
  eager: true,
})
export const resources = Object.fromEntries(
  supported.map((language) => {
    const prefix = '../../locales/' + language + '/'
    const translation = Object.fromEntries(
      Object.entries(files)
        .filter(([path]) => path.startsWith(prefix))
        .map(([path, messages]) => [path.slice(prefix.length, -5), messages]),
    )
    return [language, { translation }]
  }),
) satisfies Resource
export { languages }
