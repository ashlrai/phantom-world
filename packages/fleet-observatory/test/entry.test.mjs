import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { preview } from '../preview.mjs';
import { bundle } from '../bundle.mjs';

const source = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const scripts = ['observatory.js', 'exercise.js', 'skyline.js', 'panel.js'];

async function start(t) {
  const server = preview(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  return 'http://' + address + ':' + port + '/';
}

test('the local browser entry serves the exact page, stylesheet and scripts in order', async t => {
  const url = await start(t);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  const html = await response.text();
  assert.equal(html, source('index.html'));
  assert.match(html, /Synthetic fixture/);
  assert.match(html, /Read only/);
  assert.match(html, /connect-src 'none'/);
  assert.deepEqual([...html.matchAll(/<script defer src="([^"]+)"/g)].map(match => match[1]), scripts);
  for (const name of ['index.html', 'style.css', ...scripts]) {
    const result = await fetch(url + name);
    assert.equal(result.status, 200);
    assert.equal(await result.text(), source(name));
  }
});

test('the preview accepts only static reads and has no feed, files or mutation endpoint', async t => {
  const url = await start(t);
  for (const path of ['feed', 'package.json', 'test/contract.test.mjs']) {
    assert.equal((await fetch(url + path)).status, 404);
  }
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  const head = await fetch(url, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('the portable page contains all local sources once, with matching script and style hashes', () => {
  const html = bundle();
  assert.equal(html, bundle());
  assert.doesNotMatch(html, /<script[^>]+src=|<link rel="stylesheet"|unsafe-inline/);
  assert.match(html, /connect-src 'none'/);
  for (const name of ['style.css', ...scripts]) {
    assert.equal(html.split(source(name).replace(/\r\n/g, '\n')).length, 2);
  }
  for (const [tag, directive] of [['script', 'script-src'], ['style', 'style-src']]) {
    const body = html.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
    const hash = createHash('sha256').update(body).digest('base64');
    assert.ok(html.includes(directive + " 'sha256-" + hash + "'"));
  }
});

test('the documented opt-in frame is accepted and its busy pool has zero measured free lanes', async () => {
  const { default: api } = await import('../observatory.js');
  const example = source('CONTRACT.md').replace(/\r\n/g, '\n').split('```json\n')[1].split('\n```')[0];
  const { kind, source: slot, observedAt } = api.decode(example);
  const reader = api.create({ kind, source: slot });
  assert.equal(reader.connect().receive(example, observedAt), 'accepted');
  const view = reader.read(observedAt);
  assert.equal(view.coverage.records, 4);
  assert.equal(view.work[0].state, 'stalled');
  assert.equal(view.pools[0].free, 0);
});
