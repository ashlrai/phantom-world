// Emit a self-contained rehearsal to stdout. No file paths or commands from callers.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const hash = body => "'sha256-" + createHash('sha256').update(body).digest('base64') + "'";
const js = read('shift.mjs') + '\n' + read('viewer.js');
const css = read('style.css');
const data = { js, css, scriptHash: hash(js), styleHash: hash(css) };
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error('Unsupported embedded block');
const html = read('page.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!Object.hasOwn(data, key)) throw new Error('Unknown template field');
  return data[key];
});
process.stdout.write(html.replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE') + '-->'));
