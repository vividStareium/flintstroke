const { dialog, app, clipboard, nativeImage } = require('electron')
const { readFile, writeFile, stat } = require('node:fs/promises')
const { join } = require('node:path')
const { parse } = require('jsonc-parser')
const { StoreError } = require('./native-messages.cjs')
const supported = [
  'fontFamily',
  'fontSize',
  'lineHeight',
  'tabSize',
  'insertSpaces',
  'detectIndentation',
  'autoIndent',
  'autoClosingBrackets',
  'autoClosingQuotes',
  'cursorStyle',
]

// Return only supported editor properties. Never forward the settings document,
// extension data or any file name to the renderer.
async function editorSettings(win, select, testing) {
  const root = app.getPath(testing ? 'userData' : 'appData')
  let file = join(root, 'Code', 'User', 'settings.json')
  if (select && !testing) {
    const { filePaths } = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'VS Code', extensions: ['json', 'jsonc'] }],
    })
    if (!filePaths.length) return null
    file = filePaths[0]
  }
  const info = await stat(file).catch(() => null)
  if (!info?.isFile() || info.size > 2 * 1024 * 1024) return {}
  const errors = []
  const raw = parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''), errors, {
    allowTrailingComma: true,
  })
  if (errors.length || !raw || typeof raw !== 'object') return {}
  const result = {}
  for (const key of supported) {
    const value = raw['editor.' + key]
    if (['string', 'number', 'boolean'].includes(typeof value)) result[key] = value
  }
  return result
}

async function exchange(win, action, input, testing) {
  const png = action === 'scorePNG' || action === 'copyScore'
  const ext = png ? 'png' : 'flint'
  let data
  if (png) {
    if (!(input instanceof ArrayBuffer) || input.byteLength > 8 * 1024 * 1024)
      throw new StoreError('operationFailed')
    data = Buffer.from(input)
    const image = nativeImage.createFromBuffer(data)
    const { width, height } = image.getSize()
    if (width !== 1200 || height !== 630) throw new StoreError('operationFailed')
    if (action === 'copyScore') {
      if (testing) await writeFile(join(app.getPath('userData'), 'clipboard.png'), image.toPNG())
      else clipboard.writeImage(image)
      return true
    }
  } else {
    if (action !== 'writeExercise' || typeof input !== 'string' || Buffer.byteLength(input) > 2 * 1024 * 1024)
      throw new StoreError('invalidTemplate')
    data = Buffer.from(input)
  }
  const name = 'Flintstroke-' + (png ? 'score' : 'exercise') + '-' + Date.now() + '.' + ext
  const file = testing
    ? join(app.getPath('userData'), name)
    : (
        await dialog.showSaveDialog(win, {
          defaultPath: name,
          filters: [{ name: png ? 'PNG' : 'Flintstroke', extensions: [ext] }],
        })
      ).filePath
  if (!file) return false
  await writeFile(file, data)
  return true
}
module.exports = { exchange, editorSettings }
