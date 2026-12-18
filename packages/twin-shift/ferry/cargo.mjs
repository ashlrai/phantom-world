// Purely fictional cargo. The two desks get different slices of this puzzle.
export const islands = [
  ['Wick', 'Bring lamp oil to the children’s lantern parade.', 'Paper dragons whirl along the quay.'],
  ['Gull Rock', 'Get the bakery its flour before the tide turns.', 'The air smells like warm bread.'],
  ['Bluebell', 'Carry the last brass bells to the hilltop choir.', 'All seven bells ring over the sea.'],
  ['Cloudbank', 'Find the lenses for the cliff observatory.', 'A comet glows in the new telescope.'],
  ['First Light', 'Bring the seed boats safely into the gardens.', 'Fireflowers open as the sun rises.'],
];
export const lanes = ['Reed', 'Kite', 'Moon'];
export const flags = ['Hold', 'Fresh start', 'Check only', 'Matched merge'];
export const berths = ['Wait at buoy', 'Power rail', 'Cross bridge'];
export const landing = [0, 1, 0, 2];
const cases = [
  ['Queued · no start', 0, 'There is no start yet.'],
  ['Start · 12s ago', 1, 'A recent start powers the rail.'],
  ['One check passed', 2, 'One check cannot open a bridge.'],
  ['Merge · same revision', 3, 'A matching merge opens this game bridge.'],
  ['Start · 61s ago', 0, 'Over 60s old means unknown, even if the job once ran.'],
  ['Start · 60s ago', 1, 'Exactly 60s is still fresh.'],
  ['Merge · wrong revision', 0, 'Another revision tells us nothing about this bag.'],
  ['One check failed', 0, 'A failed check blocks passage.'],
  ['Start · 75s ago', 0, 'The old start cannot prove current activity.'],
  ['Start · 38s ago', 1, 'A start within 60s powers the rail.'],
  ['Check passed · merge unseen', 2, 'Only one check is known to have passed.'],
  ['Matching merge · install unknown', 3, 'A merge opens the game bridge. Installation is unknown.'],
];
export function cargo(run, island, serial) {
  // Rotate through the deck without a network, saved seed or time-based randomness.
  const n = (run - 1) * 137 + island * 41 + serial;
  const draft = 2 + ((n * 7) % 5);
  const channel = (n + Math.floor(n / 3)) % 3;
  const deep = (channel + 1 + (n % 2)) % 3;
  const shoal = 3 - channel - deep;
  const chart = lanes.map((lane, i) => ({
    lane,
    depth: draft + (i === deep ? 3 : i === shoal ? (island && n % 2 ? 0 : -1) : n % 2),
    closed: i === shoal && Boolean(island && n % 2),
  }));
  const rev = 10 + ((n * 17) % 87),
    attempt = 1 + ((n * 5) % 3);
  const match = (2 + Math.floor(n / 4) + n) % 3;
  const evidence = (serial * 5 + island * 3 + (run - 1) * 7) % cases.length;
  const bags = lanes.map((_, i) => {
    const alternate = i === (match + 1) % 3;
    const changed = !alternate && i !== match;
    return {
      lane: lanes[alternate ? deep : channel],
      rev: rev + Number(changed && n % 2 === 0),
      attempt: attempt + Number(changed && n % 2 !== 0),
      record: cases[i === match ? evidence : (evidence + i + 1) % cases.length][0],
    };
  });
  const [record, flag, why] = cases[evidence];
  return { chart, draft, channel, rev, attempt, bags, match, record, flag, why };
}
