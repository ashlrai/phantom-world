// Stable, read-only renderer input. Never pass a seat token, room key, source
// report, private machine label or command channel to an art implementation.
import { stations, distance, reach } from './map.js';

export function viewOfMirror(mirror, at) {
  if (!mirror) return null;
  if (!Number.isFinite(at) || !Number.isFinite(mirror.observedAt) || at - mirror.observedAt > 60000) {
    return {
      source: mirror.source,
      authority: 'none',
      status: 'unknown',
      reason: 'Observation expired or unavailable.',
      nodes: [],
      clocks: null,
    };
  }
  const nodes = mirror.nodes.map((n) =>
    n.validUntil > at ? n : { slot: n.slot, status: 'unknown', capacity: null },
  );
  if (mirror.validUntil <= at) {
    return {
      source: mirror.source,
      authority: 'none',
      status: 'unknown',
      reason: 'Worker observation expired.',
      revision: mirror.revision,
      nodes,
      clocks: mirror.clocks,
    };
  }
  return { ...mirror, nodes };
}

export function visualState(state, online, mirror) {
  const frame = state?.evidence.frames.at(-1);
  return {
    version: 1,
    participants:
      state?.players.map((p) => ({
        id: p.seat,
        alias: p.name,
        avatar: { style: p.suit, tint: p.tint },
        chief: { alias: p.chief, shell: p.shell },
        present: online && p.online,
        station: stations.find((s) => distance(s, p) <= reach)?.id ?? null,
      })) ?? [],
    evidence:
      frame && online
        ? {
            source: frame.source,
            revision: state.evidence.head,
            job: state.evidence.job,
            attempt: state.evidence.attempt,
            at: frame.at,
            work: frame.status,
            publication: frame.publication,
          }
        : null,
    observer:
      online && mirror
        ? {
            source: mirror.source,
            revision: mirror.revision ?? null,
            attempt: mirror.attempt ?? null,
            head: mirror.head ?? null,
            work: mirror.status,
            nodes: mirror.nodes.map((n) => ({
              slot: n.slot,
              status: n.status,
              capacity: n.capacity && { ...n.capacity },
            })),
          }
        : null,
  };
}
