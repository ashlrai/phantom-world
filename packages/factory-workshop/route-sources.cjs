// Local, fixed inputs only. A build cannot fetch or modify a sibling checkout.
'use strict';
const { createHash } = require('node:crypto');
const { existsSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const { avatar, foundry } = require('./route-lock.json');
const root = join(__dirname, '../..');

function source(head, folder, marker) {
  const checkout = existsSync(join(root, folder, marker));
  return file => {
    let bytes;
    if (checkout) {
      bytes = readFileSync(join(root, folder, file));
    } else {
      try {
        const args = ['--no-replace-objects', 'cat-file', 'blob', head + ':' + folder + '/' + file];
        const options = { cwd: root, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, stdio: ['ignore', 'pipe', 'pipe'] };
        bytes = process.platform === 'win32'
          ? execFileSync('C:\\Program Files\\Git\\cmd\\git.exe', args, options)
          : execFileSync('/usr/bin/git', args, options);
      } catch {
        throw Error('Missing local source ' + head + ' (' + folder + '). See ROUTE.md.');
      }
    }
    return file.endsWith('.webp') ? bytes : Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n'));
  };
}

function reviewedBrief(text) {
  const bytes = text.replaceAll('\r\n', '\n');
  if (createHash('sha256').update(bytes).digest('hex') !== avatar.sha256) {
    throw Error('Workshop proposal changed. Review the worker, scope and note again.');
  }
  return JSON.parse(bytes);
}
function crew() {
  const file = 'workshop-proposal.v1.json';
  return reviewedBrief(source(avatar.head, 'packages/phantom-avatar-kit/visitor', file)(file).toString());
}

async function panel() {
  const read = source(foundry.head, 'tools/switchyard/district', 'panel.mjs');
  const files = ['index.html', 'district.js', 'district.css', 'panel.mjs', 'workshop.mjs'];
  for (let i = 0; i < 12; i++) {
    const name = 'plates/' + Math.floor(i / 4) + '-' + (i % 4);
    files.push(name + '.webp', name + '-small.webp');
  }
  const hash = createHash('sha256');
  const entries = new Map();
  for (const name of files.sort((a,b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))) {
    const data = read(name);
    hash.update(name + ' ' + data.length + '\n').update(data);
    entries.set(name, data);
  }
  if (hash.digest('hex') !== foundry.sha256) throw Error('Signal Foundry sources changed. Review #46 again.');

  // Run the exact reviewed builder against those same bytes, even on a CRLF checkout.
  const stage = mkdtempSync(join(tmpdir(), 'workshop-'));
  try {
    mkdirSync(join(stage, 'plates'));
    for (const [name, data] of entries) writeFileSync(join(stage, name), data);
    const { foundryPanel } = await import(pathToFileURL(join(stage, 'panel.mjs')).href);
    const adapter = entries.get('workshop.mjs').toString().replace('export function fromWorkshop', 'function fromWorkshop');
    const { fromWorkshop } = await import(pathToFileURL(join(stage, 'workshop.mjs')).href);
    return { ...await foundryPanel(), fromWorkshop, adapter: '(() => {\n' + adapter + '\nreturn fromWorkshop; })()' };
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
module.exports = { crew, reviewedBrief, panel };
