const capture = window.capture;
const state = {
  connected: false,
  scenes: [],
  inputs: [],
  currentScene: '',
  recording: false,
  paused: false,
  streaming: false,
  selectedMic: '',
  mutedMics: new Set(),
  outputDirectory: '',
  phoneInfo: null,
  obsPort: 4455,
  obsRetrying: false
};
let toastTimer;
let lastPreviewAt = 0;

const byId = (id) => document.getElementById(id);
const modeValues = {
  portrait: { width: 1080, height: 1920 },
  landscape: { width: 1920, height: 1080 },
  wide: { width: 3840, height: 1080 }
};

function notify(message, error = false) {
  const box = byId('toast');
  box.textContent = message;
  box.style.borderColor = error ? 'rgba(251,100,112,.45)' : '';
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 3700);
}

async function act(task, success) {
  try {
    const result = await task();
    if (success) notify(success);
    return result;
  } catch (error) {
    notify(error && error.message ? error.message : 'Aktion fehlgeschlagen.', true);
    return null;
  }
}

function chooseLogo() {
  document.querySelectorAll('.brand-image').forEach((image) => { image.src = '../../assets/brand-logo.png'; });
}

function setPage(name) {
  document.querySelectorAll('.page').forEach((page) => page.classList.toggle('active', page.id === 'page-' + name));
  document.querySelectorAll('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.page === name));
  const active = document.querySelector('.nav-item[data-page="' + name + '"]');
  byId('page-title').textContent = active ? active.textContent.trim() : 'Studio';
}

function setConnectionStatus(connected, version, error = '') {
  state.connected = connected;
  const pill = byId('connection-pill');
  const label = connected ? 'OBS verbunden' + (version ? ' · ' + version : '') : 'OBS nicht verbunden';
  pill.querySelector('span:last-child').textContent = label;
  pill.querySelector('.status-dot').classList.toggle('online', connected);
  byId('sidebar-dot').classList.toggle('online', connected);
  byId('footer-dot').classList.toggle('online', connected);
  byId('sidebar-connection').textContent = connected ? 'OBS verbunden' : 'OBS getrennt';
  byId('settings-connection').textContent = connected ? 'Verbunden' : 'Getrennt';
  byId('audio-device-status').textContent = connected ? 'Verbunden' : 'OBS getrennt';
  byId('footer-status').textContent = connected ? 'Lokale OBS-Verbindung aktiv' : 'Warte auf OBS-Verbindung';
  byId('preview-empty').querySelector('strong').textContent = connected ? 'Wähle eine Szene' : 'Dein Studio wartet auf OBS';
  byId('preview-empty').querySelector('span').textContent = connected
    ? 'Deine Programmvorschau erscheint hier.'
    : 'Verbinde OBS, um Szenen, Spiel und Kamera hier zu sehen.';
  byId('preview-connect').hidden = connected;
  const help = byId('obs-connection-help');
  if (help) {
    help.textContent = connected
      ? 'Verbunden mit OBS auf 127.0.0.1:' + state.obsPort + '. Aufnahme und Szenensteuerung sind bereit.'
      : (error || 'Suche OBS automatisch auf 127.0.0.1:' + state.obsPort + '. Falls OBS geschlossen ist, starte es hier.');
    help.classList.toggle('error', Boolean(!connected && error && !/startet|suche/i.test(error)));
  }
}

function renderScenes() {
  const list = byId('scene-list');
  list.replaceChildren();
  if (!state.connected || !state.scenes.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = state.connected ? 'Lege in OBS eine Szene an oder erstelle sie hier.' : 'Verbinde OBS, um deine Szenen zu laden.';
    list.append(empty);
    return;
  }
  state.scenes.forEach((scene) => {
    const name = scene.sceneName || scene;
    const button = document.createElement('button');
    button.className = 'scene-chip' + (name === state.currentScene ? ' active' : '');
    button.textContent = name;
    button.title = 'Als Programmszene verwenden';
    button.addEventListener('click', () => act(async () => {
      const result = await capture.setScene(name);
      await refreshState(false);
      return result;
    }, 'Szene gewechselt.'));
    list.append(button);
  });
}

function renderSources() {
  const list = byId('source-list');
  list.replaceChildren();
  if (!state.connected || !state.inputs.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = state.connected ? 'In dieser OBS-Sammlung sind noch keine Quellen.' : 'Kamera, Spiel, Monitor, Bild, Video oder Capture Card hinzufügen.';
    list.append(empty);
    return;
  }
  state.inputs.slice(0, 30).forEach((input) => {
    const row = document.createElement('div');
    row.className = 'source-row';
    const icon = document.createElement('span');
    icon.className = 'source-symbol';
    icon.textContent = iconForKind(input.inputKind);
    const title = document.createElement('span');
    title.textContent = input.inputName || 'Quelle';
    const kind = document.createElement('span');
    kind.className = 'source-kind';
    kind.textContent = shortKind(input.inputKind);
    row.append(icon, title, kind);
    list.append(row);
  });
}

function iconForKind(kind = '') {
  if (kind.includes('camera') || kind.includes('dshow')) return '◉';
  if (kind.includes('audio') || kind.includes('wasapi')) return '♫';
  if (kind.includes('game')) return '⌘';
  if (kind.includes('monitor') || kind.includes('window')) return '▣';
  if (kind.includes('image')) return '▧';
  if (kind.includes('ffmpeg')) return '▶';
  return '◈';
}

function shortKind(kind = '') {
  if (kind.includes('game')) return 'SPIEL';
  if (kind.includes('monitor')) return 'MONITOR';
  if (kind.includes('window')) return 'FENSTER';
  if (kind.includes('dshow')) return 'KAMERA / CAPTURE';
  if (kind.includes('audio') || kind.includes('wasapi')) return 'AUDIO';
  if (kind.includes('image')) return 'BILD';
  if (kind.includes('ffmpeg')) return 'MEDIEN';
  if (kind.includes('browser')) return 'BROWSER';
  return 'OBS-QUELLE';
}

function audioInputs() {
  return state.inputs.filter((item) => /audio|wasapi|pulse|coreaudio|dshow_input/i.test(item.inputKind || ''));
}

function renderMicSelect() {
  const select = byId('mic-select');
  const prior = state.selectedMic || select.value;
  select.replaceChildren();
  const inputs = audioInputs();
  if (!inputs.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = state.connected ? 'Mikrofon in OBS als Quelle hinzufügen' : 'Verbinde OBS, um Audioquellen zu laden';
    select.append(option);
    state.selectedMic = '';
    byId('mixer-mic-name').textContent = 'Noch nicht ausgewählt';
    return;
  }
  inputs.forEach((input) => {
    const option = document.createElement('option');
    option.value = input.inputName;
    option.textContent = input.inputName;
    select.append(option);
  });
  const selected = inputs.some((item) => item.inputName === prior) ? prior : inputs[0].inputName;
  select.value = selected;
  state.selectedMic = selected;
  byId('mixer-mic-name').textContent = selected;
}

function renderState(data) {
  if (!data) return;
  state.connected = Boolean(data.connected);
  state.scenes = data.scenes || [];
  state.inputs = data.inputs || [];
  state.currentScene = data.currentScene || '';
  state.recording = Boolean(data.recording);
  state.paused = Boolean(data.paused);
  state.streaming = Boolean(data.streaming);
  state.obsPort = Number(data.port || state.obsPort || 4455);
  setConnectionStatus(state.connected, data.version, data.error || '');
  if (byId('obs-port') && !state.connected && document.activeElement !== byId('obs-port')) byId('obs-port').value = state.obsPort;
  renderScenes();
  renderSources();
  renderMicSelect();
  byId('preview-scene-name').textContent = state.currentScene || 'Keine Szene ausgewählt';
  byId('preview-resolution').textContent = byId('output-width').value + ' × ' + byId('output-height').value;
  byId('preview-fps').textContent = (data.stats && data.stats.activeFps ? Math.round(data.stats.activeFps) : '—') + ' FPS';
  const recordIndicator = byId('rec-indicator');
  recordIndicator.classList.toggle('on', state.recording);
  recordIndicator.classList.toggle('paused', state.paused);
  byId('rec-label').textContent = state.paused ? 'PAUSIERT' : 'REC';
  byId('record-timer').textContent = formatElapsed(data.recordStatus && data.recordStatus.outputDuration);
  byId('pause-record').disabled = !state.recording;
  byId('pause-record').textContent = state.paused ? '▶ Fortsetzen' : 'Ⅱ Pause';
  byId('stop-record').disabled = !state.recording;
  byId('start-record').disabled = state.recording;
  byId('start-stream').disabled = !state.connected || state.streaming;
  byId('stop-stream').disabled = !state.streaming;
  byId('stream-state').textContent = state.streaming ? 'Live' : 'Nicht live';
  byId('footer-stats').textContent = (data.stats && data.stats.activeFps ? Math.round(data.stats.activeFps) + ' FPS' : '— FPS') +
    ' · ' + (data.stats && data.stats.memoryUsage ? Math.round(data.stats.memoryUsage) + ' MB' : '— MB');
}

function formatElapsed(milliseconds) {
  const totalSeconds = Math.floor(Math.max(0, Number(milliseconds) || 0) / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return hours + ':' + minutes + ':' + seconds;
}

async function refreshState(withPreview = true) {
  const data = await capture.getObsState();
  renderState(data);
  if (withPreview && data.connected && Date.now() - lastPreviewAt > 2200) {
    lastPreviewAt = Date.now();
    const preview = await capture.getPreview();
    if (preview) {
      byId('preview-image').src = preview;
      byId('preview-stage').classList.add('has-image');
      byId('preview-time').textContent = 'LIVE-VORSCHAU';
    } else {
      byId('preview-stage').classList.remove('has-image');
      byId('preview-time').textContent = 'BEREIT';
    }
  }
}

function setOutputMode(mode) {
  const values = modeValues[mode];
  if (values) {
    byId('output-width').value = values.width;
    byId('output-height').value = values.height;
  }
  byId('canvas-mode').value = mode;
  byId('output-mode').value = mode;
  updateOutputSummary();
}

function updateOutputSummary() {
  const width = Number(byId('output-width').value) || 0;
  const height = Number(byId('output-height').value) || 0;
  byId('summary-resolution').textContent = width + ' × ' + height;
  byId('summary-fps').textContent = byId('output-fps').value + ' FPS';
  const encoder = byId('output-encoder').value;
  byId('summary-encoder').textContent = encoder === 'current' ? 'OBS-Profil' : encoder.replace('NVIDIA ', '').replace('AMD ', '');
  byId('preview-resolution').textContent = width + ' × ' + height;
  const stage = byId('preview-stage');
  stage.classList.toggle('portrait', height > width);
}

function setOutputDirectory(directory) {
  if (!directory) return;
  state.outputDirectory = directory;
  byId('output-path').textContent = directory;
  byId('save-dir').value = directory;
  byId('save-dir-settings').value = directory;
}

async function connectObs() {
  const port = Number(byId('obs-port').value || 4455);
  const password = byId('obs-password').value;
  const directory = state.outputDirectory;
  await capture.saveSettings({ obsPort: port, obsPassword: password, outputDirectory: directory });
  const result = await act(() => capture.connectObs({ port, password }), 'OBS ist verbunden.');
  if (result) {
    byId('obs-password').value = '';
    setConnectionStatus(true, result.version);
    await refreshState(true);
  }
}

function openModal(id) {
  const modal = byId(id);
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function closeModal(modal) {
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

let deviceRequest = 0;
function connectModalSourceFields() {
  const kind = byId('source-type').value;
  byId('source-file-row').hidden = !['image', 'media'].includes(kind);
  byId('source-url-row').hidden = kind !== 'browser';
  const needsDevice = ['camera', 'captureCard', 'microphone'].includes(kind);
  byId('source-device-row').hidden = !needsDevice;
  byId('source-name').value = {
    game: 'Spielaufnahme', window: 'Fensteraufnahme', display: 'Monitor',
    camera: 'Webcam', microphone: 'Mikrofon', captureCard: 'Capture Card',
    image: 'Bild', media: 'Video', browser: 'Browser-Overlay'
  }[kind];
  if (!needsDevice || !state.currentScene) return;
  const requestId = ++deviceRequest;
  const select = byId('source-device');
  select.replaceChildren();
  const loading = document.createElement('option');
  loading.value = '';
  loading.textContent = 'Geräte werden gesucht …';
  select.append(loading);
  capture.getDeviceOptions(state.currentScene, kind).then((options) => {
    if (requestId !== deviceRequest || byId('source-type').value !== kind) return;
    select.replaceChildren();
    if (!options.length) {
      const empty = document.createElement('option');
      empty.value = '';
      empty.textContent = 'OBS hat keine Geräte gefunden';
      select.append(empty);
      return;
    }
    options.forEach((item) => {
      const option = document.createElement('option');
      option.value = String(item.value);
      option.textContent = item.label;
      select.append(option);
    });
  }).catch((error) => {
    if (requestId !== deviceRequest) return;
    select.replaceChildren();
    const failed = document.createElement('option');
    failed.value = '';
    failed.textContent = 'Geräteliste konnte nicht geladen werden';
    select.append(failed);
    notify(error.message || 'OBS-Geräteliste konnte nicht gelesen werden.', true);
  });
}

document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => setPage(button.dataset.page)));
document.querySelectorAll('[data-open-page]').forEach((button) => button.addEventListener('click', () => setPage(button.dataset.openPage)));
byId('header-connect').addEventListener('click', () => setPage('settings'));
byId('preview-connect').addEventListener('click', () => setPage('settings'));
byId('settings-connect').addEventListener('click', () => act(connectObs));
byId('obs-launch').addEventListener('click', async () => {
  const result = await act(() => capture.launchObs(), 'OBS Studio gestartet. Verbindung wird automatisch hergestellt.');
  if (result) setConnectionStatus(false, '', 'OBS startet. Die App verbindet sich automatisch, sobald der WebSocket bereit ist.');
});
byId('settings-disconnect').addEventListener('click', async () => {
  await capture.disconnectObs();
  await refreshState(false);
  notify('OBS getrennt.');
});

byId('canvas-mode').addEventListener('change', (event) => {
  setOutputMode(event.target.value);
  setPage('output');
});
byId('output-mode').addEventListener('change', (event) => setOutputMode(event.target.value));
['output-width', 'output-height', 'output-fps', 'output-encoder', 'output-format'].forEach((id) => {
  byId(id).addEventListener('change', updateOutputSummary);
});
byId('apply-output').addEventListener('click', () => {
  updateOutputSummary();
  notify('Aufnahmeprofil wird beim nächsten Start verwendet.');
});
byId('choose-output').addEventListener('click', async () => {
  const directory = await capture.selectFolder();
  if (directory) {
    setOutputDirectory(directory);
    await capture.saveSettings({ outputDirectory: directory });
  }
});
byId('choose-output-settings').addEventListener('click', async () => {
  const directory = await capture.selectFolder();
  if (directory) {
    setOutputDirectory(directory);
    await capture.saveSettings({ outputDirectory: directory });
  }
});
byId('choose-dir-settings').addEventListener('click', async () => {
  const directory = await capture.selectFolder();
  if (directory) {
    setOutputDirectory(directory);
    await capture.saveSettings({ outputDirectory: directory });
  }
});

byId('new-scene').addEventListener('click', async () => {
  const name = window.prompt('Name der neuen Szene');
  if (name) await act(() => capture.createScene(name), 'Szene erstellt.');
  await refreshState(false);
});
byId('osd-add-game').addEventListener('click', async () => {
  if (!state.currentScene) return notify('Wähle zuerst eine OBS-Szene aus.', true);
  const result = await act(() => capture.addSource({
    sceneName: state.currentScene,
    name: 'Spiel mit GPU Tweak OSD',
    sourceType: 'game'
  }), 'Spielaufnahme wurde hinzugefügt. Aktiviere das OSD in GPU Tweak III.');
  if (result) await refreshState(false);
});
byId('scene-refresh').addEventListener('click', () => act(() => refreshState(false), 'Szenen aktualisiert.'));
byId('refresh-preview').addEventListener('click', async () => {
  lastPreviewAt = 0;
  await refreshState(true);
});
byId('add-source').addEventListener('click', () => {
  if (!state.currentScene) return notify('Wähle zuerst eine Szene in OBS.', true);
  connectModalSourceFields();
  openModal('source-modal');
});
byId('source-type').addEventListener('change', connectModalSourceFields);
byId('source-file-pick').addEventListener('click', async () => {
  const kind = byId('source-type').value;
  const file = await capture.selectMediaFile(kind);
  if (file) byId('source-file').value = file;
});
byId('source-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const kind = byId('source-type').value;
  const result = await act(() => capture.addSource({
    sceneName: state.currentScene,
    name: byId('source-name').value,
    sourceType: kind,
    filePath: byId('source-file').value,
    url: byId('source-url').value,
    deviceId: byId('source-device').value,
    deviceName: byId('source-device').selectedOptions[0] ? byId('source-device').selectedOptions[0].textContent : ''
  }), 'Quelle wurde zur OBS-Szene hinzugefügt.');
  if (result) {
    closeModal(byId('source-modal'));
    await refreshState(false);
  }
});
byId('add-watermark').addEventListener('click', () => openModal('watermark-modal'));
byId('watermark-file-pick').addEventListener('click', async () => {
  const file = await capture.selectMediaFile('image');
  if (file) byId('watermark-file').value = file;
});
byId('watermark-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.currentScene) return notify('Wähle zuerst eine Szene.', true);
  const result = await act(() => capture.addWatermark({
    sceneName: state.currentScene,
    filePath: byId('watermark-file').value,
    width: byId('watermark-width').value,
    position: byId('watermark-position').value
  }), 'Banner wurde zur Szene hinzugefügt.');
  if (result) {
    closeModal(byId('watermark-modal'));
    await refreshState(true);
  }
});

