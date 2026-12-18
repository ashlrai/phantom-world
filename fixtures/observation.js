// Synthetic Phantom-shaped rows. Demo host stamps them in memory only.
// Neither an exercise nor a client can acquire observer trust.
export function example(now, revision = 1, phase = 1) {
  const iso = (ms) => new Date(ms).toISOString();
  const subject = {
    claimId: 'C-PUBLIC-3',
    jobId: 'RQ-RAIL-7',
    repo: 'example/rail',
    head: 'a1b2c3d4'.repeat(5),
    attempt: 1,
  };
  const running = phase !== 0;
  const asOf = now - (phase === 2 ? 61_000 : 0);
  const node = (slot, status, lanes, busy, ago) => ({
    slot,
    shareCapacity: true,
    snapshot: {
      schema: 'phantom.node-readiness',
      schemaVersion: 1,
      generatedAt: iso(now - ago),
      node: { id: 'example-' + slot, hostname: 'not-exported' },
      status,
      grants: [],
      cli: [],
      blockers: [],
      pools: [{ id: 'sample', provider: 'example', available: true, laneCapacity: lanes, lanesBusy: busy }],
      capacity: { lanes, busy, free: lanes - busy },
    },
  });
  return {
    schema: 'phantom-world.observe.v1',
    kind: 'exercise',
    revision,
    observedAt: iso(now),
    subject,
    claimExecution: {
      schema: 'fleet.claim-execution.v1',
      authority: 'none',
      asOf: iso(asOf),
      ledger: 'known',
      processes: 'healthy',
      rows: [
        {
          claimId: subject.claimId,
          repo: subject.repo,
          jobId: subject.jobId,
          agent: 'example',
          state: running ? 'RUNNING' : 'CLAIMED_NO_WORKER',
          worker: running ? { pid: 50, lane: 'example', tier: 'demo', ageSeconds: 12 } : null,
          expiresInSeconds: 90,
        },
      ],
      counts: { running: Number(running), claimedNoWorker: Number(!running), unknown: 0 },
      reasons: [],
    },
    nodes: [node(1, 'ready', 4, running ? 2 : 0, 0), node(2, 'degraded', 2, 1, phase === 2 ? 64000 : 0)],
    replay: {
      schema: 'fleet.replay.v1',
      known: true,
      jobs: 1,
      totals: [],
      slowest: null,
      stages: ['queue_wait', 'lane_start', 'first_token', 'tool_dispatch', 'verify', 'merge'].map(
        (stage, i) => ({
          stage,
          jobs: i < 4 ? 1 : 0,
          p50_ms: i < 4 ? [418, 21, 538, 913][i] : null,
        }),
      ),
    },
  };
}
