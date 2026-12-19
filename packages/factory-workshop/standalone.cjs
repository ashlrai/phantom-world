// Embed only trusted package sources. The compact edition also fits First Shift.
'use strict';
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
const pin = (content) => "'sha256-" + createHash('sha256').update(content).digest('base64') + "'";

function build(trials, integration) {
  const route = Boolean(integration);
  const add = integration || { scripts: '', styles: '', code: '' };
  let css = ['workshop.css', ...(trials ? ['trials.css'] : []), ...(route ? ['route.css'] : [])].map(read).join('\n');
  if (route) css = css.replace('overlook.svg', 'data:image/svg+xml;base64,' + Buffer.from(read('overlook.svg')).toString('base64'));
  const parts = [read('charter.js'), read('workshop.js')];
  if (trials) parts.push(read('trial-engine.js'), read('proposal.js'), ...(route ? [add.code] : []), read('trials.js'));
  const code = parts.join('\n');
  let html = read('index.html')
    .replace("script-src 'self'", 'script-src ' + pin(code) + add.scripts)
    .replace("style-src 'self'", 'style-src ' + pin(css) + add.styles)
    .replace('img-src \'self\'; ', route ? "img-src data:; connect-src 'none'; " : '')
    .replace('<link rel="stylesheet" href="workshop.css">', () => '<style>' + css + '</style>')
    .replace('  <link rel="stylesheet" href="trials.css">\n', '')
    .replace(/  <script defer src="(?:charter|workshop|trial-engine|proposal|trials)\.js"><\/script>\n/g, '');
  if (route) html = html.replace('<body>', () => '<body class="on-trial">' + add.opening);
  else if (trials) html = html.replace('<body>', '<body data-start="trials">');
  else html = html.replace(/^  .*id="(?:open-trials|trials)".*\n/gm, '');
  return html.replace('</body>', () => '<script>' + code + '</script>\n</body>');
}

async function main(mode) {
  if (mode !== '--route') return process.stdout.write(build(mode === '--trials'));
  const add = await require('./spine.cjs')(read, pin);
  process.stdout.write(build(true, add));
}

if (require.main === module) {
  main(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1; });
} else module.exports = build(false);
