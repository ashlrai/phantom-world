import { createServer } from 'node:http';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { makeServer } from '../../server/http.js';
import { openStore } from '../../server/store.js';
import { observer } from '../../server/observer.js';
import { example } from '../../fixtures/observation.js';
import { allows, directory, readFixture, readPrivate, writePrivate } from './fixtures.js';

const loopback = '127.0.0.1';
const routes = new Set(['POST /api/enter', 'GET /api/state', 'GET /api/stream', 'POST /api/command']);

function reject(res, status) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end('{"error":"Pilot access denied."}');
}

// Reuse the real HTTP dispatcher in process. Its own server never listens.
// No identity headers, room selectors, forwarding destination or CORS.
function endpoint(app, access, grant, ready) {
  return createServer({ requestTimeout: 10000, headersTimeout: 10000, maxHeaderSize: 8192 }, (req, res) => {
    if (!ready()) return reject(res, 503);
    const host = loopback + ':' + req.socket.localPort;
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
      return reject(res, 403);
    if (req.url.startsWith('/api/')) {
      if (!routes.has(req.method + ' ' + req.url)) return reject(res, 403);
      const principal = access.authenticate(req.headers.authorization);
      if (!allows(grant, principal)) return reject(res, 401);
    } else if (req.method !== 'GET') return reject(res, 403);
    app.server.emit('request', req, res);
  });
}

export async function start(dir) {
  const grants = readFixture(dir);
  const store = openStore(dir);
  const endpoints = [];
  let app,
    ready = false;
  async function stop() {
    ready = false;
    await Promise.all(
      endpoints.map(
        (server) =>
          new Promise((resolve) => {
            server.close(resolve);
            server.closeAllConnections();
          }),
      ),
    );
    if (app) await app.stop();
    else store.close();
  }
  try {
    const access = directory(grants, store);
    // Fixed at boot. Never refresh stale work into a fresh claim.
    const stale = Buffer.from(JSON.stringify(example(Date.now(), 1, 2)));
    const mirror = observer({ read: () => stale });
    await mirror.refresh();
    app = makeServer({ store, mirror, observeRoom: access.observeRoom });
    const file = 'ports.json';
    const saved = existsSync(join(dir, file)) ? readPrivate(dir, file) : undefined;
    const ports = {},
      urls = {};
    for (const [subject, grant] of access.active) {
      const port = saved === undefined ? 0 : saved?.[subject];
      if (saved !== undefined && !(Number.isInteger(port) && port >= 1024 && port <= 65535))
        throw Error('Invalid pilot ports.');
      const server = endpoint(app, access, grant, () => ready);
      endpoints.push(server);
      server.listen(port, loopback);
      await once(server, 'listening');
      ports[subject] = server.address().port;
      urls[subject] = 'http://' + loopback + ':' + ports[subject];
    }
    if (saved === undefined) writePrivate(dir, file, JSON.stringify(ports));
    ready = true;
    return { urls, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
