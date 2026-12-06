const { protocol } = require('electron');
const { promises: fs, createReadStream } = require('node:fs');
const { Readable } = require('node:stream');
const path = require('node:path');

const ORIGIN = 'studio://app';
const UI = new Set(['index.html', 'styles.css', 'model.js', 'mixer.js', 'record.js', 'app.js']);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.bmp': 'image/bmp', '.gif': 'image/gif',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime'
};
const MEDIA_EXT = { image: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'], video: ['mp4', 'm4v', 'webm', 'mov'] };

protocol.registerSchemesAsPrivileged([{ scheme: 'studio', privileges: {
  standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true
} }]);

async function serve(request, filename) {
  const stat = await fs.stat(filename);
  if (!stat.isFile()) return new Response(null, { status: 404 });
  let first = 0, last = stat.size - 1, status = 200;
  const headers = { 'Content-Type': MIME[path.extname(filename).toLowerCase()], 'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
  const range = request.headers.get('range');
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1] && !m[2])) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + stat.size } });
    first = m[1] ? Number(m[1]) : Math.max(0, stat.size - Number(m[2]));
    last = m[1] && m[2] ? Math.min(last, Number(m[2])) : last;
    if (first < 0 || last < first || first >= stat.size) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + stat.size } });
    headers['Content-Range'] = 'bytes ' + first + '-' + last + '/' + stat.size;
    status = 206;
  }
  headers['Content-Length'] = String(last - first + 1);
  const stream = request.method === 'HEAD' || !stat.size ? null : Readable.toWeb(createReadStream(filename, { start: first, end: last }));
  return new Response(stream, { status, headers });
}

function installProtocol(resolveMedia) {
  protocol.handle('studio', async request => {
    try {
      const url = new URL(request.url);
      if (url.host !== 'app' || !['HEAD', 'GET'].includes(request.method)) return new Response(null, { status: 403 });
      const name = url.pathname.slice(1);
      let file;
      if (UI.has(name)) file = path.join(__dirname, '../renderer', name);
      else if (name === 'brand.png') file = path.join(__dirname, '../../assets/brand-logo.png');
      else if (/^media\/[a-f0-9-]{36}$/.test(name)) file = resolveMedia(name.slice(6));
      return file ? await serve(request, file) : new Response(null, { status: 404 });
    } catch { return new Response(null, { status: 404 }); }
  });
}
module.exports = { ORIGIN, MEDIA_EXT, installProtocol };