document.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', () => {
  const modal = button.closest('.modal-backdrop');
  if (modal) closeModal(modal);
}));
document.querySelectorAll('.modal-backdrop').forEach((modal) => modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal(modal);
}));

byId('start-record').addEventListener('click', async () => {
  const mode = byId('output-mode').value;
  const result = await act(() => capture.startRecord({
    title: byId('record-title').value,
    outputDirectory: state.outputDirectory,
    mode,
    width: byId('output-width').value,
    height: byId('output-height').value,
    fps: byId('output-fps').value,
    encoder: byId('output-encoder').value,
    format: byId('output-format').value
  }), 'Aufnahme läuft.');
  if (result) {
    if (result.folder) notify('Aufnahme gestartet · ' + result.folder);
    if (result.warnings && result.warnings.length) notify(result.warnings.join(' '), true);
    await refreshState(false);
  }
});
byId('pause-record').addEventListener('click', async () => {
  const result = state.paused
    ? await act(() => capture.resumeRecord(), 'Aufnahme fortgesetzt.')
    : await act(() => capture.pauseRecord(), 'Aufnahme pausiert.');
  if (result) await refreshState(false);
});
byId('stop-record').addEventListener('click', async () => {
  const result = await act(() => capture.stopRecord(), 'Aufnahme beendet.');
  if (result) await refreshState(false);
});

