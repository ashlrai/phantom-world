// No live clock or input. Each cut is a pure projection from one immutable recording.
export const stations = [
  ['issue', 'Issue'], ['work', 'Work'], ['site', 'Site lane'], ['gate', 'Fast gate'],
  ['test', 'Self-test'], ['review', 'Review'], ['merge', 'Merge'], ['artifact', 'Artifact'],
  ['sign', 'Signing'], ['release', 'Release'], ['eligible', 'Eligibility'], ['deploy', 'Deploy'],
];
const checks = new Set(['site', 'gate', 'test']);
const noProof = {
  issue: 'No linked issue in these receipts. A PR number alone does not establish one.',
  review: 'No review decision in this selection. A merge does not identify a reviewer.',
  artifact: 'No build output tied to the resulting commit.',
  sign: 'No signature verification for a specific artifact.',
  release: 'No release tied to this merge. A version label alone cannot make that link.',
  eligible: 'No environment eligibility decision. Passing a check cannot grant one.',
  deploy: 'No deployment receipt for this environment. Eligibility alone cannot prove delivery.',
};

export function publicCuts(ticket) {
  if (!ticket) return [{ second: 0, label: 'Invalid archive', loss: 'Unavailable' }];
  const start = Date.parse(ticket.events[0].at);
  const cuts = [];
  for (const event of ticket.events) {
    const second = (Date.parse(event.at) - start) / 1000;
    if (cuts.at(-1)?.second !== second) cuts.push({ second, at: event.at, events: [] });
    const cut = cuts.at(-1);
    cut.events.push(event);
    cut.label = cut.events.length > 1 ? 'Three checks appear' :
      stations.find(([key]) => key === event.key)[1] + ' · ' + event.state;
  }
  return cuts;
}

const row = (key, state, why) => ({ key, state, why });
const point = (second, label, ...events) => ({ second, label, events });
const queued = () => [
  row('site', 'Queued', 'Waiting for a site lane.'),
  row('gate', 'Queued', 'Waiting for the test lane.'),
  row('test', 'Skipped', 'Optional in this scenario. Skipped does not count as passed.'),
];
const running = () => [
  row('site', 'Running', 'Checking the arrival page layout.'),
  row('gate', 'Running', 'Testing the lantern route under load.'),
];
const sitePass = () => row('site', 'Passed', 'The small-screen layout met its fixture target.');

export const rehearsal = [
  point(0, 'Issue L-17', row('issue', 'Filed', 'Lanterns vanish when the arrival queue fills.')),
  point(10, 'Patch arrives', row('work', 'Proposed', 'Patch C7 reserves a slot for each lantern.')),
  point(18, 'Parallel lanes', ...queued()),
  point(24, 'Two checks start', ...running()),
  point(38, 'Site passed', sitePass()),
  point(45, 'A test fails', row('gate', 'Failed', 'The test clock expired before the final lantern.'),
    row('review', 'Blocked', 'Fast gate timed out. The test steward must resolve it before review.')),
  point(80, 'Review held'),
  { ...point(90, 'Retry · attempt 2', ...queued()), retry: true },
  point(100, 'Same patch retested', ...running()),
  point(114, 'Required pair passed', sitePass(), row('gate', 'Passed', 'A clean replay completed in the time limit.')),
  point(130, 'Review approved', row('review', 'Approved', 'A review receipt names C7 and attempt 2.')),
  point(145, 'Change merged', row('merge', 'Merged', 'Patch C7 became merge M8. No artifact yet.')),
  point(167, 'Artifact packed', row('artifact', 'Built', 'Artifact A9 was built from M8. Its signature is still unknown.')),
  point(183, 'Signature verified', row('sign', 'Verified', 'The fictional verifier checked a signature for A9.')),
  point(205, 'Release published', row('release', 'Published', 'Harbor R3 names A9. Publication is separate from installation.')),
  point(222, 'Eligible only', row('eligible', 'Eligible', 'Policy would allow A9 at East Pier. There is no delivery receipt yet.')),
  { second: 292, label: 'No fresh report', silence: true },
  { second: 300, label: 'Source lost', loss: 'Offline' },
  { ...point(313, 'Reconnected · snapshot', row('eligible', 'Eligible', 'Full snapshot restored. No deployment confirmed.')), recovery: true },
  point(335, 'Delivery confirmed', row('deploy', 'Deployed', 'A separate East Pier receipt D4 names release R3 and artifact A9.')),
];

export function stamp(second) {
  return Math.floor(second / 60) + ':' + String(second % 60).padStart(2, '0');
}

function missing(key, mode, loss) {
  if (loss) return loss + ' source. Current state withheld. Rewind to inspect earlier receipts.';
  if (mode === 'public' && noProof[key]) return noProof[key];
  return 'No matching receipt at this point in the replay.';
}

function resetChecks(seen) {
  for (const key of checks) seen.delete(key);
  seen.delete('review');
}

function unavailable(cut, last) {
  if (cut.loss) return cut.loss;
  return cut.second - last > 60 ? 'Stale' : undefined;
}

function readEvents(cuts, index) {
  const seen = new Map();
  let attempt = 1;
  let checked;
  let loss;
  for (const cut of cuts.slice(0, index + 1)) {
    if (cut.retry) {
      attempt++;
      resetChecks(seen);
    }
    if (cut.silence || cut.loss) {
      loss = unavailable(cut, checked);
      continue;
    }
    // This fixed exercise explicitly reaffirms the preceding branch in a
    // complete recovery snapshot. A lone delta may not restore lost state.
    if (loss && !cut.recovery) continue;
    loss = undefined;
    checked = cut.second;
    for (const event of cut.events) seen.set(event.key, { ...event, second: cut.second, attempt });
  }
  if (loss) seen.clear();
  return { seen, attempt, checked, loss };
}

export function project(ticket, mode, index) {
  if (mode !== 'public' && mode !== 'exercise') throw Error('Unknown edition');
  const synthetic = mode === 'exercise';
  const cuts = synthetic ? rehearsal : publicCuts(ticket);
  if (!Number.isInteger(index) || !cuts[index]) throw RangeError('Unknown replay event');
  const { seen, attempt, checked, loss } = readEvents(cuts, index);
  const cut = { ...cuts[index], loss };
  const stops = stations.map(([key, title]) => {
    const event = seen.get(key);
    const state = event?.state ?? 'Unknown';
    return {
      key, title, state, event, why: event?.why ?? missing(key, mode, cut.loss),
      age: event ? cut.second - event.second : null,
    };
  });
  return { cuts, cut, index, synthetic, stops, attempt, checked, seen };
}
