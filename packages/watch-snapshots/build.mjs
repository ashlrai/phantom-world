import {verifyCapture} from './capture.mjs'
import { readFileSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const path=name=>new URL(name,import.meta.url)
const read=name=>readFileSync(path(name),'utf8').replaceAll('\r\n','\n')
const hash=s=>createHash('sha256').update(s).digest('base64')
const captured=verifyCapture(read('history.json'))
const js=["(()=>{\n'use strict'","const archive = "+JSON.stringify(captured),...['evidence.mjs','reader.mjs','rehearsal.mjs','historical.mjs','view.mjs'].map(
  name=>read(name).replace(/^import .*$/gm,'').replace(/^export /gm,'')),'})()'].join('\n')
const css=read('watch.css')
const html=read('watch.html').replace('JS_HASH',hash(js)).replace('CSS_HASH',hash(css))
  .replace('/*CSS*/',()=>css).replace('/*JS*/',()=>js)
if(process.argv[2]==='--stdout')process.stdout.write(html)
else writeFileSync(path('index.html'),html)
