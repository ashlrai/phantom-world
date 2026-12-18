// Assemble the three offline pages. No generated player, workshop or recording is checked in.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import { refresh } from '../public-phantom-feed/refresh.mjs';
import { spectator } from '../public-phantom-feed/spectator.mjs';
import workshop from '../factory-workshop/standalone.cjs';

const here = (name) => new URL(name, import.meta.url);
const read = (name) => readFileSync(here(name), 'utf8').replaceAll('\r\n', '\n');
const hash = (value, encoding = 'base64') => createHash('sha256').update(value).digest(encoding);
const source = read('../../fixtures/phantom-14518.json');
if (hash(source, 'hex') !== '7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919' ||
    source !== read('../shift-tape/phantom-14518.json')) {
  throw new Error('Public record changed. Review the rehearsal and Shift Tape together.');
}
const tape = execFileSync(process.execPath, [fileURLToPath(here('../shift-tape/build.mjs')), '--stdout'],
  { encoding: 'utf8' });
const record = JSON.parse(source);
// The public request is fixed by the existing reader. Nothing in
// the document can choose a target, start a read or pass data back to it.
const args = process.argv.slice(2);
const output = args[0] === '--stdout';
const withCheck = output && args.length === 2 && args[1] === '--public-check';
const owner = output && args[1] === '--observer' &&
  (args.length === 3 || (args.length === 5 && args[3] === '--port'));
if (args.length && !(output && args.length === 1) && !withCheck && !owner) {
  throw new Error('Expected --stdout with optional --public-check or --observer FILE [--port N]');
}
async function publicSnapshot() {
  const { subject, state, reason, observedAt, completedAt, expiresAt } = spectator(await refresh(), Date.now());
  if (reason) return { missing: reason === 'stale' ? 'Stale' : 'Offline or unavailable' };
  if (subject.repo !== record.repo || subject.head !== record.head || subject.run !== record.run ||
      subject.job !== record.check.id || subject.attempt !== record.check.run_attempt) {
    return { missing: 'Different job' };
  }
  return { state, observedAt, completedAt, expiresAt };
}
const check = withCheck ? await publicSnapshot() : null;
const reading = owner ? await (await import('./observer.mjs')).ownerCheck(args[2], args[4]) : null;
const css = read('style.css') + '\n' + read('trial.css');
// Share the tape's pinned projection and editorial clock. Only the scene changes.
const js = [
  "(() => { 'use strict';",
  read('../shift-tape/tape.js'),
  'const recording = ' + JSON.stringify(record) + ';',
  read('signal.js'),
  'const publicCheck = ' + JSON.stringify(check) + ';',
  read('check.js'),
  read('play.js'),
  read('trials.js'),
  read('trial-view.js'),
  owner ? 'const ownerReading = ' + JSON.stringify(reading) + ';\n' + read('owner-view.js') : '',
  '})();',
].join('\n');
// Nested srcdoc documents inherit the parent's CSP. Permit exactly the three sets of inline bytes.
function pins(tag, own) {
  const values = [own, ...[tape, workshop].map((html) => {
    const body = html.split('<' + tag + '>')[1]?.split('</' + tag + '>')[0];
    if (!body) throw new Error('Missing ' + tag + ' in sibling build.');
    return body;
  })];
  return values.map((body) => "'sha256-" + hash(body) + "'").join(' ');
}
const substitutions = {
  ownerEntry: owner ? '<button id="owner-entry" aria-haspopup="dialog">Observer · Owner check →</button>' : '',
  ownerPanel: owner ? read('owner.html') : '',
  styles: pins('style', css), scripts: pins('script', js), css, js,
  scene: read('crossing.svg'), trials: read('trials.html'), license: read('LICENSE'),
  // These are trusted static sibling editions, never a URL, upload, or user-controlled string.
  // Keep Workshop byte-exact, including its own CSP. Only its packaging changes.
  extras: JSON.stringify({ tape, workshopDeflate: deflateSync(workshop).toString('base64') }).replaceAll('<', '\\u003c'),
};
const html = read('page.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!Object.hasOwn(substitutions, key)) throw new Error('Unknown build field ' + key);
  return substitutions[key];
});
if (output) process.stdout.write(Buffer.from(html));
else writeFileSync(here('index.html'), html);
