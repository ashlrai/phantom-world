#!/usr/bin/env node
// Write one World observer file from Phantom's read-only JSON reports.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { open, readFile, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BridgeError,
  MAX_BYTES,
  VERBS,
  buildObservation,
  describe,
  nextRevision,
  previousRevision,
} from './bridge.mjs';

export const USAGE = `Usage: node packages/phantom-observer-bridge/cli.mjs --out FILE
  --claim-id ID --job RQ-… --repo OWNER/NAME --attempt N --head SHA
  (--claims FILE [--node1 FILE] [--node2 FILE] [--replay FILE]
   | --phm COMMAND [--this-node 1|2] [--with-replay])
  [--every SECONDS]

Captured files hold the stdout of \`phm fleet claim-execution --json\`,
\`phm node readiness --json\` and \`phm fleet replay --json\`. With --phm the
bridge runs exactly those read-only verbs itself, without a shell. Only the
named claim row, node status and lane counts, and stage medians are written.
Attempt and head are your assertion; Phantom's claim report carries neither.
Then start World with: npm start -- --observe FILE`;

const VALUE_FLAGS = ['--out', '--claim-id', '--job', '--repo', '--attempt', '--head', '--claims', '--node1', '--node2', '--replay', '--phm', '--this-node', '--every'];
const BARE_FLAGS = ['--with-replay', '--help'];

export function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (BARE_FLAGS.includes(arg) && !(arg in opts)) {
      opts[arg] = true;
      continue;
    }
    const value = argv[i + 1];
    if (!VALUE_FLAGS.includes(arg) || arg in opts || value === undefined || value.startsWith('--')) {
      throw new BridgeError('Unexpected argument ' + JSON.stringify(arg) + '.');
    }
    opts[arg] = value;
    i++;
  }
  if (opts['--help']) return { help: true };
  const need = ['--out', '--claim-id', '--job', '--repo', '--attempt', '--head'].filter((f) => !(f in opts));
  if (need.length) throw new BridgeError('Missing ' + need.join(', ') + '.');
  const live = '--phm' in opts;
  if (live === '--claims' in opts) throw new BridgeError('Give exactly one of --claims or --phm.');
  if (live && ['--node1', '--node2', '--replay'].some((f) => f in opts))
    throw new BridgeError('With --phm, use --this-node and --with-replay instead of capture files.');
  if (!live && ('--this-node' in opts || '--with-replay' in opts))
    throw new BridgeError('--this-node and --with-replay need --phm.');
  if ('--this-node' in opts && !['1', '2'].includes(opts['--this-node'])) throw new BridgeError('--this-node is 1 or 2.');
  let every = null;
  if ('--every' in opts) {
    every = Number(opts['--every']);
    if (!Number.isInteger(every) || every < 2 || every > 50) throw new BridgeError('--every is a whole number of seconds from 2 to 50.');
  }
  for (const f of ['--out', '--claims', '--node1', '--node2', '--replay']) {
    if (f in opts && !isAbsolute(opts[f])) throw new BridgeError(f + ' needs an absolute path.');
  }
  const attempt = /^[1-9]\d{0,8}$/.test(opts['--attempt']) ? Number(opts['--attempt']) : Number.NaN;
  return {
    out: opts['--out'],
    subject: { claimId: opts['--claim-id'], jobId: opts['--job'], repo: opts['--repo'], attempt, head: opts['--head'] },
    files: live ? null : { claims: opts['--claims'], node1: opts['--node1'], node2: opts['--node2'], replay: opts['--replay'] },
    phm: live ? { command: opts['--phm'], node: opts['--this-node'] ? Number(opts['--this-node']) : null, replay: !!opts['--with-replay'] } : null,
    every,
  };
}

async function readJson(path) {
  const info = await stat(path);
  if (!info.isFile() || info.size > MAX_BYTES) throw new BridgeError(basename(path) + ' is not a regular file under 256 KiB.');
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    throw new BridgeError(basename(path) + ' is not JSON.');
  }
}

