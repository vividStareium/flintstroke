import { createHash } from 'node:crypto'
import { readFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { posix } from 'node:path'
import { unzipSync, zipSync } from 'fflate'

// Build a local source snapshot from the public project files. Internal planning,
// desktop verification profiles and local release history stay in the workspace.
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const name = pkg.brandEnglish + '-' + pkg.version + '-source'
const files = [
  '.gitattributes',
  '.gitignore',
  '.prettierrc.json',
  'index.html',
  'tutorial.html',
  'package.json',
  'package-lock.json',
  'playwright.config.ts',
  'tsconfig.json',
  'vite.config.ts',
  'README.md',
  'README.en.md',
  'README.zh-CN.md',
  'README.ru.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'docs/flint-format.md',
  'docs/examples/prefix-step.flint',
  'scripts/check-i18n.mjs',
  'scripts/export-icons.mjs',
  'scripts/portable.ps1',
  'scripts/package.mjs',
  'scripts/release-layout.mjs',
  'scripts/source-archive.mjs',
  'scripts/windows-brand.mjs',
  'tests/fixtures/fenwick.cpp',
]
if (existsSync('LICENSE')) files.push('LICENSE')
for (const [folder, include] of [
  ['.github', /\.(?:yml|md)$/],
  ['brand', /\.(?:ico|svg|png|md)$/],
  ['docs/showcase', /^(?:flintstroke\.gif|(?:examples|stats|auto|score)\.png)$/],
  ['e2e', /\.ts$/],
  ['electron', /\.(?:cjs|json)$/],
  ['locales', /\.json$/],
  ['src', /\.(?:ts|css)$/],
  ['tests', /\.test\.ts$/],
]) {
  for (const file of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (file.isFile() && include.test(file.name))
      files.push((file.parentPath + '/' + file.name).replaceAll('\\', '/'))
  }
}
const entries = {}
for (const file of files.sort()) {
  if (posix.isAbsolute(file) || file.includes('..') || !statSync(file).isFile()) throw Error(file)
  entries[name + '/' + file] = readFileSync(file)
}
// Check relative links against the archive itself so a developer's extra local files cannot hide omissions.
for (const [path, data] of Object.entries(entries)) {
  if (!path.endsWith('.md')) continue
  for (const [, link] of data.toString('utf8').matchAll(/\]\(([^)]+)\)/g)) {
    const dest = link.split('#')[0]
    if (!dest || /^https?:\/\//.test(dest)) continue
    const key = posix.join(posix.dirname(path), dest).replace(/\/$/, '')
    if (!(key in entries) && !Object.keys(entries).some((k) => k.startsWith(key + '/')))
      throw Error('Missing link in ' + path + ' to ' + link)
  }
}
mkdirSync('release', { recursive: true })
const file = 'release/' + name + '.zip'
writeFileSync(file, zipSync(entries), { flag: 'wx' })
const bytes = readFileSync(file)
const restored = unzipSync(bytes)
for (const [key, content] of Object.entries(entries))
  if (!content.equals(restored[key])) throw Error('Archive mismatch at ' + key)
const digest = createHash('sha256').update(bytes).digest('hex').toUpperCase()
writeFileSync(file + '.sha256', digest + ' *' + name + '.zip\r\n', { flag: 'wx' })
console.log(files.length + ' project files verified, ' + bytes.length + ' bytes, SHA-256 ' + digest)
