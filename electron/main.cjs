const { message, setLanguage, StoreError } = require('./native-messages.cjs')
const { app, BrowserWindow, ipcMain, Menu, dialog, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { productName, brandEnglish } = require('../package.json')
const { openStore } = require('./store.cjs')
const { unpack } = require('./archive.cjs')
const { exchange, editorSettings } = require('./exchange.cjs')
const testing = !!process.env.TYPETEST_TEST_DIR
if (testing) {
  app.setPath('userData', process.env.TYPETEST_TEST_DIR)
  app.commandLine.appendSwitch('force-device-scale-factor', '1')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
}
app.setName(productName)
// Keep the existing profile and Chromium storage after the public rename.
if (!testing) app.setPath('userData', path.join(app.getPath('appData'), 'TypeTest'))
app.whenReady().then(() => {
  const dir = app.getPath('userData')
  const preferences = testing
    ? [process.env.TYPETEST_SYSTEM_LANGUAGE || 'zh-CN']
    : app.getPreferredSystemLanguages()
  const language = require('./language.cjs').languagePreference(dir, preferences)
  setLanguage(language.current)
  const store = openStore(path.join(dir, 'typetest.db'))
  let bundle
  app.on('will-quit', () => store.close())
  const allowed = [
    'state',
    'version',
    'saveTemplates',
    'removeTemplate',
    'config',
    'saveRun',
    'replay',
    'changeRun',
  ]
  async function execute(key, ...args) {
    if (key === 'readEditor') return editorSettings(win, args[0] === true, testing)
    if (['scorePNG', 'copyScore', 'writeExercise'].includes(key)) return exchange(win, key, args[0], testing)
    if (key === 'path') {
      await fs.access(dir, fs.constants.R_OK | fs.constants.W_OK)
      return { dir, ...store.archive.totals() }
    }
    if (key === 'folder') return shell.openPath(dir)
    if (key === 'archive' || key === 'sources') {
      const name = brandEnglish + '-' + key + '-' + Date.now() + '.zip'
      const file = testing
        ? path.join(dir, name)
        : (
            await dialog.showSaveDialog(win, {
              defaultPath: name,
              filters: [{ name: message('backup'), extensions: ['zip'] }],
            })
          ).filePath
      if (!file) return null
      const buffer = key === 'archive' ? store.archive.make(args[0]) : store.archive.sources()
      if (key === 'archive') unpack(buffer)
      await fs.writeFile(file, buffer)
      return { file, bytes: buffer.length }
    }
    if (key === 'inspect') {
      bundle = undefined
      const data = unpack(args[0])
      bundle = data
      return store.archive.inspect(bundle, args[1] === true)
    }
    if (key === 'restore') {
      if (!bundle) throw new StoreError('reselect')
      const result = store.archive.restore(bundle, args[0] === true)
      bundle = undefined
      return result
    }
    if (key === 'clearPreview') {
      bundle = undefined
      return
    }
    if (key === 'exportReplay') {
      const name = brandEnglish + '-' + Date.now() + '.json'
      const file = testing
        ? path.join(app.getPath('userData'), name)
        : (
            await dialog.showSaveDialog(win, {
              defaultPath: name,
              filters: [{ name: message('replay'), extensions: ['json'] }],
            })
          ).filePath
      if (file) await fs.writeFile(file, JSON.stringify(args[0]))
      return !!file
    }
    if (!allowed.includes(key)) throw new StoreError('operation')
    return store[key](...args)
  }
  // Error codes cross IPC intact. Do not expose native paths or stack traces.
  ipcMain.handle('store', async (_event, key, ...args) => {
    try {
      if (_event.senderFrame !== win.webContents.mainFrame) throw new StoreError('operation')
      return await execute(key, ...args)
    } catch (error) {
      if (error instanceof StoreError) return { storeError: error.code }
      console.warn('Local operation failed', key, error.code || error.name)
      return { storeError: key === 'inspect' ? 'invalidBackup' : 'operationFailed' }
    }
  })
  ipcMain.handle('language', (event, code) => {
    if (event.senderFrame !== win.webContents.mainFrame) throw Error(message('operation'))
    language.select(code)
    setLanguage(language.current)
  })
  Menu.setApplicationMenu(null)
  const win = new BrowserWindow({
    title: productName + ' · ' + brandEnglish,
    icon: path.join(__dirname, '..', 'brand', 'icon.ico'),
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    useContentSize: true,
    show: false,
    backgroundColor: '#282c34',
    webPreferences: {
      additionalArguments: ['--ui-language=' + language.current],
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  ipcMain.on('frame', (e, action) => {
    if (e.sender !== win.webContents) return
    if (action === 'close') win.close()
    if (action === 'min') win.minimize()
    if (action === 'max') win.isMaximized() ? win.unmaximize() : win.maximize()
  })
  win.once('ready-to-show', () => {
    if (process.argv.includes('--smoke-test')) {
      win.webContents
        .executeJavaScript(
          "new Promise(resolve=>setTimeout(()=>resolve(Boolean(document.querySelector('header') && document.querySelector('main'))),700))",
        )
        .then((ok) => {
          console.log(brandEnglish + ' startup', ok ? 'PASS' : 'FAIL')
          app.exit(ok ? 0 : 1)
        })
    } else if (!testing) win.show()
  })
  win.loadFile(path.join(__dirname, '../dist/index.html'))
})
app.on('window-all-closed', () => app.quit())
