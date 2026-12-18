import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createReleaseReader } from '../release.mjs';

const api = 'https://api.github.com/repos/ashlrai/phantom/releases/latest';
const now = Date.parse('2026-01-04T18:00:00Z');
const stamp = ms => new Date(ms).toUTCString();
const fixture = {
  id: 123, tag_name: 'v10.2.13', draft: false, prerelease: false,
  url: 'https://api.github.com/repos/ashlrai/phantom/releases/123',
  html_url: 'https://github.com/ashlrai/phantom/releases/tag/v10.2.13',
  created_at: '2026-01-01T03:20:00Z', published_at: '2026-01-01T04:15:23Z',
  name: 'discard-me', author: { login: 'discard-me' }, body: 'discard-me',
  assets: [{ browser_download_url: 'discard-me' }], target_commitish: 'discard-me',
};

function reply({ status = 200, headers, patch, body, url = api, redirected = false } = {}) {
  const response = new Response(body ?? JSON.stringify({ ...fixture, ...patch }), {
    status, headers: { date: stamp(now), 'content-type': 'application/json; charset=utf-8', ...headers },
  });
  Object.defineProperties(response, { url: { value: url }, redirected: { value: redirected } });
  return response;
}

function harness(t) {
  const clock = { wall: now, mono: 10 };
  t.mock.method(Date, 'now', () => clock.wall);
  t.mock.method(performance, 'now', () => clock.mono);
  const calls = t.mock.method(globalThis, 'fetch', async () => reply());
  const reader = createReleaseReader();
  const set = options => calls.mock.mockImplementation(async () => reply(options));
  return { reader, clock, calls, set };
}

function absent(row, reason) {
  assert.equal(row.state, 'unknown');
  assert.equal(row.reason, reason);
  assert.equal(row.release, null);
  assert.equal(row.expiresAt, null);
  assert.equal(row.authority, 'none');
  assert.ok(!JSON.stringify(row).includes('discard-me'));
}

test('import and creation are inert, no arguments or custom targets, only one fixed GET', async t => {
  const { reader, calls } = harness(t);
  absent(reader.read(), 'missing');
  assert.throws(() => createReleaseReader({}), TypeError);
  assert.throws(() => reader.refresh('alternate'), TypeError);
  assert.equal(calls.mock.callCount(), 0);
  const first = reader.refresh();
  assert.equal(reader.refresh(), first);
  absent(reader.read(), 'refreshing');
  const row = await first;
  assert.equal(calls.mock.callCount(), 1);
  const [url, options] = calls.mock.calls[0].arguments;
  assert.equal(url, api);
  assert.equal(options.method, 'GET');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'manual');
  assert.equal(options.cache, 'no-store');
  assert.deepEqual(Object.keys(options.headers).sort(), ['Accept', 'User-Agent', 'X-GitHub-Api-Version']);
  assert.equal(options.body, undefined);
  assert.deepEqual(row, {
    schema: 'phantom-world.public-release.v1', origin: 'github-public', authority: 'none',
    repo: 'ashlrai/phantom', source: api, state: 'observed', reason: null,
    responseAt: now, observedAt: now, expiresAt: now + 60000,
    release: { id: 123, tag: 'v10.2.13', publishedAt: Date.parse(fixture.published_at), page: fixture.html_url },
  });
  assert.ok(Object.isFrozen(row) && Object.isFrozen(row.release));
  assert.equal(reader.read(), row);
  assert.equal(calls.mock.callCount(), 1);
});

test('release ID, tag and repository are bound and stable releases are explicit', async t => {
  const { reader, set } = harness(t);
  for (const patch of [
    { id: 124 }, { id: '123' }, { id: 0 }, { id: 2 ** 53 }, { url: fixture.url + '?q' },
    { html_url: fixture.html_url + '/' }, { html_url: fixture.html_url.replace('phantom/', 'other/') },
    { draft: true }, { draft: undefined }, { prerelease: undefined }, { prerelease: true },
    { created_at: null }, { published_at: null }, { published_at: '2026-01-05T00:00:00Z' },
    { published_at: '2025-12-31T18:00:00Z' }, { created_at: '2025-02-30T00:00:00Z' },
  ]) {
    set({ patch });
    absent(await reader.refresh(), 'invalid');
  }
  for (const tag of ['1.2.3', 'v1.2', 'v01.2.3', 'v1.02.3', 'v1.2.03', 'v1.2.3-rc.1',
    'v1.2.3+local', 'V1.2.3', 'v1.2.3 ', 'v1.2.3/extra', 'v1.2.3#fragment', 'v1.2.3\n', 'v1.2.1234567890']) {
    set({ patch: { tag_name: tag, html_url: fixture.html_url.replace('v10.2.13', tag) } });
    absent(await reader.refresh(), 'invalid');
  }
});

