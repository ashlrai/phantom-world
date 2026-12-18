import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { compact, expand } from './capture.mjs';
import { verify } from './contract.mjs';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const golden = JSON.parse(readFileSync(file('golden.json'), 'utf8'));
const cli = (...args) => spawnSync(process.execPath, [file('replay.mjs'), ...args], {
  cwd: file('..'), encoding: 'utf8'
});

test('inline per-view data round-trips without changing the observation or mixing client objects', () => {
  const raw = expand(golden);
  const before = structuredClone(raw);
  assert.notEqual(raw.frames[0].A.scene, raw.frames[0].B.text);
  assert.deepEqual(compact(raw), golden);
  assert.deepEqual(raw, before);
  assert.deepEqual(verify(compact(raw)), verify(golden));
});

test('two clients report the same revision yet disagree about the tested source', () => {
  const raw = expand(golden);
  raw.frames[0].B.text.tested = 'sim:track-b';
  assert.throws(() => compact(raw), /B.text.*conflicting/);
});

test('a note changes content across reconnect under the same id', () => {
  const raw = expand(golden);
  raw.frames.at(-1).B.notes[0].text = 'Ready';
  assert.throws(() => compact(raw), /B.notes.*conflicting/);
});

test('inline export must include observations without prefilled tables', () => {
  const raw = expand(golden);
  raw.views = golden.views;
  assert.throws(() => compact(raw), /Mixed/);
  delete raw.views;
  delete raw.frames[0].A.scene;
  assert.throws(() => compact(raw), /A.scene.*missing/);
});

test('CLI works from another directory and distinguishes a supplied capture from the golden file', () => {
  const local = cli('--json');
  const supplied = cli(file('golden.json'), '--json');
  assert.equal(local.status, 0);
  assert.equal(supplied.status, 0);
  const a = JSON.parse(local.stdout);
  const b = JSON.parse(supplied.stdout);
  assert.equal(a.input, 'golden-fixture');
  assert.equal(b.input, 'supplied-capture');
  assert.equal(a.captureSha256, b.captureSha256);
  assert.match(a.captureSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(JSON.parse(cli('--expand').stdout), expand(golden));
});

test('CLI exits nonzero for a bad capture, unreadable JSON or unsupported arguments', () => {
  const invalid = cli(file('sources.json'));
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /FAIL.*capture/);
  assert.equal(cli(file('LICENSE')).status, 1);
  assert.equal(cli('--unknown').status, 2);
});
