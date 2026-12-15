import { cpSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { buildLauncher, verifyLauncher } from './windows-brand.mjs'
import { resolve, join, basename, dirname } from 'node:path'
import { createRequire } from 'node:module'
import {
  pkg,
  executable as exe,
  folder,
  languages,
  guidePath,
  guideText,
  entryText,
  windowsText,
} from './release-layout.mjs'
const require = createRequire(import.meta.url)
if (process.platform !== 'win32') throw Error('This build targets Windows')
const binary = require('electron')
const to = resolve('release', process.argv[2] || folder)
if (!to.startsWith(resolve('release') + '\\')) throw Error('Unexpected package path')
if (existsSync(to))
  throw Error('Choose a fresh release name, e.g. node scripts/package.mjs Flintstroke-local')
const app = join(to, 'resources', 'app')
const title = pkg.brandEnglish
if (!existsSync('dist/index.html') || !existsSync('dist/tutorial.html'))
  throw Error('Run npm run build first')
const launcher = buildLauncher(binary, exe, 'brand/icon.ico', title, pkg.version)
console.log(verifyLauncher(exe, 'brand/icon.ico', title, pkg.version, launcher))
// Chromium will fall back to en-US for languages outside this build.
// Keep regional packs for the registered interface language families.
const uiFamilies = new Set(['en', ...Object.keys(languages).map((code) => code.split('-')[0])])
cpSync(resolve(binary, '..'), to, {
  recursive: true,
  filter: (p) => {
    if (basename(dirname(p)) === 'locales' && p.endsWith('.pak'))
      return uiFamilies.has(basename(p, '.pak').split('-')[0])
    return !p.endsWith('default_app.asar') && p !== binary
  },
})
writeFileSync(join(to, exe), launcher, { flag: 'wx' })
mkdirSync(app, { recursive: true })
for (const part of ['dist', 'electron', 'locales']) cpSync(part, join(app, part), { recursive: true })
cpSync('brand/icon.ico', join(app, 'brand', 'icon.ico'))
writeFileSync(
  join(app, 'package.json'),
  JSON.stringify({
    name: pkg.name,
    productName: pkg.productName,
    brandEnglish: pkg.brandEnglish,
    version: pkg.version,
    main: pkg.main,
  }),
)
writeFileSync(join(to, 'README.txt'), windowsText(entryText()))
for (const code of Object.keys(languages)) {
  mkdirSync(join(to, 'docs', code), { recursive: true })
  writeFileSync(join(to, guidePath(code)), windowsText(guideText(code)))
}
for (const name of Object.keys(pkg.dependencies)) {
  const path = 'node_modules/' + name
  if (name === 'fflate' || name === 'jsonc-parser') cpSync(path, join(app, path), { recursive: true })
  const f = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].find((f) => existsSync(join(path, f)))
  if (f) cpSync(join(path, f), join(to, name + '-LICENSE.txt'))
  const notices = join(path, 'ThirdPartyNotices.txt')
  if (existsSync(notices)) cpSync(notices, join(to, name + '-ThirdPartyNotices.txt'))
}
console.log(join(to, exe))
