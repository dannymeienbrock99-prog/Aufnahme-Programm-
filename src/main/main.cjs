const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ObsController } = require('./obs-controller.cjs');
const { createCompanionServer } = require('./companion.cjs');

const APP_ID = 'de.crazybatto.capturestudio';
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
let mainWindow;
let preferences = {};
const obs = new ObsController();
let companion;

app.setAppUserModelId(APP_ID);

function readPreferences() {
  try { preferences = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')); }
  catch { preferences = {}; }
}

async function writePreferences() {
  await fsp.mkdir(path.dirname(SETTINGS_FILE()), { recursive: true });
  await fsp.writeFile(SETTINGS_FILE(), JSON.stringify(preferences, null, 2), 'utf8');
}

function encryptSecret(value) {
  if (!value) return null;
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows kann Zugangsdaten momentan nicht verschlüsselt speichern.');
  }
  return safeStorage.encryptString(String(value)).toString('base64');
}

function decryptSecret(value) {
  if (!value || !safeStorage.isEncryptionAvailable()) return '';
  try { return safeStorage.decryptString(Buffer.from(value, 'base64')); }
  catch { return ''; }
}

function readObsServerConfig() {
  const configPath = path.join(
    process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
    'obs-studio', 'plugin_config', 'obs-websocket', 'config.json'
  );
  try { return JSON.parse(fs.readFileSync(configPath, 'utf8')); }
  catch { return null; }
}

function resolveObsConnection({ port, password } = {}) {
  const config = readObsServerConfig();
  const savedPort = Number(preferences.obsPort || 0);
  const configuredPort = Number(config?.server_port || 0);
  const resolvedPort = Number(port || (savedPort && savedPort !== 4455 ? savedPort : configuredPort || savedPort || 4455));
  const storedPassword = decryptSecret(preferences.obsPasswordEncrypted);
  const configPassword = config?.auth_required ? String(config.server_password || '') : '';
  return { port: resolvedPort, password: password || storedPassword || configPassword, config };
}

function findObsExecutable() {
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean);
  const candidates = roots.map((root) => path.join(root, 'obs-studio', 'bin', '64bit', 'obs64.exe'));
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function formatObsConnectionError(error, config) {
  const message = String(error?.message || error || '');
  if (/auth|password|authentication|4009/i.test(message)) {
    return 'OBS hat das WebSocket-Passwort abgelehnt. Prüfe das Passwort in den OBS-WebSocket-Einstellungen.';
  }
  if (config?.server_enabled === false) {
    return 'Der OBS-WebSocket-Server ist ausgeschaltet. Aktiviere ihn in OBS unter Werkzeuge → WebSocket-Servereinstellungen.';
  }
  if (/ECONNREFUSED|ECONNRESET|ETIMEDOUT|connect failed|failed to connect|websocket error/i.test(message)) {
    return 'OBS Studio läuft noch nicht oder der WebSocket-Port antwortet nicht. Starte OBS; die App verbindet sich automatisch erneut.';
  }
  return message || 'OBS WebSocket-Verbindung fehlgeschlagen.';
}

function getDefaultOutputDirectory() {
  return preferences.outputDirectory || path.join(app.getPath('videos'), 'Crazy_Batto Capture Studio');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 980,
    minWidth: 1120,
    minHeight: 760,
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
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      if (url.startsWith('https://')) shell.openExternal(url);
    }
  });
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

function sanitizedSettings() {
  return {
    obsPort: Number(preferences.obsPort || 4455),
    outputDirectory: getDefaultOutputDirectory(),
    hasObsPassword: Boolean(preferences.obsPasswordEncrypted),
    streamServer: preferences.streamServer || '',
    hasStreamKey: Boolean(preferences.streamKeyEncrypted)
  };
}

