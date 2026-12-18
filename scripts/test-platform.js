import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const suites = [
  ['Switchyard', '../test/'],
  ['First Shift', '../packages/first-shift/test/'],
  ['Room directory model', '../packages/room-directory/test/'],
  ['Twin Shift', '../packages/twin-shift/test/'],
  ['Join Phantom', '../packages/join-phantom/test/'],
  ['Broadcast Desk', '../packages/broadcast-desk/test/'],
  ['Fleet observatory', '../packages/fleet-observatory/test/'],
  ['Capacity offers', '../packages/fleet-observatory/receipts/'],
  ['Shift Tape', '../packages/shift-tape/test/'],
  ['Offline district directory', '../packages/offline-guide/'],
  ['Public Phantom evidence', '../packages/public-phantom-feed/test/'],
  ['Public Phantom release observation', '../packages/public-phantom-release/test/'],
  ['Phantom observer bridge', '../packages/phantom-observer-bridge/test/'],
  ['Switchyard offline QA', '../qa/switchyard/'],
  ['City layout', '../packages/city-layout/test/'],
  ['Nightshift renderer', '../tools/switchyard/'],
  ['Switchyard feedback', '../packages/switchyard-feedback/test/'],
  ['Agent Crew Shift', '../packages/agent-crew-shift/test/'],
  ['Signal Crew assets', '../packages/phantom-avatar-kit/test/'],
  ['Avatar Workshop', '../packages/phantom-avatar-kit/duo/'],
  ['Factory Workshop', '../packages/factory-workshop/test/'],
  ['Room pilot', '../packages/room-pilot/test/'],
];

for (const [name, relative] of suites) {
  const directory = new URL(relative, import.meta.url);
  const files = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.test\.(?:js|mjs|cjs)$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .map((file) => fileURLToPath(new URL(encodeURIComponent(file), directory)));
  if (files.length === 0) {
    console.error(name + ': no native tests found');
    process.exit(1);
  }
  console.log('\n' + name + ' · ' + files.length + ' test files');
  const run = spawnSync(process.execPath, ['--test', ...files], {
    cwd: fileURLToPath(directory), stdio: 'inherit',
  });
  if (run.error) console.error(run.error.message);
  if (run.status !== 0) process.exit(run.status ?? 1);
}
