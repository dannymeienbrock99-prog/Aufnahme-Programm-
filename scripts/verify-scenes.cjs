'use strict';
// Exercise the installed renderer and IPC in a separate Electron profile. Use generated media only.
const { app, BrowserWindow, desktopCapturer, dialog, nativeImage } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const dir = fs.mkdtempSync(path.join(process.env.CAPTURE_QA_DIR || os.tmpdir(), 'scene-check-'));
const profile = path.join(dir,'profile'), videos = path.join(dir,'videos');
fs.mkdirSync(profile); fs.mkdirSync(videos);
app.setPath('userData',profile); app.setPath('videos',videos);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
BrowserWindow.prototype.show = function () {};
desktopCapturer.getSources = async () => []; // never enumerate or record the workstation
const red = path.join(dir,'banner.png');
let fileToPick = red;
dialog.showOpenDialog = async () => ({ canceled:false, filePaths:[fileToPick] });
const sleep = n => new Promise(resolve => setTimeout(resolve,n));
const log = (msg) => { fs.appendFileSync(path.join(dir,'result.txt'),msg + '\n'); console.log(msg); };
let ended = false;
function done(err) {
  if (ended) return; ended = true;
  if (err) log(err.stack || String(err));
  log(err ? 'FAILED' : 'PASS');
  app.exit(err ? 1 : 0);
}
setTimeout(()=>done(Error('Zeitüberschreitung beim Szenentest')),85000).unref();