for (const [options, reason] of [
  [{ status: 301, headers: { location: 'https://example.invalid' } }, 'redirect'],
  [{ url: api + '?other' }, 'redirect'], [{ redirected: true }, 'redirect'],
  [{ status: 403 }, 'unavailable'], [{ status: 403, headers: { 'x-ratelimit-remaining': '0' } }, 'rate-limited'],
  [{ status: 403, headers: { 'retry-after': '12' } }, 'rate-limited'], [{ status: 429 }, 'rate-limited'],
  [{ status: 404 }, 'missing'], [{ status: 502 }, 'unavailable'],
  [{ headers: { 'content-type': 'text/html' } }, 'invalid'],
  [{ headers: { age: '-1' } }, 'invalid-clock'], [{ headers: { date: 'yesterday' } }, 'invalid-clock'],
  [{ headers: { date: stamp(now + 6000) } }, 'invalid-clock'],
  [{ headers: { age: '60' } }, 'stale'], [{ headers: { date: stamp(now - 60000) } }, 'stale'],
]) {
  test('one request without fallback · ' + JSON.stringify(options), async t => {
    const { reader, set, calls } = harness(t);
    set(options);
    absent(await reader.refresh(), reason);
    assert.equal(calls.mock.callCount(), 1);
  });
}

test('bounded stream, UTF-8, depth and duplicate keys', async t => {
  const { reader, set } = harness(t);
  const text = JSON.stringify(fixture);
  const duplicate = '{"t\\u0061g_name":"discard-me",' + text.slice(1);
  for (const options of [
    { body: '{' }, { body: Uint8Array.of(0xff) }, { body: duplicate },
    { body: text.replace('"id":123', '"id":123.00') },
    { headers: { 'content-length': '262145' } }, { body: text.padEnd(262145) },
    { body: '{"deep":' + '['.repeat(25) + ']'.repeat(25) + ',' + text.slice(1) },
    { body: new ReadableStream({start(c) {
      c.enqueue(Buffer.from(text)); c.enqueue(Buffer.alloc(262144, 32)); c.close();
    }}) },
  ]) {
    set(options);
    absent(await reader.refresh(), 'invalid');
  }
  set({body: text.padEnd(262144)});
  assert.equal((await reader.refresh()).state, 'observed');
});

test('cache age and HTTP Date both shorten validity at exact boundary', async t => {
  const { reader, clock, set } = harness(t);
  set({ headers: { age: '55', date: stamp(now - 53000) } });
  assert.equal((await reader.refresh()).expiresAt, now + 5000);
  clock.wall += 4999;
  assert.equal(reader.read().state, 'observed');
  clock.wall++;
  absent(reader.read(), 'stale');
  set({ headers: { age: '0', date: stamp(now - 54000) } });
  assert.equal((await reader.refresh()).expiresAt, now + 6000);
  clock.wall += 1000;
  absent(reader.read(), 'stale');
  clock.wall--;
  absent(reader.read(), 'invalid-clock');
  clock.wall++;
  absent(await reader.refresh(), 'invalid-clock');
});

test('monotonic expiry and source loss cannot resurrect the last release', async t => {
  const { reader, clock, calls } = harness(t);
  await reader.refresh();
  clock.mono += 60000;
  absent(reader.read(), 'stale');
  await reader.refresh();
  calls.mock.mockImplementation(async () => { throw Error('discard-me'); });
  const retry = reader.refresh();
  absent(reader.read(), 'refreshing');
  absent(await retry, 'unavailable');
  absent(reader.read(), 'unavailable');
});

test('one deadline covers headers and body even when cancellation stalls', async t => {
  const { reader, calls } = harness(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const pending of [new Promise(() => {}), reply({ body: new ReadableStream() })]) {
    let signal;
    calls.mock.mockImplementation((url, options) => { signal = options.signal; return pending; });
    const read = reader.refresh();
    await Promise.resolve();
    t.mock.timers.tick(8000);
    absent(await read, 'timeout');
    assert.ok(signal.aborted);
  }
  assert.equal(calls.mock.callCount(), 2);
});

test('a slow successful response cannot overrun the deadline or refresh stale bytes', async t => {
  const { reader, clock, calls } = harness(t);
  calls.mock.mockImplementation(async () => {
    clock.mono += 8000;
    return reply();
  });
  absent(await reader.refresh(), 'timeout');
  calls.mock.mockImplementation(async () => reply({
    headers: { age: '59' },
    body: new ReadableStream({
      pull(controller) {
        clock.wall += 1000;
        controller.enqueue(Buffer.from(JSON.stringify(fixture)));
        controller.close();
      },
    }, { highWaterMark: 0 }),
  }));
  absent(await reader.refresh(), 'stale');
});
