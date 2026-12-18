// Produce one portable file. Run from any working directory, offline.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const here = name => new URL(name,import.meta.url)
const read = name => readFileSync(here(name),'utf8').replace(/\r\n/g,'\n')
const hash = s => createHash('sha256').update(s).digest('base64')
const data = read('phantom-14518.json')
if(createHash('sha256').update(data).digest('hex')!=='7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919')
  throw Error('Fixture differs from pinned public blob 7e42611')
const code = "(()=>{\n'use strict'\n"+['tape.js','harbor.js','player.js'].map(read).join('\n')+'\n})()'
const style = read('style.css')
const html = read('page.html').replace('SCRIPT_HASH',hash(code)).replace('STYLE_HASH',hash(style))
  .replace('/*STYLE*/',()=>style).replace('/*DATA*/',()=>data).replace('/*CODE*/',()=>code)
// Send exactly the same UTF-8 bytes to the test harness as to the portable file.
const bytes = Buffer.from(html)
if (process.argv[2] === '--stdout') process.stdout.write(bytes)
else writeFileSync(here('index.html'), bytes)
