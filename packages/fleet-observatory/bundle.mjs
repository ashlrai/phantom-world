// Reproducible offline HTML. Hash the exact markup the browser executes.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const load = name => readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";

export function bundle() {
  const css = load('style.css');
  const scripts = [];
  const html = load('index.html').replace(/  <script defer src="([a-z]+\.js)"><\/script>\n/g, (_, name) => {
    scripts.push(load(name));
    return '';
  });
  if (scripts.length !== 4) throw new Error('Preview script inventory changed');
  const js = scripts.join('\n;\n');
  return html
    .replace("script-src 'self'", 'script-src ' + hash(js))
    .replace("style-src 'self'", 'style-src ' + hash(css))
    .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
    .replace('</body>', () => '<script>' + js + '</script>\n</body>');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  writeFileSync(new URL('./fleet-observatory.html', import.meta.url), bundle());
  console.log('Wrote fleet-observatory.html');
}
