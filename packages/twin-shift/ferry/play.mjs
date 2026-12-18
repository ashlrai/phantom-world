import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { openWindows } from '../desks.mjs';
import { voyage } from './game.mjs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const pin = (data) => "'sha256-" + createHash('sha256').update(data).digest('base64') + "'";
export function documentForFerry() {
  const css = read('ferry.css'),
    js = read('client.js');
  return read('ferry.html')
    .replace('@STYLE_HASH@', pin(css))
    .replace('@SCRIPT_HASH@', pin(js))
    .replace('@STYLE@', () => '<style>' + css + '</style>')
    .replace('@SCRIPT@', () => '<script>' + js + '</script>')
    .replace('@SEA@', () => read('harbor.svg'));
}
export function openFerry({ headless, profiles, clock } = {}) {
  return openWindows({ headless, profiles, dispatch: voyage(clock), html: documentForFerry() });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const session = await openFerry();
  console.log('Last Ferry · Both players must take a seat. Closing either window ends practice.');
  process.once('SIGINT', session.close);
  process.once('SIGTERM', session.close);
}
