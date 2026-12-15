import { createInstance } from 'i18next'
import { isLanguage, languages, resources, supported, type Language } from './resources'
export { isLanguage, type Language } from './resources'

const i18n = createInstance()

function initialLanguage(): Language {
  if (typeof window === 'undefined') return 'zh-CN'
  const requested = window.desktop?.language ?? new URLSearchParams(location.search).get('lang')
  return isLanguage(requested) ? requested : 'zh-CN'
}

export let language: Language = initialLanguage()
void i18n.init({
  lng: language,
  fallbackLng: 'en',
  supportedLngs: supported,
  load: 'currentOnly',
  resources,
  initAsync: false,
  returnEmptyString: false,
  interpolation: { escapeValue: true, skipOnVariables: true },
})
export const tr = i18n.t.bind(i18n)
export const locale = () => languages[language].locale
export const dateTime = (time: number) =>
  new Intl.DateTimeFormat(locale(), {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(time)
export const lines = (count: number) => tr('units.lines', { count })

// No async loader is registered. Both the workbench and the isolated tour
// can re-render immediately without serializing or replacing editor models.
export function applyLanguage(code: Language) {
  if (!isLanguage(code)) return
  language = code
  void i18n.changeLanguage(code)
  if (typeof document !== 'undefined') document.documentElement.lang = code
}
applyLanguage(language)
