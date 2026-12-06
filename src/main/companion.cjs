const http = require('node:http');
const crypto = require('node:crypto');
const os = require('node:os');

function isLoopback(address = '') {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function json(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(value));
}

function createCompanionServer({ getState, dispatch, getAddresses, port = 35631 }) {
  let server = null;
  let mobileEnabled = false;
  let host = '127.0.0.1';
  let pairingCode = '';
  let codeExpiresAt = 0;
  const tokens = new Set();
  const attempts = new Map();

  function issueCode() {
    pairingCode = String(crypto.randomInt(100000, 1000000));
    codeExpiresAt = Date.now() + 5 * 60 * 1000;
  }

  function addresses() {
    if (typeof getAddresses === 'function') return getAddresses();
    const values = [];
    for (const list of Object.values(os.networkInterfaces())) {
      for (const item of list || []) {
        if (item.family === 'IPv4' && !item.internal) values.push(item.address);
      }
    }
    return [...new Set(values)];
  }

  function info() {
    return {
      enabled: mobileEnabled,
      addresses: mobileEnabled ? addresses() : [],
      port,
      code: mobileEnabled ? pairingCode : '',
      expiresAt: mobileEnabled ? codeExpiresAt : 0
    };
  }

  async function readBody(request) {
    let raw = '';
    for await (const chunk of request) {
      raw += chunk;
      if (raw.length > 8192) throw new Error('Anfrage ist zu groß.');
    }
    return raw ? JSON.parse(raw) : {};
  }

  function authorized(request) {
    const header = String(request.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    return token && tokens.has(token);
  }

  async function handle(request, response) {
    const route = new URL(request.url, 'http://127.0.0.1').pathname;
    try {
      if (request.method === 'GET' && route === '/health') return json(response, 200, { ok: true });

      if (request.method === 'POST' && route === '/api/pair') {
        if (!mobileEnabled) return json(response, 403, { error: 'Handy-Link ist am PC ausgeschaltet.' });
        const address = request.socket.remoteAddress || 'unknown';
        const now = Date.now();
        const attemptsForAddress = attempts.get(address) || [];
        const recent = attemptsForAddress.filter((time) => now - time < 60000);
        if (recent.length >= 5) return json(response, 429, { error: 'Zu viele Versuche. Warte eine Minute.' });
        recent.push(now);
        attempts.set(address, recent);
        const body = await readBody(request);
        if (now > codeExpiresAt || String(body.code || '') !== pairingCode) {
          return json(response, 401, { error: 'Der Verbindungscode ist falsch oder abgelaufen.' });
        }
        pairingCode = '';
        const token = crypto.randomBytes(32).toString('hex');
        tokens.add(token);
        return json(response, 200, { token, paired: true });
      }

      if (request.method === 'GET' && route === '/api/state') {
        if (!mobileEnabled || !authorized(request)) return json(response, 401, { error: 'Nicht verbunden.' });
        return json(response, 200, await getState());
      }

      if (request.method === 'POST' && route === '/api/command') {
        if (!mobileEnabled || !authorized(request)) return json(response, 401, { error: 'Nicht verbunden.' });
        const body = await readBody(request);
        return json(response, 200, { result: await dispatch(body.action, body.payload || {}) });
      }

      if (request.method === 'POST' && route === '/api/streamdeck') {
        if (!isLoopback(request.socket.remoteAddress)) return json(response, 403, { error: 'Nur lokale Stream-Deck-Aufrufe.' });
        const body = await readBody(request);
        const allowed = new Set([
          'start-recording', 'pause-recording', 'resume-recording', 'stop-recording',
          'start-stream', 'stop-stream', 'toggle-mic', 'set-scene', 'next-scene'
        ]);
        if (!allowed.has(body.action)) return json(response, 400, { error: 'Unbekannte Aktion.' });
        return json(response, 200, { result: await dispatch(body.action, body.payload || {}) });
      }

      return json(response, 404, { error: 'Nicht gefunden.' });
    } catch (error) {
      return json(response, 400, { error: error.message || 'Anfrage fehlgeschlagen.' });
    }
  }

  function listen(bindHost) {
    return new Promise((resolve, reject) => {
      const next = http.createServer(handle);
      next.once('error', reject);
      next.listen(port, bindHost, () => {
        next.removeListener('error', reject);
        server = next;
        host = bindHost;
        resolve();
      });
    });
  }

  async function closeServer() {
    if (!server) return;
    const current = server;
    server = null;
    await new Promise((resolve) => current.close(() => resolve()));
  }

  async function start() {
    if (!server) await listen('127.0.0.1');
    return info();
  }

  async function enableMobile() {
    mobileEnabled = true;
    issueCode();
    tokens.clear();
    if (host !== '0.0.0.0') {
      await closeServer();
      await listen('0.0.0.0');
    }
    return info();
  }

  async function disableMobile() {
    mobileEnabled = false;
    pairingCode = '';
    codeExpiresAt = 0;
    tokens.clear();
    if (host !== '127.0.0.1') {
      await closeServer();
      await listen('127.0.0.1');
    }
    return info();
  }

  async function stop() {
    mobileEnabled = false;
    tokens.clear();
    await closeServer();
  }

  return { start, stop, enableMobile, disableMobile, getMobileInfo: info };
}

module.exports = { createCompanionServer };
