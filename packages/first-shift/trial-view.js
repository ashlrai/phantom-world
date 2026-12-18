// Visits pause the public replay. Only a cosmetic factory layer can change.
function mountTrials() {
  const box = byId('trials');
  const entry = byId('trial-entry');
  const advance = byId('advance');
  const seek = byId('race-seek');
  const controls = ['route', 'split', 'stamp', 'copy'];
  let stage = 0;
  let phase = 'baseline';
  let evidence;
  let interval;
  let tick = 0;
  const score = value => value + (value === 1 ? ' tick' : ' ticks');

  function stopRace() {
    clearInterval(interval);
    interval = undefined;
    byId('race-play').textContent = 'Play';
  }

  function drawBelt(id, run, at) {
    const belt = byId(id + '-line');
    const crates = [];
    const counters = { N: 1, S: 1 };
    for (const move of run.moves) {
      const tile = document.createElement('span');
      const correct = move.crate === move.lane + counters[move.lane]++;
      if (move.tick <= at) {
        tile.className = correct ? move.lane : 'wrong';
        tile.textContent = move.crate + (correct ? '' : '×');
      }
      crates.push(tile);
    }
    belt.replaceChildren(...crates);
    byId(id + '-time').textContent = at < 0 ? 'Standby' : score(Math.min(run.ticks, at));
  }

  function drawRace(at) {
    tick = at;
    seek.value = at;
    drawBelt('house', evidence.baseline, at);
    drawBelt('spark', evidence.candidate, at);
    byId('pairs').textContent = at ? 'Tick ' + at + ' · Spark ' + delivery(evidence.candidate, at) : 'North (N) · South (S)';
    byId('race-step').disabled = at === evidence.baseline.ticks;
    if (at === evidence.baseline.ticks) stopRace();
  }

  function playRace() {
    if (interval) return stopRace();
    if (tick === evidence.baseline.ticks) drawRace(0);
    byId('race-play').textContent = 'Pause';
    interval = setInterval(() => drawRace(tick + 1), 550);
  }

  function delivery(run, time) {
    const rows = run.moves.filter(move => move.tick === time);
    return rows.map(move => move.crate + '→' + move.lane).join(' ') || '—';
  }

  function comparison() {
    const { baseline, candidate, reasons, change } = evidence;
    byId('baseline').textContent = baseline.ticks;
    byId('candidate').textContent = candidate.ticks;
    byId('delta').textContent = change;
    const gates = Object.entries(reasons).map(([key, why]) => {
      const row = document.createElement('li');
      row.className = why ? 'failed' : 'passed';
      row.textContent = key + (why ? ' × ' + why : ' ✓ Pass');
      return row;
    });
    byId('gate-list').replaceChildren(...gates);
    const design = (byId('split').checked ? 'Separate scans' : 'Shared scan') +
      (byId('stamp').checked ? ' · Letter + color.' : ' · Color only.');
    byId('receipt-caption').textContent = 'Synthetic · ' + tides[stage].name +
      ' · Lower wins only with all three gates. Same order, 2 chutes, 2 scan slots and 8 ticks per line. Spark: ' + design;
    const trace = byId('trace');
    trace.replaceChildren();
    for (let t = 1; t <= baseline.ticks; t++) {
      const row = trace.insertRow();
      for (const value of [t, delivery(baseline, t), delivery(candidate, t)]) row.insertCell().textContent = value;
    }
  }

  const chaptersByTide = [
    ['One idle chute', 'Eight lanterns must arrive in order. North and South take turns. Can both chutes work at once?',
      'Spark doubles up', 'Spark takes two crates at a time, sending the first north and the second south. It shares a scanner and uses color alone. Each line gets 2 scan slots and 8 ticks.'],
    ['The tide turns', 'Three North or South crates in a row can block the twin line. Can a bypass clear the queue without breaking delivery order?',
      'A shortcut from the tail', 'Spark can reach past a jam. It takes the newest crate for each chute. It keeps both scanners and letter stamps. Same 8-tick limit.'],
  ];

  function scene(title, text, action) {
    byId('trial-title').textContent = title;
    byId('trial-story').textContent = text;
    advance.textContent = action;
  }

  function verdict() {
    comparison();
    if (phase === 'installed') {
      scene('The night shift is lit', 'Two upgrades earned in this simulation. Your factory keeps its lights until you start over or reload.', 'Return to the yard');
    } else if (evidence.accepted) {
      scene('Safe to fit', 'Both routes arrive in order with separate scans and readable signs. Fit the new mechanism to this illustrated yard.', stage ? 'Light the bypass' : 'Fit the twin line');
    } else if (evidence.change === 0) {
      scene('A draw. No upgrade.', 'Same route, same time. Beat the clock and clear all three gates.', 'Refit Spark');
    } else {
      const fault = stage ? 'The last seals arrived first.' : 'Two lanterns need rerouting.';
      const problem = evidence.reasons.correctness ? fault : 'A safeguard is missing.';
      scene('Faster. Rejected.', problem + ' House line restored.', 'Refit Spark');
    }
  }

  function run() {
    const design = Object.fromEntries(controls.map(id => [id, byId(id).checked]));
    evidence = raceSorters(stage, design);
    seek.max = evidence.baseline.ticks;
    drawRace(0);
    scene('Two lines, one tide', 'Same manifest. One crate per chute per tick. Watch for crossed crates marked ×.', 'See verdict');
    if (!reduced.matches) playRace();
  }

  function setup() {
    const [first, issue, name, plan] = chaptersByTide[stage];
    const demo = raceSorters(stage, {});
    drawBelt('house', demo.baseline, demo.baseline.ticks);
    drawBelt('spark', demo.candidate, -1);
    if (phase === 'baseline') scene(first, issue, 'Meet the rival');
    if (phase === 'proposal') scene(name, plan, 'Race the lines');
    if (phase === 'refit') {
      byId('route').disabled = byId('copy').checked;
      byId('route-label').textContent = stage ? 'Take the oldest matching crate' : 'Wait for the matching chute';
      scene('Rebuild Spark', 'Choose the safeguards. Both designs get the same two chutes, two scan slots and eight ticks.', 'Test this refit');
    }
  }

  function show(next) {
    stopRace();
    phase = next;
    const result = next === 'verdict' || next === 'installed';
    byId('trial-step').textContent = (stage + 1) + ' / 2 · ' + tides[stage].name + ' · ' + next;
    byId('manifest').textContent = 'Load · ' + tides[stage].order;
    byId('comparison').hidden = !result;
    byId('receipt').open = false;
    byId('race-tools').hidden = next !== 'trial';
    byId('refit').hidden = next !== 'refit';
    byId('rerun').hidden = !result;
    byId('reset-trials').hidden = next !== 'installed';
    if (next === 'trial') run();
    else if (result) {
      drawRace(evidence.baseline.ticks);
      verdict();
    } else setup();
    byId('trial-title').focus({ preventScroll: true });
    box.scrollTop = 0;
  }

  function install() {
    if (!evidence.accepted) return;
    yard.dataset.upgrade = stage ? 'bypass' : 'twin';
    byId('factory-award').textContent = stage ? 'Simulation · Bypass lit' : 'Simulation · Twin line lit';
    entry.textContent = stage ? 'Trial record' : 'High tide';
    if (!stage) {
      stage = 1;
      phase = 'baseline';
      for (const id of controls) byId(id).checked = id === 'stamp' || id === 'split';
    } else phase = 'installed';
    box.close();
  }

  byId('try-trials').onclick = () => {
    dialog.close();
    entry.focus();
    entry.click();
  };
  entry.onclick = () => {
    playback(false);
    box.showModal();
    show(phase);
  };
  byId('copy').onchange = () => { byId('route').disabled = byId('copy').checked; };
  byId('trial-close').onclick = () => box.close();
  box.addEventListener('close', stopRace);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopRace(); });
  reduced.addEventListener('change', stopRace);
  byId('race-play').onclick = playRace;
  byId('race-step').onclick = () => { stopRace(); drawRace(tick + 1); };
  seek.oninput = () => { stopRace(); drawRace(Number(seek.value)); };
  byId('rerun').onclick = () => show('trial');
  byId('reset-trials').onclick = () => {
    stage = 0;
    delete yard.dataset.upgrade;
    byId('factory-award').textContent = '';
    entry.textContent = 'Upgrade Trials';
    for (const id of controls) byId(id).checked = false;
    show('baseline');
  };
  advance.onclick = () => {
    if (phase === 'installed') return box.close();
    if (phase === 'verdict') return evidence.accepted ? install() : show('refit');
    if (phase === 'baseline') return show('proposal');
    show(phase === 'trial' ? 'verdict' : 'trial');
  };
}
mountTrials();
