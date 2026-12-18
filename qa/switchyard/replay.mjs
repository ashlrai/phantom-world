import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compact, expand } from './capture.mjs';
import { readScript, verify } from './contract.mjs';

const usage = 'Usage: node replay.mjs [--json | --timeline | --expand] [capture.json]';
const args = process.argv.slice(2);
const options = args.filter(arg => arg.startsWith('-'));
const paths = args.filter(arg => !arg.startsWith('-'));
const [mode] = options;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const local = name => new URL(name, import.meta.url);

function trace(run) {
  const { steps } = readScript();
  for (const [i, frame] of run.frames.entries()) {
    const describe = client => client.link === 'ready' ? client.text : client.link;
    const line = [
      String(frame.ms / 1000).padStart(5) + 's', frame.id.padEnd(12),
      'A=' + describe(frame.A), 'B=' + describe(frame.B),
      'log=' + (frame.retained.join(',') || '-'), 'ack=' + (frame.receipt?.status ?? '-')
    ];
    console.log(line.join('  '));
    console.log('       ' + steps[i].do);
  }
}

function main() {
  if (args.length === 1 && mode === '--help') return console.log(usage);
  if (paths.length > 1 || options.length > 1 || (mode && !['--json', '--timeline', '--expand'].includes(mode))) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  let bytes, run;
  try {
    bytes = readFileSync(paths[0] ?? local('./golden.json'));
    run = JSON.parse(bytes);
  } catch {
    console.error('FAIL — expected a readable local JSON capture.');
    process.exitCode = 1;
    return;
  }
  let result;
  try {
    run = compact(run);
    result = verify(run);
  } catch (error) {
    console.error('FAIL — ' + error.message);
    process.exitCode = 1;
    return;
  }
  if (mode === '--expand') return console.log(JSON.stringify(expand(run), null, 2));
  const report = {
    input: paths.length ? 'supplied-capture' : 'golden-fixture', ...result,
    captureSha256: sha256(bytes),
    scriptSha256: sha256(readFileSync(local('./script.json'))),
    sourcesSha256: sha256(readFileSync(local('./sources.json')))
  };
  if (mode === '--json') return console.log(JSON.stringify(report, null, 2));
  console.log('PASS · ' + report.input + ' · ' + run.origin + ' · ' + result.checkpoints + ' checkpoints');
  if (mode === '--timeline') trace(run);
  const answer = run.frames.find(f => f.id === 'explain').answer;
  console.log('A at ' + result.explainedMs / 1000 + 's — the pass covers ' + answer.tested +
    '. The train needs a matching check for ' + answer.head + '.');
  console.log('B at ' + result.readbackMs / 1000 + 's — read back H1 within 90s. Durable appends = ' + result.appendCount + '.');
  console.log('Last live view = ' + result.finalView + '. H1 remains a historical player note about r8.');
}

main();
