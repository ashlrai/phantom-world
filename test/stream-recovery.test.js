import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { subscribe } from '../public/net.js';

test('offline callback failure does not stop retries; cancellation clears the pending retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  let fetches = 0, offlineCalls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    fetches++;
    return { ok: false, status: 503 };
  });
  const cancel = subscribe('synthetic', {
    snapshot: () => assert.fail('unexpected snapshot'),
    expired: () => assert.fail('unexpected expiration'),
    offline: () => {
      offlineCalls++;
      throw new Error('synthetic presentation failure');
    },
  });
  t.after(cancel);
  await setImmediate();
  assert.equal(fetches, 1);
  assert.equal(offlineCalls, 1);
  t.mock.timers.tick(750);
  await setImmediate();
  assert.equal(fetches, 2);
  assert.equal(offlineCalls, 2);
  cancel();
  t.mock.timers.tick(1500);
  await setImmediate();
  assert.equal(fetches, 2);
});

test('cancelling inside offline does not reconnect', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 503 }));
  const cancel = subscribe('synthetic', { offline: () => cancel() });
  t.after(cancel);
  await setImmediate();
  t.mock.timers.tick(1500);
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 1);
});
