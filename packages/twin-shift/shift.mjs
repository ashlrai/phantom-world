// One synchronous writer for a single untimed rehearsal. In the portable
// edition this entire function is embedded locally, with no transport.
export function createShift(recording, invitations = null) {
  const { frames, ...source } = recording;
  const expected = ['queued', 'running', 'unknown', 'checked', 'merged'];
  if (
    source.source !== 'public-replay' ||
    frames.length !== expected.length ||
    !expected.every((status, i) => frames[i].status === status && frames[i].authority === 'none') ||
    frames[2].age !== 61000 ||
    frames[4].publication !== 'merged' ||
    !frames[4].commit
  )
    throw Error('This exercise requires the five reviewed replay cuts.');

  const stops = [
    [
      'Intake',
      'Gate queued · no start time',
      ['Awaiting start', 'Worker active', 'Test passed'],
      0,
      0,
      'A queued job has no start receipt. Hold the train.',
    ],
    [
      'Dynamo',
      'Job started · age 0 s',
      ['Published', 'Still queued', 'Fresh start'],
      2,
      1,
      'The job just started. Power the rail, but keep the crossing locked.',
    ],
    [
      'Relay',
      'Exercise gap · last start 61 s ago · updates withheld',
      ['Still running', 'Signal unknown', 'Job failed'],
      1,
      0,
      'The start is older than 60 seconds. Hold until another receipt arrives.',
    ],
    [
      'Prism',
      'Fast gate succeeded · merge unseen',
      ['Change merged', 'Test passed', 'Test failed'],
      1,
      0,
      'A passing check alone cannot open the bridge. Hold here.',
    ],
    [
      'Crossing',
      'Matching merge into master',
      ['Change merged', 'Deployment live', 'Still queued'],
      0,
      2,
      'The matching merge opens this fictional bridge. Deployment is unknown.',
    ],
  ];
  const alternate = [
    ['What can we say about a worker?', ['Worker absent', 'No worker proof', 'Worker confirmed'], 1],
    ['What started at this cut?', ['Gate job', 'Deployment', 'A known worker'], 0],
    ['What does the gap tell us?', ['Job stopped', 'Job finished', 'No fresh update'], 2],
    ['Which result is visible?', ['All tests passed', 'Fast gate only', 'Release live'], 1],
    ['What reached master?', ['An installation', 'Nothing yet', 'Matching head'], 2],
  ];
  const routes = ['Hold here', 'Power rail', 'Cross bridge'];
  function inspection(step) {
    if (run % 2 === 0) return alternate[step];
    return ['What does the record prove?', stops[step][2], stops[step][3]];
  }
  const paired = !!invitations;
  const crew = paired ? ['Rook', 'Dawn'] : ['Solo'];
  const ready = crew.map(() => false),
    links = crew.map(() => false);
  const last = crew.map(() => null);
  let run = 1,
    index = 0,
    phase = 'inspect',
    revision = 0,
    version = 0;
  let slips = [],
    previous = null,
    misses = [0, 0],
    swaps = [],
    signal = null;
  let note = '',
    linkNote = '',
    duplicates = 0,
    reconnects = 0;
  const complete = () => index === stops.length;
  const inspector = () => (run - 1) % crew.length;
  const router = () => run % crew.length;
  const turn = () => (phase === 'inspect' ? inspector() : router());
  const together = () => links.every(Boolean) && ready.every(Boolean);
  const points = () => slips.reduce((sum, s) => sum + s.points, 0);
  const summary = () => ({
    points: points(),
    clean: slips.filter((s) => s.points === 100).length,
    corrections: slips.map((s) => s.misses[0] + s.misses[1]),
  });

  function view(seat) {
    const step = Math.min(stops.length - 1, index);
    const [station, reading] = stops[step];
    const [question, choices] = inspection(step);
    const visible = !paired || inspector() === seat || Boolean(signal) || complete();
    const availableActions = phase === 'inspect' ? choices : routes;
    const active = together() && !complete() && turn() === seat;
    return structuredClone({
      authority: 'none',
      authentication: 'unverified',
      source,
      version,
      revision,
      seat,
      paired,
      crew,
      ready,
      links,
      run,
      index,
      complete: complete(),
      phase,
      inspector: inspector(),
      router: router(),
      active,
      swaps,
      station,
      question: visible ? question : null,
      reading: visible ? reading : null,
      frame: visible ? frames[step] : null,
      actions: active ? availableActions : [],
      signal,
      slips,
      previous,
      summary: summary(),
      misses,
      note: !visible && note.startsWith('Try again') ? 'Your partner is checking the evidence again.' : note,
      linkNote,
      duplicates,
      reconnects,
      canRepeat: !!last[seat] && together(),
    });
  }

  function decide(choice) {
    const [station, , , , route, lesson] = stops[index];
    const [, choices, inspect] = inspection(index);
    const checking = phase === 'inspect';
    if (choice !== (checking ? inspect : route)) {
      misses[checking ? 0 : 1]++;
      note = 'Try again. ' + lesson;
      return;
    }
    if (checking) {
      signal = { label: choices[inspect], revision };
      phase = 'route';
      note = crew[inspector()] + ' sent the signal. ' + crew[router()] + ' chooses the track.';
      return;
    }
    const slip = {
      station,
      signal,
      route: routes[route],
      revision,
      frame: frames[index],
      misses,
      points: Math.max(0, 100 - 20 * (misses[0] + misses[1])),
      inspect: crew[inspector()],
      routeBy: crew[router()],
      lesson,
    };
    slips.push(slip);
    index++;
    signal = null;
    phase = 'inspect';
    misses = [0, 0];
    note = station + ' · ' + slip.route + ' · +' + slip.points + ' points';
  }

  function vote(seat) {
    swaps.push(seat);
    if (swaps.length !== crew.length) {
      note = crew[seat] + ' is ready for another shift.';
      return;
    }
    previous = summary();
    run++;
    index = 0;
    slips = [];
    swaps = [];
    last.fill(null);
    note = paired ? 'Desks exchanged. Aim for five clean stops.' : 'Aim for five clean stops.';
  }

  function play(seat, op) {
    const prior = last[seat];
    if (prior && prior.revision === op.revision && prior.choice === op.choice) {
      duplicates++;
      linkNote = crew[seat] + ' repeated move ' + (op.revision + 1) + '. Counted once.';
      version++;
      return;
    }
    // Both players may vote from the same finished screen.
    const concurrentVote =
      complete() && op.choice === 'again' && swaps.length === 1 && op.revision === revision - 1;
    if (op.revision !== revision && !concurrentVote) return;
    if (complete()) {
      if (op.choice !== 'again' || swaps.includes(seat)) return;
    } else if (turn() !== seat || !Number.isInteger(op.choice) || op.choice < 0 || op.choice > 2) return;
    linkNote = '';
    last[seat] = { revision, choice: op.choice };
    revision++;
    version++;
    if (complete()) vote(seat);
    else decide(op.choice);
  }

  // The launcher fixes the caller's seat. No intent can supply a role,
  // a timestamp, an award, a snapshot or an engineering receipt.
  return function dispatch(seat, op) {
    if (!Number.isInteger(seat) || seat < 0 || seat >= crew.length) throw Error('Unknown desk.');
    if (!op || typeof op !== 'object' || Array.isArray(op) || !Object.hasOwn(op, 'type')) return view(seat);
    const fields = Object.keys(op);
    if (fields.length === 1) {
      switch (op.type) {
        case 'hello':
        case 'resume':
          if (ready[seat] && (op.type === 'hello' || !links[seat])) {
            reconnects++;
            linkNote = crew[seat] + ' reconnected at move ' + revision + '. Score preserved.';
          }
          links[seat] = true;
          version++;
          break;
        case 'pause':
          links[seat] = false;
          linkNote = crew[seat] + ' paused. Progress held.';
          version++;
          break;
        case 'take':
          if (!links[seat] || ready[seat]) break;
          if (paired && !invitations(seat)) break;
          ready[seat] = true;
          version++;
          break;
        case 'repeat':
          if (together() && last[seat]) play(seat, last[seat]);
          break;
      }
    } else if (
      together() &&
      op.type === 'play' &&
      fields.length === 3 &&
      fields.includes('revision') &&
      fields.includes('choice')
    ) {
      play(seat, op);
    }
    return view(seat);
  };
}
