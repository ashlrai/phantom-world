// Assemble the three offline pages. No generated player, workshop or recording is checked in.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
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
const time = (stamp) => stamp.slice(11, 19);
const css = read('style.css');
// Share the tape's pinned projection and editorial clock. Only the scene changes.
const js = [
  "(() => { 'use strict';",
  read('../shift-tape/tape.js'),
  'const recording = ' + JSON.stringify(record) + ';',
  read('play.js'),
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
  styles: pins('style', css), scripts: pins('script', js), css, js,
  scene: read('crossing.svg'), license: read('LICENSE'),
  checkTime: time(record.check.completed_at), mergeTime: time(record.publication.merged_at),
  // These are trusted static sibling editions, never a URL, upload, or user-controlled string.
  extras: JSON.stringify({ tape, workshop }).replaceAll('<', '\\u003c'),
};
const html = read('page.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!Object.hasOwn(substitutions, key)) throw new Error('Unknown build field ' + key);
  return substitutions[key];
});
if (process.argv[2] === '--stdout') process.stdout.write(Buffer.from(html));
else writeFileSync(here('index.html'), html);
