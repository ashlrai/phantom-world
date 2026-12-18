import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { recording } from './replay.mjs';
import { createShift } from './shift.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const hash = (text) => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
export function documentFor(paired = false) {
  const css = read('style.css');
  const bootstrap = paired
    ? 'const send = op => window.twinDesk(op);'
    : 'const local=(' +
      createShift.toString().replaceAll('\r\n', '\n') +
      ')(' +
      JSON.stringify(recording).replaceAll('<', '\\u003c') +
      ');const send=op=>local(0,op);';
  const script = "'use strict';\n" + bootstrap + '\n' + read('player.js');
  const csp =
    "default-src 'none'; base-uri 'none'; form-action 'none'; style-src " +
    hash(css) +
    '; script-src ' +
    hash(script);
  return read('page.html')
    .replace('@LICENSE@', () => read('../../LICENSE'))
    .replace('@POLICY@', csp)
    .replace('@CSS@', () => '<style>' + css + '</style>')
    .replace('@SCENE@', () => read('scene.svg'))
    .replace('@SCRIPT@', () => '<script>' + script + '</script>');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.stdout.write(documentFor());
