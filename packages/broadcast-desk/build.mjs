// Node 22+. No runtime dependencies or external assets.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const local = name => new URL(name, import.meta.url)
const read = name => readFileSync(local(name), 'utf8').replace(/\r\n/g, '\n')
const sha = (s, format = 'base64') => createHash('sha256').update(s).digest(format)
const fixture = read('phantom-14518.json')
if (sha(fixture, 'hex') !== '7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919') {
  throw Error('Unexpected fixture. Expected public Git blob 7e42611d85b1c5c6f3554f98b4192dd68da19862')
}
const style = read('desk.css')
const script = [
  "(() => {\n'use strict'",
  'const archive = ' + fixture,
  read('program.js'), read('night.js'), read('desk.js'), '})()'
].join('\n')
const html = read('studio.html')
  .replace('STYLE_HASH', sha(style)).replace('SCRIPT_HASH', sha(script))
  .replace('/*STYLE*/', () => style).replace('/*SCRIPT*/', () => script)
const bytes = Buffer.from(html)
if (process.argv[2] === '--stdout') process.stdout.write(bytes)
else writeFileSync(local('index.html'), bytes)
