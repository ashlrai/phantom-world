import { createShift, describe, PROJECT, timeline } from './shift.mjs';

const args = process.argv.slice(2);
const valid = args[0] === '--enroll' && args[1] === PROJECT &&
  (args.length === 2 || (args.length === 3 && args[2] === '--json'));
if (!valid) {
  console.error('No simulation started. Usage: node cli.mjs --enroll lantern-line [--json]');
  process.exitCode = 2;
} else {
  const shift = createShift();
  let state = shift.send('enroll', 0, 0, PROJECT);
  for (let step = 1; step <= 12 && state.mode === 'active'; step++) {
    state = shift.send('next', state.version, step * 1000);
  }
  if (state.mode !== 'finished') throw new Error('Incomplete fixture');
  const events = timeline(state.events);
  console.log(args[2] ? JSON.stringify(events, null, 2) :
    'LANTERN LINE · LOCAL SIMULATION ONLY\n' + events.map(describe).join('\n'));
}
