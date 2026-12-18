// Build the optional route only. Hosts the existing broadcast and Foundry adapter.
'use strict';
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const sources = require('./route-sources.cjs');

module.exports = async function spine(read, pin) {
  const brief = sources.crew();
  const { markup, css, script, adapter } = await sources.panel();
  const film = execFileSync(process.execPath, [join(__dirname, '../broadcast-desk/build.mjs'), '--stdout'], { encoding: 'utf8' });
  const filmCode = film.match(/<script>([\s\S]*?)<\/script>/)[1];
  const filmStyle = film.match(/<style>([\s\S]*?)<\/style>/)[1];
  const embed = data => JSON.stringify(data).replaceAll('<', '\\u003c');
  const code = [read('handoff.js'), script, read('route.js'), 'const WorkshopRoute = createWorkshopRoute(' +
    embed(film) + ',' + embed('<style>' + css + '</style>' + markup) + ',' + embed(brief) + ',' + adapter + ');'].join('\n');
  return { code, scripts: ' ' + pin(filmCode), styles: ' ' + pin(filmStyle) + ' ' + pin(css) };
};
