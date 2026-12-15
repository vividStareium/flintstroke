import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
export const pkg = readJson('package.json')
export const languages = readJson('locales/languages.json')

// The Windows entry point is stable across UI languages and upgrades.
export const executable = pkg.brandEnglish + '.exe'
export const folder = [pkg.brandEnglish, pkg.version, 'win', process.arch].join('-')
export const guidePath = (code) => join('docs', code, 'README.txt')
const manual = (code) => join('docs', 'guide', code + '.md')

export function guideText(code) {
  const userGuide = readFileSync(manual(code), 'utf8').trim()
  if (!userGuide) throw Error('Missing guide in ' + manual(code))
  return (
    pkg.brandEnglish +
    ' ' +
    pkg.version +
    '\n\n' +
    userGuide.replaceAll('`', '').replaceAll('**', '').replace(/^#+ /gm, '') +
    '\n'
  )
}

export function entryText() {
  const codes = Object.keys(languages)
  const links = codes.map((code) => languages[code].name + '    ' + guidePath(code))
  const starts = codes.map((code) => {
    const paragraph = guideText(code)
      .split(/\r?\n\s*\r?\n/)
      .find((p) => p.includes(executable))
    if (!paragraph) throw Error('Missing launch instructions in ' + manual(code))
    return paragraph
  })
  return [
    pkg.brandEnglish + ' ' + pkg.version + '   /   ' + executable,
    '',
    ...links,
    '',
    starts.join('\n\n'),
    '',
  ].join('\n')
}
export const windowsText = (text) => text.replace(/\r?\n/g, '\r\n')