function onMicChange(name) {
  state.selectedMic = name;
  byId('mixer-mic-name').textContent = name || 'Noch nicht ausgewählt';
}
byId('mic-select').addEventListener('change', (event) => onMicChange(event.target.value));
byId('mic-volume').addEventListener('input', (event) => {
  byId('mic-volume-value').textContent = event.target.value + '%';
  byId('quick-mic-volume').value = event.target.value;
  byId('quick-mic-value').textContent = event.target.value + '%';
});
byId('quick-mic-volume').addEventListener('input', (event) => {
  byId('mic-volume').value = event.target.value;
  byId('mic-volume-value').textContent = event.target.value + '%';
  byId('quick-mic-value').textContent = event.target.value + '%';
  if (state.selectedMic) capture.setVolume(state.selectedMic, Number(event.target.value) / 100).catch(() => {});
});
byId('mic-volume').addEventListener('change', (event) => {
  if (state.selectedMic) act(() => capture.setVolume(state.selectedMic, Number(event.target.value) / 100));
});
byId('quick-mic-mute').addEventListener('click', async () => {
  if (!state.selectedMic) return notify('Wähle zuerst ein Mikrofon aus.', true);
  const result = await act(() => capture.toggleMute(state.selectedMic), 'Mikrofonstatus geändert.');
  if (result) {
    const muted = !state.mutedMics.has(state.selectedMic);
    if (muted) state.mutedMics.add(state.selectedMic); else state.mutedMics.delete(state.selectedMic);
    byId('quick-mic-mute').classList.toggle('active', muted);
    byId('mic-mute').textContent = muted ? 'Mikrofon freigeben' : 'Mikrofon stummschalten';
  }
});
byId('mic-mute').addEventListener('click', () => byId('quick-mic-mute').click());
byId('apply-voice-chain').addEventListener('click', async () => {
  if (!state.selectedMic) return notify('Wähle zuerst eine OBS-Mikrofonquelle aus.', true);
  await act(() => capture.applyVoiceChain(state.selectedMic), 'Rauschunterdrückung, Expander, Kompressor und Limiter hinzugefügt.');
});
document.querySelectorAll('.voice-preset').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.voice-preset').forEach((item) => item.classList.remove('active'));
  button.classList.add('active');
  notify('Profil „' + button.dataset.preset + '“ ausgewählt. Pitch/Formant folgen mit der DSP-Verbindung.');
}));

