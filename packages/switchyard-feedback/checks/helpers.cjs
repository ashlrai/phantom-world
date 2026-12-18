// SPDX-License-Identifier: MIT
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8')
const proof = process.env.SWITCHYARD_PROOF_DIR
if (proof) fs.mkdirSync(proof, { recursive: true })
function writeProof(name, data) {
  if (proof) fs.writeFileSync(path.resolve(proof, name), data)
}
function launch() {
  const executablePath = process.env.CHROME_PATH ||
    (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  return chromium.launch({ executablePath, headless: true, args: ['--mute-audio'] })
}
module.exports = { read, proof, writeProof, launch }
