// A local, synthetic dispatch puzzle. A tick is one service cycle, not real time.
const tides = [
  { name: 'Twin line', order: 'N1 N2 S1 S2 N3 S3 N4 S4' },
  { name: 'High tide', order: 'S1 S2 S3 N1 N2 S4 N3 N4' },
];
const lanes = ['N', 'S'];

// Front-only dispatch waits when that chute is busy. A bypass can scan ahead,
// but taking the newest matching crate first can reverse a sealed load.
function sendCycle(queue, mode) {
  if (mode === 'serial') return [[queue[0][0], queue.shift()]];
  if (mode === 'rush') return queue.splice(0, 2).map((crate, i) => [lanes[i], crate]);
  if (mode === 'lock') {
    const first = queue.shift();
    const pair = [[first[0], first]];
    if (queue.length && queue[0][0] !== first[0]) pair.push([queue[0][0], queue.shift()]);
    return pair;
  }
  const pair = [];
  for (const lane of lanes) {
    const matches = crate => crate[0] === lane;
    const index = mode === 'fifo' ? queue.findIndex(matches) : queue.findLastIndex(matches);
    if (index >= 0) pair.push([lane, queue.splice(index, 1)[0]]);
  }
  return pair;
}

function runSorter(order, mode, separate, stamps) {
  const queue = order.split(' ');
  const memory = new Map();
  const moves = [];
  let ticks = 0;
  while (queue.length) {
    ticks++;
    for (const [lane, crate] of sendCycle(queue, mode)) {
      const slot = separate ? lane : 'shared';
      const previous = memory.get(slot);
      memory.set(slot, lane);
      moves.push({ tick: ticks, lane, crate, previous, mark: stamps ? lane : '' });
    }
  }
  return { moves, ticks };
}

function inspectSorter(order, run) {
  const next = { N: 1, S: 1 };
  const reasons = { correctness: '', isolation: '', accessibility: '' };
  for (const { tick, lane, crate, previous, mark } of run.moves) {
    const expected = lane + next[lane]++;
    if (expected !== crate) reasons.correctness ||= 'Tick ' + tick + ': ' + lane + ' got ' + crate + ', expected ' + expected + '.';
    if (previous && previous !== lane) reasons.isolation ||= 'Tick ' + tick + ': ' + lane + ' read ' + previous + '’s scan.';
    if (mark !== lane) reasons.accessibility ||= 'The chute is marked by color alone.';
  }
  if (run.moves.length !== order.split(' ').length) reasons.correctness = 'Incomplete manifest.';
  return reasons;
}

function challenger(stage, route) {
  if (stage === 1) return route ? 'fifo' : 'reverse';
  return route ? 'lock' : 'rush';
}

function raceSorters(stage, design) {
  const { order } = tides[stage];
  const incumbent = stage ? 'lock' : 'serial';
  const baseline = runSorter(order, incumbent, true, true);
  const mode = design.copy ? incumbent : challenger(stage, design.route);
  const candidate = runSorter(order, mode, design.split, design.stamp);
  const reasons = inspectSorter(order, candidate);
  const change = candidate.ticks - baseline.ticks;
  return {
    baseline, candidate, reasons, change,
    accepted: change < 0 && Object.values(reasons).every(reason => reason === ''),
  };
}
