// SPDX-License-Identifier: MIT
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { suits, shells, tints } from '../../../public/map.js'
import { lobbyTintLabel } from '../picker/lobby-import.mjs'

const read = async file => (await readFile(new URL(file, import.meta.url), 'utf8')).replaceAll('\r\n','\n')
const digest = text => createHash('sha256').update(text).digest('base64')

// Match the kit's standalone builds. Include only the renderer and its local
// dependencies, never the studio controller, lobby UI, or shared game state.
async function bundle(paths) {
  const files = await Promise.all(paths.map(read))
  return files.map(s => s.replace(/^(?:import |export \{).*$/gm,'').replace(/^export /gm,'')).join('\n')
}

export async function buildCard() {
  const kit = await bundle(['../rig.mjs','../geometry.mjs','../skin.mjs','../avatars.mjs','../studio/view.mjs',
    '../duo/recipe.mjs','../duo/crew.mjs','../duo/patterns.mjs','../duo/wardrobe.mjs','../duo/motion.mjs'])
  const mesh = await bundle(['../../../public/art/math.js','../../../public/art/mesh.js','../../../public/art/actors.js'])
  const stage = await bundle(['../picker/lobby-import.mjs','../studio-lobby/choices.mjs',
    '../studio-lobby/operator.mjs','../studio-lobby/session.mjs','../studio-lobby/stage.mjs'])
  const js = '\n"use strict";\n(()=>{\n'+kit+'\nconst {Mesh,drawOperator}=(()=>{\n'+mesh+
    '\nreturn {Mesh,drawOperator}})()\nconst {suits,shells,tints}='+JSON.stringify({suits,shells,tints})+'\n'+stage+'\n{\n'+await bundle(['trials.mjs','proxy.mjs','brief.mjs','proposal.mjs','handoff.mjs','bench.mjs','card.mjs'])+'\n}\n})();\n'
  const unbundled = js.split('\n').some(line=>/^(?:import|export)\b/.test(line.trimStart()))
  if (unbundled || /<\/script/i.test(js)) throw Error('Unexpected source syntax')
  const palette = tints.map((hex,i)=>{
    if (!lobbyTintLabel(hex) || !/^#[0-9a-f]{6}$/.test(hex)) throw Error('Unknown signal')
    return '[data-signal="'+i+'"]{--signal:'+hex+'}'
  }).join('\n')
  const css = '\n'+await read('style.css')+'\n'+palette+'\n'
  const fields = { css, js, bench:await read('bench.html'), pins:await read('pins.html'), styleHash:digest(css), scriptHash:digest(js),
    mark:await read('../../../public/mark.svg'), license:await read('../LICENSE') }
  return (await read('page.html')).replace(/\{\{(\w+)\}\}/g, (_,key)=>{
    if (!Object.hasOwn(fields,key)) throw Error('Unknown template field')
    return fields[key]
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const html = await buildCard()
  await writeFile(new URL('crew-card.html',import.meta.url),html)
  console.log('crew-card.html',Buffer.byteLength(html),'bytes')
}
