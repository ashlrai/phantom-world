// No live clock or input. Each cut is a pure projection from one immutable recording.
export const stations = [
  ['issue', 'Issue'], ['work', 'Work'], ['site', 'Site lane'], ['gate', 'Fast gate'],
  ['test', 'Self-test'], ['review', 'Review'], ['merge', 'Merge'], ['artifact', 'Artifact'],
  ['sign', 'Signing'], ['release', 'Release'], ['eligible', 'Eligibility'], ['deploy', 'Deploy'],
];
// The five public lanes have a closed set of source versions in this recording.
const publicRows = new Map([
  ['work', [14518, { '22:50:40': 'PR filed' }]],
  ['site', [154739757826, { '22:50:44': 'Created', '22:50:51': 'Running', '22:51:23': 'Passed' }]],
  ['gate', [154739757937, { '22:50:44': 'Created', '22:51:02': 'Running', '22:53:05': 'Passed' }]],
  ['test', [154739759974, { '22:50:44': 'Skipped' }]],
  ['merge', [14518, { '22:56:30': 'Merged' }]],
]);
const publicHead = '41d43461d7242b1d9e868a9ac1b7e9cb8786962d';
const publicRun = 50177037388;
const noProof = {
  issue: 'No linked issue in these receipts. A PR number alone does not establish one.',
  review: 'No review decision in this selection. A merge does not identify a reviewer.',
  artifact: 'No build output tied to the resulting commit.',
  sign: 'No signature verification for a specific artifact.',
  release: 'No release tied to this merge. A version label alone cannot make that link.',
  eligible: 'No environment eligibility decision. Passing a check cannot grant one.',
  deploy: 'No deployment receipt for this environment. Eligibility alone cannot prove delivery.',
};

const publicFields = ['key', 'at', 'checked', 'state', 'why', 'id', 'href', 'run', 'head', 'attempt', 'sourceRevision'];
function publicReceipt(event) {
  if (!publicRows.has(event?.key) || Object.keys(event).length !== publicFields.length ||
      !publicFields.every(field => Object.hasOwn(event, field))) return false;
  const [id, versions] = publicRows.get(event.key);
  if (event.id !== id || typeof event.at !== 'string') return false;
  const clock = event.at.slice(11, 19);
  if (event.at !== '2026-12-17T' + clock + 'Z' || !Object.hasOwn(versions, clock) ||
      versions[clock] !== event.state) return false;
  const path = event.id === 14518 ? 'pull/14518' : 'actions/runs/' + publicRun + '/job/' + event.id;
  return event.run === publicRun && event.head === publicHead && event.attempt === 1 &&
    event.href === 'https://github.com/ashlrai/phantom/' + path &&
    Number.isSafeInteger(event.sourceRevision) && event.sourceRevision === Date.parse(event.at);
}

export function publicCuts(ticket) {
  const unavailable = [{ second: 0, label: 'Invalid archive', loss: 'Unavailable' }];
  if (ticket?.head !== publicHead || ticket.run !== publicRun || !Array.isArray(ticket.events)) return unavailable;
  const receipts = ticket.events.filter(publicReceipt);
  if (!receipts.length) return unavailable;
  const start = receipts[0].sourceRevision;
  const cuts = [];
  for (const event of receipts) {
    const second = (event.sourceRevision - start) / 1000;
    if (cuts.at(-1)?.second !== second) cuts.push({ second, at: event.at, events: [] });
    const cut = cuts.at(-1);
    cut.events.push(Object.freeze({ ...event }));
    if (cut.events.length === 3) cut.label = 'Three checks appear';
    else if (cut.events.length > 1) cut.label = 'Parallel receipts';
    else cut.label = stations.find(([key]) => key === event.key)[1] + ' · ' + event.state;
  }
  return cuts;
}

const row = (key, state, why) => ({ key, state, why });
// Author the identities once, before replay. Delivery time never supplies an ID.
const lanternHead = 'c7'.repeat(20);
const lanternIds = new Map([
  ['issue', 101], ['work', 102], ['site', 103], ['gate', 104], ['test', 105], ['review', 106],
  ['merge', 107], ['artifact', 108], ['sign', 109], ['release', 110], ['eligible', 111], ['deploy', 112],
]);
function lanternPoint(attempt) {
  return (second, label, ...rows) => ({
    second, label,
    events: rows.map(row => Object.freeze({
      ...row, run: 17, head: lanternHead, attempt, sourceRevision: second + 1,
      id: lanternIds.get(row.key) + (attempt - 1) * 100,
    })),
  });
}
const first = lanternPoint(1);
const secondTry = lanternPoint(2);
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
  first(0, 'Issue L-17', row('issue', 'Filed', 'Lanterns vanish when the arrival queue fills.')),
  first(10, 'Patch arrives', row('work', 'Proposed', 'Patch C7 reserves a slot for each lantern.')),
  first(18, 'Parallel lanes', ...queued()),
  first(24, 'Two checks start', ...running()),
  first(38, 'Site passed', sitePass()),
  first(45, 'A test fails', row('gate', 'Failed', 'The test clock expired before the final lantern.'),
    row('review', 'Blocked', 'Fast gate timed out. The test steward must resolve it before review.')),
  { ...first(80, 'Review held'), heartbeat: true },
  { ...secondTry(90, 'Retry · attempt 2', ...queued()), retry: 2 },
  secondTry(100, 'Same patch retested', ...running()),
  secondTry(114, 'Required pair passed', sitePass(), row('gate', 'Passed', 'A clean replay completed in the time limit.')),
  secondTry(130, 'Review approved', row('review', 'Approved', 'A review receipt names C7 and attempt 2.')),
  secondTry(145, 'Change merged', row('merge', 'Merged', 'Patch C7 became merge M8. No artifact yet.')),
  secondTry(167, 'Artifact packed', row('artifact', 'Built', 'Artifact A9 was built from M8. Its signature is still unknown.')),
  secondTry(183, 'Signature verified', row('sign', 'Verified', 'The fictional verifier checked a signature for A9.')),
  secondTry(205, 'Release published', row('release', 'Published', 'Harbor R3 names A9. Publication is separate from installation.')),
  secondTry(222, 'Eligible only', row('eligible', 'Eligible', 'Policy would allow A9 at East Pier. There is no delivery receipt yet.')),
  { second: 292, label: 'No fresh report', silence: true },
  { second: 300, label: 'Source lost', loss: 'Offline' },
  { ...secondTry(313, 'Reconnected · snapshot', row('eligible', 'Eligible', 'Full snapshot restored. No deployment confirmed.')), recovery: true },
  secondTry(335, 'Delivery confirmed', row('deploy', 'Deployed', 'A separate East Pier receipt D4 names release R3 and artifact A9.')),
];

