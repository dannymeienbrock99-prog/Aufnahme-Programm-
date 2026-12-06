'use strict';
window.StudioRecorder = class StudioRecorder {
  static formats() {
    return [
      ['WebM · VP8 / Opus','video/webm;codecs=vp8,opus'],
      ['WebM · VP9 / Opus','video/webm;codecs=vp9,opus'],
      ['MP4 · H.264 / AAC','video/mp4;codecs=avc1.42001f,mp4a.40.2'],
      ['MP4 · automatisch','video/mp4'], ['WebM · automatisch','video/webm']
    ].filter(([,mime]) => MediaRecorder.isTypeSupported(mime));
  }
  constructor(mixer, onFinish) { this.mixer = mixer; this.onFinish = onFinish; this.elapsed = 0; this.rec = null; }
  time() { return this.elapsed + (this.rec?.state === 'recording' ? performance.now() - this.since : 0); }
  async start(scene, output, title) {
    if (this.rec) return;
    if (!title.trim()) throw Error('Gib der Aufnahme zuerst einen Titel.');
    if (!output.mime || !MediaRecorder.isTypeSupported(output.mime)) throw Error('Wähle ein verfügbares Dateiformat.');
    if (!scene.layers.some(l => l.visible && l.type !== 'mic')) throw Error('Füge zuerst eine sichtbare Quelle hinzu.');
    let opened = false, frameStream;
    try {
      if (output.system) await this.mixer.systemInput(output.systemVolume);
      await this.mixer.apply(scene, true, output, true);
      this.mixer.check(scene);
      frameStream = this.mixer.canvas.captureStream(output.fps);
      const stream = new MediaStream([...frameStream.getVideoTracks(), ...this.mixer.audioOut.stream.getAudioTracks()]);
      const rec = new MediaRecorder(stream, { mimeType: output.mime,
        videoBitsPerSecond: Math.round(Math.max(3000000, Math.min(42000000, output.width * output.height * output.fps * .12))),
        audioBitsPerSecond: 192000 });
      const path = await window.capture.startFile({ title, extension: output.mime.includes('mp4') ? 'mp4' : 'webm' });
      opened = true;
      let writes = Promise.resolve(), failure;
      const abort = error => {
        failure = error || Error('Der Encoder wurde unterbrochen.');
        if (rec.state !== 'inactive') this.stop();
      };
      this.done = new Promise(resolve => {
        rec.ondataavailable = event => {
          if (!event.data.size) return;
          const part = event.data;
          writes = writes.then(async () => { if (!failure) await window.capture.writeChunk(await part.arrayBuffer()); }).catch(abort);
        };
        rec.onerror = event => abort(event.error);
        rec.onstop = async () => {
          let saved = null;
          try { await writes; saved = await window.capture.finishFile(); }
          catch (error) { failure = failure || error; }
          finally {
            frameStream.getTracks().forEach(t => t.stop());
            this.mixer.stopSystem(); this.rec = null;
          }
          try { await this.onFinish(saved, failure); } finally { resolve(saved); }
        };
      });
      this.rec = rec; this.elapsed = 0; this.since = performance.now();
      rec.start(500);
      this.mixer.paint();
      return path;
    } catch (error) {
      this.rec = null;
      frameStream?.getTracks().forEach(t => t.stop());
      this.mixer.stopSystem();
      if (opened) await window.capture.finishFile().catch(() => {});
      throw error;
    }
  }
  pause() {
    if (this.rec?.state === 'recording') {
      this.elapsed = this.time(); this.rec.pause();
    } else if (this.rec?.state === 'paused') {
      this.since = performance.now(); this.rec.resume();
    }
  }
  stop() {
    if (!this.rec) return Promise.resolve();
    if (this.rec.state !== 'inactive') {
      this.elapsed = this.time(); this.rec.stop();
    }
    return this.done;
  }
};

