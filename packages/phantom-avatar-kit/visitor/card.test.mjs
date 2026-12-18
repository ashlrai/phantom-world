// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'
import { readFile } from 'node:fs/promises'
import { buildCard } from './build.mjs'
import { makeCast } from '../studio-lobby/stage.mjs'
import { suits, shells, tints } from '../../../public/map.js'

test('standalone card pins the Switchyard mark, script and style, with no transport and only explicit profile storage',async()=>{
  const html = await buildCard()
  const mark = await readFile(new URL('../../../public/mark.svg',import.meta.url),'utf8')
  assert.ok(html.includes(mark.replaceAll('\r\n','\n').trim()))
  assert.equal(html,await buildCard())
  // The card now includes the signal press, field book and chief briefing.
  assert.ok(Buffer.byteLength(html)<140*1024)
  assert.deepEqual(html.match(/localStorage\.\w+/g),['localStorage.setItem','localStorage.getItem','localStorage.removeItem'])
  for (const tag of ['script','style']) {
    const source = html.split('<'+tag+'>')[1].split('</'+tag+'>')[0]
    if (tag==='script') new Script(source)
    const hash = createHash('sha256').update(source).digest('base64')
    assert.ok(html.includes(tag+"-src 'sha256-"+hash+"'"))
  }
  assert.ok(html.includes("connect-src 'none'"))
  assert.doesNotMatch(html,/\b(?:fetch|MediaRecorder|getUserMedia|SpeechRecognition|webkitSpeechRecognition|WebSocket|XMLHttpRequest|EventSource|sendBeacon|sessionStorage|indexedDB|postMessage|cookie|clipboard)\b|<(?:iframe|form|a)\b|\s(?:href|src)=/i)
})

test('every visitor role, shell and signal dresses the existing two rigs',()=>{
  assert.deepEqual(suits,['Ranger','Pilot','Keeper'])
  assert.deepEqual(shells,['Kite','Moth','Orb'])
  assert.equal(tints.length,6)
  const cast = makeCast()
  for (const suit of suits) for (const shell of shells) for (const tint of tints) {
    cast.dress({suit,shell,tint})
    const pair = cast.sample('wave',.72,.2)
    assert.deepEqual(pair.map(e=>e.person.role),['human','chief'])
    for (const e of pair) {
      assert.equal(e.avatar.palette.signal,tint)
      assert.ok(e.skin.every(Number.isFinite))
    }
    assert.ok(pair.reduce((n,e)=>n+e.avatar.mesh.indices.length/3,0)<=6484)
  }
})
