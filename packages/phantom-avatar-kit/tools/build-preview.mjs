// SPDX-License-Identifier: MIT
// Bundle local, import-free script bodies into a single file for file:// use.
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const sources = ['rig.mjs','geometry.mjs','skin.mjs','avatars.mjs','studio/view.mjs','studio/controls.mjs'];
const digest = body => createHash('sha256').update(body).digest('base64');
export async function buildPreview() {
  const code = (await Promise.all(sources.map(read))).map(source =>
    source.replace(/^(?:import |export \{).*$/gm,'').replace(/^export /gm,'')).join('\n');
  if (/^\s*(?:import|export)\s/m.test(code) || /<\/script/i.test(code)) throw Error('Unexpected module syntax');
  const license = (await read('LICENSE')).trim();
  const template = await read('studio/index.html');
  const style = template.match(/<style>([\s\S]*?)<\/style>/);
  if (!style || !template.includes('sha256-STYLE_HASH') || !template.includes('<!-- SCRIPT -->'))
    throw Error('Missing preview template slot.');
  const script = '\n"use strict";\n(()=>{\n'+code+'\n})();\n';
  return template.replace('<!-- LICENSE -->',
      '<!-- Original procedural models, rigs, preview and controls for Phantom World.\n'+license+'\n-->')
    .replace('sha256-STYLE_HASH', () => 'sha256-'+digest(style[1]))
    .replace("script-src 'none'", () => "script-src 'sha256-"+digest(script)+"'")
    .replace('<!-- SCRIPT -->', () => '<script>'+script+'</script>');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const html = await buildPreview();
  await writeFile(new URL('../preview.html',import.meta.url),html);
  console.log('preview.html',Buffer.byteLength(html),'bytes');
}
