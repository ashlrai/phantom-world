// Produce a double-clickable single HTML file on stdout. Keep module scopes intact.
// Rewrite this example's relative static imports to bare aliases in a local import
// map so file:// needs neither a dev server nor permission to fetch sibling files.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const digest = text => 'sha256-' + createHash('sha256').update(text).digest('base64');
const imports = {};
const integrity = {};
function include(module) {
  const key = 'atlas/' + module;
  if (key in imports) return key;
  imports[key] = null;
  const source = read(module).replace(/ from '(\.{1,2}\/[^']+\.js)'/g, (_, path) => {
    const dep = posix.join(posix.dirname(module), path);
    if (!/^(src|example)\/[a-z-]+\.js$/.test(dep)) throw new Error('Unexpected dependency');
    return " from '" + include(dep) + "'";
  });
  imports[key] = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
  // An integrity entry lets the browser check each module against its CSP
  // hash without granting script permission to every data URL.
  integrity[imports[key]] = digest(source);
  return key;
}
const main = 'import "' + include('example/atlas.js') + '";';
const aliases = JSON.stringify({ imports, integrity });
const scripts = [digest(aliases), digest(main), ...Object.values(integrity)].map(hash => "'" + hash + "'");
const css = read('example/atlas.css');
const html = read('example/index.html')
  .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE').trimEnd() + '\n-->')
  .replace("script-src 'self'", 'script-src ' + scripts.join(' '))
  .replace("style-src 'self'", "style-src '" + digest(css) + "'")
  .replace('<link rel="stylesheet" href="./atlas.css">', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="./atlas.js"></script>', () =>
    '<script type="importmap">' + aliases + '</script>\n  <script type="module">' + main + '</script>');
process.stdout.write(html);