ipcMain.handle('settings:get', () => sanitizedSettings());
ipcMain.handle('settings:save', async (_event, data = {}) => {
  if (Number.isInteger(Number(data.obsPort)) && Number(data.obsPort) > 0 && Number(data.obsPort) <= 65535) {
    preferences.obsPort = Number(data.obsPort);
  }
  if (typeof data.outputDirectory === 'string' && data.outputDirectory.trim()) {
    preferences.outputDirectory = path.resolve(data.outputDirectory.trim());
  }
  if (typeof data.obsPassword === 'string' && data.obsPassword.length) {
    preferences.obsPasswordEncrypted = encryptSecret(data.obsPassword);
  }
  if (data.clearObsPassword) preferences.obsPasswordEncrypted = null;
  if (typeof data.streamServer === 'string') preferences.streamServer = data.streamServer.trim();
  if (typeof data.streamKey === 'string' && data.streamKey.length) {
    preferences.streamKeyEncrypted = encryptSecret(data.streamKey);
  }
  if (data.clearStreamKey) preferences.streamKeyEncrypted = null;
  await writePreferences();
  return sanitizedSettings();
});

ipcMain.handle('dialog:folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Aufnahmeordner auswählen',
    defaultPath: getDefaultOutputDirectory(),
    properties: ['openDirectory', 'createDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('dialog:media', async (_event, kind) => {
  const filters = kind === 'image'
    ? [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }]
    : [{ name: 'Medien', extensions: ['mp4', 'mkv', 'mov', 'webm', 'mp3', 'wav', 'flac'] }];
  const result = await dialog.showOpenDialog(mainWindow, {
    title: kind === 'image' ? 'Bild auswählen' : 'Video oder Audiodatei auswählen',
    properties: ['openFile'],
    filters
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('obs:connect', async (_event, data = {}) => {
  const resolved = resolveObsConnection(data);
  const port = resolved.port;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Ungültiger OBS-WebSocket-Port.');
  if (typeof data.password === 'string' && data.password.length) {
    preferences.obsPasswordEncrypted = encryptSecret(data.password);
    preferences.obsPort = port;
    await writePreferences();
  } else if (data.port) {
    preferences.obsPort = port;
    await writePreferences();
  }
  try { return await obs.connect({ port, password: resolved.password }); }
  catch (error) {
    obs.lastError = formatObsConnectionError(error, resolved.config);
    throw new Error(obs.lastError);
  }
});

ipcMain.handle('obs:auto-connect', async () => {
  if (obs.connected) return obs.getState();
  const resolved = resolveObsConnection();
  obs.port = resolved.port;
  if (!Number.isInteger(resolved.port) || resolved.port < 1 || resolved.port > 65535) {
    obs.lastError = 'Der gespeicherte OBS-WebSocket-Port ist ungültig.';
    return obs.getState();
  }
  if (resolved.config?.server_enabled === false) {
    obs.lastError = formatObsConnectionError(null, resolved.config);
    return obs.getState();
  }
  try { return await obs.connect({ port: resolved.port, password: resolved.password }); }
  catch (error) {
    obs.lastError = formatObsConnectionError(error, resolved.config);
    return obs.getState();
  }
});

ipcMain.handle('obs:launch', async () => {
  const executable = findObsExecutable();
  if (!executable) throw new Error('OBS Studio wurde nicht unter „Program Files“ gefunden. Starte OBS bitte manuell.');
  const launchError = await shell.openPath(executable);
  if (launchError) throw new Error('OBS konnte nicht gestartet werden: ' + launchError);
  return { launched: true };
});

ipcMain.handle('obs:disconnect', () => obs.disconnect());
ipcMain.handle('obs:state', () => obs.getState());
ipcMain.handle('obs:preview', () => obs.getPreview());
ipcMain.handle('obs:create-scene', (_event, name) => obs.createScene(name));
ipcMain.handle('obs:set-scene', (_event, name) => obs.setScene(name));
ipcMain.handle('obs:device-options', (_event, sceneName, sourceType) => obs.getDeviceOptions(sceneName, sourceType));
ipcMain.handle('obs:add-source', (_event, data) => obs.addSource(data));
ipcMain.handle('obs:add-watermark', (_event, data) => obs.addWatermark(data));
ipcMain.handle('obs:set-volume', (_event, inputName, volume) => obs.setVolume(inputName, volume));
ipcMain.handle('obs:toggle-mute', (_event, inputName) => obs.toggleMute(inputName));
ipcMain.handle('obs:voice-chain', (_event, inputName) => obs.applyVoiceChain(inputName));

ipcMain.handle('obs:record-start', async (_event, data = {}) => {
  const outputDirectory = data.outputDirectory || getDefaultOutputDirectory();
  return obs.startRecording({ ...data, outputDirectory });
});
ipcMain.handle('obs:record-pause', () => obs.pauseRecording());
ipcMain.handle('obs:record-resume', () => obs.resumeRecording());
ipcMain.handle('obs:record-stop', () => obs.stopRecording());

ipcMain.handle('stream:save-settings', async (_event, data = {}) => {
  if (typeof data.server === 'string') preferences.streamServer = data.server.trim();
  if (typeof data.key === 'string' && data.key.length) preferences.streamKeyEncrypted = encryptSecret(data.key);
  await writePreferences();
  if (obs.connected && preferences.streamServer && preferences.streamKeyEncrypted) {
    await obs.setStreamSettings({
      server: preferences.streamServer,
      key: decryptSecret(preferences.streamKeyEncrypted)
    });
  }
  return { server: preferences.streamServer, hasKey: Boolean(preferences.streamKeyEncrypted), applied: obs.connected };
});

ipcMain.handle('stream:start', async () => {
  await obs.setStreamSettings({
    server: preferences.streamServer,
    key: decryptSecret(preferences.streamKeyEncrypted)
  });
  return obs.startStream();
});
ipcMain.handle('stream:stop', () => obs.stopStream());

ipcMain.handle('phone:enable', async () => companion.enableMobile());
ipcMain.handle('phone:disable', async () => companion.disableMobile());
ipcMain.handle('phone:info', () => companion.getMobileInfo());

async function dispatchRemote(action, payload = {}) {
  switch (action) {
    case 'start-recording':
      return obs.startRecording({
        title: payload.title || 'Handy-Aufnahme',
        outputDirectory: getDefaultOutputDirectory(),
        mode: payload.mode || 'landscape',
        width: payload.width || 1920,
        height: payload.height || 1080,
        fps: payload.fps || 60,
        encoder: 'current',
        format: 'mkv'
      });
    case 'pause-recording': return obs.pauseRecording();
    case 'resume-recording': return obs.resumeRecording();
    case 'stop-recording': return obs.stopRecording();
    case 'start-stream': return obs.startStream();
    case 'stop-stream': return obs.stopStream();
    case 'toggle-mic': {
      const current = await obs.getState();
      const firstAudio = (current.inputs || []).find((input) => /audio|wasapi|pulse|coreaudio/i.test(input.inputKind || ''));
      return obs.toggleMute(payload.inputName || (firstAudio && firstAudio.inputName));
    }
    case 'set-scene': return obs.setScene(payload.sceneName);
    case 'next-scene': {
      const current = await obs.getState();
      const scenes = current.scenes || [];
      if (!scenes.length) throw new Error('In OBS ist keine Szene vorhanden.');
      const index = scenes.findIndex((scene) => (scene.sceneName || scene) === current.currentScene);
      const next = scenes[(index + 1 + scenes.length) % scenes.length];
      return obs.setScene(next.sceneName || next);
    }
    default: throw new Error('Diese Fernbedienungsaktion ist nicht verfügbar.');
  }
}

function localAddresses() {
  const values = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) values.push(item.address);
    }
  }
  return [...new Set(values)];
}

app.whenReady().then(async () => {
  readPreferences();
  companion = createCompanionServer({
    getState: () => obs.getState(),
    dispatch: dispatchRemote,
    getAddresses: localAddresses,
    port: 35631
  });
  await companion.start();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('before-quit', () => {
  companion?.stop();
  obs.disconnect().catch(() => {});
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
