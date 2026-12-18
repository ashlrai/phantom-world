// This fixture contains no repository identifiers, network adapters or work executors.
export const PROJECT = 'lantern-line';
export const IDLE_MS = 30000;
export const TURNS = 6;
export const MAX_TRIES = 2;
const freezeRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));

export const tickets = freezeRows([
  { job: 'Yard', revision: 'Y7', due: 6 },
  { job: 'Arch', revision: 'A4', due: 4 },
  { job: 'Bell', revision: 'B2', due: 2 }
]);

export const replay = freezeRows([
  { id: 'C01', at: 1, job: 'Yard', revision: 'Y6', fact: 'passed' },
  { id: 'C02', at: 1, job: 'Arch', revision: 'A4', fact: 'passed' },
  { id: 'C03', at: 1, job: 'Bell', revision: 'B2', fact: 'passed' },
  { id: 'C04', at: 2, job: 'Yard', revision: 'Y7', fact: 'passed' },
  { id: 'M05', at: 2, job: 'Bell', revision: 'B2', fact: 'merged' },
  { id: 'M06', at: 4, job: 'Arch', revision: 'A4', fact: 'merged' },
  { id: 'M07', at: 6, job: 'Yard', revision: 'Y7', fact: 'merged' }
]);

const isFor = (item, ticket) => item.job === ticket.job && item.revision === ticket.revision;
const byDeadline = (a, b) => a.due - b.due;

export function scout({ facts, past, tick, schedule }) {
  const available = tickets.filter(ticket => {
    const attempts = past.filter(e => e.actor === 'Pip' && e.job === ticket.job);
    return tick < ticket.due && attempts.length < MAX_TRIES && !attempts.some(e => e.kind === 'checked');
  });
  if (schedule === 'deadline') available.sort(byDeadline);
  const ticket = available[0];
  if (!ticket) return { kind: 'wait', reason: 'No eligible check leaves a turn for a handoff.' };
  const { job, revision } = ticket;
  const attempt = 1 + past.filter(e => e.actor === 'Pip' && e.job === job).length;
  const match = facts.find(f => isFor(f, ticket) && f.fact === 'passed');
  if (match) return { kind: 'checked', job, revision, attempt, ref: match.id,
    reason: job + ' ' + revision + ' passed. Hand off for independent merge review.' };
  const old = facts.find(f => f.job === job && f.fact === 'passed');
  const detail = old ? old.revision + ' is not ' + revision + '.' : 'No matching check yet.';
  return { kind: 'retry', job, revision, attempt, ref: old?.id ?? null,
    reason: detail + (attempt === MAX_TRIES ? ' Retry limit reached.' : ' One retry remains.') };
}

export function verifier({ facts, past, tick }) {
  const waiting = tickets.filter(t => tick <= t.due &&
    past.some(e => e.kind === 'checked' && isFor(e, t)) &&
    !past.some(e => e.kind === 'completed' && isFor(e, t)));
  if (!waiting.length) return { kind: 'wait', reason: 'No prior check to review. Handoffs take one turn.' };
  for (const ticket of waiting.sort(byDeadline)) {
    const merge = facts.find(f => isFor(f, ticket) && f.fact === 'merged');
    if (!merge) continue;
    const check = past.find(e => e.kind === 'checked' && isFor(e, ticket));
    return { kind: 'completed', job: ticket.job, revision: ticket.revision, ref: merge.id, handoff: check.id,
      reason: ticket.job + ' ' + ticket.revision + ' has both a check and a matching merge.' };
  }
  return { kind: 'wait', reason: waiting.map(t => t.revision).join(', ') + ' checked. Waiting for a matching merge.' };
}

// Each fixture offers its own specialty. The desk only leases the two scoped roles.
const agents = freezeRows([
  { actor: 'Pip', choose: scout,
    propose: () => ({ role: 'Check reader', reason: 'Read one revision check per turn. Retry once at most.' }) },
  { actor: 'Lux', choose: verifier,
    propose: () => ({ role: 'Merge reviewer', reason: 'Verify one earlier handoff against the merge record.' }) }
]);

// Judge the evidence links afresh. Only distinct tickets completed within their deadline count.
export function score(events, trial) {
  const rows = events.filter(e => e.trial === trial);
  function validFact(ref, ticket, fact, tick) {
    return replay.some(f => f.id === ref && isFor(f, ticket) && f.fact === fact && f.at <= tick);
  }
  return tickets.filter(t => rows.some(done => {
    if (done.actor !== 'Lux' || done.kind !== 'completed' || !isFor(done, t) || done.tick > t.due) return false;
    if (!validFact(done.ref, t, 'merged', done.tick)) return false;
    return rows.some(check => check.actor === 'Pip' && check.kind === 'checked' && isFor(check, t) &&
      done.handoff === check.id && check.tick < done.tick && validFact(check.ref, t, 'passed', check.tick));
  })).map(t => t.job);
}

function proposeChange(events) {
  const done = score(events, 1);
  const missed = tickets.filter(t => !done.includes(t.job)).sort(byDeadline);
  if (!missed.length) return null;
  const first = missed[0];
  return { actor: 'Pip', kind: 'proposal', schedule: 'deadline',
    reason: first.job + ' missed turn ' + first.due + '. Try earliest deadline first using the same six turns.' };
}

export function judge(baseline, candidate) {
  return candidate > baseline ? 'deadline' : 'arrival';
}

