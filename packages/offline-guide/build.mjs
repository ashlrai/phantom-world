// Collect only the existing offline editions. Their generators write to stdout
// or return a string. No source directory receives generated pages.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '../fleet-observatory/bundle.mjs';

if (process.argv.length !== 3 || !process.argv[2].trim()) {
  throw new Error('Choose a new folder. Run node packages/offline-guide/build.mjs ./offline-editions');
}

const output = resolve(process.argv[2]);
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
function render(name, ...args) {
  const entry = fileURLToPath(new URL('../' + name, import.meta.url));
  return execFileSync(process.execPath, [entry, ...args], { windowsHide: true, timeout: 15000 });
}

const css = read('guide.css');
const digest = createHash('sha256').update(css).digest('base64');
const index = read('index.template.html')
  .replace('STYLE_HASH', digest)
  .replace('/*GUIDE_STYLE*/', () => css);
const files = {
  'index.html': index,
  'LICENSE.txt': read('../../LICENSE'),
  'shift-tape.html': render('shift-tape/build.mjs', '--stdout'),
  'broadcast.html': render('broadcast-desk/build.mjs', '--stdout'),
  'observatory.html': bundle(),
  'atlas.html': render('city-layout/atlas/tools/build.mjs'),
  'factory.html': render('factory-workshop/standalone.cjs')
};

// A fresh directory keeps the archive independent of pre-existing local files.
mkdirSync(output);
for (const [name, bytes] of Object.entries(files)) {
  writeFileSync(join(output, name), bytes, { flag: 'wx' });
}
console.log('Open ' + join(output, 'index.html'));
