import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const load = name => readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const digest = text => createHash('sha256').update(text).digest('base64');

export function preview() {
  const script = ['../observatory.js', 'adapter.js', 'fixtures.js', 'preview.js'].map(load).join('\n;\n');
  const html = load('layout.html');
  const style = html.split('<style>')[1].split('</style>')[0];
  return html.replace('STYLE_HASH', digest(style)).replace('SCRIPT_HASH', digest(script))
    .replace('<!-- SCRIPT -->', () => '<script>' + script + '</script>');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  writeFileSync(new URL('receipt-preview.html', import.meta.url), preview());
  console.log('Wrote receipt-preview.html');
}
