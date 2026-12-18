// SPDX-License-Identifier: MIT
// Single-file offline distribution. Keep generated HTML out of source control.
import {readFile, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const read=p=>readFile(new URL(p,import.meta.url),'utf8')
const sources=['../rig.mjs','../geometry.mjs','../skin.mjs','../avatars.mjs','../studio/view.mjs',
  'crew.mjs','recipe.mjs','patterns.mjs','wardrobe.mjs','motion.mjs','workshop.mjs']
const hash=text=>createHash('sha256').update(text).digest('base64')

export async function buildWorkshop() {
  const scripts=await Promise.all(sources.map(read))
  const code=scripts.map(s=>s.replace(/^(?:import |export \{).*$/gm,'').replace(/^export /gm,'')).join('\n')
  if(/^\s*(?:import|export)\s/m.test(code) || /<\/script/i.test(code)) throw Error('Unexpected module syntax')
  const js='\n"use strict";\n(()=>{\n'+code+'\n})();\n'
  const css='\n'+await read('workshop.css')+'\n'
  const html=await read('page.html')
  const notice='<!-- Original Signal Crew workshop and procedural accessories.\n'+(await read('../LICENSE')).trim()+'\n-->'
  return html.replace('<!-- NOTICE -->',()=>notice).replace('<!-- CSS -->',()=>'<style>'+css+'</style>')
    .replace('<!-- JS -->',()=>'<script>'+js+'</script>')
    .replace('STYLE_HASH',()=>hash(css)).replace('SCRIPT_HASH',()=>hash(js))
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const out=await buildWorkshop()
  await writeFile(new URL('workshop.html',import.meta.url),out)
  console.log('duo/workshop.html',Buffer.byteLength(out),'bytes')
}
