import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const builder = fileURLToPath(new URL('./build.mjs', import.meta.url));
const repository = 'https://github.com/ashlrai/phantom';
const contributing = repository + '/blob/master/CONTRIBUTING.md';
const projects = [
  ['phantom', 'Phantom'], ['phantom-secrets', 'Phantom Secrets'],
  ['locus', 'Locus'], ['lexicon', 'Lexicon'], ['ashlr-plugin', 'ashlr-plugin'],
  ['ashlr-md', 'Ashlr MD'], ['ashlr-stack', 'Ashlr Stack'], ['binshield', 'BinShield'],
  ['webfetch', 'WebFetch'], ['ashlr-core-efficiency', 'Core Efficiency']
];
const locations = projects.map(([name]) => 'https://github.com/ashlrai/' + name);
const editions = [
  ['shift-tape.html', 'Shift Tape 01'],
  ['broadcast.html', 'North Relay'],
  ['observatory.html', 'Fleet observatory'],
  ['atlas.html', 'The Living Atlas'],
  ['factory.html', 'Factory Workshop']
];

test('Build an extractable folder with five offline launch paths from any working directory', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'edition guide '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dir = join(cwd, 'offline-editions');
  const run = (...args) => spawnSync(process.execPath, [builder, ...args], { cwd, encoding: 'utf8' });
  const extra = run('alternate-folder');
  assert.equal(extra.status, 1);
  assert.match(extra.stderr, /No arguments expected/);
  assert.deepEqual(readdirSync(cwd), [], 'refuse output arguments before making any files');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'Open ' + join(realpathSync(dir), 'index.html'));
  assert.deepEqual(readdirSync(cwd), ['offline-editions']);
  const names = editions.map(([name]) => name);
  assert.deepEqual(readdirSync(dir).sort(), ['index.html', 'LICENSE.txt', ...names].sort());
  const load = name => readFileSync(join(dir, name), 'utf8');
  const index = load('index.html');
  const css = index.match(/<style>([\s\S]*?)<\/style>/)[1];
  const hash = createHash('sha256').update(css).digest('base64');
  assert.ok(index.includes("style-src 'sha256-" + hash + "'"));
  assert.equal(run().status, 1, 'do not overwrite an existing folder');
  assert.equal(load('index.html'), index);
  assert.match(load('LICENSE.txt'), /MIT License/);
  const links = [...index.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links.filter(path => !path.startsWith('#')), [
    'shift-tape.html', repository, contributing, ...names.slice(1), ...locations, 'LICENSE.txt'
  ]);
  for (const hash of links.filter(path => path.startsWith('#'))) {
    assert.ok(index.includes('id="' + hash.slice(1) + '"'), hash);
  }
  for (const [name, title] of editions) {
    const html = load(name);
    assert.ok(html.includes('<title>' + title), name);
    assert.match(html, /default-src 'none'/);
    assert.match(html, /script-src 'sha256-/);
    assert.doesNotMatch(html, /<(?:script|img|iframe)\b[^>]*\bsrc=|<link rel="stylesheet"|(?:href|src)="https?:/i);
  }
});

test('The entry is script-free, keyboard navigable and its static replay matches the pinned record', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const index = read('index.template.html');
  assert.match(index, /script-src 'none'/);
  assert.match(index, /connect-src 'none'/);
  assert.doesNotMatch(index, /<script|<iframe|<form|<video|<audio|autoplay|\bping=|\bonclick=/i);
  assert.match(index, /<nav aria-label=/);
  assert.match(index, /<details>\s*<summary>/);
  for (const id of ['replay', 'synthetic', 'local', 'projects']) {
    assert.ok(index.includes('<section id="' + id + '" tabindex="-1"'));
  }
  assert.match(read('guide.css'), /:focus-visible/);
  assert.match(index, /None shows live activity/);
  const sections = [...index.matchAll(/<section id="(\w+)"[^>]*>([\s\S]*?)<\/section>/g)];
  const routes = sections.map(([, id, body]) => [
    id, ...[...body.matchAll(/<a\b[^>]*href="([^"#]+)"/g)].map(match => match[1])
  ]);
  assert.deepEqual(routes, [
    ['replay', 'shift-tape.html', repository, contributing],
    ['synthetic', 'broadcast.html', 'observatory.html', 'atlas.html'],
    ['local', 'factory.html'],
    ['projects', ...locations]
  ]);
  assert.match(index, /Recorded<\/b> to switch to the historical replay/);
  const raw = read('../../fixtures/phantom-14518.json');
  assert.equal(createHash('sha256').update(raw).digest('hex'),
    '7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919');
  const { pr, check, publication } = JSON.parse(raw);
  for (const item of [pr, check.id, check.head_sha.slice(0, 7), check.completed_at.slice(11, 19),
    publication.merged_at.slice(11, 19), publication.base]) assert.ok(index.includes(String(item)));
  assert.equal(check.conclusion, 'success');
  assert.equal(publication.merged, true);
});

test('The only external links are the two district actions and ten public repositories', () => {
  const index = readFileSync(new URL('index.template.html', import.meta.url), 'utf8');
  const links = [...index.matchAll(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>/g)];
  assert.deepEqual(links.map(link => link[1]), [repository, contributing, ...locations]);
  for (const [tag] of links) {
    assert.ok(tag.includes('target="_blank" rel="noopener noreferrer"'));
    assert.ok(tag.includes('aria-describedby="online"') || tag.includes(' project-links"'));
  }
  const remaining = links.reduce((html, [tag]) => html.replace(tag, ''), index);
  assert.doesNotMatch(remaining, /https?:|rel="(?:prefetch|preconnect)"|<base\b/i);
  assert.ok(index.includes('name="referrer" content="no-referrer"'));
  assert.ok(index.includes('http-equiv="x-dns-prefetch-control" content="off"'));
  assert.ok(index.includes('Browse all five offline without signing in.'));
  assert.ok(index.includes('GitHub links need internet and open in a new tab.'));
  assert.ok(index.includes('To star Phantom, use <b>Star</b> on the repository page.'));
  assert.ok(index.includes('Watching grants neither admission nor repository access.'));
});

test('Phantom World is the map, with one home engine and nine other locations in the district', () => {
  const index = readFileSync(new URL('index.template.html', import.meta.url), 'utf8');
  const directory = index.split('<ul class="locations"')[1].split('</ul>')[0];
  assert.ok(index.includes('<b>Phantom World</b> is the shared open-source map.'));
  assert.equal(directory.match(/<span>Home engine<\/span>/g)?.length, 1);
  assert.ok(!directory.includes('phantom-world'));
  const rows = directory.split('<li>').slice(1);
  assert.equal(rows.length, 10);
  const jobs = new Set();
  for (const [i, [slug, name]] of projects.entries()) {
    const row = rows[i];
    assert.ok(row.includes('href="' + locations[i] + '"'), slug);
    assert.ok(row.includes('>' + name + '</a>'), slug);
    assert.ok(row.includes('aria-describedby="job-' + slug + ' project-links"'));
    const line = row.split('<p id="job-' + slug + '">')[1].split('</p>')[0];
    assert.ok(line.length > 10 && line.length < 100);
    jobs.add(line);
  }
  assert.ok(rows[0].includes('<span>Home engine</span>'));
  assert.equal(jobs.size, 10);
});
