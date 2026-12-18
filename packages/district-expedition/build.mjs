import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = filename => readFileSync(new URL(filename, import.meta.url), 'utf8').replaceAll('\r\n','\n');
const hash = value => "'sha256-" + createHash('sha256').update(value).digest('base64') + "'";
const sheet = read('harbor.css');
const modules = ['district.js','engine.js','art.js','play.js'];
const bundle = modules.map(read).join('\n;\n');
if (bundle.toLowerCase().includes('</script') || sheet.toLowerCase().includes('</style')) {
  throw new Error('Unexpected closing tag in local source');
}

let html = read('index.html');
function replaceOnce(match, output) {
  if (html.split(match).length !== 2) throw new Error('Unexpected entry markup');
  html = html.replace(match, () => output);
}

replaceOnce("style-src 'self'", "style-src " + hash(sheet));
replaceOnce("script-src 'self'", "script-src " + hash(bundle));
replaceOnce('<link rel="stylesheet" href="harbor.css">', '<style>' + sheet + '</style>');
for (const name of modules) replaceOnce(`  <script defer src="${name}"></script>\n`, '');
replaceOnce('</body>', '<script>' + bundle + '</script>\n<!--\n' + read('LICENSE') + '-->\n</body>');
process.stdout.write(html);
