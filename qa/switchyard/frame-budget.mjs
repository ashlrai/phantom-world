// Offline analysis of local frame presentation times. No rendering or polling.
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function scoreFrames(sample) {
  const { profile, timestampsMs: t } = sample ?? {};
  if (!['desktop', 'mobile'].includes(profile)) throw new Error('Choose desktop or mobile');
  if (!Array.isArray(t) || t.length < 2 || t[0] !== 0 ||
      t.at(-1) < 90_000 || t.at(-2) >= 90_000) {
    throw new Error('Start at 0 and stop at the first sample at or after 90 seconds');
  }
  const intervals = [];
  for (let i = 1; i < t.length; i++) {
    if (!Number.isFinite(t[i]) || t[i] <= t[i - 1]) throw new Error('Expected strictly increasing millisecond timestamps');
    intervals.push(t[i] - t[i - 1]);
  }
  intervals.sort((a, b) => a - b);
  const percentile = p => intervals[Math.ceil(p * intervals.length) - 1];
  const targetFps = profile === 'desktop' ? 60 : 30;
  const ideal = 1000 / targetFps;
  const limitsMs = {p95: ideal + 1, p99: 2 * ideal + 1, max: 100};
  const measuredMs = {p50: percentile(0.50), p95: percentile(0.95), p99: percentile(0.99), max: intervals.at(-1)};
  const over = Object.keys(limitsMs).filter(k => measuredMs[k] > limitsMs[k]);
  return {profile, targetFps, intervals: intervals.length, elapsedMs: t.at(-1), limitsMs, measuredMs,
    stallsOver50Ms: intervals.filter(ms => ms > 50).length, over, pass: over.length === 0};
}

const maxBytes = 1024 * 1024;

function parseSample(fd) {
  const bytes = Buffer.alloc(maxBytes + 1);
  let used = 0;
  while (used <= maxBytes) {
    const size = readSync(fd, bytes, used, bytes.length - used, null);
    if (size === 0) return JSON.parse(bytes.toString('utf8', 0, used));
    used += size;
  }
  throw new Error('Sample too large');
}

function input(option) {
  if (option === '-') return parseSample(0);
  if (option !== './sample.json' && option !== 'sample.json') throw new Error('Unknown input');
  // Arguments select a mode only. The local file name is fixed by the checklist.
  const before = lstatSync('./sample.json');
  if (!before.isFile() || before.size > maxBytes) throw new Error('Invalid sample');
  const fd = openSync('./sample.json', constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const file = fstatSync(fd);
    if (!file.isFile() || file.dev !== before.dev || file.ino !== before.ino) throw new Error('Sample changed');
    return parseSample(fd);
  } finally {
    closeSync(fd);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error();
    const report = scoreFrames(input(process.argv[2]));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.pass ? 0 : 1;
  } catch {
    console.error('Expected ./sample.json or - for stdin. Supply at most 1 MiB of frame sample JSON with profile and timestampsMs.');
    process.exitCode = 2;
  }
}