app.once('browser-window-created',(_,win) => {
  const wc = win.webContents;
  wc.on('console-message',(_event, ...args) => {
    const row = args[0]; const msg = typeof row === 'object' ? row.message : args[1];
    if (msg) log('renderer: ' + msg);
  });
  wc.on('render-process-gone',(_,details) => done(Error('Renderer beendet: ' + JSON.stringify(details))));
  wc.once('did-finish-load', async () => {
    const execute = fn => wc.executeJavaScript('(' + fn.toString() + ')()',true);
    try {
      const pixels = Buffer.alloc(64*64*4);
      for (let i=0;i<pixels.length;i+=4) { pixels[i+2]=240; pixels[i+3]=255; }
      fs.writeFileSync(red,nativeImage.createFromBitmap(pixels,{width:64,height:64}).toPNG());
      await execute(async () => {
        const get = id=>document.getElementById(id);
        const wait = async (fn,msg) => { const end=Date.now()+14000; while(!fn()) { if(Date.now()>end) throw Error(msg+' · '+get('feedback').textContent); await new Promise(r=>setTimeout(r,35)); } };
        const set = (id,val,ev='change')=>{get(id).value=val;get(id).dispatchEvent(new Event(ev,{bubbles:true}));};
        const click = id => get(id).click();
        const idle = () => wait(()=>ready && !busy,'Oberfläche blockiert');
        async function add(type, text) {
          click('source-add');set('source-type',type);
          if(type==='text')set('source-text',text,'input');
          await wait(()=>!get('source-ok').disabled,'Quellenauswahl');
          click('source-ok');await idle();
        }
        async function chooseScene(name) {
          const btn = [...get('scenes').querySelectorAll('button')].find(b=>b.title===name);
          if(!btn)throw Error('Szene fehlt: '+name);
          btn.click();await idle();
          if(get('scene-title').textContent!==name)throw Error(get('feedback').textContent);
        }
        window.qa={get,wait,set,click,idle,add,chooseScene};
        await idle();
        click('scene-name');set('scene-input','Gameplay');get('scene-form').requestSubmit();await idle();
        set('format','custom');await idle();set('width','480');await idle();set('height','320');await idle();
        if(get('system').checked)get('system').click();await idle();
        set('background','#16bc48','input');set('title','Layoutcheck','input');
        await add('image');await wait(()=>get('layer-name').value==='banner.png','Bildquelle');
        set('pos-x',96);set('pos-y',64);set('size-w',96);set('size-h',96);
        click('preview');await idle();
        if(get('status').textContent!=='Vorschau aktiv')throw Error('Vorschau fehlt');
        const rgb=Array.from(get('canvas').getContext('2d').getImageData(120,90,1,1).data);
        if(rgb[0]<180||rgb[1]>40)throw Error('Banner fehlt in Vorschau: '+rgb);
        // Input path for drag, resize via the bottom-right handle, and lock.
        const stage=get('stage');
        // Real mouse moves are injected by Electron below; save the pixel locations.
        window.qa.bounds=()=>{const r=stage.getBoundingClientRect(), l=layer();return {x:r.x+(l.x+l.w/2)*r.width,y:r.y+(l.y+l.h/2)*r.height,
          right:r.x+(l.x+l.w)*r.width,bottom:r.y+(l.y+l.h)*r.height,dx:r.width*.055,dy:r.height*.055};};
        await add('text','Team Alpha');set('layer-name','Titel');
        click('layer-down');await idle();
        if(get('layers').querySelector('.row-pick strong').textContent!=='banner.png')throw Error('Ebenenreihenfolge falsch');
        click('layer-visible');await idle();click('layer-visible');await idle();
        const banner=[...get('layers').querySelectorAll('.row-pick')].find(b=>b.title==='banner.png');banner.click();
      });
      const drag = async (x,y,dx,dy) => {
        for(const [type,ex,ey] of [['mouseMove',x,y],['mouseDown',x,y],['mouseMove',x+dx,y+dy],['mouseUp',x+dx,y+dy]]) {
          wc.sendInputEvent({type,x:Math.round(ex),y:Math.round(ey),button:'left',clickCount:1,
            modifiers:type==='mouseMove'&&ex!==x?['leftButtonDown']:[]});
          await sleep(45);
        }
      };
      let b=await execute(()=>qa.bounds());
      await drag(b.x,b.y,b.dx,b.dy);
      const moved=await execute(()=>Number(qa.get('pos-x').value));
      assert.ok(moved>96,'Canvas drag muss die Position ändern (X='+moved+')');
      b=await execute(()=>qa.bounds());await drag(b.right,b.bottom,b.dx,b.dy);
      const resized=await execute(()=>Number(qa.get('size-w').value));
      assert.ok(resized>96,'Eckgriff muss die Quelle vergrößern');
      await execute(async()=>{
        const {get,click,set,idle,add,chooseScene,wait}=qa;
        click('layer-lock');if(!get('pos-x').disabled)throw Error('Quellensperre greift nicht');click('layer-lock');
        await add('camera');await wait(()=>mixer.canvas && [...mixer.pool.values()].some(r=>r.stream?.getVideoTracks().length),'Virtuelle Kamera');
        await add('mic');await wait(()=>[...mixer.pool.values()].some(r=>r.stream?.getAudioTracks().length),'Virtuelles Mikrofon');
        const tracks=[...mixer.pool.values()].flatMap(r=>r.stream?.getTracks()||[]);
        click('preview');await idle();
        if(tracks.some(t=>t.readyState!=='ended'))throw Error('Vorschau aus muss Geräte freigeben');
        click('preview');await idle();if(mixer.errors.size)throw Error([...mixer.errors.values()].join(', '));
        click('scene-copy');await idle();
        if(get('layers').querySelectorAll('.row').length!==4)throw Error('Szenenkopie unvollständig');
        click('scene-delete');click('confirm-delete');await idle();await wait(()=>get('scenes').querySelectorAll('.row').length===1,'Szenenkopie entfernen');
        click('scene-add');set('scene-input','Pause');get('scene-form').requestSubmit();await idle();
        set('background','#2447ce','input');await add('text','Pause');
        await chooseScene('Gameplay');
      });
      const output=path.join(videos,'Crazy_Batto Capture Studio');
      assert.ok(!fs.existsSync(output)||fs.readdirSync(output).length===0,'Vorschau hat eine Aufnahmedatei angelegt');
      log('Vorschau, freie Position/Größe, Ebenen, Sperre, Szenenkopie und Gerätefreigabe geprüft.');
      await execute(async()=>{qa.click('record');await qa.idle(); if(qa.get('status').textContent!=='Aufnahme läuft')throw Error(qa.get('feedback').textContent);});
      await sleep(1050);
      await execute(async()=>{qa.click('pause');if(qa.get('status').textContent!=='Pausiert')throw Error('Pause fehlt');qa.click('pause');await qa.chooseScene('Pause');});
      await sleep(1100);
      await execute(async()=>{qa.click('stop');await qa.idle();if(qa.get('status').textContent!=='Vorschau aktiv')throw Error('Vorschau nach Stopp fehlt');});
      const files=fs.readdirSync(output);assert.equal(files.length,1);fileToPick=path.join(output,files[0]);
      assert.ok(fs.statSync(fileToPick).size>1000);
      await execute(async()=>{
        const {get,add,wait}=qa;await add('video');
        const video=[...mixer.pool.values()].map(r=>r.element).find(e=>e instanceof HTMLVideoElement && e.src.includes('/media/'));
        if(!video)throw Error('Aufgenommene Datei ließ sich nicht als Videoquelle öffnen: '+get('feedback').textContent);
        if(video.videoWidth!==480||video.videoHeight!==320)throw Error('Falsche Videoauflösung');
        const probe=document.createElement('canvas');probe.width=480;probe.height=320;const ctx=probe.getContext('2d',{willReadFrequently:true});
        let green=false,blue=false;
        await wait(()=>{ctx.drawImage(video,0,0);const [r,g,b]=ctx.getImageData(9,9,1,1).data;
          if(g>r+55&&g>b+55)green=true;if(green&&b>r+70&&b>g+55)blue=true;return green&&blue;},'Exportierte Videobilder beider Szenen');
        const layout=structuredClone(project);await flush();
        if(layout.scenes.length!==2)throw Error('Falsche Szenenzahl');
        get('preview').click();await qa.idle();
        location.reload();
      });
      await sleep(700);
      await execute(async()=>{
        const end=Date.now()+9000;while(!document.getElementById('record')||!ready){if(Date.now()>end)throw Error('Neustart');await new Promise(r=>setTimeout(r,40));}
        if(document.querySelectorAll('#scenes .row').length!==2||document.getElementById('status').textContent!=='Bearbeiten')throw Error('Gespeichertes Layout nicht wiederhergestellt');
      });
      log('Ein Video mit zwei dekodierten Szenen, 480 × 320, Pause/Fortsetzen und gespeichertes Layout geprüft.');
      done();
    } catch (error) { done(error); }
  });
});
require(path.join(process.env.CAPTURE_QA_APP || path.join(__dirname,'..'),'src','main','main.cjs'));

