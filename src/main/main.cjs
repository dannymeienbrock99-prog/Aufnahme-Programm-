const { app, BrowserWindow, dialog, ipcMain, desktopCapturer, session, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const APP_ID = 'de.crazybatto.capturestudio';
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
let mainWindow;
let settings = {};
let selectedSourceId = '';
let fileHandle = null;
let activeFilePath = '';
let closingForFile = false;

app.setAppUserModelId(APP_ID);

function readSettings() {
  try {
    settings = JSON.parse(require('node:fs').readFileSync(SETTINGS_FILE(), 'utf8'));
  } catch {
    settings = {};
  }
}

async function writeSettings() {
  await fs.mkdir(path.dirname(SETTINGS_FILE()), { recursive: true });
  await fs.writeFile(SETTINGS_FILE(), JSON.stringify(settings, null, 2), 'utf8');
}

function defaultOutputDirectory() {
  return settings.outputDirectory || path.join(app.getPath('videos'), 'Crazy_Batto Capture Studio');
}

function cleanFilename(value) {
  const cleaned = String(value || '').normalize('NFKC')
    .replace(/[<>:"|?*]/g, '')
    .replace(/[\\/]/g, '')
    .replace(/[\x00-\x1f]/g, '')
    .replace(/[. ]+$/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 64);
  return cleaned || 'Aufnahme';
}

function timestamp() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
    '_' + pad(date.getHours()) + '-' + pad(date.getMinutes()) + '-' + pad(date.getSeconds());
}

function configureCapturePermissions() {
  const currentSession = session.defaultSession;
  currentSession.setPermissionCheckHandler((webContents, permission) => {
    return Boolean(mainWindow && webContents === mainWindow.webContents &&
      (permission === 'media' || permission === 'display-capture'));
  });
  currentSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const trustedWindow = Boolean(mainWindow && webContents === mainWindow.webContents);
    callback(trustedWindow && (permission === 'media' || permission === 'display-capture'));
  });
  currentSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      if (!request.videoRequested || !selectedSourceId) return callback(null);
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 180 }
      });
      const source = sources.find((item) => item.id === selectedSourceId);
      if (!source) return callback(null);
      const streams = { video: source };
      if (process.platform === 'win32' && request.audioRequested) streams.audio = 'loopback';
      callback(streams);
    } catch {
      callback(null);
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 920,
    minWidth: 1050,
    minHeight: 720,
    backgroundColor: '#0a0c10',
    title: 'Crazy_Batto Capture Studio',
    icon: path.join(__dirname, '../../assets/brand.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.handle('settings:get', () => ({
  outputDirectory: defaultOutputDirectory()
}));

ipcMain.handle('settings:save', async (_event, data = {}) => {
  if (typeof data.outputDirectory === 'string' && data.outputDirectory.trim()) {
    settings.outputDirectory = path.resolve(data.outputDirectory.trim());
  }
  await writeSettings();
  return { outputDirectory: defaultOutputDirectory() };
});

ipcMain.handle('capture:sources', async () => {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 360, height: 202 },
    fetchWindowIcons: true
  });
  return sources.map((source) => ({
    id: source.id,
    name: source.name,
    thumbnail: source.thumbnail.isEmpty() ? '' : source.thumbnail.toDataURL()
  }));
});

ipcMain.handle('capture:select-source', (_event, sourceId) => {
  selectedSourceId = String(sourceId || '');
  return Boolean(selectedSourceId);
});

ipcMain.handle('capture:choose-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Aufnahmeordner auswählen',
    defaultPath: defaultOutputDirectory(),
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return null;
  settings.outputDirectory = path.resolve(result.filePaths[0]);
  await writeSettings();
  return settings.outputDirectory;
});

ipcMain.handle('capture:start-file', async (_event, data = {}) => {
  if (fileHandle) throw new Error('Es läuft bereits eine Aufnahme.');
  const directory = path.resolve(String(data.outputDirectory || defaultOutputDirectory()));
  const extension = data.extension === 'mp4' ? 'mp4' : 'webm';
  const base = timestamp() + '_' + cleanFilename(data.title);
  await fs.mkdir(directory, { recursive: true });
  for (let index = 0; index < 100; index += 1) {
    const suffix = index ? '_' + index : '';
    const candidate = path.join(directory, base + suffix + '.' + extension);
    try {
      fileHandle = await fs.open(candidate, 'wx');
      activeFilePath = candidate;
      return { filePath: candidate };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  throw new Error('Es konnte kein freier Dateiname angelegt werden.');
});

ipcMain.handle('capture:write-chunk', async (_event, chunk) => {
  if (!fileHandle) throw new Error('Die Aufnahmedatei ist nicht geöffnet.');
  const bytes = chunk instanceof ArrayBuffer
    ? Buffer.from(new Uint8Array(chunk))
    : Buffer.from(chunk);
  if (bytes.length) await fileHandle.writeFile(bytes);
  return bytes.length;
});

ipcMain.handle('capture:finish-file', async () => {
  if (!fileHandle) return { filePath: activeFilePath, size: 0 };
  const handle = fileHandle;
  const filePath = activeFilePath;
  fileHandle = null;
  activeFilePath = '';
  await handle.sync();
  await handle.close();
  const stat = await fs.stat(filePath);
  return { filePath, size: stat.size };
});

ipcMain.handle('capture:open-folder', async (_event, folder) => {
  const target = path.resolve(String(folder || defaultOutputDirectory()));
  await fs.mkdir(target, { recursive: true });
  return shell.openPath(target);
});

app.whenReady().then(() => {
  readSettings();
  configureCapturePermissions();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', (event) => {
  if (!fileHandle || closingForFile) return;
  event.preventDefault();
  closingForFile = true;
  const handle = fileHandle;
  fileHandle = null;
  handle.sync().catch(() => {}).finally(() => handle.close().catch(() => {})).finally(() => app.quit());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});