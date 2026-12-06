const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('capture', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (value) => ipcRenderer.invoke('settings:save', value),
  getSources: () => ipcRenderer.invoke('capture:sources'),
  selectSource: (sourceId) => ipcRenderer.invoke('capture:select-source', sourceId),
  chooseOutputFolder: () => ipcRenderer.invoke('capture:choose-folder'),
  startFile: (value) => ipcRenderer.invoke('capture:start-file', value),
  writeChunk: (chunk) => ipcRenderer.invoke('capture:write-chunk', chunk),
  finishFile: () => ipcRenderer.invoke('capture:finish-file'),
  openFolder: (folder) => ipcRenderer.invoke('capture:open-folder', folder)
});