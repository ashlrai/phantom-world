// Produce a double-clickable single HTML file on stdout. Keep module scopes intact.
// Rewrite this example's relative static imports to bare aliases in a local import
// map so file:// needs neither a dev server nor permission to fetch sibling files.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const imports = {};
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
  return key;
}
const main = 'import "' + include('example/atlas.js') + '";';
const aliases = JSON.stringify({ imports });
const hash = s => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'";
const html = read('example/index.html')
  .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE').trimEnd() + '\n-->')
  .replace("script-src 'self'", 'script-src data: ' + hash(aliases) + ' ' + hash(main))
  .replace('<link rel="stylesheet" href="./atlas.css">', () => '<style>' + read('example/atlas.css') + '</style>')
  .replace('<script type="module" src="./atlas.js"></script>', () =>
    '<script type="importmap">' + aliases + '</script>\n  <script type="module">' + main + '</script>');
process.stdout.write(html);
