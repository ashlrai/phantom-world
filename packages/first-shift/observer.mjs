// Owner-only, opt-in check. No seat, room, authorization header or Phantom process.
import { readFileSync } from 'node:fs';
import { get } from 'node:http';
import { decodeObservation, observerInput, readBounded } from '../../server/observer.js';
import { projectObservation } from '../../server/phantom.js';
import { FRESH, timestamp } from '../../server/time.js';

// The public server has no anonymous mirror route. Compare one static World
// asset without cookies, redirects or proxies. This cannot prove attachment.
function worldReachable(port) {
  const expected = readFileSync(new URL('../../public/arrival.js', import.meta.url));
  return new Promise(resolve => {
    const request = get({
      host: '127.0.0.1', port, path: '/arrival.js', agent: false,
      signal: AbortSignal.timeout(1800),
    }, response => {
      let offset = 0;
      response.on('error', () => resolve(false));
      if (response.statusCode !== 200) return response.destroy();
      response.on('data', chunk => {
        if (!chunk.equals(expected.subarray(offset, offset + chunk.length))) response.destroy();
        else offset += chunk.length;
      });
      response.on('end', () => resolve(offset === expected.length && response.complete));
    });
    request.on('error', () => resolve(false));
    request.on('close', () => resolve(false));
  });
}

export function summarizeObserver(value, now) {
  const unknown = { missing: 'Unknown' };
  const exercise = value.kind === 'exercise' && value.subject?.repo === 'example/rail';
  const approved = value.kind === 'observation' && value.subject?.repo === 'ashlrai/phantom';
  if (!(exercise || approved) || value.history != null ||
      value.schema !== 'phantom-world.observe.v1' || value.claimExecution?.rows?.length !== 1) return unknown;
  const observed = timestamp(value.observedAt);
  const sampled = timestamp(value.claimExecution.asOf);
  if (!(sampled <= observed && observed <= now)) return unknown;
  if (now - sampled > FRESH) return { missing: 'Stale' };
  const view = projectObservation(value, now);
  if (view.status !== 'running' && view.status !== 'claimed') return unknown;
  return {
    exercise, status: view.status, revision: view.revision, attempt: view.attempt,
    sampled, observedAt: now, expiresAt: view.validUntil,
  };
}

export async function ownerCheck(name, number = '4173') {
  if (!/^\d{4,5}$/.test(number) || Number(number) < 1024 || Number(number) > 65535) {
    throw Error('Expected a local World port (1024–65535).');
  }
  const directory = process.env.PHANTOM_WORLD_OBSERVER_DIR ?? process.cwd();
  const path = observerInput(directory, name, '.json');
  if (!await worldReachable(Number(number))) return { missing: 'Disconnected or different World' };
  try {
    const value = decodeObservation(await readBounded(path));
    return { connected: true, ...summarizeObserver(value, Date.now()) };
  } catch {
    return { connected: true, missing: 'Unknown' };
  }
}
