import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { check, Rooms } from './room.js';
import { busy } from './store-runtime.js';

const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};
const assets = new Map();

function loadAssets(root, prefix = '/') {
  for (const f of readdirSync(root, { withFileTypes: true })) {
    const url = new URL(f.name + (f.isDirectory() ? '/' : ''), root);
    if (f.isDirectory()) loadAssets(url, prefix + f.name + '/');
    else if (f.isFile() && mime[extname(f.name)]) {
      assets.set(prefix + f.name, { type: mime[extname(f.name)], data: readFileSync(url) });
    }
  }
}
loadAssets(new URL('../public/', import.meta.url));
// One fixed asset, read at startup. No package directory is served.
assets.set('/yard-mixer.js', {
  type: mime['.js'],
  data: readFileSync(new URL('../packages/switchyard-feedback/src/sound.mjs', import.meta.url)),
});

async function readBody(req) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', 'JSON required.', 415);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= 2048, 'Message too large.', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    check(false, 'Malformed message.');
  }
}

function send(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

// This listener is plain HTTP on loopback only. Match the browser's entire
// serialized origin, including the port, against the already checked Host.
function sameOrigin(origin, host) {
  if (origin === undefined) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && url.host === host && url.origin === origin;
  } catch {
    return false;
  }
}

async function handle(rooms, req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'",
  );
  const host = req.headers.host;
  check(/^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/.test(host), 'Use a loopback address.', 403);
  check(sameOrigin(req.headers.origin, host), 'Wrong origin.', 403);
  const path = req.url === '/' ? '/index.html' : req.url;
  if (req.method === 'GET' && assets.has(path)) {
    const asset = assets.get(path);
    res.writeHead(200, { 'Content-Type': asset.type + '; charset=utf-8' });
    if (rooms.store && path === '/index.html') {
      res.end(asset.data.toString('utf8').replace('<body>', '<body data-members="paired">'));
    } else res.end(asset.data);
    return;
  }
  if (req.method === 'POST' && path === '/api/create')
    return send(res, 201, rooms.create(await readBody(req)));
  if (req.method === 'POST' && path === '/api/join') return send(res, 201, rooms.join(await readBody(req)));
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization)?.[1];
  if (req.method === 'POST' && path === '/api/enter')
    return send(res, 200, rooms.enter(token, await readBody(req)));
  if (!['/api/stream', '/api/state', '/api/command'].includes(path))
    return send(res, 404, { error: 'Not found.' });
  if (req.method === 'POST' && path === '/api/command') {
    const body = await readBody(req);
    const receipt = rooms.command(rooms.auth(token), body);
    return send(res, 200, { ok: true, receipt });
  }
  const member = rooms.auth(token);
  if (req.method === 'GET' && path === '/api/state') return send(res, 200, rooms.view(member));
  if (req.method === 'GET' && path === '/api/stream') {
    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('X-Accel-Buffering', 'no');
    rooms.connect(member, res);
    return;
  }
  send(res, 405, { error: 'Unsupported method.' });
}

export function makeServer(options) {
  const rooms = new Rooms(options);
  const server = createServer(
    { requestTimeout: 10_000, headersTimeout: 10_000, maxHeaderSize: 8192 },
    (req, res) =>
      handle(rooms, req, res).catch((err) => {
        if (res.headersSent) return res.destroy();
        if (rooms.store?.paused)
          return send(res, 503, { error: 'Room storage needs a restart. Signals paused.' });
        if (busy(err)) {
          res.setHeader('Retry-After', '1');
          return send(res, 503, { error: 'Room storage is busy. Try this action again.' });
        }
        send(res, err.status || 500, { error: err.status ? err.message : 'Room unavailable.' });
      }),
  );
  const timer = setInterval(() => rooms.tick(), 70);
  timer.unref();
  server.on('close', () => clearInterval(timer));
  return {
    rooms,
    server,
    async stop() {
      clearInterval(timer);
      rooms.shutdown();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
