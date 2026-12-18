import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n');
const build = dir => execFileSync(process.execPath, [join(dir, 'atlas/tools/build.mjs')], { encoding: 'utf8' });
const sha = body => "'sha256-" + createHash('sha256').update(body).digest('base64') + "'";

function one(html, pattern) {
  const matches = [...html.matchAll(pattern)];
  assert.equal(matches.length, 1, String(pattern));
  return matches[0][1];
}

function verifyPolicy(html, script, style) {
  const policy = one(html, /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/gi);
  assert.ok(html.indexOf(policy) < html.search(/<(link|style|script)\b/i));
  assert.equal(policy, [
    "default-src 'none'", 'script-src ' + script, "script-src-attr 'none'",
    'style-src ' + style, "style-src-attr 'none'", 'img-src data:',
    "connect-src 'none'", "base-uri 'none'", "form-action 'none'"
  ].join('; '));
  assert.doesNotMatch(html, /\s(?:style|on\w+)\s*=\s*["']/i);
}

test('District example loads only local CSS and JavaScript with inline attributes disabled', () => {
  const html = read('example/index.html');
  verifyPolicy(html, "'self'", "'self'");
  assert.doesNotMatch(html, /<style\b/i);
  assert.equal(one(html, /<link rel="stylesheet" href="([^"]+)">/g), './atlas.css');
  assert.equal(one(html, /<script type="module" src="([^"]+)"><\/script>/g), './atlas.js');
});

test('Offline district example pins its CSS, import map, entry point and every embedded module', () => {
  const generate = () => execFileSync(process.execPath, [join(root, 'tools/offline.mjs')], { encoding: 'utf8' });
  const html = generate();
  assert.ok(html === generate());
  assert.ok(!html.includes('\r'));
  const css = one(html, /<style>([\s\S]*?)<\/style>/g);
  const map = one(html, /<script type="importmap">([^<]+)<\/script>/g);
  const entry = one(html, /<script type="module">([^<]+)<\/script>/g);
  assert.equal(css, read('example/atlas.css'));
  assert.equal(entry, 'import "atlas/example/atlas.js";');
  const { imports, integrity } = JSON.parse(map);
  assert.ok(Object.hasOwn(imports, 'atlas/example/atlas.js'));
  assert.deepEqual(Object.keys(integrity).sort(), Object.values(imports).sort());
  const hashes = [sha(map), sha(entry)];
  for (const [url, digest] of Object.entries(integrity)) {
    const prefix = 'data:text/javascript;base64,';
    assert.ok(url.startsWith(prefix));
    const hash = sha(Buffer.from(url.slice(prefix.length), 'base64'));
    assert.equal(hash, "'" + digest + "'");
    hashes.push(hash);
  }
  verifyPolicy(html, hashes.join(' '), sha(css));
});

test('Atlas source permits only same-origin styles and scripts, without inline attributes', () => {
  const html = read('atlas/index.html');
  verifyPolicy(html, "'self'", "'self'");
  assert.doesNotMatch(html, /<style\b/i);
  assert.equal(one(html, /<link rel="stylesheet" href="([^"]+)">/g), './style.css');
  assert.equal(one(html, /<script type="module" src="([^"]+)"><\/script>/g), './ui.js');
  const ui = read('atlas/ui.js');
  assert.doesNotMatch(ui, /\sstyle\s*=|\.style\b|\.cssText\b|\.insertRule\b|<style\b/i);
  assert.match(ui, /data-column=/);
  assert.match(ui, /data-row=/);
});

test('Standalone Atlas permits exactly one hashed style and one hashed module', () => {
  const html = build(root);
  const script = one(html, /<script type="module">([\s\S]*?)<\/script>/g);
  const css = one(html, /<style>([\s\S]*?)<\/style>/g);
  assert.equal(html.match(/<script\b/gi).length, 1);
  assert.equal(html.match(/<style\b/gi).length, 1);
  assert.equal(css, read('atlas/style.css'));
  assert.doesNotMatch(html, /<link rel="stylesheet"|data:text\/javascript|<script[^>]+src=/i);
  verifyPolicy(html, sha(script), sha(css));
  assert.ok(script.includes('await openAtlas()'));
});

function copyBuildInputs(t, eol = '\n') {
  const dir = mkdtempSync(join(tmpdir(), 'living atlas '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = ['LICENSE', 'atlas/index.html', 'atlas/style.css', 'atlas/ui.js', 'atlas/tools/build.mjs'];
  for (const folder of ['src', 'atlas/src']) {
    for (const file of readdirSync(join(root, folder))) {
      if (/^[a-z-]+\.js$/.test(file)) files.push(join(folder, file));
    }
  }
  for (const file of files) {
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, read(file).replaceAll('\n', eol));
  }
  return dir;
}

test('A complete CRLF export input set rebuilds the same LF bytes and CSP as LF', t => {
  const expected = build(root);
  assert.ok(!expected.includes('\r'));
  for (const eol of ['\n', '\r\n']) {
    const output = build(copyBuildInputs(t, eol));
    assert.equal(sha(output), sha(expected));
    assert.ok(output === expected);
  }
});

test('Unsupported Atlas source fails before any standalone bytes are emitted', t => {
  const dir = copyBuildInputs(t);
  const file = 'atlas/ui.js';
  const original = read(file);
  for (const [name, source] of [
    ['side-effect import', "  \timport './extra.js';"],
    ['unhandled export', 'void 0;\u2028 \texport default 1;'],
    ['dynamic import', "const load = () => import('./extra.js');"],
    ['multiline dynamic import', "const load = () => import \n\t ('./extra.js');"],
    ['mixed-case end tag', "const marker = '</ScRiPt >';"]
  ]) {
    writeFileSync(join(dir, file), original + '\n' + source + '\n');
    const result = spawnSync(process.execPath, [join(dir, 'atlas/tools/build.mjs')], {
      encoding: 'utf8', timeout: 10000, windowsHide: true
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, name);
    assert.match(result.stderr, /Unsupported source in atlas\/ui\.js/, name);
    assert.equal(result.stdout.length, 0, name);
  }
});

test('Blank lines and longer identifiers do not count as module keywords', t => {
  const dir = copyBuildInputs(t);
  const file = 'atlas/ui.js';
  const valid = 'imported();\nexported();\nfunction imported() {}\nfunction exported() {}';
  writeFileSync(join(dir, file), read(file) + '\n'.repeat(16384) + valid + '\n');
  assert.ok(build(dir).includes(valid));
});
