// Fixed, historical public inputs only. The builder additionally pins the exact files.
const repo = 'ashlrai/phantom';
const head = '41d43461d7242b1d9e868a9ac1b7e9cb8786962d';
const merge = '90d71f5cd4aba3c1d2cd7fef645094e900983418';
const run = 50177037388;
const web = 'https://github.com/' + repo;
const source = 'https://api.github.com/repos/' + repo + '/actions/runs/' + run + '/attempts/1/jobs';
const selected = [
  ['site', 154739757826, '22:50:51', '22:51:23', 'success'],
  ['gate', 154739757937, '22:51:02', '22:53:05', 'success'],
  ['test', 154739759974, '22:50:44', '22:50:44', 'skipped'],
];
const utc = clock => '2026-12-17T' + clock + 'Z';
const matches = (item, pins) => !!item && Object.keys(pins).every(key => item[key] === pins[key]);

function sameSubject(tape, capture) {
  return matches(tape, { schema: 'world.public-tape.v1', repo, head, pr: 14518, run, opened: utc('22:50:40') }) &&
    matches(tape.check, { head_sha: head, run_attempt: 1, id: 154739757937, conclusion: 'success',
      created_at: utc('22:50:44'), started_at: utc('22:51:02'), completed_at: utc('22:53:05') }) &&
    matches(tape.publication, { head, pr: 14518, base: 'master', merged: true, commit: merge, merged_at: utc('22:56:30') }) &&
    matches(capture, { source, checked: '2026-12-18T20:41:14Z', prChecked: '2026-12-18T20:40:29Z' }) &&
    Array.isArray(capture.jobs) && capture.jobs.length === selected.length;
}

function jobEvents(row, spec, checked) {
  const [key, id, start, end, conclusion] = spec;
  const href = web + '/actions/runs/' + run + '/job/' + id;
  if (row?.repo !== undefined && row.repo !== repo) return null;
  if (row?.origin !== undefined && row.origin !== 'https://api.github.com') return null;
  if (!matches(row, { id, html_url: href, run_id: run, run_attempt: 1, head_sha: head,
    created_at: utc('22:50:44'), started_at: utc(start), completed_at: utc(end), conclusion })) return null;
  const fact = (at, state, why) => ({ at, key, state, why, href, checked, id });
  if (conclusion === 'skipped') return [fact(utc(end), 'Skipped', 'GitHub recorded a skip. It does not count as a pass.')];
  return [
    fact(row.created_at, 'Created', 'The job was created. Queue position and worker assignment are unmeasured.'),
    fact(utc(start), 'Running', 'A start was recorded. No worker identity or current activity is known.'),
    fact(utc(end), 'Passed', 'GitHub recorded success for this one job on the candidate revision.'),
  ];
}

export function publicTicket(tape, capture) {
  if (!sameSubject(tape, capture)) return null;
  const pull = { id: tape.pr, href: web + '/pull/14518', checked: capture.prChecked };
  const events = [
    { ...pull, at: tape.opened, key: 'work', state: 'PR filed', why: 'The PR was opened. There is no issue or worker receipt in this selection.' },
    { ...pull, at: tape.publication.merged_at, key: 'merge', state: 'Merged',
      why: 'GitHub recorded the matching candidate merged into master. The resulting commit has a different identity.' },
  ];
  for (const [index, spec] of selected.entries()) {
    const rows = jobEvents(capture.jobs[index], spec, capture.checked);
    if (!rows) return null;
    events.push(...rows);
  }
  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  // The archive pins the PR and the one run attempt before building this timeline.
  const receipts = events.map(event => Object.freeze({
    ...event, run, head, attempt: tape.check.run_attempt, sourceRevision: Date.parse(event.at),
  }));
  return { title: 'Phantom #14518', head, merge, run, events: receipts, checked: capture.checked, prChecked: pull.checked };
}

// Append-only evidence IDs. A matching string version is never a join key.
// The build checks the file digest as well as these origin and subject pins.
const publisher = 'eaa4254db46ba3782d8388109fa3eab5996c8944';
const tagTarget = '72b63aecbc63a6b6bec05c8848b6e1a5c28dcfe0';
const api = 'https://api.github.com/repos/' + repo;
const registry = 'https://registry.npmjs.org/';
const workflow = '.github/workflows/publish-canonical-npm.yml';
const invocation = '/actions/runs/50348378535/attempts/1';
const sha512 = '0ec3a1af76cf1dbafe86cbf160171e3b535388fca77d91f31530dc5f699e5ec1e6d0d7b598595e050a60ecc4c50865ec4cc7453c90b3b2bee33079bcc79fdf1d';
const pins = [
  { id: 'npm-phantom-4.0.17-integrity-01', checked: '2026-12-18T20:51:29Z',
    url: registry + '@ashlr%2fphantom/4.0.17', name: '@ashlr/phantom', version: '4.0.17', sha512 },
  { id: 'npm-phantom-4.0.17-subject-01', checked: '2026-12-18T20:51:08Z',
    url: registry + '-/npm/v1/attestations/@ashlr%2fphantom@4.0.17',
    subject: 'pkg:npm/%40ashlr/phantom@4.0.17', predicate: 'https://slsa.dev/provenance/v1',
    dependency: 'git+' + web + '@refs/heads/master', invocation: web + invocation, workflow, head: publisher, sha512 },
  { id: 'github-phantom-50348378535-a1-01', checked: '2026-12-18T20:51:03Z',
    url: api + invocation, workflow, head: publisher, repo, run: 50348378535, attempt: 1,
    updated: '2026-12-18T17:44:26Z', conclusion: 'success' },
  { id: 'github-phantom-tag-v4.0.17-01', checked: '2026-12-18T20:50:57Z',
    url: api + '/git/ref/tags/v4.0.17', ref: 'refs/tags/v4.0.17', type: 'commit', head: tagTarget },
];

function exactRecord(rows, pin) {
  const candidates = rows.filter(row => row?.id === pin.id);
  if (candidates.length !== 1 || !matches(candidates[0], pin)) return null;
  return Object.fromEntries(Object.keys(pin).map(key => [key, candidates[0][key]]));
}

export function compareSources(input) {
  const rows = Array.isArray(input) ? input : [];
  const [pkg, statement, runRecord, tag] = pins.map(pin => exactRecord(rows, pin));
  const samePackage = pkg && statement && pkg.sha512 === statement.sha512;
  const sameRun = samePackage && runRecord && runRecord.head === statement.head;
  const different = sameRun && tag && tag.head !== runRecord.head;
  const sources = [pkg, statement, runRecord, tag].filter(Boolean).map(({ id, url, checked }) => ({ id, url, checked }));
  return {
    sources, digest: samePackage ? pkg.sha512 : null,
    publisher: sameRun ? runRecord.head : null, tag: tag?.head ?? null,
    runComparison: sameRun ? 'Same commit' : 'Unknown',
    tagComparison: different ? 'Different commits' : 'Unknown',
    desktop: 'Unknown', deployment: 'Unknown', signing: 'Unknown',
  };
}
