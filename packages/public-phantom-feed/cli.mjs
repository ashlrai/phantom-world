import { writeFileSync, renameSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { refresh } from './refresh.mjs';
import { exercise } from './fixture.mjs';
import { preview } from './preview.mjs';
import { project } from './contract.mjs';

export async function main(args) {
  if (args.length !== 1 || !['--exercise', '--refresh'].includes(args[0])) {
    console.error('Usage: node cli.mjs --exercise | --refresh');
    return 2;
  }
  const demo = args[0] === '--exercise';
  const receipt = demo ? exercise() : await refresh();
  const view = project(receipt, demo ? receipt.observedAt : Date.now());
  const file = demo ? 'exercise.html' : 'public-ci.html';
  const scratch = new URL('./' + randomUUID() + '.tmp', import.meta.url);
  writeFileSync(scratch, preview(receipt), { flag: 'wx', mode: 0o600 });
  renameSync(scratch, new URL('./' + file, import.meta.url));
  console.log(JSON.stringify(receipt));
  console.error(file, '·', view.state, view.reason ?? '', '·', new Date(receipt.observedAt).toISOString());
  return view.reason === null ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch { console.error('Preview write failed. Discard any prior file.'); process.exitCode = 2; }
}
