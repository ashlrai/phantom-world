// Rehearsal only. The stock loopback server reads the same explicit file.
// No room is created and no capability is passed to First Shift.
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { makeServer } from '../../../server/http.js';
import { fileObserver } from '../../../server/observer.js';
import { example } from '../../../fixtures/observation.js';
import { buildObservation } from '../../phantom-observer-bridge/bridge.mjs';

export function fixture(now, phase) {
  const { subject, claimExecution } = example(now, 1, phase);
  const { value } = buildObservation({ subject, claims: claimExecution, observedAt: now, revision: 7 });
  value.kind = 'exercise';
  return value;
}

export async function exerciseOwner() {
  const directory = await mkdtemp(join(tmpdir(), 'first-shift-'));
  const path = join(directory, 'observation.json');
  const write = value => writeFile(path, JSON.stringify(value), { mode: 0o600 });
  const mirror = await fileObserver(path);
  const app = makeServer({ mirror });
  const requests = [];
  app.server.on('request', req => requests.push([req.method, req.url, !!req.headers.authorization, !!req.headers.cookie]));
  try {
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    const port = String(app.server.address().port);
    const render = async () => (await promisify(execFile)(process.execPath, [
      fileURLToPath(new URL('../build.mjs', import.meta.url)), '--stdout', '--observer', path, '--port', port,
    ], { env: { ...process.env, PHANTOM_WORLD_OBSERVER_DIR: directory }, encoding: 'buffer' })).stdout;
    const sample = async data => {
      await write(data);
      await mirror.refresh();
      return { html: await render(), mirrorStatus: mirror.snapshot().status };
    };
    const fresh = await sample(fixture(Date.now(), 1));
    const stale = await sample(fixture(Date.now(), 2));
    const unknown = await sample({});
    await app.stop();
    return { fresh, stale, unknown, disconnected: await render(), requests };
  } finally {
    if (app.server.listening) await app.stop();
    await rm(directory, { recursive: true, force: true });
  }
}
