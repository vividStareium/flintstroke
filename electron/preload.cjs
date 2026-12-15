const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('desktop', {
  language: process.argv.find((arg) => arg.startsWith('--ui-language='))?.split('=')[1],
  setLanguage: (code) => ipcRenderer.invoke('language', code),
  store: (key, ...args) => ipcRenderer.invoke('store', key, ...args),
  frame: (action) => ipcRenderer.send('frame', action),
})
