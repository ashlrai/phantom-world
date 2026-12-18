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
  // Start the real broadcast while the larger Workshop script is still arriving.
  const srcdoc = film.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const opening = `<section id="journey">
    <div class="lookout"><div><strong>Overlook · North Relay</strong>
      <p>Offline broadcast · Starts in rehearsal</p></div>
      <button id="meet" disabled>Meet Kit →</button></div>
    <iframe title="North Relay · Offline broadcast" sandbox="allow-scripts" srcdoc="${srcdoc}"></iframe>
  </section>`;
  const embed = data => JSON.stringify(data).replaceAll('<', '\\u003c');
  const code = [read('handoff.js'), script, read('route.js'), 'const WorkshopRoute = createWorkshopRoute(' +
    embed('<style>' + css + '</style>' + markup) + ',' + embed(brief) + ',' + adapter + ');'].join('\n');
  return { opening, code, scripts: ' ' + pin(filmCode), styles: ' ' + pin(filmStyle) + ' ' + pin(css) };
};
