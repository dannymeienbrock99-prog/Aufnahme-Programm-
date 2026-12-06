'use strict';
window.Layout = (() => {
  const types = { screen: 'Monitor', window: 'Fenster / Spiel', camera: 'Kamera / Capture-Karte', mic: 'Mikrofon',
    image: 'Bild / Banner', video: 'Videodatei', text: 'Text' };
  const presets = { portrait: [1080, 1920], landscape: [1920, 1080], wide: [2560, 720] };
  const key = () => crypto.randomUUID();
  const copy = value => structuredClone(value);
  function number(value, min, max, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }
  const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const label = (v, size) => String(v ?? '').slice(0, size);
  function scene(name) { return { id: key(), name, background: '#101114', layers: [] }; }
  function source(type, name, extra = {}) {
    const bounds = { camera: [.62, .68, .34, .27], image: [.1, .1, .48, .24], text: [.08, .68, .84, .19] };
    const [x, y, w, h] = bounds[type] || [0, 0, 1, 1];
    return { id: key(), type, name, x, y, w, h, visible: true, locked: false, opacity: 1,
      fit: type === 'camera' ? 'cover' : 'contain', volume: 1, tone: 'natural', text: '', color: '#ffffff', font: .065, ...extra };
  }
  function project() {
    const first = scene('Szene 1');
    return { version: 1, scenes: [first], active: first.id, output: {
      mode: 'portrait', width: 1080, height: 1920, fps: 30, mime: '', system: true, systemVolume: 1
    } };
  }
  function restore(raw) {
    if (raw?.version !== 1 || !Array.isArray(raw.scenes)) return project();
    const p = project(), o = raw.output || {};
    p.scenes = [];
    const ids = new Set();
    function unique(v) {
      const id = typeof v === 'string' && v && !ids.has(v) ? v : key();
      ids.add(id); return id;
    }
    for (const data of raw.scenes) {
      if (!data || !Array.isArray(data.layers)) continue;
      const s = scene(label(data.name, 64) || 'Szene');
      s.id = unique(data.id); s.background = color(data.background, '#101114');
      for (const item of data.layers) {
        if (!item || !Object.hasOwn(types, item.type)) continue;
        const l = source(item.type, label(item.name, 120) || types[item.type]);
        l.id = unique(item.id);
        l.w = number(item.w, .02, 1, l.w); l.h = number(item.h, .02, 1, l.h);
        l.x = number(item.x, 0, 1 - l.w, 0); l.y = number(item.y, 0, 1 - l.h, 0);
        l.visible = item.visible !== false; l.locked = item.locked === true;
        l.opacity = number(item.opacity, 0, 1, 1); l.volume = number(item.volume, 0, 2, 1);
        l.fit = item.fit === 'cover' ? 'cover' : 'contain';
        l.color = color(item.color, '#ffffff'); l.text = label(item.text, 2000);
        l.font = number(item.font, .01, .2, .065);
        l.tone = ['clear', 'warm', 'dark'].includes(item.tone) ? item.tone : 'natural';
        for (const field of ['device','asset','displayId','sourceName']) l[field] = label(item[field], 512);
        s.layers.push(l);
      }
      p.scenes.push(s);
    }
    if (!p.scenes.length) return project();
    p.active = p.scenes.some(s => s.id === raw.active) ? raw.active : p.scenes[0].id;
    const mode = Object.hasOwn(presets, o.mode) || o.mode === 'custom' ? o.mode : 'portrait';
    const dims = presets[mode] || [number(o.width, 320, 7680, 1920), number(o.height, 320, 4320, 1080)];
    p.output = { mode, width: Math.round(dims[0] / 2) * 2, height: Math.round(dims[1] / 2) * 2,
      fps: [24, 25, 30, 50, 60].includes(o.fps) ? o.fps : 30,
      mime: label(o.mime, 120), system: o.system !== false, systemVolume: number(o.systemVolume, 0, 2, 1) };
    return p;
  }
  function duplicate(s) {
    const d = copy(s); d.id = key(); d.name = (d.name.slice(0, 55) + ' (Kopie)');
    for (const layer of d.layers) layer.id = key();
    return d;
  }
  return { types, presets, number, scene, source, project, restore, duplicate };
})();

