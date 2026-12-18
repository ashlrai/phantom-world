/* Original synthetic example. No imported fleet observations or real identifiers. */
'use strict';

const FleetExercise = (() => {
  const start = Date.UTC(2026, 0, 1, 18, 0);
  const steps = [
    [0, 'Snapshot'],
    [55, 'Partial expiry'],
    [61, 'Evidence expired'],
    [62, 'Source lost'],
    [65, 'Reconnecting'],
    [69, 'Restored'],
  ].map(([seconds, label]) => Object.freeze({ seconds, label }));

  function frame(api, recovered = false) {
    const observedAt = start + (recovered ? 69_000 : 0);
    const row = (id, seconds) => ({
      id, share: true, at: seconds === null ? null : observedAt - 1000 * seconds,
    });
    return {
      schema: api.SCHEMA, kind: 'exercise', source: 1, revision: recovered ? 42 : 41, observedAt,
      nodes: [
        { ...row(1, 3), platform: 'darwin', caps: ['build', 'test'], reachable: true, readiness: 'ready' },
        { ...row(2, 11), platform: 'win32', caps: ['build', 'review'], reachable: true,
          readiness: recovered ? 'ready' : 'degraded' },
        { ...row(3, recovered ? 1 : 78), platform: 'linux', caps: ['test'], reachable: true, readiness: 'blocked' },
      ],
      sessions: [
        { ...row(1, 4), node: 1, live: 'yes', pool: 1 },
        { ...row(2, 9), node: 1, live: 'yes', pool: null },
        { ...row(3, 6), node: 2, live: 'yes', pool: 2 },
        { ...row(4, recovered ? 4 : 82), node: 3, live: 'yes', pool: 3 },
        { ...row(5, 2), node: 3, live: 'no', pool: null },
      ],
      pools: [
        { ...row(1, 2), node: 1, connected: true, available: true, lanes: 4, busy: 2 },
        { ...row(2, 4), node: 2, connected: true, available: true, lanes: 2, busy: 2 },
        { ...row(3, 7), node: 3, connected: true, available: false, lanes: null, busy: null },
        { ...row(4, 10), node: 2, connected: false, available: null, lanes: null, busy: null },
      ],
      work: [
        { ...row(3, 3), session: 3, state: recovered ? 'healthy' : 'stalled' },
        { ...row(4, 4), session: 4, state: recovered ? 'healthy' : 'stalled' },
        { ...row(1, 3), session: 1, state: 'healthy' },
        { ...row(2, 4), session: 2, state: 'guardrail-stall' },
        { ...row(5, 8), session: null, state: 'claimed-no-worker' },
        { ...row(6, null), session: null, state: 'unknown' },
      ],
    };
  }

  // A seek starts a new isolated replay, never a rewind of a connected reader.
  function at(api, index) {
    if (!Number.isInteger(index) || !steps[index]) throw new RangeError('Unknown exercise step');
    const reader = api.create({ kind: 'exercise', source: 1 });
    const first = reader.connect();
    const initial = JSON.stringify(frame(api));
    first.receive(initial, start);
    if (index >= 2) reader.read(start + 61_000);
    if (index >= 3) first.close();
    if (index >= 4) {
      const next = reader.connect();
      first.receive(initial, start + 65_000);
      next.receive(initial, start + 65_000);
      if (index >= 5) next.receive(JSON.stringify(frame(api, true)), start + 69_000);
    }
    return reader.read(start + steps[index].seconds * 1000);
  }

  return Object.freeze({ steps: Object.freeze(steps), start, frame, at });
})();

if (typeof module === 'object' && module.exports) module.exports = FleetExercise;
