'use strict';
const $ = id => document.getElementById(id);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const opt = (value, label) => new Option(label, value);
const isDesktop = type => type === 'screen' || type === 'window';
const isDevice = type => isDesktop(type) || type === 'camera' || type === 'mic';
let project = Layout.project(), selected = '', preview = false, busy = false, ready = false, closing = false;
let directory = '', task = Promise.resolve(), saveTimer, revision = 0, savedRevision = 0, saving = Promise.resolve();
let sceneAction = 'add', relinkId = '', pickerGeneration = 0, dragging = null;
const scene = () => project.scenes.find(s => s.id === project.active);
const layer = () => scene().layers.find(l => l.id === selected);
function message(text, error = false) { $('feedback').textContent = text; $('feedback').dataset.error = String(error); }
function explain(error) {
  if (error?.name === 'NotAllowedError') return 'Windows hat den Zugriff verweigert. Prüfe die Gerätefreigabe in den Windows-Einstellungen.';
  return String(error?.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
const mixer = new StudioMixer($('canvas'), name => { message(name + ' wurde getrennt. Wähle die Quelle erneut aus.', true); drawGuides(); renderLists(); });
const recorder = new StudioRecorder(mixer, async (file, error) => {
  try {
    if (!closing) await mixer.apply(scene(), preview, project.output);
    if (error) message('Aufnahme unterbrochen. ' + explain(error) + (file ? ' · ' + file.path : ''), true);
    else if (file) message('Gespeichert · ' + file.path);
  } catch (e) { message(explain(e), true); }
  render();
});
const recording = () => Boolean(recorder.rec);
const live = () => preview || recording();
function mark() {
  revision++; clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flush().catch(e => message('Layout konnte nicht gespeichert werden. ' + explain(e), true)), 180);
}
function flush() {
  clearTimeout(saveTimer);
  if (!ready || revision === savedRevision) return saving;
  const rev = revision, value = structuredClone(project);
  saving = saving.catch(() => {}).then(async () => { if (rev <= savedRevision) return; await window.capture.save(value); savedRevision = rev; });
  return saving;
}
function run(action) {
  if (busy || closing || !ready) return;
  busy = true; controls();
  task = (async () => {
    try { await action(); } catch (error) { message(explain(error), true); }
    finally { busy = false; render(); }
  })();
  return task;
}
function warnLayers() {
  if (mixer.errors.size) message([...mixer.errors.values()].join('\n'), true);
}
async function replaceScene(next, pick = selected) {
  if (recording()) requireVisual(next);
  await mixer.apply(next, live(), project.output, recording());
  project.scenes[project.scenes.findIndex(s => s.id === next.id)] = next;
  selected = next.layers.some(l => l.id === pick) ? pick : '';
  mark(); warnLayers();
}
async function editScene(fn, pick = selected) {
  const next = structuredClone(scene());
  fn(next); await replaceScene(next, pick);
}
async function switchScene(next) {
  if (recording()) requireVisual(next);
  await mixer.apply(next, live(), project.output, recording());
  if (!project.scenes.some(s => s.id === next.id)) project.scenes.push(next);
  project.active = next.id; selected = ''; mark(); message(''); warnLayers();
}
function requireVisual(s) {
  if (!s.layers.some(l => l.visible && l.type !== 'mic' && l.opacity > 0 && (l.type !== 'text' || l.text.trim()))) throw Error('Diese Szene hat keine sichtbare Quelle.');
}
function changeLayer(fn) {
  const l = layer(); if (busy || closing || !l) return;
  fn(l); mixer.properties(); drawGuides(); mark();
}
function makeButton(text, title, action, cls) {
  const b = document.createElement('button'); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
  b.className = cls || ''; b.textContent = text; b.addEventListener('click', action); return b;
}
function row(name, sub, picked, select, id) {
  const wrap = document.createElement('div'); wrap.className = 'row'; wrap.dataset.selected = String(picked); wrap.dataset.item = id;
  const b = makeButton('', name, select, 'row-pick'); b.setAttribute('aria-pressed', String(picked));
  const strong = document.createElement('strong'); strong.textContent = name;
  const tag = document.createElement('small'); tag.textContent = sub;
  b.append(strong, tag); wrap.append(b); return wrap;
}
function renderLists() {
  $('scenes').replaceChildren(...project.scenes.map(s => row(s.name, s.layers.length + (s.layers.length === 1 ? ' Quelle' : ' Quellen'), s.id === project.active,
    () => { if (s.id !== project.active) run(() => switchScene(s)); }, s.id)));
  const layers = scene().layers;
  $('layers').replaceChildren(...[...layers].reverse().map(l => {
    const issue = mixer.scene?.id === scene().id && mixer.issue(l);
    const sub = issue ? 'Quelle prüfen' : (l.locked ? 'Gesperrt · ' : '') + Layout.types[l.type];
    const wrap = row(l.name, sub, l.id === selected, () => { if (!busy) { selected = l.id; render(); } }, l.id);
    wrap.dataset.muted = String(!l.visible);
    const toggle = makeButton(l.visible ? 'An' : 'Aus', l.name + (l.visible ? ' ausblenden / stummschalten' : ' einblenden / aktivieren'), () => run(() => editScene(s => {
      const item = s.layers.find(x => x.id === l.id); item.visible = !item.visible;
    })), 'switch');
    toggle.setAttribute('aria-pressed', String(l.visible)); wrap.append(toggle); return wrap;
  }));
  if (!layers.length) { const p = document.createElement('p'); p.className = 'empty-list'; p.textContent = 'Noch keine Quellen in dieser Szene.'; $('layers').append(p); }
  $('layer-tools').hidden = !layers.length;
}
function readout(id, value) { $(id).textContent = Math.round(value * 100) + ' %'; }
function geometryFields() {
  const l = layer(); if (!l) return;
  const o = project.output;
  for (const [id, prop, scale] of [['pos-x','x',o.width],['pos-y','y',o.height],['size-w','w',o.width],['size-h','h',o.height]]) {
    $(id).value = Math.round(l[prop] * scale);
  }
}
function inspector() {
  const l = layer(), o = project.output;
  $('background').value = scene().background; $('properties').hidden = !l; $('no-selection').hidden = Boolean(l);
  if (l) {
    $('layer-name').value = l.name; $('layer-visible').checked = l.visible; $('layer-lock').checked = l.locked;
    $('visual-props').hidden = l.type === 'mic'; $('fit-row').hidden = l.type === 'text';
    $('fit').value = l.fit; $('alpha').value = Math.round(l.opacity * 100); readout('alpha-value',l.opacity);
    $('text-props').hidden = l.type !== 'text'; $('content').value = l.text; $('ink').value = l.color;
    $('font-size').value = Math.round(l.font * Math.min(o.width,o.height));
    $('audio-props').hidden = !['mic','video'].includes(l.type); $('tone-row').hidden = l.type !== 'mic';
    $('volume').value = Math.round(l.volume * 100); readout('volume-value',l.volume); $('tone').value = l.tone;
    $('relink').hidden = l.type === 'text'; geometryFields();
  }
  $('format').value = o.mode; $('custom-size').hidden = o.mode !== 'custom';
  $('width').value = o.width; $('height').value = o.height; $('fps').value = o.fps; $('mime').value = o.mime;
  $('system').checked = o.system; $('sys-volume').value = Math.round(o.systemVolume * 100); readout('sys-value', o.systemVolume);
}
function controls() {
  const l = layer(), rec = recording(), blocked = busy || !ready || closing, i = scene().layers.indexOf(l);
  $('status').textContent = recorder.rec?.state === 'paused' ? 'Pausiert' : rec ? 'Aufnahme läuft' : preview ? 'Vorschau aktiv' : 'Bearbeiten';
  $('status').dataset.phase = rec ? 'rec' : preview ? 'live' : 'idle';
  $('preview').textContent = preview ? 'Vorschau beenden' : (rec ? 'Vorschau aktiv' : 'Vorschau starten');
  $('preview').setAttribute('aria-pressed', String(live()));
  for (const id of ['record','preview','format','width','height','mime','fps','system','title','folder']) $(id).disabled = blocked || rec;
  $('record').disabled ||= !$('mime').value;
  $('stop').disabled = $('pause').disabled = blocked || !rec || recorder.rec?.state === 'inactive';
  $('pause').textContent = recorder.rec?.state === 'paused' ? 'Fortsetzen' : 'Pause';
  for (const id of ['source-add','scene-add','scene-copy','scene-name','empty-add','background']) $(id).disabled = blocked;
  $('scene-delete').disabled = blocked || project.scenes.length < 2;
  for (const id of ['layer-lock','layer-name','layer-visible','relink','layer-delete']) $(id).disabled = blocked || !l;
  for (const id of ['pos-x','pos-y','size-w','size-h','fill','center','fit']) $(id).disabled = blocked || !l || l.locked;
  $('layer-up').disabled = blocked || !l || i === scene().layers.length - 1; $('layer-down').disabled = blocked || !l || i < 1;
  $('sys-volume').disabled = blocked || !project.output.system;
  for (const el of document.querySelectorAll('.rows button,#alpha,#content,#ink,#font-size,#volume,#tone')) el.disabled = blocked;
}
function fitStage() {
  const box = $('board').getBoundingClientRect(), o = project.output;
  const scale = Math.min(Math.max(1,box.width - 44)/o.width, Math.max(1,box.height - 44)/o.height);
  $('stage').style.width = o.width * scale + 'px'; $('stage').style.height = o.height * scale + 'px';
}
function place(el, l) {
  el.style.left = l.x * 100 + '%'; el.style.top = l.y * 100 + '%'; el.style.width = l.w * 100 + '%'; el.style.height = l.h * 100 + '%';
}
function drawGuides() {
  const guides = $('guides'); guides.replaceChildren();
  $('empty-stage').hidden = Boolean(scene().layers.length) || recording();
  for (const l of scene().layers) {
    if (!l.visible || l.type === 'mic') continue;
    const issue = mixer.scene?.id === scene().id && mixer.issue(l);
    if (issue || (!live() && (isDesktop(l.type) || l.type === 'camera'))) {
      const box = document.createElement('div'); box.className = issue ? 'ghost problem' : 'ghost';
      box.textContent = l.name + (issue ? ' · Quelle prüfen' : ' · Vorschau aus'); place(box,l); guides.append(box);
    }
  }
  const l = layer();
  if (!l || !l.visible || l.type === 'mic' || !$('show-guides').checked) return;
  const box = document.createElement('div'); box.className = 'selection' + (l.locked ? ' locked' : ''); place(box,l);
  if (!l.locked) for (const corner of ['nw','ne','sw','se']) {
    const h = document.createElement('span'); h.className = 'handle'; h.dataset.corner = corner; box.append(h);
  }
  guides.append(box);
}
function render() {
  $('scene-title').textContent = scene().name;
  $('dimensions').textContent = project.output.width + ' × ' + project.output.height + ' · ' + project.output.fps + ' FPS';
  $('folder').textContent = directory || 'Ordner wählen'; $('folder').title = directory + ' · Speicherort wechseln';
  renderLists(); inspector(); controls(); fitStage(); drawGuides();
}

function editSceneName(action) {
  sceneAction = action;
  $('scene-dialog-title').textContent = action === 'add' ? 'Neue Szene' : 'Szene umbenennen';
  $('scene-input').value = action === 'add' ? 'Szene ' + (project.scenes.length + 1) : scene().name;
  $('scene-dialog').showModal(); $('scene-input').select();
}
$('scene-add').onclick = () => editSceneName('add');
$('scene-name').onclick = () => editSceneName('rename');
$('scene-form').onsubmit = event => {
  event.preventDefault();
  const name = $('scene-input').value.trim(); if (!name) return $('scene-input').focus();
  $('scene-dialog').close();
  run(async () => {
    if (sceneAction === 'rename') { scene().name = name; mark(); return; }
    const s = Layout.scene(name);
    if (recording()) { project.scenes.push(s); mark(); }
    else await switchScene(s);
  });
};
$('scene-copy').onclick = () => run(async () => {
  const d = Layout.duplicate(scene());
  await switchScene(d);
});
function confirmRemoval(title, body, action) {
  $('confirm-title').textContent = title; $('confirm-body').textContent = body;
  const dialog = $('confirm-dialog'); dialog.returnValue = 'cancel';
  dialog.addEventListener('close', () => { if (dialog.returnValue === 'delete') run(action); }, { once: true });
  dialog.showModal();
}
$('scene-delete').onclick = () => {
  const old = scene();
  confirmRemoval('Szene entfernen?', '„' + old.name + '“ und ihre Ebenen werden aus dem Layout entfernt.', async () => {
    const next = project.scenes.find(s => s.id !== old.id);
    await switchScene(next); project.scenes = project.scenes.filter(s => s.id !== old.id); mark();
  });
};
$('layer-delete').onclick = () => {
  const l = layer(); if (!l) return;
  confirmRemoval('Quelle entfernen?', '„' + l.name + '“ aus dieser Szene entfernen?', () => editScene(s => { s.layers = s.layers.filter(x => x.id !== l.id); }, ''));
};
document.querySelectorAll('button.dismiss').forEach(button => button.onclick = () => button.closest('dialog').close());
for (const [value,name] of Object.entries(Layout.types)) $('source-type').append(opt(value,name));
async function showCandidates(disclose = false) {
  const generation = ++pickerGeneration, dialog = $('source-dialog'), type = $('source-type').value;
  const applies = () => dialog.open && generation === pickerGeneration;
  $('pick-device').hidden = !isDevice(type); $('source-text-wrap').hidden = type !== 'text';
  $('file-info').hidden = !['image','video'].includes(type); $('source-error').textContent = '';
  $('source-ok').disabled = false;
  if (!isDevice(type)) return;
  const select = $('device'); select.replaceChildren(opt('','Wird gesucht …')); $('source-ok').disabled = true;
  $('device-refresh').disabled = true;
  try {
    let list;
    if (isDesktop(type)) {
      list = (await window.capture.sources()).filter(d => d.id.startsWith(type + ':'));
    } else {
      if (disclose) {
        const sample = await navigator.mediaDevices.getUserMedia({ audio: type === 'mic', video: type === 'camera' });
        sample.getTracks().forEach(track => track.stop());
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const names = devices.filter(d => d.kind === (type === 'mic' ? 'audioinput' : 'videoinput') && d.deviceId && !['default','communications'].includes(d.deviceId));
      list = [{ id: '', name: type === 'mic' ? 'Windows-Standardmikrofon' : 'Windows-Standardkamera' },
        ...names.map((d,i) => ({ id: d.deviceId, name: d.label || Layout.types[type] + ' ' + (i + 1) }))];
    }
    if (!applies()) return;
    select.replaceChildren(...list.map(x => { const entry = opt(x.id,x.name); entry.dataset.display = x.displayId || ''; return entry; }));
    const current = relinkId && layer();
    if (current && list.some(x => x.id === current.device)) select.value = current.device;
    if (!list.length) { select.append(opt('','Keine verfügbare Quelle')); $('source-error').textContent = 'Öffne das gewünschte Fenster und lade die Liste neu.'; }
    $('source-ok').disabled = !list.length;
  } catch (e) { if (applies()) { $('source-error').textContent = explain(e); select.replaceChildren(); } }
  finally { if (applies()) { $('device-refresh').disabled = false; $('device-refresh').textContent = isDesktop(type) ? 'Liste aktualisieren' : 'Geräte freigeben und neu suchen'; } }
}
function sourceDialog(relink = false) {
  relinkId = relink ? selected : '';
  $('source-dialog-title').textContent = relink ? 'Quelle neu auswählen' : 'Quelle hinzufügen';
  $('source-ok').textContent = relink ? 'Übernehmen' : 'Hinzufügen';
  $('source-type').disabled = relink;
  $('source-type').value = relink ? layer().type : 'screen'; $('source-text').value = '';
  $('source-dialog').showModal(); showCandidates();
}
$('source-add').onclick = $('empty-add').onclick = () => sourceDialog();
$('relink').onclick = () => sourceDialog(true);
$('source-type').onchange = () => showCandidates();
$('device-refresh').onclick = () => showCandidates(true);
$('source-form').onsubmit = event => {
  event.preventDefault();
  const type = $('source-type').value, item = $('device').selectedOptions[0], targetId = relinkId;
  if (isDevice(type) && !item) return;
  const content = $('source-text').value.trim();
  if (type === 'text' && !content) { $('source-error').textContent = 'Gib den Text für diese Ebene ein.'; return; }
  $('source-dialog').close();
  run(async () => {
    let name, spec;
    if (isDevice(type)) { name = item.textContent; spec = { device: item.value, sourceName: name, displayId: item.dataset.display }; }
    else if (type === 'text') { name = content.split('\n')[0].slice(0, 60); spec = { text: content }; }
    else {
      const file = await window.capture.chooseMedia(type); if (!file) return;
      name = file.name; spec = { asset: file.asset };
    }
    const next = structuredClone(scene());
    let l = next.layers.find(x => x.id === targetId);
    if (l) Object.assign(l, spec, { name });
    else { l = Layout.source(type, name, spec); next.layers.push(l); }
    await replaceScene(next, l.id);
  });
};
function shiftLayer(delta) {
  return run(() => editScene(s => {
    const i = s.layers.findIndex(l => l.id === selected);
    const j = clamp(i + delta, 0, s.layers.length - 1);
    const [l] = s.layers.splice(i,1); s.layers.splice(j,0,l);
  }));
}
$('layer-up').onclick = () => shiftLayer(1); $('layer-down').onclick = () => shiftLayer(-1);
$('layer-visible').onchange = () => { const v = $('layer-visible').checked; run(() => editScene(s => { s.layers.find(l => l.id === selected).visible = v; })); };
$('layer-lock').onchange = () => { changeLayer(l => { l.locked = $('layer-lock').checked; }); controls(); renderLists(); };
$('layer-name').onchange = () => { changeLayer(l => { l.name = $('layer-name').value.trim() || Layout.types[l.type]; }); render(); };
function boundsChange(id, prop, scale) {
  $(id).onchange = () => {
    if ($(id).value === '') return geometryFields();
    changeLayer(l => {
      if (l.locked) return;
      const n = Number($(id).value) / project.output[scale];
      if (prop === 'x') l.x = clamp(n,0,1-l.w);
      if (prop === 'y') l.y = clamp(n,0,1-l.h);
      if (prop === 'w') { l.w = clamp(n,.02,1); l.x = Math.min(l.x,1-l.w); }
      if (prop === 'h') { l.h = clamp(n,.02,1); l.y = Math.min(l.y,1-l.h); }
    }); geometryFields();
  };
}
boundsChange('pos-x','x','width'); boundsChange('pos-y','y','height');
boundsChange('size-w','w','width'); boundsChange('size-h','h','height');
$('fill').onclick = () => { changeLayer(l => Object.assign(l,{x:0,y:0,w:1,h:1})); geometryFields(); };
$('center').onclick = () => { changeLayer(l => { l.x = (1-l.w)/2; l.y = (1-l.h)/2; }); geometryFields(); };
$('fit').onchange = () => changeLayer(l => { l.fit = $('fit').value; });
$('alpha').oninput = () => changeLayer(l => { l.opacity = Number($('alpha').value)/100; readout('alpha-value',l.opacity); });
$('content').oninput = () => changeLayer(l => { l.text = $('content').value; });
$('ink').oninput = () => changeLayer(l => { l.color = $('ink').value; });
$('font-size').onchange = () => { changeLayer(l => { l.font = clamp(Number($('font-size').value)/Math.min(project.output.width,project.output.height),.01,.2); }); inspector(); };
$('volume').oninput = () => changeLayer(l => { l.volume = Number($('volume').value)/100; readout('volume-value',l.volume); });
$('tone').onchange = () => changeLayer(l => { l.tone = $('tone').value; });
$('background').oninput = () => { scene().background = $('background').value; mixer.paint(); mark(); };
$('show-guides').onchange = drawGuides;

function position(event) {
  const box = $('stage').getBoundingClientRect();
  return { x:(event.clientX-box.left)/box.width, y:(event.clientY-box.top)/box.height };
}
$('stage').onpointerdown = event => {
  if (busy || closing || !ready || event.button !== 0 || !$('show-guides').checked) return;
  const point = position(event), corner = event.target.dataset.corner;
  let l = layer();
  if (!corner) l = [...scene().layers].reverse().find(item => item.visible && item.type !== 'mic' && point.x >= item.x && point.x <= item.x + item.w && point.y >= item.y && point.y <= item.y + item.h);
  selected = l?.id || ''; $('stage').focus({ preventScroll:true });
  if (l && !l.locked) {
    dragging = { pointer:event.pointerId, corner, start:point, origin:{x:l.x,y:l.y,w:l.w,h:l.h} };
    $('stage').setPointerCapture(event.pointerId);
  }
  render();
};
$('stage').onpointermove = event => {
  if (!dragging || event.pointerId !== dragging.pointer) return;
  const l = layer(); if (!l || l.locked) return;
  const p = position(event), {corner,start,origin:r} = dragging;
  const dx = p.x-start.x, dy = p.y-start.y;
  if (!corner) { l.x = clamp(r.x+dx,0,1-r.w); l.y = clamp(r.y+dy,0,1-r.h); }
  else {
    const left = corner.includes('w'), top = corner.includes('n');
    const maxW = left ? r.x+r.w : 1-r.x, maxH = top ? r.y+r.h : 1-r.y;
    let w = r.w + (left ? -dx : dx), h = r.h + (top ? -dy : dy);
    if (!event.shiftKey) {
      const proposed = Math.abs(dx/r.w) > Math.abs(dy/r.h) ? w/r.w : h/r.h;
      const scale = clamp(proposed,Math.max(.02/r.w,.02/r.h),Math.min(maxW/r.w,maxH/r.h));
      w = r.w*scale; h = r.h*scale;
    }
    l.w = clamp(w,.02,maxW); l.h = clamp(h,.02,maxH);
    l.x = left ? r.x+r.w-l.w : r.x; l.y = top ? r.y+r.h-l.h : r.y;
  }
  mixer.paint(); geometryFields(); drawGuides();
};
function endDrag(event) {
  if (!dragging || event.pointerId !== dragging.pointer) return;
  dragging = null; mark();
}
$('stage').onpointerup = $('stage').onpointercancel = $('stage').onlostpointercapture = endDrag;
$('stage').onkeydown = event => {
  const d = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if (!d || !layer() || layer().locked || dragging) return;
  event.preventDefault(); const step = event.shiftKey ? 10 : 1;
  changeLayer(l => { l.x = clamp(l.x+d[0]*step/project.output.width,0,1-l.w); l.y = clamp(l.y+d[1]*step/project.output.height,0,1-l.h); });
  geometryFields();
};
function setOutput() {
  run(async () => {
    const o = {...project.output}, mode = $('format').value;
    o.mode = mode;
    if (mode === 'custom') {
      o.width = Math.round(clamp(Number($('width').value)||1920,320,7680)/2)*2;
      o.height = Math.round(clamp(Number($('height').value)||1080,320,4320)/2)*2;
    } else [o.width,o.height] = Layout.presets[mode];
    o.fps = Number($('fps').value); o.mime = $('mime').value; o.system = $('system').checked;
    await mixer.apply(scene(),preview,o); project.output = o; mark(); warnLayers();
  });
}
for (const id of ['format','width','height','fps','mime','system']) $(id).onchange = setOutput;
$('sys-volume').oninput = () => { const v = Number($('sys-volume').value)/100; project.output.systemVolume = v; mixer.systemVolume(v); readout('sys-value',v); mark(); };
$('folder').onclick = () => run(async () => { const result = await window.capture.chooseFolder(); if (result) directory = result; });
$('open-folder').onclick = () => window.capture.openFolder().catch(e => message(explain(e),true));
$('preview').onclick = () => run(async () => {
  const next = !preview;
  await mixer.apply(scene(),next,project.output);
  preview = next; message(next ? 'Vorschau aktiv. Die Aufnahme startet mit „Aufnahme starten“.' : 'Vorschau beendet.'); warnLayers();
});
$('record').onclick = () => run(async () => {
  try {
    requireVisual(scene());
    message('Aufnahme wird vorbereitet …');
    const path = await recorder.start(scene(),project.output,$('title').value);
    message('Aufnahme läuft · ' + path);
  } catch (error) { await mixer.apply(scene(),preview,project.output); throw error; }
});
$('pause').onclick = () => { recorder.pause(); controls(); };
$('stop').onclick = () => run(async () => { message('Datei wird gespeichert …'); await recorder.stop(); });
new ResizeObserver(fitStage).observe($('board'));
setInterval(() => {
  const secs = Math.floor(recorder.time()/1000);
  $('time').textContent = [Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(n=>String(n).padStart(2,'0')).join(':');
  $('meter').value = mixer.level();
},200);
window.capture.onClosing(async () => {
  closing = true; controls();
  try {
    if (dragging) { dragging = null; mark(); }
    await task;
    if (recording()) await recorder.stop();
    await flush();
  } catch (error) { message(explain(error),true); }
  finally { mixer.dispose(); await window.capture.readyToClose(); }
});
async function init() {
  controls();
  const data = await window.capture.load(); directory = data.outputDirectory; project = Layout.restore(data.project);
  const formats = StudioRecorder.formats();
  $('mime').replaceChildren(...formats.map(([label, m]) => opt(m,label)));
  if (!formats.some(([,m]) => m === project.output.mime)) project.output.mime = formats[0]?.[1] || '';
  await mixer.apply(scene(),false,project.output);
  ready = true; render(); warnLayers();
  if (!data.project) mark();
}
init().catch(error => { message(explain(error),true); });

