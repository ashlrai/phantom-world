// SPDX-License-Identifier: MIT
import { gzipSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'
import { buildWorkshop } from './build.mjs'
import { createWardrobe } from './wardrobe.mjs'
import { recipe } from './recipe.mjs'

export function meshMetrics({mesh}) {
  const vertices=mesh.joints.length, triangles=mesh.indices.length/3
  let typedArrayBytes=0
  for(const v of Object.values(mesh)) if(ArrayBuffer.isView(v)) typedArrayBytes+=v.byteLength
  // XYZ and normal float triples, RGB bytes, joint byte, two finish bytes and triangle indices.
  const vertexAndIndexBytes=vertices*30+mesh.indices.byteLength
  return {vertices,triangles,typedArrayBytes,vertexAndIndexBytes}
}
function sum(rows) {
  return Object.fromEntries(Object.keys(rows[0]).map(k=>[k,rows.reduce((n,row)=>n+row[k],0)]))
}

export async function measureWorkshop() {
  const wardrobe=createWardrobe(), crew={}
  for(const {person,avatar} of wardrobe.entries) {
    const start=meshMetrics(avatar), peak={...start}
    for(let s=0;s<3;s++) for(let h=0;h<3;h++) for(let g=0;g<3;g++) {
      // Finish and light change vertex colors only.
      const fields=[s,h,0,0,g]
      const row=meshMetrics(wardrobe.dress(person,recipe(person.role,0,fields)))
      for(const k of Object.keys(row)) peak[k]=Math.max(peak[k],row[k])
    }
    crew[person.name]={start,peak}
  }
  const bundle=Buffer.from(await buildWorkshop())
  return {crew,start:sum(Object.values(crew).map(r=>r.start)),peak:sum(Object.values(crew).map(r=>r.peak)),
    jointsPerActor:19,skinBytes:wardrobe.entries.reduce((n,e)=>n+e.skin.byteLength,0),
    visibleDraws:4,textureFiles:0,htmlBytes:bundle.length,htmlGzip9Bytes:gzipSync(bundle,{level:9}).length}
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(await measureWorkshop(),null,2))
