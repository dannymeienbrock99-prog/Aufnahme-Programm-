const fs = require('node:fs/promises');
const path = require('node:path');

const OBSWebSocketModule = require('obs-websocket-js');
const OBSWebSocket = OBSWebSocketModule.default || OBSWebSocketModule;

const ENCODERS = {
  'NVIDIA NVENC H.264': 'jim_nvenc',
  'NVIDIA NVENC HEVC': 'jim_hevc_nvenc',
  'NVIDIA NVENC AV1': 'jim_av1_nvenc',
  'AMD AMF H.264': 'h264_texture_amf',
  'AMD AMF HEVC': 'hevc_texture_amf',
  'AMD AMF AV1': 'av1_texture_amf',
  'Intel Quick Sync': 'obs_qsv11_v2',
  'Software x264': 'obs_x264'
};

const SOURCE_KINDS = {
  game: { kind: 'game_capture', title: 'Spielaufnahme' },
  window: { kind: 'window_capture', title: 'Fensteraufnahme' },
  display: { kind: 'monitor_capture', title: 'Monitoraufnahme' },
  camera: { kind: 'dshow_input', title: 'Webcam' },
  captureCard: { kind: 'dshow_input', title: 'Capture Card / TV' },
  microphone: { kind: 'wasapi_input_capture', title: 'Mikrofon' },
  image: { kind: 'image_source', title: 'Bild' },
  media: { kind: 'ffmpeg_source', title: 'Video / Medien' },
  browser: { kind: 'browser_source', title: 'Browserquelle' }
};

