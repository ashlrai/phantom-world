// Regenerate conformance/*.json by running Phantom's own CLI handlers.
//
//   node tools/generate-conformance.mjs --phantom /abs/path/to/phantom
//
// Every input below is synthetic and injected through the seams Phantom's own
// tests use. Phantom's code computes every output field. Nothing here reads a
// real ledger, process table, home directory or network. Requires Node 22.18+
// (built-in TypeScript type stripping).
import { register } from 'node:module';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

const at = process.argv.indexOf('--phantom');
const root = at > 0 ? process.argv[at + 1] : undefined;
if (!root || !isAbsolute(root)) {
  console.error('Usage: node tools/generate-conformance.mjs --phantom /absolute/phantom/checkout');
  process.exit(2);
}
register(new URL('./strip-hooks.mjs', import.meta.url));
const load = (rel) => import(pathToFileURL(join(root, rel)).href);
const commit = await headCommit(root);

// Read the checkout's HEAD from .git without running git, so no PATH lookup is involved.
async function headCommit(dir) {
  const git = join(dir, '.git');
  const head = (await readFile(join(git, 'HEAD'), 'utf8')).trim();
  if (/^[0-9a-f]{40}$/.test(head)) return head;
  const ref = /^ref: (refs\/[\w./-]+)$/.exec(head)?.[1];
  if (!ref || ref.includes('..')) throw new Error('Unreadable .git/HEAD in ' + dir);
  const loose = await readFile(join(git, ref), 'utf8').catch(() => null);
  if (loose && /^[0-9a-f]{40}$/.test(loose.trim())) return loose.trim();
  const packed = await readFile(join(git, 'packed-refs'), 'utf8').catch(() => '');
  const line = packed.split('\n').find((l) => l.endsWith(' ' + ref));
  const sha = line?.slice(0, 40);
  if (!sha || !/^[0-9a-f]{40}$/.test(sha)) throw new Error('Cannot resolve ' + ref + ' in ' + dir);
  return sha;
}

const { cmdFleetClaimExecution } = await load('src/cli/fleet-claim-execution.ts');
const { cmdNodeReadiness } = await load('src/cli/node-readiness.ts');
const { buildNodeReadiness } = await load('src/core/resources/node-readiness.ts');
const { cmdFleetReplay } = await load('src/cli/fleet-replay.ts');

