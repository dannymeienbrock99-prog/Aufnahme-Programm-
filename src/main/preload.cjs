const { contextBridge, ipcRenderer } = require('electron');
const invoke = channel => (...args) => ipcRenderer.invoke(channel, ...args);
contextBridge.exposeInMainWorld('capture', {
  load: invoke('studio:load'), save: invoke('studio:save'), sources: invoke('capture:sources'),
  chooseMedia: invoke('studio:media'), chooseFolder: invoke('capture:choose-folder'),
  openFolder: invoke('capture:open-folder'), startFile: invoke('capture:start-file'),
  writeChunk: invoke('capture:chunk'), finishFile: invoke('capture:finish'),
  onClosing: fn => { ipcRenderer.once('studio:closing', () => fn()); },
  readyToClose: invoke('studio:ready-to-close')
});

