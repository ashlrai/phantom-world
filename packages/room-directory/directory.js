// Synthetic model only. No network, credentials, game, fleet or wall clock.
const result = (state, fields = {}) =>
  Object.freeze({ state, authority: 'none', authentication: 'unverified', ...fields });
export const spectator = result('spectator', {
  url: 'https://world.invalid/watch/switchyard',
  signInUrl: 'https://world.invalid/sign-in',
});

const labels = /^[a-z][a-z0-9-]{0,31}$/;
const subjects = new WeakSet();
export function synthetic(label) {
  if (typeof label !== 'string' || !labels.test(label)) throw Error('Invalid fixture name.');
  const actor = Object.freeze({ label });
  subjects.add(actor);
  return actor;
}

export const lifetimeMs = Object.freeze({ queued: 30000, reserved: 10000, admitted: 60000 });
const validSeat = (seat) => seat === 0 || seat === 1;
const maxTime = Number.MAX_SAFE_INTEGER - Math.max(...Object.values(lifetimeMs));

// One store object models one serialization domain. Only the active writer
// may transition a room. The owner is a synthetic organizer, never a player.
export function memoryDirectory(specs, queueLimit = 8) {
  if (
    !Array.isArray(specs) ||
    specs.length < 1 ||
    specs.length > 64 ||
    !Number.isInteger(queueLimit) ||
    queueLimit < 1 ||
    queueLimit > 64
  )
    throw Error('Invalid directory bounds.');
  let clock = 0;
  const rooms = new Map();
  for (const { id, owner, candidates } of specs) {
    if (
      typeof id !== 'string' ||
      !labels.test(id) ||
      rooms.has(id) ||
      !Array.isArray(candidates) ||
      candidates.length < 2 ||
      candidates.length > 256
    )
      throw Error('Invalid room.');
    const roster = [owner, ...candidates];
    if (
      !roster.every((actor) => subjects.has(actor)) ||
      new Set(roster.map((actor) => actor.label)).size !== roster.length
    )
      throw Error('Expected distinct synthetic actors.');
    rooms.set(
      id,
      room(id, owner, new Set(candidates), queueLimit, () => clock),
    );
  }
  return Object.freeze({
    advanceTo(ms) {
      if (!Number.isSafeInteger(ms) || ms < clock || ms > maxTime) throw Error('Invalid model time.');
      clock = ms;
    },
    writer(id) {
      return rooms.get(id)?.() ?? result('unknown-room');
    },
  });
}

function room(id, owner, candidates, limit, now) {
  const latest = new Map(); // one high-water mark per candidate, including terminal outcomes
  const queue = new Set(); // insertion order
  const seats = [null, null];
  let closed = false,
    active = false,
    epoch = 0,
    revision = 0;

  function transition(actor, attempt, state, seat = null, offerRevision = null) {
    const prior = latest.get(actor);
    queue.delete(actor);
    if (validSeat(prior?.seat)) seats[prior.seat] = null;
    revision++;
    const row = result(state, {
      room: id,
      actor,
      attempt,
      ticket: id + '/' + actor.label + '/' + attempt,
      seat,
      expiresAt: Object.hasOwn(lifetimeMs, state) ? now() + lifetimeMs[state] : null,
      revision,
      offerRevision: state === 'reserved' ? revision : offerRevision,
    });
    latest.set(actor, row);
    if (state === 'queued') queue.add(actor);
    if (validSeat(seat)) seats[seat] = actor;
    return row;
  }

  function expire() {
    for (const actor of [...queue, ...seats]) {
      if (!actor) continue;
      const row = latest.get(actor);
      if (row.expiresAt <= now()) transition(actor, row.attempt, 'expired');
    }
  }

  function retry(actor) {
    return result('retry', { retryAfterMs: Math.min(1000, latest.get(actor).expiresAt - now()) });
  }

  function enqueue(actor, attempt) {
    if (!candidates.has(actor)) return result('denied');
    if (!Number.isSafeInteger(attempt) || attempt < 1) return result('invalid');
    const last = latest.get(actor);
    if (last) {
      if (last.state === 'revoked' || attempt === last.attempt) return last;
      if (attempt < last.attempt) return result('stale');
      if (last.expiresAt !== null) return result('conflict');
    }
    if (queue.size >= limit) return retry(queue.values().next().value);
    return transition(actor, attempt, 'queued');
  }

  // The owner explicitly chooses a seat for the oldest queued subject.
  function reserve(by, actor, ticket, seat) {
    if (by !== owner || !candidates.has(actor)) return result('denied');
    const row = latest.get(actor);
    if (!row || row.ticket !== ticket) return result('stale');
    if (!validSeat(seat)) return result('invalid');
    if (row.state !== 'queued') {
      if (row.seat !== null && row.seat !== seat) return result('conflict');
      return row;
    }
    const first = queue.values().next().value;
    if (first !== actor) return retry(first);
    if (seats[seat]) return retry(seats[seat]);
    return transition(actor, row.attempt, 'reserved', seat);
  }

  function confirm(actor, ticket, seat, offerRevision) {
    if (!candidates.has(actor)) return result('denied');
    const row = latest.get(actor);
    if (!row || row.ticket !== ticket) return result('stale');
    if (row.state === 'queued') return result('no-offer');
    if (row.expiresAt === null) return row;
    if (seat !== row.seat || row.offerRevision !== offerRevision) return result('conflict');
    if (row.state === 'admitted') return row;
    return transition(actor, row.attempt, 'admitted', seat, offerRevision);
  }

  function disconnect(actor, ticket) {
    if (!candidates.has(actor)) return result('denied');
    const row = latest.get(actor);
    if (!row || row.ticket !== ticket) return result('stale');
    if (row.expiresAt === null) return row;
    return transition(actor, row.attempt, 'left');
  }

  function revoke(by, actor) {
    if (by !== owner || !candidates.has(actor)) return result('denied');
    const row = latest.get(actor);
    if (row?.state === 'revoked') return row;
    return transition(actor, row?.attempt ?? 0, 'revoked');
  }

  // Terminal for this room ID. A new writer must not reopen a closed room.
  function close(by) {
    if (by !== owner) return result('denied');
    closed = true;
    active = false;
    candidates.clear();
    queue.clear();
    latest.clear();
    seats.fill(null);
    return result('closed', { room: id, revision: ++revision });
  }

  function snapshot(by) {
    if (by !== owner) return result('denied');
    return result('snapshot', {
      room: id,
      epoch,
      revision,
      queue: Object.freeze(Array.from(queue, (actor) => latest.get(actor))),
      seats: Object.freeze(seats.map((actor) => actor && latest.get(actor))),
    });
  }

  // Synchronous calls, no await or caller callbacks inside a transition.
  // A delayed release from a retired writer cannot evict its successor.
  return function acquire() {
    if (closed) return result('closed');
    if (active) return result('writer-busy');
    active = true;
    const generation = ++epoch;
    const guarded =
      (fn) =>
      (...args) => {
        if (!active || generation !== epoch) return result('retired');
        expire();
        return fn(...args);
      };
    return result('writer', {
      epoch: generation,
      enqueue: guarded(enqueue),
      reserve: guarded(reserve),
      confirm: guarded(confirm),
      disconnect: guarded(disconnect),
      revoke: guarded(revoke),
      snapshot: guarded(snapshot),
      close: guarded(close),
      release: guarded(() => {
        active = false;
        return result('released');
      }),
    });
  };
}