// One fixed clock for every fixture. Tests evaluate projections at this instant.
const NOW = Date.parse('2026-12-18T03:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

const CLAIM = {
  id: 'C-PUBLIC-3', agent: 'example-agent', repo: 'example/rail',
  task: 'synthetic task text RQ-RAIL-7 that must never leave Phantom',
  claimedAt: NOW - 60_000, expiresAt: NOW + 90_000,
};
const OTHER = {
  id: 'C-PUBLIC-4', agent: 'example-agent', repo: 'example/signal',
  task: 'synthetic RQ-SIGNAL-2', claimedAt: NOW - 30_000, expiresAt: NOW + 120_000,
};
const board = (claims, state = 'known') => ({
  schema: 'fleet.coordination.v1', state, claims, messages: [], proposals: [], expiredClaims: 0,
});
const workers = (list, over = {}) => ({
  v: 1, generatedAt: iso(NOW), sourceState: 'healthy', workers: list, leaders: [], orchestratorAgents: 0, ...over,
});
const RAIL_WORKER = { pid: 50, job: 'RQ-RAIL-7', repo: 'rail', lane: 'example', tier: 'demo', ageSeconds: 12 };
const SIGNAL_WORKER = { pid: 51, job: 'RQ-SIGNAL-2', repo: 'signal', lane: 'example', tier: 'demo', ageSeconds: 4 };

async function claimExecution(b, w) {
  const out = [];
  const code = await cmdFleetClaimExecution(['--json'], {
    now: () => NOW, board: () => b, workers: async () => w, output: (t) => out.push(t), error: () => {},
  });
  return { exit: code, stdout: JSON.parse(out.join('')) };
}

const pool = (over = {}) => ({ id: 'sample', provider: 'example', available: true, laneCapacity: 4, lanesBusy: 2, ...over });
const cli = (status) => [{ id: 'example-cli', label: 'Example CLI', status, detail: 'synthetic' }];
function snapshot(over) {
  return buildNodeReadiness({
    nodeId: 'example-1', now: new Date(NOW - 2_000),
    identity: { hostname: 'example-host', platform: 'linux', arch: 'x64', release: 'synthetic' },
    grants: [{ name: 'example-grant', granted: true }], cliChecks: cli('pass'), pools: [pool()], ...over,
  });
}
async function readiness(args, snap) {
  const out = [];
  const code = await cmdNodeReadiness(args, { collect: async () => snap, write: () => '/redacted/readiness.json', log: (l) => out.push(l), error: () => {} });
  return { exit: code, stdout: JSON.parse(out.join('')) };
}

async function replay(records) {
  const dir = await mkdtemp(join(tmpdir(), 'world-conformance-'));
  try {
    const clocks = join(dir, 'job-clocks.jsonl');
    const jobs = join(dir, 'jobs.jsonl');
    await writeFile(clocks, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
    await writeFile(jobs, '');
    const out = [];
    const log = console.log;
    console.log = (t) => out.push(t);
    let code;
    try { code = await cmdFleetReplay(['--jobs', jobs, '--clocks', clocks, '--json']); } finally { console.log = log; }
    return { exit: code, stdout: JSON.parse(out.join('')) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
const record = (job, clocks, last) => ({
  schema: 'fleet.job-clocks.v1', job, last_ms: last,
  clocks: { queue_wait: null, lane_start: null, first_token: null, tool_dispatch: null, verify: null, merge: null, ...clocks },
  totals: { pr_to_merged: null, end_to_end: null },
});

const fixtures = {
  'claim-running': await claimExecution(board([CLAIM, OTHER]), workers([RAIL_WORKER, SIGNAL_WORKER])),
  'claim-no-worker': await claimExecution(board([CLAIM, OTHER]), workers([SIGNAL_WORKER])),
  'claim-processes-unavailable': await claimExecution(board([CLAIM]), workers([], { sourceState: 'unavailable' })),
  'claim-process-snapshot-stale': await claimExecution(board([CLAIM]), workers([RAIL_WORKER], { generatedAt: iso(NOW - 61_000) })),
  'claim-ledger-unavailable': await claimExecution(board([], 'unknown'), workers([RAIL_WORKER])),
  'claim-bare-repo': await claimExecution(board([{ ...CLAIM, repo: 'rail' }]), workers([RAIL_WORKER])),
  'node-ready': await readiness(['--json'], snapshot({})),
  'node-degraded': await readiness(['--json'], snapshot({ cliChecks: cli('warn') })),
  'node-blocked': await readiness(['--json'], snapshot({ grants: [{ name: 'example-grant', granted: false }] })),
  'node-partial-pool': await readiness(['--json'], snapshot({ pools: [pool(), pool({ id: 'offline', available: false, laneCapacity: 2, lanesBusy: 0, reason: 'synthetic outage' })] })),
  'node-written': await readiness(['--json', '--write'], snapshot({})),
  'replay-known': await replay([
    record('RQ-RAIL-5', { queue_wait: 400, lane_start: 20, first_token: 500, tool_dispatch: 900 }, NOW - 600_000),
    record('RQ-RAIL-6', { queue_wait: 418, lane_start: 21, first_token: 538, tool_dispatch: 913, verify: 61_000, merge: 20_000 }, NOW - 300_000),
  ]),
};

for (const [name, value] of Object.entries(fixtures)) {
  const body = { generatedBy: 'packages/phantom-observer-bridge/tools/generate-conformance.mjs', phantomCommit: commit, synthetic: true, ...value };
  await writeFile(new URL('../conformance/' + name + '.json', import.meta.url), JSON.stringify(body, null, 2) + '\n');
}
console.log('Wrote ' + Object.keys(fixtures).length + ' fixtures from ashlrai/phantom ' + commit);
