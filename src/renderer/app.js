const byId = (id) => document.getElementById(id);
const state = {
  outputDirectory: '',
  sources: [],
  recorder: null,
  displayStream: null,
  microphoneStream: null,
  cameraStream: null,
  audioContext: null,
  micGain: null,
  toneFilter: null,
  canvasStream: null,
  drawFrame: 0,
  writeChain: Promise.resolve(),
  writeError: null,
  filePath: '',
  activeElapsed: 0,
  segmentStarted: 0,
  timerHandle: null,
  toastHandle: null
};

const formatCandidates = [
  { label: 'MP4 · H.264', mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
  { label: 'MP4', mime: 'video/mp4', extension: 'mp4' },
  { label: 'WebM · VP9 + Opus', mime: 'video/webm;codecs=vp9,opus', extension: 'webm' },
  { label: 'WebM · VP8 + Opus', mime: 'video/webm;codecs=vp8,opus', extension: 'webm' },
  { label: 'WebM', mime: 'video/webm', extension: 'webm' }
];

function notify(message, error) {
  const toast = byId('toast');
  toast.textContent = message;
  toast.classList.toggle('error', Boolean(error));
  toast.classList.add('visible');
  clearTimeout(state.toastHandle);
  state.toastHandle = setTimeout(() => toast.classList.remove('visible'), 4200);
}

function setEngineStatus(message, recording) {
  byId('engine-status').textContent = message;
  byId('footer-status').textContent = message;
  byId('engine-dot').classList.toggle('recording', Boolean(recording));
  byId('footer-dot').classList.toggle('recording', Boolean(recording));
}

function humanError(error) {
  if (!error) return 'Unbekannter Fehler.';
  if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
    return 'Windows hat den Gerätezugriff abgelehnt. Prüfe die Windows-Datenschutzeinstellungen für Kamera und Mikrofon.';
  }
  if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
    return 'Das ausgewählte Aufnahmegerät wurde nicht gefunden. Lade die Geräteliste neu.';
  }
  if (error.name === 'NotReadableError') {
    return 'Das Gerät wird von einem anderen Programm verwendet oder ist nicht verfügbar.';
  }
  return error.message || 'Die Aufnahme konnte nicht gestartet werden.';
}

function formatTime(milliseconds) {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  return String(Math.floor(total / 3600)).padStart(2, '0') + ':' +
    String(Math.floor((total % 3600) / 60)).padStart(2, '0') + ':' +
    String(total % 60).padStart(2, '0');
}

function setControls(recording, paused) {
  byId('start-record').disabled = recording;
  byId('pause-record').disabled = !recording;
  byId('stop-record').disabled = !recording;
  byId('pause-record').textContent = paused ? '▶ Fortsetzen' : 'Ⅱ Pause';
  byId('record-pill').classList.toggle('on', recording);
  byId('preview-state').textContent = recording ? (paused ? 'PAUSE' : 'AUFNAHME') : 'BEREIT';
  byId('preview-state').classList.toggle('on', recording);
  byId('record-label').textContent = recording ? (paused ? 'PAUSIERT' : 'REC') : 'BEREIT';
}

async function refreshSources() {
  const select = byId('source-select');
  const previous = select.value;
  select.innerHTML = '';
  try {
    state.sources = await window.capture.getSources();
  } catch (error) {
    state.sources = [];
    notify('Windows-Aufnahmequellen konnten nicht geladen werden: ' + humanError(error), true);
  }
  if (!state.sources.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Kein Bildschirm oder Fenster gefunden';
    select.append(option);
    byId('source-hint').textContent = 'Prüfe, ob ein Monitor oder ein geöffnetes Fenster vorhanden ist.';
    return;
  }
  state.sources.forEach((source) => {
    const option = document.createElement('option');
    option.value = source.id;
    option.textContent = source.name;
    select.append(option);
  });
  if (state.sources.some((source) => source.id === previous)) select.value = previous;
  byId('source-hint').textContent = state.sources.length + ' Bildschirm- und Fensterquellen gefunden.';
}