export function stamp(second) {
  return Math.floor(second / 60) + ':' + String(second % 60).padStart(2, '0');
}

function missing(key, mode, loss) {
  if (loss) return loss + ' source. Current state withheld. Rewind to inspect earlier receipts.';
  if (mode === 'public' && noProof[key]) return noProof[key];
  return 'No matching receipt at this point in the replay.';
}

// Rehearsal revisions name prerecorded rows. No input can mint a new revision.
const scripted = rehearsal.flatMap(cut => cut.events ?? []);
const { retry, second: retryAt } = rehearsal.find(cut => cut.retry);
const { second: recoverAt, events: [snapshot] } = rehearsal.find(cut => cut.recovery);
const holdAt = rehearsal.find(cut => cut.heartbeat).second;

function sourceRow(event, mode) {
  if (mode === 'public') return publicReceipt(event) ? event : undefined;
  if (mode !== 'exercise') return undefined;
  return scripted.find(row => row.key === event.key && row.id === event.id &&
    row.run === event.run && row.head === event.head && row.attempt === event.attempt &&
    row.sourceRevision === event.sourceRevision);
}

function arrivals(cut, mode, attempt, seen) {
  const unique = new Map();
  for (const event of cut.events ?? []) {
    if (event?.attempt !== attempt) continue;
    const source = sourceRow(event, mode);
    if (!source || source.sourceRevision <= (seen.get(source.key)?.sourceRevision ?? 0)) continue;
    // A cut can carry parallel stations, but never two competing rows for one.
    const exact = source === event || (Object.keys(event).length === Object.keys(source).length &&
      Object.keys(source).every(key => Object.hasOwn(event, key) && event[key] === source[key]));
    unique.set(source.key, unique.has(source.key) || !exact ? null : source);
  }
  return [...unique.values()].filter(Boolean);
}

function isSnapshot(cut, rows) {
  return cut.recovery === true && cut.second === recoverAt && rows.length === 1 && rows[0] === snapshot;
}

function isHold(cut, attempt) {
  return cut.heartbeat === true && cut.second === holdAt && attempt === 1 && cut.events?.length === 0;
}

function nextAttempt(cut, attempt, seen) {
  if (attempt !== 1 || cut.retry !== retry || cut.second !== retryAt) return attempt;
  for (const key of seen.keys()) if (key !== 'issue' && key !== 'work') seen.delete(key);
  return retry;
}

export function readEvents(cuts, index, mode) {
  const seen = new Map();
  let attempt = 1;
  let checked;
  let loss;
  let accepted;
  const exercise = mode === 'exercise';
  for (const cut of cuts.slice(0, index + 1)) {
    accepted = [];
    if (cut.loss || cut.silence) {
      if (cut.loss) loss = cut.loss;
      else if (cut.second - checked > 60) loss ??= 'Stale';
      continue;
    }
    if (exercise && !loss) attempt = nextAttempt(cut, attempt, seen);
    const rows = arrivals(cut, mode, attempt, seen);
    // Only the authored snapshot can restore the lost branch, never a late delta.
    if (loss && !isSnapshot(cut, rows)) continue;
    if (!rows.length && !(exercise && isHold(cut, attempt))) continue;
    loss = undefined;
    checked = cut.second;
    accepted = rows;
    for (const row of rows) seen.set(row.key, Object.freeze({ ...row, second: cut.second }));
  }
  if (loss) seen.clear();
  return { seen, attempt, checked, loss, accepted };
}

export function project(ticket, mode, index) {
  if (mode !== 'public' && mode !== 'exercise') throw Error('Unknown edition');
  const synthetic = mode === 'exercise';
  const cuts = synthetic ? rehearsal : publicCuts(ticket);
  if (!Number.isInteger(index) || !cuts[index]) throw RangeError('Unknown replay event');
  const { seen, attempt, checked, loss, accepted } = readEvents(cuts, index, mode);
  const cut = { ...cuts[index], loss, events: accepted };
  if (!loss && !accepted.length && !isHold(cut, attempt)) {
    cut.label = 'No new receipt';
    cut.noUpdate = true;
  }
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