byId('save-stream').addEventListener('click', async () => {
  const result = await act(() => capture.saveStreamSettings({
    server: byId('rtmp-server').value,
    key: byId('rtmp-key').value
  }), 'RTMP-Ziel lokal gespeichert.');
  if (result) byId('rtmp-key').value = '';
});
byId('start-stream').addEventListener('click', async () => {
  await act(async () => {
    await capture.saveStreamSettings({ server: byId('rtmp-server').value, key: byId('rtmp-key').value });
    byId('rtmp-key').value = '';
    return capture.startStream();
  }, 'Live-Übertragung gestartet.');
  await refreshState(false);
});
byId('stop-stream').addEventListener('click', async () => {
  await act(() => capture.stopStream(), 'Live-Übertragung beendet.');
  await refreshState(false);
});

async function updatePhoneInfo(info) {
  state.phoneInfo = info;
  byId('phone-status').textContent = info.enabled ? 'Handy-Link ist aktiv' : 'Handy-Link ausgeschaltet';
  byId('phone-enable').disabled = Boolean(info.enabled);
  byId('phone-disable').disabled = !info.enabled;
  const list = byId('phone-addresses');
  list.textContent = info.enabled && info.addresses.length
    ? 'Im Handy eingeben: ' + info.addresses.map((ip) => 'http://' + ip + ':' + info.port).join(' · ')
    : info.enabled ? 'Keine WLAN-IP gefunden. Prüfe, ob PC und Handy im selben Netzwerk sind.' : 'Aktiviere den Link, um Adresse und Code zu erhalten.';
  byId('phone-code').textContent = info.enabled && info.code ? info.code.split('').join(' ') : info.enabled ? 'Bereits gekoppelt' : '— — — — — —';
}
byId('phone-enable').addEventListener('click', async () => {
  const info = await act(() => capture.enablePhoneLink(), 'Handy-Link aktiviert. Teile den Code nur mit deinem Handy.');
  if (info) updatePhoneInfo(info);
});
byId('phone-disable').addEventListener('click', async () => {
  const info = await act(() => capture.disablePhoneLink(), 'Handy-Verbindung geschlossen.');
  if (info) updatePhoneInfo(info);
});