function cleanName(value) {
  const safe = String(value || '').normalize('NFKC')
    .replace(/[<>:"|?*]/g, '').split('/').join('').split(String.fromCharCode(92)).join('')
    .replace(/[\x00-\x1f]/g, '')
    .replace(/[. ]+$/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 64);
  return safe || 'Aufnahme';
}

function stamp() {
  const date = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
    '_' + pad(date.getHours()) + '-' + pad(date.getMinutes()) + '-' + pad(date.getSeconds());
}

class ObsController {
  constructor() {
    this.client = null;
    this.connected = false;
    this.port = 4455;
    this.version = null;
    this.lastError = '';
  }

  ensureConnected() {
    if (!this.client || !this.connected) throw new Error('Verbinde zuerst OBS über die WebSocket-Einstellungen.');
    return this.client;
  }

  async connect({ port, password }) {
    await this.disconnect();
    const client = new OBSWebSocket();
    client.on('ConnectionClosed', () => {
      if (this.client === client) {
        this.connected = false;
        this.client = null;
        this.lastError = 'Die Verbindung zu OBS wurde geschlossen.';
      }
    });
    client.on('ConnectionError', (error) => { this.lastError = error?.message || 'OBS-Verbindung getrennt.'; });
    this.client = client;
    this.port = Number(port);
    try {
      await client.connect('ws://127.0.0.1:' + this.port, password || '', { rpcVersion: 1 });
      this.connected = true;
      this.lastError = '';
      const version = await client.call('GetVersion');
      this.version = version.obsVersion || version.obsWebSocketVersion || 'Verbunden';
      return this.getState();
    } catch (error) {
      this.connected = false;
      if (this.client === client) this.client = null;
      this.lastError = error?.message || 'OBS WebSocket-Verbindung fehlgeschlagen.';
      try { await client.disconnect(); } catch {}
      throw new Error(this.lastError);
    }
  }

  async disconnect() {
    const client = this.client;
    this.client = null;
    this.connected = false;
    if (client) {
      try { await client.disconnect(); } catch {}
    }
    return { connected: false };
  }

  async request(name, data) {
    return this.ensureConnected().call(name, data || {});
  }

  async getState() {
    if (!this.connected || !this.client) {
      return { connected: false, port: this.port, error: this.lastError, scenes: [], inputs: [] };
    }
    const state = {
      connected: true,
      port: this.port,
      version: this.version,
      scenes: [],
      inputs: [],
      currentScene: '',
      recording: false,
      paused: false,
      streaming: false,
      stats: null,
      recordStatus: null,
      streamStatus: null
    };
    const results = await Promise.allSettled([
      this.request('GetSceneList'),
      this.request('GetInputList'),
      this.request('GetStats'),
      this.request('GetRecordStatus'),
      this.request('GetStreamStatus')
    ]);
    if (results[0].status === 'fulfilled') {
      const data = results[0].value;
      state.scenes = data.scenes || [];
      state.currentScene = data.currentProgramSceneName || '';
    }
    if (results[1].status === 'fulfilled') state.inputs = results[1].value.inputs || [];
    if (results[2].status === 'fulfilled') state.stats = results[2].value;
    if (results[3].status === 'fulfilled') {
      state.recordStatus = results[3].value;
      state.recording = Boolean(results[3].value.outputActive);
      state.paused = Boolean(results[3].value.outputPaused);
    }
    if (results[4].status === 'fulfilled') {
      state.streamStatus = results[4].value;
      state.streaming = Boolean(results[4].value.outputActive);
    }
    return state;
  }

  async getPreview() {
    if (!this.connected || !this.client) return null;
    try {
      const scene = await this.request('GetCurrentProgramScene');
      if (!scene.currentProgramSceneName) return null;
      const shot = await this.request('GetSourceScreenshot', {
        sourceName: scene.currentProgramSceneName,
        imageFormat: 'png',
        imageWidth: 1280,
        imageHeight: 720
      });
      return shot.imageData || null;
    } catch { return null; }
  }

  async createScene(name) {
    const sceneName = String(name || '').trim().slice(0, 64);
    if (!sceneName) throw new Error('Gib der Szene einen Namen.');
    await this.request('CreateScene', { sceneName });
    return this.getState();
  }

  async setScene(sceneName) {
    await this.request('SetCurrentProgramScene', { sceneName: String(sceneName) });
    return this.getState();
  }

  async addSource({ sceneName, name, sourceType, filePath, url, deviceId, deviceName }) {
    const source = SOURCE_KINDS[sourceType];
    if (!source) throw new Error('Unbekannter Quellentyp.');
    const inputName = String(name || source.title).trim().slice(0, 64);
    if (!inputName) throw new Error('Gib der Quelle einen Namen.');
    const inputSettings = {};
    if (sourceType === 'image') {
      if (!filePath) throw new Error('Wähle zuerst ein Bild aus.');
      inputSettings.file = filePath;
    }
    if (sourceType === 'media') {
      if (!filePath) throw new Error('Wähle zuerst eine Mediendatei aus.');
      inputSettings.local_file = filePath;
      inputSettings.looping = false;
    }
    if (sourceType === 'game') {
      inputSettings.capture_mode = 'any_fullscreen';
      inputSettings.capture_cursor = true;
    }
    if (sourceType === 'browser') {
      if (!url) throw new Error('Gib eine Browser-URL ein.');
      inputSettings.url = url;
      inputSettings.width = 1920;
      inputSettings.height = 1080;
    }
    if (sourceType === 'camera' || sourceType === 'captureCard') {
      if (deviceId) inputSettings.video_device_id = deviceId;
      if (deviceName) inputSettings.video_device_name = deviceName;
    }
    if (sourceType === 'microphone' && deviceId) inputSettings.device_id = deviceId;
    await this.request('CreateInput', {
      sceneName: String(sceneName || ''),
      inputName,
      inputKind: source.kind,
      inputSettings,
      sceneItemEnabled: true
    });
    return this.getState();
  }

  async getDeviceOptions(sceneName, sourceType) {
    const source = SOURCE_KINDS[sourceType];
    if (!source || !['camera', 'captureCard', 'microphone'].includes(sourceType)) return [];
    const inputName = '__Batto_DeviceProbe_' + Date.now();
    const propertyName = sourceType === 'microphone' ? 'device_id' : 'video_device_id';
    await this.request('CreateInput', {
      sceneName: String(sceneName || ''),
      inputName,
      inputKind: source.kind,
      inputSettings: {},
      sceneItemEnabled: false
    });
    try {
      const result = await this.request('GetInputPropertiesListPropertyItems', { inputName, propertyName });
      return (result.propertyItems || [])
        .filter((item) => item.itemValue !== null && item.itemValue !== undefined)
        .map((item) => ({ value: item.itemValue, label: item.itemName || String(item.itemValue) }));
    } finally {
      try { await this.request('RemoveInput', { inputName }); } catch {}
    }
  }

  async addWatermark({ sceneName, filePath, width, position }) {
    if (!filePath) throw new Error('Wähle zuerst ein Banner oder Wasserzeichen aus.');
    const inputName = 'Batto Banner ' + stamp();
    await this.request('CreateInput', {
      sceneName,
      inputName,
      inputKind: 'image_source',
      inputSettings: { file: filePath },
      sceneItemEnabled: true
    });
    const items = await this.request('GetSceneItemList', { sceneName });
    const item = (items.sceneItems || []).find((entry) => entry.sourceName === inputName);
    if (!item) return this.getState();
    const current = await this.request('GetSceneItemTransform', { sceneName, sceneItemId: item.sceneItemId });
    const transform = current.sceneItemTransform || {};
    const w = Math.max(80, Math.min(1400, Number(width) || 360));
    const right = String(position || '').includes('right');
    const bottom = String(position || '').includes('bottom');
    const output = await this.request('GetVideoSettings');
    const canvasWidth = Number(output.outputWidth || output.baseWidth || 1920);
    const canvasHeight = Number(output.outputHeight || output.baseHeight || 1080);
    const margin = 32;
    transform.boundsType = 'OBS_BOUNDS_WIDTH';
    transform.boundsWidth = w;
    transform.boundsHeight = 0;
    transform.boundsAlignment = 0;
    transform.positionX = right ? Math.max(margin, canvasWidth - w - margin) : margin;
    transform.positionY = bottom ? Math.max(margin, canvasHeight - margin - w * 0.22) : margin;
    transform.alignment = 0;
    await this.request('SetSceneItemTransform', {
      sceneName,
      sceneItemId: item.sceneItemId,
      sceneItemTransform: transform
    });
    return this.getState();
  }

  async setVolume(inputName, volume) {
    const value = Math.max(0, Math.min(2, Number(volume) || 0));
    await this.request('SetInputVolume', { inputName, inputVolumeMul: value });
    return this.getState();
  }

  async toggleMute(inputName) {
    if (!inputName) throw new Error('Wähle zuerst ein Mikrofon aus.');
    const status = await this.request('GetInputMute', { inputName });
    await this.request('SetInputMute', { inputName, inputMuted: !status.inputMuted });
    return this.getState();
  }

  async applyVoiceChain(inputName) {
    if (!inputName) throw new Error('Wähle zuerst ein Mikrofon aus.');
    const result = await this.request('GetSourceFilterList', { sourceName: inputName });
    const existing = new Set((result.filters || []).map((filter) => filter.filterName));
    const filters = [
      { name: 'Batto Noise Suppression', kind: 'noise_suppress_filter' },
      { name: 'Batto Expander', kind: 'expander_filter' },
      { name: 'Batto Compressor', kind: 'compressor_filter' },
      { name: 'Batto Limiter', kind: 'limiter_filter' }
    ];
    for (const filter of filters) {
      if (existing.has(filter.name)) continue;
      await this.request('CreateSourceFilter', {
        sourceName: inputName,
        filterName: filter.name,
        filterKind: filter.kind
      });
    }
    return { state: await this.getState(), filters: filters.map((filter) => filter.name) };
  }

  async startRecording(options = {}) {
    const title = cleanName(options.title);
    if (!options.outputDirectory) throw new Error('Wähle einen gültigen Aufnahmeordner aus.');
    const directory = path.resolve(options.outputDirectory);
    const folder = path.join(directory, stamp() + '_' + title);
    await fs.mkdir(folder, { recursive: true });
    const warnings = [];
    const width = Math.max(320, Math.min(4096, Number(options.width) || 1920));
    const height = Math.max(320, Math.min(4096, Number(options.height) || 1080));
    const fps = Math.max(1, Math.min(120, Number(options.fps) || 60));
    try {
      await this.request('SetVideoSettings', {
        baseWidth: width,
        baseHeight: height,
        outputWidth: width,
        outputHeight: height,
        fpsNumerator: fps,
        fpsDenominator: 1
      });
    } catch (error) {
      warnings.push('OBS konnte Auflösung/FPS nicht ändern: ' + error.message);
    }
    if (options.encoder && options.encoder !== 'current' && ENCODERS[options.encoder]) {
      try {
        await this.request('SetProfileParameter', {
          parameterCategory: 'Output',
          parameterName: 'RecEncoder',
          parameterValue: ENCODERS[options.encoder]
        });
      } catch (error) {
        warnings.push('Der gewählte Encoder ist nicht verfügbar oder ließ sich nicht setzen: ' + error.message);
      }
    }
    if (options.format) {
      try {
        await this.request('SetProfileParameter', {
          parameterCategory: 'Output',
          parameterName: 'RecFormat',
          parameterValue: String(options.format).toLowerCase()
        });
      } catch (error) {
        warnings.push('Das Containerformat blieb bei der OBS-Profilvorgabe: ' + error.message);
      }
    }
    await this.request('SetRecordDirectory', { recordDirectory: folder });
    await this.request('StartRecord');
    return { state: await this.getState(), folder, title, warnings };
  }

  async pauseRecording() {
    await this.request('PauseRecord');
    return this.getState();
  }

  async resumeRecording() {
    await this.request('ResumeRecord');
    return this.getState();
  }

  async stopRecording() {
    await this.request('StopRecord');
    return this.getState();
  }

  async setStreamSettings({ server, key }) {
    if (!server || !key) throw new Error('Trage zuerst RTMP-Server und Stream-Schlüssel ein.');
    await this.request('SetStreamServiceSettings', {
      streamServiceType: 'rtmp_custom',
      streamServiceSettings: { server: String(server).trim(), key: String(key) }
    });
    return { saved: true };
  }

  async startStream() {
    await this.request('StartStream');
    return this.getState();
  }

  async stopStream() {
    await this.request('StopStream');
    return this.getState();
  }
}

module.exports = { ObsController };
