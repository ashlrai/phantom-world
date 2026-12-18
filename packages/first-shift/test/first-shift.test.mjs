import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { inflateSync } from 'node:zlib';
import workshop from '../../factory-workshop/standalone.cjs';

const here = (name) => new URL(name, import.meta.url);
const build = (path) => execFileSync(process.execPath, [fileURLToPath(here(path)), '--stdout'], {
  encoding: 'utf8',
});
const edition = build('../build.mjs');
const extras = JSON.parse(edition.split('id="pages">')[1].split('</script>')[0]);

const bundledWorkshop = inflateSync(Buffer.from(extras.workshopDeflate, 'base64')).toString('utf8');

test('portable bytes are deterministic and contain the exact sibling editions', () => {
  assert.equal(edition, build('../build.mjs'));
  assert.equal(bundledWorkshop, workshop);
  assert.equal(extras.tape, build('../../shift-tape/build.mjs'));
  assert.equal(Buffer.byteLength(edition) < 150 * 1024, true);
});

test('public projection and source are bundled without a second evidence engine', () => {
  const projector = readFileSync(here('../../shift-tape/tape.js'), 'utf8').replaceAll('\r\n', '\n');
  const fixture = JSON.parse(readFileSync(here('../../../fixtures/phantom-14518.json'), 'utf8'));
  assert.ok(edition.includes(projector));
  assert.ok(edition.includes('const recording = ' + JSON.stringify(fixture) + ';'));
});

test('outer policy pins every inline program and stylesheet and disallows connections', () => {
  const policy = edition.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(policy.includes("default-src 'none'"));
  assert.ok(policy.includes("connect-src 'none'"));
  assert.ok(policy.includes("form-action 'none'"));
  for (const page of [edition, extras.tape, bundledWorkshop]) {
    for (const tag of ['style', 'script']) {
      const content = page.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
      const pin = createHash('sha256').update(content).digest('base64');
      const directive = policy.split('; ').find((line) => line.startsWith(tag + '-src'));
      assert.ok(directive.includes("'sha256-" + pin + "'"));
    }
  }
});

test('signal uses the matching recorded cut, keeps the rail closed on unknown and invalid evidence', () => {
  const fixture = JSON.parse(readFileSync(here('../../../fixtures/phantom-14518.json'), 'utf8'));
  const projector = readFileSync(here('../../shift-tape/tape.js'), 'utf8');
  const signal = readFileSync(here('../signal.js'), 'utf8');
  const { chooseSignal, signalCuts, frame } = runInNewContext(
    projector + '\n' + signal + '\n({ chooseSignal, signalCuts, frame });');
  for (const [index, receipts] of [[0, 3], [1, 4], [2, 5]]) {
    const cut = frame(fixture, signalCuts[index]);
    assert.equal(cut.rows.length, receipts);
    assert.equal(cut.rows.some(row => row.label === 'PR merged'), index === 2);
    const clear = chooseSignal(fixture, index, 'clear');
    assert.equal(clear.cleared, index === 2);
    assert.equal(clear.feedback, index === 2 ? 'clear' : 'blocked');
    assert.equal(chooseSignal(fixture, index, 'hold').index, Math.min(2, index + 1));
    assert.equal(chooseSignal(fixture, index, 'hold').cleared, false);
    assert.equal(chooseSignal(fixture, index, 'hold').feedback, 'held');
  }
  for (const failure of [null, { ...fixture, head: '' },
    { ...fixture, publication: { ...fixture.publication, head: '' } }]) {
    const result = chooseSignal(failure, 2, 'clear');
    assert.equal(result.cleared, false);
    assert.equal(result.feedback, 'blocked');
    assert.equal(result.index, 2);
    assert.match(result.message, /cannot be verified/);
  }
});

test('first visit uses one existing moment and two fixed, isolated source links', () => {
  assert.equal(edition.split('id="moment"').length, 2);
  assert.ok(edition.includes('const publicCheck = null;'));
  const links = [...edition.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>/g)];
  assert.equal(links.length, 2);
  assert.equal(links[0][1], 'https://github.com/ashlrai/phantom/pull/14518');
  assert.equal(links[1][1], 'https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937');
  for (const [anchor] of links) {
    assert.match(anchor, /rel="noopener noreferrer"/);
    assert.match(anchor, /referrerpolicy="no-referrer"/);
  }
  assert.doesNotMatch(edition + bundledWorkshop, /\bfetch\(|XMLHttpRequest|WebSocket/);
});

test('the build does not accept a target, credentials or a private receipt', () => {
  for (const args of [['--public-check'], ['--stdout', '--public-check', 'other'], ['--stdout --public-check']]) {
    assert.throws(() => execFileSync(process.execPath, [fileURLToPath(here('../build.mjs')), ...args],
      { stdio: 'pipe' }), { status: 1 });
  }
});
