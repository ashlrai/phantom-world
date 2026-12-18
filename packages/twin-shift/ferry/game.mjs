import { islands, cargo, flags, berths, landing, lanes } from './cargo.mjs';
import { seatOffers } from '../offers.mjs';

const tide = 100000,
  rushTime = 16000,
  heartbeat = 4000;
const length = tide * islands.length;
const names = ['Rook', 'Dawn'];
const ceil = (ms) => Math.ceil(Math.max(0, ms) / 1000);
const exact = (op, keys) => Object.keys(op).length === keys.length && keys.every((k) => Object.hasOwn(op, k));

// The launcher is the only time source. Synthetic membership time is separate.
export function voyage(now = () => performance.now()) {
  const confirm = seatOffers();
  const ready = [false, false],
    links = [false, false],
    seen = [0, 0];
  let run = 1,
    previous = null,
    votes = [],
    version = 0,
    id = 0,
    repeats = 0,
    returns = 0;
  let elapsed = 0,
    last = now(),
    port = 0,
    serial = 0,
    phase,
    box,
    ticket,
    pennant;
  let rushEnd = null,
    errors = 0,
    chain = 0,
    best = 0,
    message = '',
    connection = '',
    lastPair = [];
  let ledger = [],
    seals = [],
    lastMail = null,
    total = 0,
    mail = 0;
  const inspect = () => (run - 1) % 2;
  const route = () => 1 - inspect();
  const active = () => (['chart', 'land'].includes(phase) ? route() : inspect());
  const paired = () => links.every(Boolean) && ready.every(Boolean);
  const over = () => elapsed >= length;
  const lit = () => seals.filter((n) => n >= 3).length;
  const summary = () => ({
    lit: lit(),
    stars: seals.filter((n) => n >= 6).length,
    score: total,
    chain: best,
    mail,
    won: lit() >= 4,
  });
  function nextBag() {
    serial++;
    box = cargo(run, port, serial - 1);
    phase = 'chart';
    ticket = null;
    pennant = null;
    rushEnd = null;
    errors = 0;
  }
  function start() {
    seals = islands.map(() => 0);
    port = elapsed = serial = chain = best = total = mail = 0;
    ledger = [];
    lastPair = [];
    votes = [];
    lastMail = null;
    nextBag();
    message = 'Light four islands before dawn. Three sparks light one island.';
  }
  start();

  function progress(ms) {
    elapsed = Math.min(length, elapsed + ms);
    if (elapsed < (port + 1) * tide) return;
    id++;
    const name = islands[port][0];
    const event = seals[port] >= 3 ? name + ' is lit!' : name + ' went dark.';
    chain = 0;
    if (over()) {
      phase = 'end';
      rushEnd = null;
      message =
        event +
        ' ' +
        (lit() >= 4 ? 'Your ferry found its way home.' : 'The fog closed in. Try another crossing.');
      return;
    }
    port++;
    serial = 0;
    nextBag();
    message = event + ' New tide. Start a fresh bag.';
  }
  function tick() {
    const at = Math.max(last, now());
    if (paired() && !over()) {
      const healthyUntil = Math.min(...seen) + heartbeat;
      progress(Math.max(0, Math.min(at, healthyUntil) - last));
    }
    for (const i of [0, 1]) {
      if (ready[i] && links[i] && at - seen[i] >= heartbeat) {
        links[i] = false;
        connection = names[i] + ' lost contact. Clock held.';
      }
    }
    last = at;
  }
  function link(seat, type) {
    if (type === 'pause') {
      links[seat] = false;
      connection = names[seat] + ' paused. Time and cargo held.';
    } else if (type === 'hello' || type === 'resume') {
      if (ready[seat] && (type === 'hello' || !links[seat])) {
        returns++;
        connection = names[seat] + ' rejoined. Cargo preserved.';
      }
      links[seat] = true;
    } else if (type === 'take' && links[seat] && !ready[seat]) ready[seat] = confirm(seat);
  }
  function miss(why) {
    errors++;
    chain = 0;
    message = why + ' Try again.' + (rushEnd === null ? '' : ' Rush lost. Finish to clear the bag.');
  }
  function award() {
    const express = rushEnd !== null;
    const clean = errors === 0;
    const sparks = express ? Number(clean && elapsed < rushEnd) * 2 : 1;
    chain = clean && sparks ? chain + 1 : 0;
    best = Math.max(best, chain);
    const points = sparks * 50 + Math.min(chain, 5) * 10;
    const before = seals[port];
    seals[port] += sparks;
    lastMail = {
      island: islands[port][0],
      bag: serial,
      ticket,
      pennant,
      berth: berths[landing[box.flag]],
      express,
      sparks,
      points,
      errors,
      at: Math.floor(elapsed / 1000),
      lesson: box.why,
    };
    // Aggregate history stays bounded even for fast play.
    total += points;
    mail++;
    ledger.push(lastMail);
    if (ledger.length > 6) ledger.shift();
    message = sparks
      ? 'Bag ' + serial + ' · +' + sparks + ' spark' + (sparks === 1 ? '' : 's') + ' · +' + points + ' pts.'
      : 'Rush missed. No sparks. Try a steady ferry.';
    if (before < 6 && seals[port] >= 6) message += ' A constellation rises over ' + islands[port][0] + '!';
    else if (before < 3 && seals[port] >= 3) message += ' ' + islands[port][2];
    else if (sparks) message += ' ' + box.why;
    nextBag();
  }
  function decide(choice) {
    if (phase === 'chart') {
      const lane = choice % 3;
      if (lane !== box.channel)
        return miss('Pick the shallowest open lane at least ' + box.draft + ' m deep.');
      if (choice >= 3) rushEnd = elapsed + rushTime;
      ticket = { lane: lanes[lane], rev: box.rev, attempt: box.attempt, at: Math.floor(elapsed / 1000) };
      phase = 'bag';
      message = 'Channel sent. Match all three marks.';
    } else if (phase === 'bag') {
      if (choice !== box.match) return miss('Channel, revision and attempt must all match.');
      phase = 'flag';
      message = 'Seal matched. Read the record and send one flag.';
    } else if (phase === 'flag') {
      if (choice !== box.flag) return miss(box.why);
      pennant = { label: flags[box.flag], record: box.record, at: Math.floor(elapsed / 1000) };
      phase = 'land';
      message = 'Flag received. Route brings the bag ashore.';
    } else if (choice !== landing[box.flag]) miss(box.why);
    else award();
  }
  function act(seat, op) {
    if (!paired() || !Number.isSafeInteger(op.id) || !Number.isInteger(op.choice)) return;
    if (over()) {
      if (op.id !== id || op.choice !== 0 || votes.includes(seat)) return;
      votes.push(seat);
      if (votes.length === 2) {
        previous = summary();
        run++;
        id++;
        start();
        connection = 'Desks swapped. A new cargo deck is open.';
      }
      return;
    }
    if (lastPair[seat]?.id === op.id && lastPair[seat].choice === op.choice) {
      repeats++;
      connection = names[seat] + ' repeated a move. Counted once.';
      return;
    }
    if (
      op.id !== id ||
      seat !== active() ||
      op.choice < 0 ||
      op.choice >= { chart: 6, bag: 3, flag: 4, land: 3 }[phase]
    )
      return;
    lastPair[seat] = { id, choice: op.choice };
    id++;
    decide(op.choice);
  }
  function view(seat) {
    const reader = seat === inspect();
    const playing = paired() && !over();
    const available = ready.every(Boolean) && !over();
    return structuredClone({
      source: 'synthetic rehearsal',
      authority: 'none',
      authentication: 'unverified',
      version: ++version,
      seat,
      name: names[seat],
      role: reader ? 'Inspect' : 'Route',
      ready,
      links,
      run,
      id,
      phase,
      port,
      islands: islands.map(([name, mission, story], i) => ({
        name,
        mission,
        story: seals[i] >= 3 ? story : null,
      })),
      seconds: ceil(length - elapsed),
      remaining: over() ? 0 : ceil((port + 1) * tide - elapsed),
      rush: rushEnd === null ? null : ceil(rushEnd - elapsed),
      serial,
      ticket,
      pennant,
      chart: available && !reader ? box.chart : null,
      draft: available && !reader ? box.draft : null,
      bags: available && reader ? box.bags : null,
      record: phase === 'flag' && reader ? box.record : null,
      active: playing && seat === active(),
      turn: names[active()],
      message,
      connection,
      repeats,
      returns,
      errors,
      chain,
      seals,
      summary: summary(),
      previous,
      votes,
      lastMail,
      log: ledger.slice(-6),
    });
  }
  return (seat, op) => {
    if (seat !== 0 && seat !== 1) throw Error('Unknown desk');
    tick();
    if (op && typeof op === 'object' && !Array.isArray(op)) {
      if (exact(op, ['type']) && ['view', 'hello', 'resume', 'pause', 'take'].includes(op.type)) {
        seen[seat] = last;
        link(seat, op.type);
      } else if (exact(op, ['type', 'id', 'choice']) && op.type === 'play') {
        seen[seat] = last;
        act(seat, op);
      }
    }
    return view(seat);
  };
}
