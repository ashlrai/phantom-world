// Transport-independent rules. A transition produces a candidate, never a side
// effect. The room commits the whole candidate before showing it to a player.
import { randomUUID } from 'node:crypto';
import { stations } from '../public/map.js';
import { resolveSwitch } from './chapter.js';

export function check(ok, message = 'Invalid request', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}

export function exact(obj, ...keys) {
  check(
    obj !== null &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length &&
      keys.every((k) => Object.hasOwn(obj, k)),
  );
}

export function newShift(now) {
  return { step: 0, run: 1, misses: 0, paired: [], revision: 0, switchedAt: now, handoff: null };
}

const validId = (id) => typeof id === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const count = (n) => Number.isSafeInteger(n) && n >= 0;

// Reject incompatible saved records. Only this small shape crosses the storage
// boundary. There is no field for a socket, position, evidence or a credential.
export function readShift(value) {
  exact(value, ...Object.keys(newShift(0)));
  const { step, run, misses, paired, revision, switchedAt, handoff: h } = value;
  check([step, run, misses, revision, switchedAt].every(count));
  check(step <= stations.length && run > 0 && revision >= step + misses);
  check(Array.isArray(paired) && paired.every((s, i) => count(s) && s < step && (!i || paired[i - 1] < s)));
  if (!step || step === stations.length) {
    check(h === null);
  } else {
    exact(h, 'id', 'run', 'step', 'from', 'to', 'offeredAt', 'acceptedAt', 'acceptedRevision');
    check(validId(h.id) && h.run === run && h.step === step && h.offeredAt === switchedAt);
    check(h.to === step % 2 && h.from === 1 - h.to);
    check(
      h.acceptedAt === null
        ? h.acceptedRevision === null
        : count(h.acceptedAt) &&
            count(h.acceptedRevision) &&
            h.acceptedRevision > 0 &&
            h.acceptedRevision <= revision,
    );
  }
  return value;
}

export function acceptId(body) {
  exact(body, 'type', 'id');
  check(body.type === 'accept' && validId(body.id));
  return body.id;
}

export function transition(current, command, { seat, now, durable, near, paired, duo }) {
  const { step, run, misses, revision, switchedAt, handoff } = current;
  const next = {
    step,
    run,
    misses,
    revision: revision + 1,
    switchedAt,
    handoff,
    paired: [...current.paired],
  };
  if (command.type === 'accept') {
    const id = acceptId(command);
    check(durable && handoff?.id === id && handoff.to === seat, 'Handoff unavailable.', 403);
    check(handoff.acceptedAt === null, 'Handoff already settled.', 409);
    next.handoff = { ...handoff, acceptedAt: now, acceptedRevision: next.revision };
    return {
      next,
      receipt: next.handoff,
      event: 'accept',
      message: 'Accepted the handoff to ' + stations[step].name + '.',
    };
  }
  if (command.type === 'replay') {
    exact(command, 'type', 'revision');
    check(seat === 0, 'Only the host can restart.', 403);
    check(command.revision === revision && step === stations.length, 'Finish this run first.', 409);
    return {
      next: { ...newShift(now), revision: next.revision, run: run + 1 },
      event: 'restart',
      message: 'New shift. The rail is waiting.',
    };
  }
  exact(command, 'type', 'choice', 'revision');
  check(command.type === 'choose' && (command.choice === 0 || command.choice === 1));
  check(command.revision === revision && step < stations.length, 'Switch already changed.', 409);
  check((duo ? step % 2 : 0) === seat, 'Wait for your handoff.', 403);
  check(!durable || !step || handoff?.acceptedAt != null, 'Accept your handoff first.', 409);
  check(near, 'Move closer to ' + stations[step].name + '.', 409);
  const { passed, message } = resolveSwitch(step, command.choice);
  if (!passed) {
    next.misses++;
    return { next, event: 'miss', message };
  }
  if (paired) next.paired.push(step);
  next.step++;
  next.switchedAt = now;
  next.handoff =
    durable && next.step < stations.length
      ? {
          id: randomUUID(),
          run,
          step: next.step,
          from: seat,
          to: 1 - seat,
          offeredAt: now,
          acceptedAt: null,
          acceptedRevision: null,
        }
      : null;
  return { next, event: 'pass', message: paired ? 'Linked! ' + message : message };
}