function addOption(select, label, value) {
  const option = document.createElement('option');
  option.value = value || '';
  option.textContent = label;
  select.append(option);
}

async function refreshDevices() {
  const micSelect = byId('mic-select');
  const cameraSelect = byId('camera-select');
  const previousMic = micSelect.value;
  const previousCamera = cameraSelect.value;
  let probe;
  try {
    probe = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  } catch (error) {
    notify('Mikrofonzugriff wurde nicht freigegeben: ' + humanError(error), true);
  } finally {
    if (probe) probe.getTracks().forEach((track) => track.stop());
  }

  const devices = await navigator.mediaDevices.enumerateDevices();
  micSelect.innerHTML = '';
  addOption(micSelect, 'Mikrofon aus', '');
  let micIndex = 0;
  devices.filter((device) => device.kind === 'audioinput').forEach((device) => {
    micIndex += 1;
    addOption(micSelect, device.label || ('Mikrofon ' + micIndex), device.deviceId);
  });
  if (devices.some((device) => device.deviceId === previousMic)) micSelect.value = previousMic;

  cameraSelect.innerHTML = '';
  addOption(cameraSelect, 'Webcam auswählen', '');
  let cameraIndex = 0;
  devices.filter((device) => device.kind === 'videoinput').forEach((device) => {
    cameraIndex += 1;
    addOption(cameraSelect, device.label || ('Webcam ' + cameraIndex), device.deviceId);
  });
  if (devices.some((device) => device.deviceId === previousCamera)) cameraSelect.value = previousCamera;
  cameraSelect.disabled = !byId('camera-enabled').checked;
  notify('Geräteliste aktualisiert.');
}

function refreshFormats() {
  const select = byId('video-format');
  select.innerHTML = '';
  const supported = formatCandidates.filter((candidate) => {
    try { return MediaRecorder.isTypeSupported(candidate.mime); } catch { return false; }
  });
  if (!supported.length) {
    addOption(select, 'Kein MediaRecorder-Format verfügbar', '');
    byId('footer-format').textContent = 'Kein Encoder verfügbar';
    byId('start-record').disabled = true;
    return;
  }
  supported.forEach((candidate) => addOption(select, candidate.label, candidate.mime));
  select.value = supported.find((candidate) => candidate.mime.indexOf('vp9') >= 0)?.mime || supported[0].mime;
  const selected = supported.find((candidate) => candidate.mime === select.value);
  byId('footer-format').textContent = 'Encoder: ' + selected.label;
}

function setOutputMode(mode) {
  const dimensions = { portrait: [1080, 1920], landscape: [1920, 1080], wide: [2560, 720] };
  if (dimensions[mode]) {
    byId('output-width').value = dimensions[mode][0];
    byId('output-height').value = dimensions[mode][1];
  }
  const custom = mode === 'custom';
  byId('output-width').readOnly = !custom;
  byId('output-height').readOnly = !custom;
  updateOutputSummary();
}

function updateOutputSummary() {
  const width = Number(byId('output-width').value) || 1080;
  const height = Number(byId('output-height').value) || 1920;
  const fps = Number(byId('fps-select').value) || 60;
  byId('preview-size-label').textContent = width + ' × ' + height + ' · ' + fps + ' FPS';
}

function drawCover(context, video, width, height) {
  const sourceWidth = video.videoWidth || width;
  const sourceHeight = video.videoHeight || height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  const sx = Math.max(0, (sourceWidth - cropWidth) / 2);
  const sy = Math.max(0, (sourceHeight - cropHeight) / 2);
  context.drawImage(video, sx, sy, cropWidth, cropHeight, 0, 0, width, height);
}

