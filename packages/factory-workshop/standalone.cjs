// Optional portable edition. Embed only trusted package sources, never a charter.
'use strict';
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
const pin = (content) => "'sha256-" + createHash('sha256').update(content).digest('base64') + "'";
const css = read('workshop.css');
const code = read('charter.js') + '\n' + read('workshop.js');
const html = read('index.html')
  .replace("script-src 'self'", 'script-src ' + pin(code))
  .replace("style-src 'self'", 'style-src ' + pin(css))
  .replace('img-src \'self\'; ', '')
  .replace('<link rel="stylesheet" href="workshop.css">', () => '<style>' + css + '</style>')
  .replace(/  <script defer src="(?:charter|workshop)\.js"><\/script>\n/g, '')
  .replace('</body>', () => '<script>' + code + '</script>\n</body>');

if (require.main === module) process.stdout.write(html);
module.exports = html;
