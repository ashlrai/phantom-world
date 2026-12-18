// Node 22+. Rebuild, verify the reviewed bytes, then save one local file.
'use strict';
const { createHash } = require('node:crypto');
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { html } = require('./route-lock.json');

const target = join(__dirname, 'Founder-Route.html');
const body = execFileSync(process.execPath, [join(__dirname, 'standalone.cjs'), '--route'],
  { maxBuffer: 6 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] });
const checksum = createHash('sha256').update(body).digest('hex');
if (body.length !== html.bytes || checksum !== html.sha256) {
  throw Error('Route differs from the reviewed build. Inspect the change before updating route-lock.json.');
}
if (existsSync(target)) {
  if (!readFileSync(target).equals(body)) throw Error('Existing Founder-Route.html differs. Move it before rebuilding.');
} else {
  writeFileSync(target, body, { flag: 'wx' });
}
console.log(target, body.length, checksum);