function drawCameraOverlay(context, video, width, height) {
  if (!video || video.readyState < 2) return;
  const boxWidth = Math.round(width * 0.235);
  const boxHeight = Math.round(boxWidth * 9 / 16);
  const margin = Math.round(width * 0.025);
  const x = width - boxWidth - margin;
  const y = height - boxHeight - margin;
  const radius = Math.max(12, Math.round(width * 0.018));
  context.save();
  context.beginPath();
  if (typeof context.roundRect === 'function') context.roundRect(x, y, boxWidth, boxHeight, radius);
  else context.rect(x, y, boxWidth, boxHeight);
  context.clip();
  context.drawImage(video, x, y, boxWidth, boxHeight);
  context.restore();
  context.strokeStyle = '#d7b26a';
  context.lineWidth = Math.max(2, Math.round(width * 0.002));
  context.beginPath();
  if (typeof context.roundRect === 'function') context.roundRect(x, y, boxWidth, boxHeight, radius);
  else context.rect(x, y, boxWidth, boxHeight);
  context.stroke();
}

function updateToneFilter() {
  if (!state.toneFilter) return;
  const profile = byId('tone-profile').value;
  state.toneFilter.type = profile === 'warm' ? 'lowshelf' : 'peaking';
  state.toneFilter.frequency.value = profile === 'clear' ? 3200 : (profile === 'dark' ? 2800 : 240);
  state.toneFilter.gain.value = profile === 'clear' ? 3.5 : (profile === 'dark' ? -3.5 : 0);
  state.toneFilter.Q.value = 0.8;
}

function setMicGain() {
  byId('mic-volume-label').textContent = byId('mic-volume').value + '%';
  if (state.micGain && state.audioContext) {
    state.micGain.gain.setTargetAtTime(Number(byId('mic-volume').value) / 100, state.audioContext.currentTime, 0.02);
  }
}

function addAudioStream(audioContext, destination, stream, gainValue) {
  if (!stream || !stream.getAudioTracks().length) return;
  const source = audioContext.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
  const gain = audioContext.createGain();
  gain.gain.value = gainValue;
  source.connect(gain);
  gain.connect(destination);
}

