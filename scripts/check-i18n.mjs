import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseTree } from 'jsonc-parser'

const problems = []
const read = (file) => readFileSync(file, 'utf8')
const report = (path, issue) => problems.push(path + ' — ' + issue)

function dictionary(file) {
  const text = read(file)
  const data = JSON.parse(text)
  const tree = parseTree(text)
  if (tree.type !== 'object') throw Error(file + ' must contain an object')
  const seen = new Set()
  for (const property of tree.children) {
    const key = property.children[0].value
    if (seen.has(key)) report(file, 'duplicate key ' + key)
    seen.add(key)
  }
  return data
}

function placeholders(file, key, message) {
  const context = file + '/' + key
  if (typeof message !== 'string' || !message.trim()) {
    report(context, 'expected a nonempty string')
    return []
  }
  // Catalogs are plain text. The UI owns all markup, including tour emphasis.
  if (/[<>"]|\$t\(/.test(message)) report(context, 'use plain text and typographic quotation marks')
  const names = []
  const rest = message.replace(/\{\{([a-zA-Z]\w*)\}\}/g, (_, name) => {
    names.push(name)
    return ''
  })
  if (/[{}]/.test(rest)) report(context, 'malformed interpolation')
  return names.sort().join(',')
}

function checkSet(file, expected, actual) {
  for (const key of expected) if (!actual.includes(key)) report(file, 'missing ' + key)
  for (const key of actual) if (!expected.includes(key)) report(file, 'unexpected ' + key)
}

const registry = dictionary('locales/languages.json')
const codes = Object.keys(registry)
const folders = readdirSync('locales', { withFileTypes: true })
  .filter((item) => item.isDirectory())
  .map((item) => item.name)
checkSet('locales/languages.json', folders, codes)
const catalogs = (code) => readdirSync(join('locales', code)).filter((file) => file.endsWith('.json'))
const reference = catalogs('en')
const english = Object.fromEntries(reference.map((file) => [file, dictionary(join('locales', 'en', file))]))
const typeMap = read('src/i18n/i18next.d.ts')
for (const file of reference) {
  if (!typeMap.includes('/en/' + file)) report(file, 'register the namespace in src/i18n/i18next.d.ts')
}

let total = 0
const badges = new Set()
for (const code of codes) {
  const { locale, name, badge } = registry[code]
  if (typeof badge !== 'string' || !/^[\p{L}0-9]{1,3}$/u.test(badge) || badges.has(badge))
    report(code, 'expected a unique short language badge')
  badges.add(badge)
  if (
    !name?.trim() ||
    /[<>"&]/.test(name) ||
    !locale ||
    Intl.getCanonicalLocales(code)[0] !== code ||
    new Intl.Locale(code).language !== new Intl.Locale(locale).language
  )
    report(code, 'check the language code, native name and formatting locale')
  const forms = new Intl.PluralRules(locale).resolvedOptions().pluralCategories
  const files = catalogs(code)
  checkSet(code, reference, files)
  for (const file of reference) {
    if (!files.includes(file)) continue
    const base = english[file]
    const path = join('locales', code, file)
    const actual = code === 'en' ? base : dictionary(path)
    // Chinese needs only "other". The language's CLDR rules determine the full set.
    const expected = Object.keys(base)
      .filter((key) => !key.endsWith('_one'))
      .flatMap((key) => (key.endsWith('_other') ? forms.map((form) => key.slice(0, -5) + form) : [key]))
    checkSet(path, expected, Object.keys(actual))
    for (const [key, message] of Object.entries(actual)) {
      if (!/^[a-z][\w]*$/.test(key)) report(path, 'unexpected key ' + key)
      const sourceKey = key.replace(/_(zero|one|two|few|many)$/, '_other')
      if (!Object.hasOwn(base, sourceKey)) continue
      const original = placeholders('en/' + file, sourceKey, base[sourceKey])
      if (placeholders(path, key, message) !== original)
        report(path + '/' + key, 'expected placeholders ' + original)
      if ((code === 'en' || code === 'ru') && /\p{Script=Han}/u.test(message))
        report(path + '/' + key, 'untranslated text')
      total++
    }
  }
}

// Legacy identifiers are isolated in the v1 persistence contract.
for (const dir of ['src', 'electron']) {
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!/\.(ts|css|cjs)$/.test(name) || name === 'schema-v1.ts') continue
    const path = join(dir, name)
    read(path)
      .split('\n')
      .forEach((line, i) => {
        if (/[\p{Script=Han}\p{Script=Cyrillic}]/u.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line))
          report(path + '#' + (i + 1), 'move user-facing text to locales')
      })
  }
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exitCode = 1
} else
  console.log(
    'Localization OK',
    codes.join(', '),
    reference.length,
    'catalogs per language,',
    total,
    'messages including plural forms',
  )
