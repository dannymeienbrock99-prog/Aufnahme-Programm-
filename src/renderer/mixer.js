'use strict';
window.StudioMixer = (() => {
  const endTracks = stream => stream?.getTracks().forEach(track => track.stop());
  function deadline(promise, message, late) {
    return new Promise((resolve, reject) => {
      let expired = false;
      const timer = setTimeout(() => { expired = true; reject(Error(message)); }, 12000);
      promise.then(result => { clearTimeout(timer); if (expired) late?.(result); else resolve(result); },
        error => { clearTimeout(timer); if (!expired) reject(error); });
    });
  }
  function waitForFrame(video) {
    if (video.readyState >= 2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      function finish(error) {
        clearTimeout(timer);
        video.removeEventListener('loadeddata', ready); video.removeEventListener('error', failed);
        if (error) reject(error); else resolve();
      }
      const ready = () => finish();
      const failed = () => finish(Error('Videodatei oder Aufnahmegerät liefert kein lesbares Bild.'));
      const timer = setTimeout(() => finish(Error('Die Quelle hat innerhalb von zwölf Sekunden kein Bild geliefert.')), 12000);
      video.addEventListener('loadeddata', ready); video.addEventListener('error', failed);
    });
  }
  function release(r) {
    if (!r) return;
    r.disposed = true;
    if (r.element instanceof HTMLVideoElement) {
      r.element.pause(); r.element.srcObject = null; r.element.removeAttribute('src'); r.element.load();
    }
    endTracks(r.stream);
    for (const n of r.nodes || []) n.disconnect();
  }
  function token(l, scene) {
    if (l.type === 'text') return '';
    if (l.type === 'video') return 'video:' + scene.id + ':' + l.id + ':' + l.asset;
    if (l.type === 'image') return 'image:' + l.asset;
    return l.type + ':' + (l.device || 'default');
  }
  function drawMedia(ctx, el, l, w, h) {
    const iw = el.videoWidth || el.naturalWidth, ih = el.videoHeight || el.naturalHeight;
    if (!iw || !ih) return;
    const k = (l.fit === 'cover' ? Math.max : Math.min)(w / iw, h / ih);
    const dw = iw * k, dh = ih * k;
    ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  function drawText(ctx, l, w, h, canvas) {
    const px = Math.max(4, Math.min(h, Math.min(canvas.width, canvas.height) * l.font));
    ctx.font = '600 ' + px + 'px "Segoe UI", sans-serif';
    ctx.fillStyle = l.color; ctx.textBaseline = 'top';
    let y = 0;
    const emit = line => { if (y < h) ctx.fillText(line, 0, y, w); y += px * 1.17; };
    for (const paragraph of l.text.split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (line && ctx.measureText(next).width > w) { emit(line); line = word; } else line = next;
      }
      emit(line);
      if (y >= h) break;
    }
  }
  function voice(r, layer) {
    if (!r.filter) return;
    const t = layer.tone;
    r.filter.type = t === 'warm' ? 'lowshelf' : 'peaking';
    r.filter.frequency.value = t === 'clear' ? 3200 : t === 'dark' ? 2600 : 240;
    r.filter.gain.value = t === 'clear' || t === 'warm' ? 4 : t === 'dark' ? -5 : 0;
  }
  return class StudioMixer {
    constructor(canvas, onLost) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
      this.pool = new Map(); this.errors = new Map(); this.scene = null; this.live = false;
      this.onLost = onLost; this.timer = null; this.fps = 0;
    }
    async ensureAudio() {
      if (!this.audio) {
        this.audio = new AudioContext();
        this.meter = this.audio.createAnalyser();
        this.meter.fftSize = 256;
        this.samples = new Uint8Array(this.meter.fftSize);
        this.audioOut = this.audio.createMediaStreamDestination();
        this.meter.connect(this.audioOut);
      }
      if (this.audio.state !== 'running') await this.audio.resume();
    }
    level() {
      if (!this.live || !this.meter) return 0;
      this.meter.getByteTimeDomainData(this.samples);
      let peak = 0;
      for (const v of this.samples) peak = Math.max(peak, Math.abs(v - 128) / 128);
      return Math.min(1, Math.max(0, (20 * Math.log10(peak || .00001) + 60) / 60));
    }
    input(r, node, mic) {
      const gain = this.audio.createGain(); gain.gain.value = 0;
      r.nodes = [node, gain]; r.gain = gain;
      if (mic) {
        const lowCut = this.audio.createBiquadFilter(); lowCut.type = 'highpass'; lowCut.frequency.value = 80;
        r.filter = this.audio.createBiquadFilter(); r.filter.Q.value = .8;
        const compressor = this.audio.createDynamicsCompressor(); compressor.threshold.value = -18; compressor.ratio.value = 3;
        node.connect(lowCut).connect(r.filter).connect(compressor).connect(gain);
        r.nodes.push(lowCut, r.filter, compressor);
      } else node.connect(gain);
      gain.connect(this.meter);
    }
    async loadLayer(layer, desktops, fps) {
      const r = { nodes: [] };
      try {
        if (layer.type === 'image') {
          const image = new Image(); image.src = '/media/' + layer.asset;
          await deadline(image.decode(), 'Bild konnte nicht geladen werden.');
          r.element = image; return r;
        }
        let constraints;
        if (layer.type === 'screen' || layer.type === 'window') {
          const match = desktops.find(d => layer.type === 'screen' && layer.displayId
            ? d.displayId === layer.displayId && d.id.startsWith('screen:')
            : d.id === layer.device && (!layer.sourceName || layer.sourceName === d.name));
          if (!match) throw Error('Die Quelle ist nicht mehr verfügbar. Wähle sie unter Eigenschaften erneut.');
          constraints = { audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: match.id, maxFrameRate: 60 } } };
        } else if (['camera', 'mic'].includes(layer.type)) {
          const id = layer.device ? { deviceId: { exact: layer.device } } : {};
          constraints = layer.type === 'camera'
            ? { video: { ...id, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: fps } }, audio: false }
            : { video: false, audio: { ...id, echoCancellation: false, noiseSuppression: true, autoGainControl: false } };
        }
        if (constraints) {
          r.stream = await deadline(navigator.mediaDevices.getUserMedia(constraints), 'Das Gerät antwortet nicht.', endTracks);
          for (const track of r.stream.getTracks()) track.addEventListener('ended', () => {
            if (!r.disposed) { r.ended = true; this.onLost(layer.name); }
          }, { once: true });
        }
        if (layer.type === 'mic') {
          this.input(r, this.audio.createMediaStreamSource(r.stream), true); return r;
        }
        const el = document.createElement('video'); el.playsInline = true; el.muted = true; r.element = el;
        if (layer.type === 'video') {
          el.preload = 'auto'; el.loop = true; el.src = '/media/' + layer.asset;
          await waitForFrame(el);
        } else {
          el.srcObject = r.stream;
          await deadline(el.play(), 'Das Livebild konnte nicht gestartet werden.');
          await waitForFrame(el);
        }
        return r;
      } catch (error) { release(r); throw error; }
    }
    async apply(scene, live, output, strict = false) {
      // Only the active scene owns live devices. Prepare the replacement before switching the canvas.
      if (live) await this.ensureAudio();
      const old = this.pool, next = new Map(), errors = new Map(), created = [];
      const wanted = scene.layers.filter(l => l.visible && l.type !== 'text' && (live || ['image','video'].includes(l.type)));
      const unique = new Map(wanted.map(l => [token(l, scene), l]));
      let desktops = [];
      if ([...unique].some(([k,l]) => (!old.has(k) || old.get(k).ended) && ['screen','window'].includes(l.type))) {
        desktops = await window.capture.sources();
      }
      try {
        await Promise.all([...unique].map(async ([k, l]) => {
          try {
            let r = old.get(k);
            if (r && l.type === 'camera' && !r.ended && live && this.fps !== output.fps) {
              await r.stream.getVideoTracks()[0].applyConstraints({ frameRate: { ideal: output.fps } });
            }
            if (!r || r.ended) { r = await this.loadLayer(l, desktops, output.fps); created.push(r); }
            if (live && l.type === 'video') {
              if (!r.gain) this.input(r, this.audio.createMediaElementSource(r.element), false);
              r.element.muted = false;
              await deadline(r.element.play(), 'Videowiedergabe startet nicht.');
            }
            next.set(k, r);
          } catch (error) { errors.set(k, l.name + ' · ' + (error.message || error)); }
        }));
        if (strict && errors.size) throw Error([...errors.values()].join('\n'));
      } catch (error) { created.forEach(release); throw error; }
      for (const [k,r] of old) if (next.get(k) !== r) release(r);
      for (const r of created) if (![...next.values()].includes(r)) release(r);
      this.pool = next; this.errors = errors; this.scene = scene; this.live = live;
      for (const l of wanted) {
        const r = next.get(token(l,scene));
        if (!live && l.type === 'video' && r) { r.element.pause(); r.element.muted = true; }
      }
      this.properties();
      this.resize(output);
      return errors;
    }
    properties() {
      const seen = new Set();
      for (const l of this.scene?.layers || []) {
        if (!l.visible) continue;
        const key = token(l, this.scene), r = this.pool.get(key);
        if (!r?.gain || seen.has(key)) continue;
        seen.add(key);
        r.gain.gain.setTargetAtTime(this.live ? l.volume : 0, this.audio.currentTime, .01);
        voice(r, l);
      }
      this.paint();
    }
    resize(o) {
      if (this.canvas.width !== o.width) this.canvas.width = o.width;
      if (this.canvas.height !== o.height) this.canvas.height = o.height;
      const fps = this.live ? o.fps : 0;
      if (this.fps !== fps) {
        clearInterval(this.timer);
        this.timer = fps ? setInterval(() => this.paint(), 1000 / fps) : null;
        this.fps = fps;
      }
      this.paint();
    }
    paint() {
      const { ctx, canvas, scene } = this;
      ctx.fillStyle = scene?.background || '#101114'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const l of scene?.layers || []) {
        if (!l.visible || l.type === 'mic') continue;
        const r = this.pool.get(token(l, scene));
        if (l.type !== 'text' && (!r?.element || r.ended)) continue;
        const w = canvas.width * l.w, h = canvas.height * l.h;
        ctx.save();
        ctx.translate(l.x * canvas.width, l.y * canvas.height);
        ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
        ctx.globalAlpha = l.opacity;
        if (l.type === 'text') drawText(ctx, l, w, h, canvas);
        else drawMedia(ctx, r.element, l, w, h);
        ctx.restore();
      }
    }
    issue(l) {
      const k = token(l, this.scene);
      return this.errors.get(k) || (this.pool.get(k)?.ended ? 'Quelle getrennt' : '');
    }
    check(scene) {
      if (!scene.layers.some(l => l.visible && l.type !== 'mic' && l.opacity > 0 && (l.type !== 'text' || l.text.trim()))) throw Error('Füge zuerst eine sichtbare Bild-, Video- oder Textquelle hinzu.');
      for (const l of scene.layers) if (l.visible && this.issue(l)) throw Error(this.issue(l));
    }
    async systemInput(volume) {
      const pending = navigator.mediaDevices.getDisplayMedia({ video: { width: 320, frameRate: 1 }, audio: true, systemAudio: 'include' });
      const stream = await deadline(pending, 'Der Windows-Systemton antwortet nicht.', endTracks);
      const r = { stream }; this.system = r;
      try {
        const tracks = stream.getAudioTracks();
        if (!tracks.length) throw Error('Windows liefert keinen Systemton. Prüfe das Wiedergabegerät oder schalte PC-Ton aus.');
        stream.getVideoTracks().forEach(track => track.stop());
        await this.ensureAudio();
        this.input(r, this.audio.createMediaStreamSource(new MediaStream(tracks)), false);
        this.systemVolume(volume);
      } catch (error) { this.stopSystem(); throw error; }
    }
    systemVolume(v) { if (this.system?.gain) this.system.gain.gain.value = v; }
    stopSystem() { release(this.system); this.system = null; }
    dispose() {
      clearInterval(this.timer); this.stopSystem();
      for (const r of this.pool.values()) release(r);
      this.pool.clear();
      if (this.audioOut) endTracks(this.audioOut.stream);
      if (this.audio) this.audio.close().catch(() => {});
    }
  };
})();

