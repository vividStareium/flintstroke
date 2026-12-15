const { existsSync, readFileSync, writeFileSync, renameSync } = require('node:fs')
const { join } = require('node:path')
const languages = require('../locales/languages.json')

function matchSystem(preferences) {
  const supported = Object.keys(languages)
  for (const tag of preferences) {
    const language = tag.replaceAll('_', '-').toLowerCase()
    const match =
      supported.find((code) => code.toLowerCase() === language) ??
      supported.find((code) => code.split('-')[0] === language.split('-')[0])
    if (match) return match
  }
  return 'en'
}

// UI preferences do not belong to training data. An imported backup, even a
// complete restore, must never change the language of the surrounding UI.
function languagePreference(dir, preferences) {
  const file = join(dir, 'ui-language.txt')
  let current
  try {
    current = readFileSync(file, 'utf8').trim()
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('Cannot read language preference', err.code)
  }
  function select(code) {
    if (typeof code !== 'string' || !Object.hasOwn(languages, code)) throw Error('Unsupported locale')
    writeFileSync(file + '.tmp', code)
    renameSync(file + '.tmp', file)
    current = code
  }
  if (!Object.hasOwn(languages, current)) {
    current = existsSync(join(dir, 'typetest.db')) ? 'zh-CN' : matchSystem(preferences)
    try {
      select(current)
    } catch (err) {
      console.warn('Cannot save language preference', err.code)
    }
  }
  return {
    get current() {
      return current
    },
    select,
  }
}

module.exports = { languagePreference }
