// SPDX-License-Identifier: MIT
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { suits, shells, tints } from '../../../public/map.js'

const read = path => readFile(new URL(path,import.meta.url),'utf8')
const hash = text => createHash('sha256').update(text).digest('base64')
async function bundle(paths) {
  const files = await Promise.all(paths.map(read))
  return files.map(s=>s.replace(/^(?:import |export \{).*$/gm,'').replace(/^export /gm,'')).join('\n')
}

export async function buildStudio() {
  const kit = await bundle(['../rig.mjs','../geometry.mjs','../skin.mjs','../avatars.mjs','../studio/view.mjs',
    '../duo/recipe.mjs','../duo/crew.mjs','../duo/patterns.mjs','../duo/wardrobe.mjs','../duo/motion.mjs'])
  const game = await bundle(['../../../public/art/math.js','../../../public/art/mesh.js','../../../public/art/actors.js'])
  const picker = await bundle(['../picker/lobby-import.mjs','choices.mjs','operator.mjs','session.mjs','stage.mjs','view.mjs'])
  const js = '\n"use strict";\n(()=>{\n'+kit+'\nconst {Mesh,drawOperator}=(()=>{\n'+game+
    '\nreturn {Mesh,drawOperator}})()\nconst {suits,shells,tints}='+JSON.stringify({suits,shells,tints})+'\n'+picker+'\n})();\n'
  if (/^\s*(?:import|export)\s/m.test(js) || /<\/script/i.test(js)) throw Error('Unexpected source syntax')
  const css = '\n'+await read('style.css')+'\n'
  const license = (await read('../LICENSE')).trim()
  return (await read('studio.template.html')).replace('<!-- LICENSE -->',()=> '<!--\n'+license+'\n-->')
    .replace('SCRIPT_HASH',()=>hash(js)).replace('STYLE_HASH',()=>hash(css))
    .replace('<!-- CSS -->',()=>'<style>'+css+'</style>').replace('<!-- JS -->',()=>'<script>'+js+'</script>')
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const html = await buildStudio()
  const out = new URL('dist/',import.meta.url)
  await mkdir(out,{recursive:true})
  await writeFile(new URL('studio.html',out),html)
  console.log('studio-lobby/dist/studio.html',Buffer.byteLength(html),'bytes')
}
