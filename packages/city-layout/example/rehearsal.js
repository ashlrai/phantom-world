// Every ID and observation in this module is authored rehearsal data.
// These are independent, immutable-in-intent snapshots, never live updates.
export const SEED = Object.freeze({ version: 1, value: 'forge' });

const fact = (id, stage, revision, state, causeId = null) =>
  ({ id, stage, revision, state, causeId, freshness: 'current' });
const project = (id, revision, evidence) => ({ id, revision, evidence });

export function rehearsal(scene = 'held') {
  const intake = fact('intake-47', 'switchyard', 'r47', 'claimed');
  const work = fact('work-47', 'workshop', 'r47', 'finished');
  const pass = fact('pass-47', 'test-track', 'r47', 'passed');
  const open = fact('open-47', 'evidence-gate', 'r47', 'open', 'pass-47');
  const release = fact('release-47', 'release-beacon', 'r47', 'published', 'open-47');
  let foundry;
  switch (scene) {
    case 'held':
      foundry = project('foundry', 'r47', [intake, work,
        fact('fault-47', 'test-track', 'r47', 'failed'),
        fact('hold-47', 'evidence-gate', 'r47', 'held', 'fault-47'),
        fact('wait-47', 'release-beacon', 'r47', 'held', 'hold-47')]);
      break;
    case 'open':
      foundry = project('foundry', 'r47', [intake, work, pass, open]);
      break;
    case 'published':
    case 'stale':
      foundry = project('foundry', 'r47', [intake, work, pass, open, release]);
      break;
    case 'mismatch':
      foundry = project('foundry', 'r48', [fact('intake-48', 'switchyard', 'r48', 'queued'), pass]);
      break;
    default:
      throw new TypeError('Unknown rehearsal scene');
  }
  return {
    version: 1, origin: 'rehearsal', sourceId: 'yard-' + scene,
    freshness: scene === 'stale' ? 'stale' : 'current',
    projects: [
      foundry,
      project('copper', 'c5', [fact('c5-work', 'workshop', 'c5', 'running')]),
      project('gearbox', 'g3', [fact('g3-test', 'test-track', 'g3', 'running')]),
      project('signal', 's1', [fact('s1-queue', 'switchyard', 's1', 'queued')]),
      project('freight', 'f2', [fact('f2-hold', 'evidence-gate', 'f2', 'held')]),
      project('quay', null, [])
    ],
    links: [
      { from: 'copper', to: 'foundry', evidenceId: 'dep-1' },
      { from: 'foundry', to: 'gearbox', evidenceId: 'dep-2' },
      { from: 'gearbox', to: 'signal', evidenceId: 'dep-3' },
      { from: 'signal', to: 'gearbox', evidenceId: 'dep-4' },
      { from: 'signal', to: 'freight', evidenceId: 'dep-5' }
    ]
  };
}
