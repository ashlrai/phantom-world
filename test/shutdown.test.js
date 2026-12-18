import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { stopOnSignals } from '../server/shutdown.js';

test('termination signals clear polling and coalesce while asynchronous stop is unsettled', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const runtime = new EventEmitter();
  const poll = t.mock.fn();
  const timer = setInterval(poll, 50);
  const { promise, resolve } = Promise.withResolvers();
  const stop = t.mock.fn(() => promise);
  const report = t.mock.fn();
  stopOnSignals({ stop, timer, runtime, report });
  runtime.emit('SIGINT');
  runtime.emit('SIGINT');
  runtime.emit('SIGTERM');
  t.mock.timers.tick(100);
  assert.equal(stop.mock.callCount(), 1);
  assert.equal(poll.mock.callCount(), 0);
  assert.equal(runtime.listenerCount('SIGTERM'), 1);
  resolve();
  await setImmediate();
  assert.equal(runtime.exitCode, undefined);
  assert.equal(report.mock.callCount(), 0);
  assert.equal(runtime.listenerCount('SIGINT'), 0);
  assert.equal(runtime.listenerCount('SIGTERM'), 0);
});

test('stop rejection reports only a fixed error and sets a failing exit code', async (t) => {
  const runtime = new EventEmitter();
  const report = t.mock.fn();
  stopOnSignals({
    stop: async () => { throw new Error('synthetic private detail'); },
    runtime,
    report,
  });
  runtime.emit('SIGTERM');
  await setImmediate();
  assert.equal(runtime.exitCode, 1);
  assert.deepEqual(report.mock.calls.map(call => call.arguments), [['Unable to stop the room service cleanly.']]);
  assert.equal(runtime.listenerCount('SIGINT'), 0);
});
