import { language } from './i18n'
import mark from '../brand/mark.svg?inline'
import { productName, brandEnglish, version } from '../package.json'
import './brand.css'

export const windowTitle = () => (language === 'zh-CN' ? productName + ' · ' + brandEnglish : brandEnglish)
export const edition = brandEnglish + ' ' + version.replace(/\.0$/, '')
export const wordmark = () =>
  `<strong class="brand" title="${language === 'zh-CN' ? productName + ' · ' : ''}${edition}"><img width="24" height="24" alt="" draggable="false" src="${mark}">${language === 'zh-CN' ? productName : brandEnglish}</strong>`
