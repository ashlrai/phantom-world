// Single-file export, including on a CRLF checkout. Only the exact emitted
// script and style blocks may execute or apply. No data: script sources.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';

const read = name => readFileSync(new URL('../../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const modules = new Map();
const blocks = [];

// Keep whitespace scans local to a line or to a literal import keyword.
// In particular, a long run of blank lines must not be rescanned at each start.
function unsupportedSource(code) {
  if (/<\/script/i.test(code)) return true;
  if (/\bimport\s*\(/i.test(code)) return true;
  return code.split(/[\r\n\u2028\u2029]/).some(line => {
    const start = line.trimStart();
    return /^import\b/i.test(start) || /^export\b/i.test(start);
  });
}

// The two local module trees use only static named imports and immutable
// function/const exports. Keep their private scopes, including duplicate names.
// Reject unsupported syntax or cycles instead of resolving external modules.
function include(file) {
  if (modules.has(file)) {
    if (!modules.get(file)) throw new Error('Cyclic dependency: ' + file);
    return modules.get(file);
  }
  const id = 'unit' + modules.size;
  modules.set(file, null);
  const names = [];
  const code = read(file)
    .replace(/^(import|export) \{([\w,\s]+)\} from '(\.{1,2}\/[^']+\.js)';$/gm, (_, kind, list, path) => {
      const dep = posix.join(posix.dirname(file), path);
      if (!/^(atlas\/)?src\/[a-z-]+\.js$/.test(dep)) throw new Error('Unexpected dependency');
      const fields = list.split(',').map(key => key.trim());
      const child = include(dep);
      if (!fields.every(key => child.names.includes(key))) throw new Error('Unknown binding in ' + file);
      if (kind === 'export') names.push(...fields);
      return 'const { ' + fields.join(', ') + ' } = ' + child.id + ';';
    })
    .replace(/^export ((?:async )?function|const) (\w+)/gm, (_, kind, name) => {
      names.push(name);
      return kind + ' ' + name;
    });
  if (unsupportedSource(code)) {
    throw new Error('Unsupported source in ' + file);
  }
  blocks.push('const ' + id + ' = await (async () => {\n' + code +
    '\nreturn { ' + names.join(', ') + ' };\n})();');
  const result = { id, names };
  modules.set(file, result);
  return result;
}

include('atlas/ui.js');
const script = blocks.join('\n');
const css = read('atlas/style.css');
if (/<\/style/i.test(css)) throw new Error('Unexpected style boundary');
let html = read('atlas/index.html');
function replaceOnce(marker, replacement) {
  if (html.split(marker).length !== 2) throw new Error('Missing or repeated marker: ' + marker);
  html = html.replace(marker, () => replacement);
}
replaceOnce('<!doctype html>', '<!doctype html>\n<!--\n' + read('LICENSE').trimEnd() + '\n-->');
replaceOnce("script-src 'self'", 'script-src ' + hash(script));
replaceOnce("style-src 'self'", 'style-src ' + hash(css));
replaceOnce('<link rel="stylesheet" href="./style.css">', '<style>' + css + '</style>');
replaceOnce('<script type="module" src="./ui.js"></script>', '<script type="module">' + script + '</script>');
process.stdout.write(html);
