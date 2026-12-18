// Package the existing First Shift edition without touching any of its files.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (file) => new URL(file, import.meta.url);
const read = (file) => readFileSync(here(file), 'utf8').replaceAll('\r\n', '\n');
const firstShift = execFileSync(process.execPath, [fileURLToPath(here('../first-shift/build.mjs')), '--stdout'],
  { encoding: 'utf8' });
// The isolated frame cannot autofocus on load. The native dialog still
// focuses its first control when explicitly opened. Leave the sibling untouched.
const film = firstShift.replace('aria-label="Close inspector" autofocus', 'aria-label="Close inspector"');
const policy = film.match(/Content-Security-Policy" content="([^"]+)"/)[1];
const css = read('style.css');
const js = [read('snapshot.cjs'), read('view.js')].join('\n');
function pins(tag, source) {
  const directive = policy.split('; ').find((item) => item.startsWith(tag + '-src '));
  const hashes = directive.split(' ').slice(1);
  if (!hashes.length || hashes.some((item) => !/^'sha256-[a-zA-Z0-9+/]{43}='$/.test(item))) {
    throw new Error('Expected pinned sibling assets');
  }
  const own = createHash('sha256').update(source).digest('base64');
  return [...hashes, "'sha256-" + own + "'"].join(' ');
}
const parts = {
  styles: pins('style', css), scripts: pins('script', js), css, js,
  replay: JSON.stringify(film).replaceAll('<', '\\u003c'), license: read('LICENSE'),
};
const html = read('page.html').replace(/\{\{(\w+)\}\}/g, (_, name) => {
  if (!Object.hasOwn(parts, name)) throw new Error('Unknown template field');
  return parts[name];
});
if (process.argv[2] === '--stdout') process.stdout.write(Buffer.from(html));
else writeFileSync(here('index.html'), html);