async function startRecording() {
  if (state.recorder) return;
  const sourceId = byId('source-select').value;
  if (!sourceId) return notify('Wähle zuerst einen Bildschirm oder ein Fenster aus.', true);
  const width = Math.min(4096, Math.max(320, Number(byId('output-width').value) || 1080));
  const height = Math.min(4096, Math.max(320, Number(byId('output-height').value) || 1920));
  const fps = Number(byId('fps-select').value) || 60;
  const format = formatCandidates.find((candidate) => candidate.mime === byId('video-format').value);
  if (!format) return notify('Für diese App ist kein unterstütztes Videoformat verfügbar.', true);

  byId('start-record').disabled = true;
  setEngineStatus('Aufnahme wird vorbereitet …', false);
  let fileStarted = false;

  try {
    await window.capture.selectSource(sourceId);
    state.displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: fps, max: fps } },
      audio: byId('system-audio').checked
    });
    const displayVideo = document.createElement('video');
    displayVideo.muted = true;
    displayVideo.playsInline = true;
    displayVideo.srcObject = new MediaStream(state.displayStream.getVideoTracks());
    await displayVideo.play();

    if (byId('mic-select').value) {
      state.microphoneStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: byId('mic-select').value },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        },
        video: false
      });
    }
    if (byId('camera-enabled').checked) {
      const cameraId = byId('camera-select').value;
      if (!cameraId) throw new Error('Wähle zuerst eine Webcam aus oder deaktiviere das Kamera-Bild.');
      state.cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { deviceId: { exact: cameraId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Die Aufnahmefläche konnte nicht initialisiert werden.');
    const cameraVideo = document.createElement('video');
    cameraVideo.muted = true;
    cameraVideo.playsInline = true;
    if (state.cameraStream) {
      cameraVideo.srcObject = state.cameraStream;
      await cameraVideo.play();
    }

    const paint = () => {
      context.fillStyle = '#050608';
      context.fillRect(0, 0, width, height);
      if (displayVideo.readyState >= 2) drawCover(context, displayVideo, width, height);
      if (state.cameraStream) drawCameraOverlay(context, cameraVideo, width, height);
      state.drawFrame = requestAnimationFrame(paint);
    };
    paint();

    state.canvasStream = canvas.captureStream(fps);
    state.audioContext = new AudioContext();
    await state.audioContext.resume();
    const mixedAudio = state.audioContext.createMediaStreamDestination();
    if (byId('system-audio').checked) addAudioStream(state.audioContext, mixedAudio, state.displayStream, 1);
    if (state.microphoneStream) {
      const micSource = state.audioContext.createMediaStreamSource(state.microphoneStream);
      const highPass = state.audioContext.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = 80;
      state.toneFilter = state.audioContext.createBiquadFilter();
      updateToneFilter();
      state.micGain = state.audioContext.createGain();
      setMicGain();
      const compressor = state.audioContext.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 16;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.18;
      micSource.connect(highPass);
      highPass.connect(state.toneFilter);
      state.toneFilter.connect(compressor);
      compressor.connect(state.micGain);
      state.micGain.connect(mixedAudio);
    }

    const outputStream = new MediaStream(state.canvasStream.getVideoTracks().concat(mixedAudio.stream.getAudioTracks()));
    const file = await window.capture.startFile({
      title: byId('record-title').value,
      outputDirectory: state.outputDirectory,
      extension: format.extension
    });
    state.filePath = file.filePath;
    fileStarted = true;
    state.writeChain = Promise.resolve();
    state.writeError = null;
    state.recorder = new MediaRecorder(outputStream, {
      mimeType: format.mime,
      videoBitsPerSecond: width * height * fps > 100000000 ? 14000000 : 10000000,
      audioBitsPerSecond: 192000
    });

    state.recorder.ondataavailable = (event) => {
      if (!event.data || !event.data.size) return;
      const data = event.data;
      state.writeChain = state.writeChain.then(async () => {
        await window.capture.writeChunk(await data.arrayBuffer());
      });
      state.writeChain.catch((error) => {
        state.writeError = error;
        if (state.recorder && state.recorder.state !== 'inactive') state.recorder.stop();
      });
    };

    state.recorder.onerror = (event) => {
      state.writeError = event.error || new Error('Der Medienrecorder hat einen Fehler gemeldet.');
      if (state.recorder && state.recorder.state !== 'inactive') state.recorder.stop();
    };

    state.recorder.onstop = async () => {
      try {
        await state.writeChain;
        if (state.writeError) throw state.writeError;
        const saved = await window.capture.finishFile();
        state.filePath = saved.filePath;
        byId('save-state').textContent = 'Gespeichert: ' + saved.filePath;
        notify('Aufnahme gespeichert (' + Math.max(1, Math.round(saved.size / 1048576)) + ' MB).');
      } catch (error) {
        try { await window.capture.finishFile(); } catch {}
        byId('save-state').textContent = 'Dateifehler: ' + humanError(error);
        notify('Videodatei konnte nicht vollständig gespeichert werden: ' + humanError(error), true);
      } finally {
        cleanupCapture();
        setControls(false, false);
        setEngineStatus('Aufnahme bereit', false);
      }
    };

    state.recorder.start(1000);
    state.segmentStarted = Date.now();
    state.activeElapsed = 0;
    state.timerHandle = setInterval(updateTimer, 250);
    state.displayStream.getVideoTracks()[0].addEventListener('ended', () => {
      if (state.recorder && state.recorder.state !== 'inactive') state.recorder.stop();
    }, { once: true });
    byId('preview-video').srcObject = state.canvasStream;
    byId('preview-empty').hidden = true;
    byId('preview-source-label').textContent = state.sources.find((source) => source.id === sourceId)?.name || 'Bildschirmaufnahme';
    byId('save-state').textContent = 'Aufnahme läuft · ' + state.filePath;
    setControls(true, false);
    setEngineStatus('PC-Aufnahme läuft', true);
  } catch (error) {
    if (fileStarted) {
      try { await window.capture.finishFile(); } catch {}
    }
    cleanupCapture();
    setControls(false, false);
    setEngineStatus('Aufnahme bereit', false);
    byId('save-state').textContent = humanError(error);
    notify(humanError(error), true);
  }
}

function updateTimer() {
  const elapsed = state.activeElapsed + (state.recorder && state.recorder.state === 'recording' ? Date.now() - state.segmentStarted : 0);
  byId('timer').textContent = formatTime(elapsed);
}

function pauseOrResume() {
  if (!state.recorder) return;
  if (state.recorder.state === 'recording') {
    state.recorder.pause();
    state.activeElapsed += Date.now() - state.segmentStarted;
    setControls(true, true);
    setEngineStatus('Aufnahme pausiert', true);
    updateTimer();
  } else if (state.recorder.state === 'paused') {
    state.recorder.resume();
    state.segmentStarted = Date.now();
    setControls(true, false);
    setEngineStatus('PC-Aufnahme läuft', true);
  }
}

function stopRecording() {
  if (!state.recorder || state.recorder.state === 'inactive') return;
  if (state.recorder.state === 'recording') state.activeElapsed += Date.now() - state.segmentStarted;
  state.recorder.stop();
  setEngineStatus('Datei wird abgeschlossen …', true);
  byId('save-state').textContent = 'Videodatei wird fertiggestellt …';
}

function cleanupCapture() {
  cancelAnimationFrame(state.drawFrame);
  clearInterval(state.timerHandle);
  state.timerHandle = null;
  [state.displayStream, state.microphoneStream, state.cameraStream, state.canvasStream].forEach((stream) => {
    if (stream) stream.getTracks().forEach((track) => track.stop());
  });
  state.displayStream = null;
  state.microphoneStream = null;
  state.cameraStream = null;
  state.canvasStream = null;
  state.recorder = null;
  state.micGain = null;
  state.toneFilter = null;
  if (state.audioContext) state.audioContext.close().catch(() => {});
  state.audioContext = null;
  byId('preview-video').srcObject = null;
  byId('preview-empty').hidden = false;
  byId('preview-source-label').textContent = 'Keine Aufnahme aktiv';
  byId('timer').textContent = '00:00:00';
}

async function chooseFolder() {
  const folder = await window.capture.chooseOutputFolder();
  if (!folder) return;
  state.outputDirectory = folder;
  byId('output-path').textContent = folder;
  byId('save-state').textContent = 'Speicherort: ' + folder;
  await window.capture.saveSettings({ outputDirectory: folder });
}

async function initialize() {
  const settings = await window.capture.getSettings();
  state.outputDirectory = settings.outputDirectory;
  byId('output-path').textContent = state.outputDirectory;
  await refreshSources();
  refreshFormats();
  setOutputMode('portrait');
  setControls(false, false);
  setEngineStatus('Aufnahme bereit', false);
}

byId('refresh-sources').addEventListener('click', refreshSources);
byId('refresh-all').addEventListener('click', async () => {
  await refreshSources();
  await refreshDevices();
});
byId('refresh-devices').addEventListener('click', refreshDevices);
byId('choose-folder').addEventListener('click', () => chooseFolder().catch((error) => notify(humanError(error), true)));
byId('start-record').addEventListener('click', startRecording);
byId('pause-record').addEventListener('click', pauseOrResume);
byId('stop-record').addEventListener('click', stopRecording);
byId('open-folder').addEventListener('click', () => window.capture.openFolder(state.outputDirectory));
byId('mic-volume').addEventListener('input', setMicGain);
byId('tone-profile').addEventListener('change', updateToneFilter);
byId('camera-enabled').addEventListener('change', () => {
  byId('camera-select').disabled = !byId('camera-enabled').checked;
});
byId('output-mode').addEventListener('change', (event) => setOutputMode(event.target.value));
byId('output-width').addEventListener('input', updateOutputSummary);
byId('output-height').addEventListener('input', updateOutputSummary);
byId('fps-select').addEventListener('change', updateOutputSummary);
byId('video-format').addEventListener('change', () => {
  const chosen = formatCandidates.find((candidate) => candidate.mime === byId('video-format').value);
  if (chosen) byId('footer-format').textContent = 'Encoder: ' + chosen.label;
});

initialize().catch((error) => {
  setEngineStatus('Initialisierung fehlgeschlagen', false);
  notify('App-Initialisierung fehlgeschlagen: ' + humanError(error), true);
});