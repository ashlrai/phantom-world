// Embed only trusted package sources. The compact edition also fits First Shift.
'use strict';
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
const pin = (content) => "'sha256-" + createHash('sha256').update(content).digest('base64') + "'";

function build(trials) {
  const css = ['workshop.css', ...(trials ? ['trials.css'] : [])].map(read).join('\n');
  const code = ['charter.js', 'workshop.js', ...(trials ? ['trial-engine.js', 'proposal.js', 'trials.js'] : [])].map(read).join('\n');
  let html = read('index.html')
    .replace("script-src 'self'", 'script-src ' + pin(code))
    .replace("style-src 'self'", 'style-src ' + pin(css))
    .replace('img-src \'self\'; ', '')
    .replace('<link rel="stylesheet" href="workshop.css">', () => '<style>' + css + '</style>')
    .replace('  <link rel="stylesheet" href="trials.css">\n', '')
    .replace(/  <script defer src="(?:charter|workshop|trial-engine|proposal|trials)\.js"><\/script>\n/g, '');
  if (trials) html = html.replace('<body>', '<body data-start="trials">');
  else html = html.replace(/^  .*id="(?:open-trials|trials)".*\n/gm, '');
  return html.replace('</body>', () => '<script>' + code + '</script>\n</body>');
}

if (require.main === module) process.stdout.write(build(process.argv[2] === '--trials'));
else module.exports = build(false);
