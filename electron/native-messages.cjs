const languages = require('../locales/languages.json')
const fallback = require('../locales/en/native.json')
let messages = require('../locales/zh-CN/native.json')

function setLanguage(language) {
  if (!Object.hasOwn(languages, language)) throw Error('Unsupported locale')
  messages = require('../locales/' + language + '/native.json')
}
function message(key) {
  return messages[key] ?? fallback[key]
}

class StoreError extends Error {
  constructor(code) {
    super(message(code))
    this.code = code
  }
}
module.exports = { setLanguage, message, StoreError }