// Public API accepts human controls only. No method accepts caller-authored results.
export function createShift() {
  const log = [];
  let mode = 'idle', trial = 0, tick = 0, last = 0, observed = 0;
  const roles = Object.freeze({ Pip: 'Check reader', Lux: 'Merge reviewer' });
  const claims = new Map();
  let schedule = 'arrival';
  function emit(kind, reason, fields = {}) {
    const row = Object.freeze({ id: log.length + 1, simulation: true, project: PROJECT,
      trial, tick, actor: 'Desk', kind, reason, ...fields });
    log.push(row);
    return row;
  }

  function release(reason) {
    for (const [actor, claim] of claims) emit('expired', reason, { actor, claim: claim.id });
    claims.clear();
  }

  function assign() {
    for (const agent of agents) {
      const { actor } = agent;
      const { role, reason } = agent.propose();
      const proposal = emit('offer', reason, { actor, role });
      if (role !== roles[actor] || claims.has(actor)) throw new Error('Role outside enrollment');
      const through = Math.min(tick + 3, TURNS);
      const claim = emit('claim', role + ' through turn ' + through + '.', { actor, role, through, offer: proposal.id });
      claims.set(actor, claim);
    }
  }

  function begin() {
    trial++;
    tick = 0;
    emit('start', schedule === 'arrival' ? 'Take checks in arrival order.' : 'Take checks by earliest deadline.',
      { schedule });
    assign();
  }

  function finish() {
    release('End of trial.');
    const count = score(log, trial).length;
    emit('result', count + ' of ' + tickets.length + ' changes confirmed on time.', { count });
    if (trial === 1) {
      const change = proposeChange(log);
      if (change) {
        const proposal = emit(change.kind, change.reason, { actor: change.actor, schedule: change.schedule });
        schedule = proposal.schedule;
        return;
      }
    } else {
      const first = score(log, 1).length;
      const winner = judge(first, count);
      emit('comparison', (winner === 'deadline' ? 'Deadline order wins.' : 'Keep arrival order.') +
        ' Only correct, on-time completions count.', { first, candidate: count, winner });
    }
    mode = 'finished';
  }

  function step() {
    if (tick === TURNS) begin();
    if ([...claims.values()].some(c => c.through <= tick)) {
      release('Three-turn lease ended.');
      assign();
    }
    tick++;
    for (const f of replay.filter(row => row.at === tick)) {
      emit('fact', f.job + ' ' + f.revision + ' · ' + f.fact, { ref: f.id, job: f.job, revision: f.revision, fact: f.fact });
    }
    // Both policies see the same cut. No same-turn consumption of a new check.
    const snapshot = Object.freeze({ tick, trial, schedule,
      facts: Object.freeze(replay.filter(row => row.at <= tick)),
      past: Object.freeze(log.filter(row => row.trial === trial && row.tick < tick)) });
    for (const agent of agents) {
      const claim = claims.get(agent.actor);
      if (!claim || claim.through < tick || claim.role !== roles[agent.actor]) throw new Error('Missing role lease');
      const { kind, reason, ...details } = agent.choose(snapshot);
      emit(kind, reason, { actor: agent.actor, claim: claim.id, ...details });
    }
    if (tick === TURNS) finish();
  }

  function status() {
    return Object.freeze({ mode, version: log.length, events: Object.freeze(log.slice()) });
  }

  function stale(reason) {
    release(reason);
    mode = 'stale';
    emit('stale', reason + ' Human re-enrollment required.');
  }

  function enroll(kind, project) {
    if (mode === 'idle') {
      if (kind !== 'enroll' || project !== PROJECT) throw new Error('Explicit lantern-line enrollment required');
      emit('enrolled', 'Human enrolled Lantern Line for this local rehearsal only.', { actor: 'Human' });
      begin();
    } else {
      if (kind !== 'rearm' || project !== PROJECT) throw new Error('Fresh enrollment required');
      emit('rearmed', 'Human re-enrolled the same fixture. Previous claims remain expired.', { actor: 'Human' });
      if (tick < TURNS) assign();
    }
    mode = 'active';
  }

  function control(kind) {
    if (mode === 'active' && kind === 'pause') {
      mode = 'paused';
      emit('paused', 'Human paused both agents.', { actor: 'Human' });
    } else if (mode === 'paused' && kind === 'resume') {
      mode = 'active';
      emit('resumed', 'Human resumed the simulation.', { actor: 'Human' });
    } else if (mode === 'active' && kind === 'next') {
      step();
    } else {
      throw new Error('Control unavailable while ' + mode);
    }
  }

  function send(kind, version, now, project) {
    if (version !== log.length) throw new Error('Outdated timeline. Inspect current receipts.');
    if (!Number.isSafeInteger(now) || now < 0) throw new Error('Invalid time');
    if (mode === 'finished') throw new Error('Shift complete');
    if (mode === 'idle' || mode === 'stale') {
      enroll(kind, project);
    } else if (now < observed || now - last >= IDLE_MS) {
      stale(now < observed ? 'Clock moved backwards.' : '30 seconds of inactivity.');
      return status();
    } else if (kind === 'poll') {
      observed = now;
      return status();
    } else {
      control(kind);
    }
    observed = last = now;
    return status();
  }
  return Object.freeze({ send, status });
}

// Readers may receive a receipt twice. Never repair gaps or conflicting IDs silently.
export function timeline(receipts) {
  const unique = [];
  for (const event of receipts) {
    if (!Number.isSafeInteger(event.id) || event.id < 1 || event.project !== PROJECT || event.simulation !== true) throw new Error('Outside simulation');
    if (event.id === unique.length + 1) unique.push(event);
    else if (JSON.stringify(event) !== JSON.stringify(unique[event.id - 1])) throw new Error('Receipt conflict or gap');
  }
  return unique;
}

export function receiptLabel(event) {
  return [String(event.id).padStart(2, '0'), 'R' + event.trial + '.' + event.tick, event.actor,
    event.kind, event.ref ?? ''].filter(Boolean).join(' · ');
}

export function describe(event) {
  return receiptLabel(event) + ' · ' + event.reason;
}
