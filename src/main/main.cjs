const { app, BrowserWindow, dialog, ipcMain, desktopCapturer, session, shell } = require('electron');
const { promises: fs } = require('node:fs');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { ORIGIN, MEDIA_EXT, installProtocol } = require('./studio-protocol.cjs');
const page = ORIGIN + '/index.html';
let win, settings = {}, project = null, recording = null, closing = false, closeAllowed = false;
let diskQueue = Promise.resolve();
app.setAppUserModelId('de.crazybatto.capturestudio');

function stored(name) { return path.join(app.getPath('userData'), name + '.json'); }
async function readJson(name, fallback) {
  try { return JSON.parse(await fs.readFile(stored(name), 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') console.warn('Einstellungen konnten nicht gelesen werden:', name, error.message);
    return fallback;
  }
}
function saveJson(name, value) {
  const snapshot = JSON.stringify(value);
  const target = stored(name);
  const write = diskQueue.then(async () => {
    await fs.mkdir(path.dirname(target), { recursive: true });
    const temp = target + '.tmp';
    await fs.writeFile(temp, snapshot, 'utf8');
    await fs.rename(temp, target);
  });
  diskQueue = write.catch(() => {});
  return write;
}
function outputFolder() {
  return settings.outputDirectory || path.join(app.getPath('videos'), 'Crazy_Batto Capture Studio');
}
function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== page) throw Error('Unbekannter Aufrufer.');
    return fn(...args);
  });
}
function permission(web, kind) {
  return Boolean(win && web === win.webContents && ['media', 'display-capture'].includes(kind));
}
function installCapture() {
  const ses = session.defaultSession;
  ses.setPermissionCheckHandler((web, kind) => permission(web, kind));
  ses.setPermissionRequestHandler((web, kind, callback) => callback(permission(web, kind)));
  // Windows supplies loopback together with a display stream. Only its audio enters the mix.
  ses.setDisplayMediaRequestHandler(async (request, callback) => {
    if (!win || request.frame !== win.webContents.mainFrame || !request.audioRequested) return callback({});
    try {
      const monitors = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      callback(monitors.length ? { video: monitors[0], audio: 'loopback' } : {});
    } catch { callback({}); }
  });
}
handle('studio:load', () => ({ project, outputDirectory: outputFolder() }));
handle('studio:save', async value => {
  if (value?.version !== 1 || !Array.isArray(value.scenes) || !value.scenes.length || JSON.stringify(value).length > 4000000) throw Error('Das Szenenlayout ist ungültig oder zu groß.');
  await saveJson('scene-project', value);
  project = value;
});
handle('capture:sources', async () => {
  const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } });
  const self = win.getMediaSourceId?.();
  return sources.filter(s => s.id !== self).map(s => ({ id: s.id, name: s.name, displayId: s.display_id }));
});
handle('studio:media', async type => {
  const extensions = MEDIA_EXT[type];
  if (!extensions) throw Error('Unbekannter Medientyp.');
  const result = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: type === 'image' ? 'Bild oder Banner' : 'Video', extensions }] });
  if (result.canceled) return null;
  const file = result.filePaths[0];
  if (!extensions.includes(path.extname(file).slice(1).toLowerCase())) throw Error('Dieses Dateiformat wird nicht unterstützt.');
  const existing = Object.entries(settings.assets).find(([, v]) => v === file);
  const id = existing ? existing[0] : randomUUID();
  settings.assets[id] = file;
  await saveJson('settings', settings);
  return { asset: id, name: path.basename(file) };
});
handle('capture:choose-folder', async () => {
  const result = await dialog.showOpenDialog(win, { title: 'Aufnahmeordner wählen', defaultPath: outputFolder(), properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled) return null;
  settings.outputDirectory = result.filePaths[0];
  await saveJson('settings', settings);
  return outputFolder();
});
handle('capture:open-folder', async () => {
  const folder = outputFolder();
  await fs.mkdir(folder, { recursive: true });
  const error = await shell.openPath(folder);
  if (error) throw Error(error);
});
function cleanTitle(value) {
  return String(value || '').normalize('NFKC').replace(/[<>:"|?*\\/\x00-\x1f]/g, '').trim().slice(0, 64).replace(/[. ]+$/g, '') || 'Aufnahme';
}
function timestamp() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
}

handle('capture:start-file', async ({ title, extension }) => {
  if (recording) throw Error('Eine Aufnahme ist bereits geöffnet.');
  const folder = outputFolder();
  const base = timestamp() + '_' + cleanTitle(title);
  const sessionFile = { handle: null, file: '' };
  recording = sessionFile;
  try {
    await fs.mkdir(folder, { recursive: true });
    for (let i = 0; i < 1000; i++) {
      sessionFile.file = path.join(folder, base + (i ? '_' + i : '') + (extension === 'mp4' ? '.mp4' : '.webm'));
      try { sessionFile.handle = await fs.open(sessionFile.file, 'wx'); break; }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    }
    if (!sessionFile.handle) throw Error('Kein freier Dateiname verfügbar.');
    return sessionFile.file;
  } catch (error) { recording = null; throw error; }
});
handle('capture:chunk', async chunk => {
  if (!recording?.handle) throw Error('Keine geöffnete Aufnahmedatei.');
  await recording.handle.writeFile(Buffer.from(chunk));
});
async function finishFile() {
  const file = recording;
  if (!file?.handle) return null;
  try {
    try { await file.handle.sync(); } finally { await file.handle.close(); }
    const stat = await fs.stat(file.file);
    if (!stat.size) { await fs.unlink(file.file); throw Error('Der Encoder hat keine Videodaten geliefert. Wähle ein anderes Dateiformat.'); }
    return { path: file.file, size: stat.size };
  } finally { recording = null; }
}
handle('capture:finish', finishFile);
handle('studio:ready-to-close', async () => {
  await diskQueue;
  closeAllowed = true;
  win?.close();
});
function createWindow() {
  win = new BrowserWindow({
    show: false, width: 1460, height: 940, minWidth: 920, minHeight: 660, backgroundColor: '#111215',
    title: 'Crazy_Batto Capture Studio', icon: path.join(__dirname, '../../assets/brand.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true,
      nodeIntegration: false, backgroundThrottling: false }
  });
  win.removeMenu();
  win.once('ready-to-show', () => win?.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('close', event => {
    if (closeAllowed || win.webContents.isCrashed() || win.webContents.getURL() !== page) return;
    event.preventDefault();
    if (!closing) { closing = true; win.webContents.send('studio:closing'); }
  });
  win.webContents.once('render-process-gone', () => { closeAllowed = true; finishFile().catch(() => {}).finally(() => win?.close()); });
  win.on('closed', () => { win = null; });
  win.loadURL(page);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.whenReady().then(async () => {
    settings = await readJson('settings', {}) || {};
    settings.assets = settings.assets || {};
    project = await readJson('scene-project', null);
    installProtocol(id => settings.assets[id]);
    installCapture();
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}

