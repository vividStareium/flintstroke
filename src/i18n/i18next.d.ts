import 'i18next'

declare module 'i18next' {
  interface CustomTypeOptions {
    strictKeyChecks: true
    resources: {
      translation: {
        common: typeof import('../../locales/en/common.json')
        studio: typeof import('../../locales/en/studio.json')
        practice: typeof import('../../locales/en/practice.json')
        library: typeof import('../../locales/en/library.json')
        native: typeof import('../../locales/en/native.json')
        auto: typeof import('../../locales/en/auto.json')
        stats: typeof import('../../locales/en/stats.json')
        history: typeof import('../../locales/en/history.json')
        data: typeof import('../../locales/en/data.json')
        tour: typeof import('../../locales/en/tour.json')
        units: typeof import('../../locales/en/units.json')
      }
    }
  }
}