document.querySelectorAll('.brand-image').forEach((image) => {
  image.addEventListener('error', () => { image.src = '../../assets/brand-logo.png'; }, { once: true });
});

async function initialize() {
  chooseLogo();
  const settings = await capture.getSettings();
  byId('obs-port').value = settings.obsPort || 4455;
  byId('rtmp-server').value = settings.streamServer || '';
  setOutputDirectory(settings.outputDirectory);
  byId('obs-password').placeholder = settings.hasObsPassword ? 'Gespeichertes Passwort bleibt erhalten' : 'Optional, falls in OBS gesetzt';
  byId('rtmp-key').placeholder = settings.hasStreamKey ? 'Gespeicherter Schlüssel bleibt erhalten' : 'Wird lokal verschlüsselt gespeichert';
  setOutputMode('portrait');
  const phone = await capture.getPhoneLink();
  await updatePhoneInfo(phone);
  const initialState = await capture.autoConnectObs();
  renderState(initialState);
  await refreshState(false);
  setInterval(async () => {
    if (state.obsRetrying) return;
    state.obsRetrying = true;
    try {
      if (!state.connected) renderState(await capture.autoConnectObs());
      await refreshState(state.connected);
    } catch (error) {
      if (!state.connected) setConnectionStatus(false, '', error.message || 'OBS-Verbindung fehlgeschlagen.');
    } finally {
      state.obsRetrying = false;
    }
  }, 3500);
}
initialize().catch((error) => notify(error.message || 'Start fehlgeschlagen.', true));
