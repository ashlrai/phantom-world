// Assemble a separate, offline visitor edition. No source changes to First Shift.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { publicTicket, compareSources } from './archive.mjs';

const path = name => new URL(name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8').replaceAll('\r\n', '\n');
const hash = (bytes, encoding = 'base64') => createHash('sha256').update(bytes).digest(encoding);
function pinned(name, digest) {
  const raw = read(name);
  if (hash(raw, 'hex') !== digest) throw Error('Review changed public input ' + name);
  return JSON.parse(raw);
}
if (process.argv.length !== 3 || process.argv[2] !== '--stdout') throw Error('Use --stdout only.');
const ticket = publicTicket(
  pinned('../../../fixtures/phantom-14518.json', '7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919'),
  pinned('jobs.json', '6662ad8fe99e2f9cb4d1a02aa6a962da4d45a551e26167bd636385f33c3bb2e1'),
);
if (!ticket) throw Error('Mismatched ticket.');
const comparison = compareSources(pinned('provenance.json', 'ca163dcd07ed50e8a4498c9f3ffdbcec359f4742094ae351006093ab8060f52e'));
if (!comparison.publisher || !comparison.tag) throw Error('Unrecognized provenance.');
// The outer frame permits scripts only. Show a native disclosure in place of
// each form-dependent entrance. Refuse to silently ship a changed template.
function workshopHelp(html, opener, id) {
  const start = html.indexOf(opener);
  const end = html.indexOf('</button>', start);
  if (start < 0 || end < 0 || html.lastIndexOf(opener) !== start) throw Error('Review Workshop entrance ' + id);
  const help = `<details class="workshop-help">
    <summary id="${id}">Neighbor · Standalone only</summary>
    <p>Workshop forms are unavailable here. Open <strong>First-Shift.html</strong> separately and choose <strong>Neighbor</strong>.</p>
    <p>To play here, choose <strong>Upgrade Trials</strong> on the First Shift home screen.</p>
  </details>`;
  return html.slice(0, start) + help + html.slice(end + '</button>'.length);
}

// Replace the existing hash in place. Never add a source or relax directives.
function appendPinned(html, tag, file) {
  const original = html.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
  const pin = "'sha256-" + hash(original) + "'";
  if (!html.includes(pin)) throw Error('Unpinned film ' + tag);
  const scoped = original + '\n' + read(file);
  return html.replace(original, () => scoped).replace(pin, "'sha256-" + hash(scoped) + "'");
}

function embeddedFilm(standalone) {
  const home = workshopHelp(standalone, '<button id="neighbor" data-open="workshop">', 'neighbor');
  const html = workshopHelp(home, '<button class="primary" data-open="workshop">', 'neighbor-cross');
  if (html.includes('data-open="workshop"')) throw Error('Unexpected Workshop entrance.');
  const pages = html.split('id="pages">')[1].split('</script>')[0];
  const { tape, workshopDeflate } = JSON.parse(pages);
  if (!tape || !workshopDeflate) throw Error('Review First Shift pages.');
  const stripped = html.replace(pages, () => JSON.stringify({ tape }).replaceAll('<', '\\u003c'))
    .replace('aria-label="Close inspector" autofocus', 'aria-label="Close inspector"');
  const styled = appendPinned(stripped, 'style', 'film.css');
  return appendPinned(styled, 'script', 'film.js');
}

const standalone = execFileSync(process.execPath, [fileURLToPath(path('../build.mjs')), '--stdout'], { encoding: 'utf8' });
const film = embeddedFilm(standalone);
const policy = film.match(/Content-Security-Policy" content="([^"]+)"/)[1];
function pins(kind, content) {
  const line = policy.split('; ').find(item => item.startsWith(kind + '-src '));
  const inherited = line.split(' ').slice(1);
  if (!inherited.length || inherited.some(pin => !/^'sha256-[\w+/]{43}='$/.test(pin))) throw Error('Invalid film policy.');
  return [...inherited, "'sha256-" + hash(content) + "'"].join(' ');
}
const css = read('queue.css');
const js = ["(() => { 'use strict';", read('replay.mjs').replaceAll(/^export /gm, ''), read('viewer.js'), '})();'].join('\n');
const values = {
  js, css, scripts: pins('script', js), styles: pins('style', css), scene: read('../crossing.svg'),
  data: JSON.stringify({ ticket, film, comparison }).replaceAll('<', '\\u003c'), license: read('../LICENSE'),
};
process.stdout.write(read('queue.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!Object.hasOwn(values, key)) throw Error('Unknown template slot.');
  return values[key];
}));
