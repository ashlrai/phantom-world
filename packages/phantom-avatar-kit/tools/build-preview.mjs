// SPDX-License-Identifier: MIT
// Bundle local, import-free script bodies into a single file for file:// use.
import {readFile, writeFile} from 'node:fs/promises';
const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const sources = ['rig.mjs','geometry.mjs','skin.mjs','avatars.mjs','studio/view.mjs','studio/controls.mjs'];
const code = (await Promise.all(sources.map(read))).map(source =>
  source.replace(/^(?:import |export \{).*$/gm,'').replace(/^export /gm,'')).join('\n');
if (/^\s*(?:import|export)\s/m.test(code) || /<\/script/i.test(code)) throw Error('Unexpected module syntax');
const license = (await read('LICENSE')).trim();
const html = (await read('studio/index.html')).replace('<!-- LICENSE -->',
  '<!-- Original procedural models, rigs, preview and controls for Phantom World.\n'+license+'\n-->')
  .replace('<!-- SCRIPT -->', () =>
  '<script>\n"use strict";\n(()=>{\n'+code+'\n})();\n</script>');
await writeFile(new URL('../preview.html',import.meta.url),html);
console.log('preview.html',Buffer.byteLength(html),'bytes');