/** Run one fixed read-only verb. Phantom exits nonzero for honest degraded reads, so stdout decides. */
export function runVerb(command, args) {
  return new Promise((resolve) => {
    execFile(command, args, { timeout: 15_000, maxBuffer: MAX_BYTES, shell: false, windowsHide: true }, (error, stdout) => {
      try {
        resolve(JSON.parse(stdout));
      } catch {
        resolve(new BridgeError('`' + [basename(command), ...args].join(' ') + '` printed no JSON' + (error?.code === 'ENOENT' ? ' (command not found).' : '.')));
      }
    });
  });
}

async function capture(options, exec) {
  if (options.files) {
    const { claims, node1, node2, replay } = options.files;
    const nodes = {};
    if (node1) nodes[1] = await readJson(node1);
    if (node2) nodes[2] = await readJson(node2);
    return { claims: await readJson(claims), nodes, replay: replay ? await readJson(replay) : undefined };
  }
  const { command, node, replay } = options.phm;
  const [claims, readiness, summary] = await Promise.all([
    exec(command, [...VERBS.claims]),
    node ? exec(command, [...VERBS.node]) : undefined,
    replay ? exec(command, [...VERBS.replay]) : undefined,
  ]);
  for (const result of [claims, readiness, summary]) if (result instanceof BridgeError) throw result;
  return { claims, nodes: node ? { [node]: readiness } : {}, replay: summary };
}

/** Replace the file in one rename. The temporary file lives beside it, owner-only. */
export async function writeAtomically(path, bytes) {
  const dir = dirname(path);
  if (!(await stat(dir)).isDirectory()) throw new BridgeError('The output directory does not exist.');
  const temp = join(dir, '.' + basename(path) + '.' + randomBytes(6).toString('hex') + '.tmp');
  const file = await open(temp, 'wx', 0o600);
  try {
    await file.writeFile(bytes);
    await file.sync();
  } finally {
    await file.close();
  }
  try {
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

async function earlierRevision(path) {
  try {
    const info = await stat(path);
    return info.isFile() && info.size <= MAX_BYTES ? previousRevision(await readFile(path)) : null;
  } catch {
    return null;
  }
}

/** One capture and write. Returns the built export. */
export async function exportOnce(options, { exec = runVerb, now = Date.now } = {}) {
  const inputs = await capture(options, exec);
  const observedAt = now();
  const revision = nextRevision(await earlierRevision(options.out), observedAt);
  const built = buildObservation({ subject: options.subject, ...inputs, observedAt, revision });
  await writeAtomically(options.out, built.bytes);
  return built;
}

export async function main(argv, { exec = runVerb, now = Date.now, log = console.log, warn = console.error, signal } = {}) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    warn(error.message + '\n\n' + USAGE);
    return 2;
  }
  if (options.help) {
    log(USAGE);
    return 0;
  }
  const tick = async () => {
    const built = await exportOnce(options, { exec, now });
    for (const note of built.notes) warn('note: ' + note);
    log('Wrote revision ' + built.value.revision + ' to ' + basename(options.out) + ' · ' + describe(built.projection));
  };
  if (options.every === null) {
    try {
      await tick();
      return 0;
    } catch (error) {
      warn((error instanceof BridgeError ? '' : 'error: ') + error.message);
      return 1;
    }
  }
  // Keep writing until stopped. A failed read writes nothing, so World lets the
  // previous file go stale after 60 seconds instead of showing old state.
  while (!signal?.aborted) {
    try {
      await tick();
    } catch (error) {
      warn((error instanceof BridgeError ? '' : 'error: ') + error.message);
    }
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, options.every * 1000);
      signal?.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true });
    });
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const controller = new AbortController();
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => controller.abort());
  process.exitCode = await main(process.argv.slice(2), { signal: controller.signal });
}
