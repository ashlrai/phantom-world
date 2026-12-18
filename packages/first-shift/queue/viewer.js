const el = id => document.getElementById(id);
const { ticket, film, comparison } = JSON.parse(el('material').textContent);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const dialog = el('receipt');
const main = document.querySelector('main');
const touch = matchMedia('(max-width: 720px)');
const stationButtons = new Map();
const tones = new Map([
  ['Failed', 'bad'], ['Blocked', 'bad'], ['Unknown', 'dim'], ['Skipped', 'skip'],
  ['Created', 'wait'], ['Queued', 'wait'], ['Running', 'wait'], ['Proposed', 'wait'], ['Eligible', 'ready'],
]);
/** @typedef {'public'|'exercise'} QueueMode */
/** @type {QueueMode} */
let queueMode;
let frame;
let timer;
let focusKey;

function pair(a, b, first) {
  el(a).setAttribute('aria-pressed', String(first));
  el(b).setAttribute('aria-pressed', String(!first));
}

function layout(list) {
  pair('world', 'list', !list);
  el('map').classList.toggle('compact', list);
}
el('world').onclick = () => layout(false);
el('list').onclick = () => layout(true);
layout(touch.matches);

function pause() {
  clearInterval(timer);
  timer = undefined;
  el('play').textContent = frame.index === frame.cuts.length - 1 ? 'Replay' : 'Play';
}

function cell(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

for (const [key, title] of stations) {
  const button = cell('button', '');
  button.id = 'stop-' + key;
  button.setAttribute('aria-haspopup', 'dialog');
  button.append(cell('strong', title), cell('span', 'Unknown'));
  button.onclick = () => inspect(key, button);
  stationButtons.set(key, button);
  el('stops').append(button);
}

function drawStop(stop) {
  const button = stationButtons.get(stop.key);
  const suffix = stop.age === null ? '' : ' · ' + stamp(stop.age);
  button.lastElementChild.textContent = stop.state + suffix;
  button.dataset.tone = tones.get(stop.state) ?? 'ok';
  button.setAttribute('aria-current', String(stop.key === focusKey));
  button.setAttribute('aria-label', stop.title + ', ' + stop.state +
    (stop.age === null ? '' : ', age ' + stop.age + ' seconds at this event') + '. Inspect receipt');
}

function publicSummary() {
  const { seen, cut } = frame;
  if (cut.loss) return ['gate', 'Archive unavailable', 'The selected receipts cannot be validated.'];
  if (seen.has('merge')) return ['merge', 'Merged. Deploy unknown.', 'The cached-build change reached master. Delivery has no matching receipt here.'];
  const event = cut.events[0];
  if (cut.events.length === 3) return ['gate', 'Three parallel lanes', 'Two jobs were created. The self-test was skipped.'];
  if (event.key === 'work') return ['work', 'A change arrives', 'A test needs to recognize a cached build. No issue receipt is linked here.'];
  if (event.key === 'gate' && event.state === 'Passed') return ['gate', 'Fast gate passed', 'A passing job cannot move the train. Wait for a merge on this exact revision.'];
  return [event.key, cut.label, event.why];
}

function rehearsalSummary() {
  const { seen, cut } = frame;
  if (cut.loss) return ['gate', 'Source ' + cut.loss.toLowerCase(), 'Work and delivery unknown. Step forward for the next report or rewind for history.'];
  const review = seen.get('review');
  if (review?.state === 'Blocked') {
    return ['review', 'Review blocked', 'Fast gate timed out · Owner: test steward · Held ' + stamp(cut.second - review.second)];
  }
  const event = cut.events[0];
  return [event.key, cut.label, event.why];
}

function summary() {
  if (frame.cut.noUpdate) return ['gate', frame.cut.label, 'Prior evidence unchanged.'];
  return frame.synthetic ? rehearsalSummary() : publicSummary();
}

function checkedLabel() {
  if (frame.synthetic) return 'Simulated check T+' + stamp(frame.checked);
  if (!frame.seen.has('gate')) return 'PR checked ' + ticket.prChecked;
  return 'CI checked ' + ticket.checked;
}

function renderClock() {
  const { synthetic, cut, index, cuts, attempt } = frame;
  const stampAt = synthetic ? 'T+' + stamp(cut.second) : cut.at?.slice(11, 19) + ' UTC';
  el('clock').textContent = stampAt + ' · ' + (index + 1) + '/' + cuts.length;
  el('read').textContent = checkedLabel();
  const title = synthetic ? 'Synthetic · L-17' : 'Phantom · #14518';
  const context = cut.loss || !frame.seen.has('gate') ? '' : ' · Attempt ' + attempt;
  el('edition').textContent = title + context;
  el('prev').disabled = index === 0;
  el('next').disabled = index === cuts.length - 1;
  el('seek').value = index;
  el('seek').setAttribute('aria-valuetext', stampAt + ', ' + cut.label);
  el('jump').value = index;
}

function move(index) {
  frame = project(ticket, queueMode, index);
  const [key, title, text] = summary();
  focusKey = key;
  el('headline').textContent = title;
  el('message').textContent = text;
  const diorama = el('diorama');
  diorama.classList.toggle('recovering', !!frame.cut.recovery);
  el('question').hidden = !frame.synthetic || !frame.seen.has('eligible');
  if (frame.seen.has('eligible') && !frame.cut.recovery) pause();
  el('answer').textContent = '';
  el('inspect').textContent = 'Inspect ' + frame.stops.find(s => s.key === key).title + ' →';
  el('diorama').classList.toggle('crossed', frame.seen.has('merge'));
  el('diorama').classList.toggle('delivered', frame.seen.has('deploy'));
  el('diorama').classList.toggle('lost', !!frame.cut.loss);
  el('map').classList.toggle('lost', !!frame.cut.loss);
  el('announce').textContent = title + '. ' + text;
  for (const stop of frame.stops) drawStop(stop);
  renderClock();
  if (!timer || index === frame.cuts.length - 1 || frame.cut.loss) pause();
}

function seek(index) {
  pause();
  move(index);
}

/** @param {QueueMode} modeName */
function selectQueue(modeName) {
  const historical = modeName === 'public';
  queueMode = modeName;
  pair('record', 'demo', historical);
  el('compare').hidden = !historical;
  const cuts = historical ? publicCuts(ticket) : rehearsal;
  el('jump').replaceChildren(...cuts.map((cut, i) => new Option(stamp(cut.second) + ' · ' + cut.label, i)));
  el('seek').max = cuts.length - 1;
  document.body.dataset.mode = modeName;
  el('status').textContent = historical ? 'Offline archive · Stale for current use' : 'Synthetic · Fictional clock and roles';
  clearInterval(timer);
  timer = undefined;
  move(historical ? cuts.length - 1 : cuts.findIndex(c => c.label === 'Review held'));
}

function historyFor() {
  const { seen, synthetic } = frame;
  if (synthetic) {
    const chain = ['L-17'];
    for (const [key, name] of [['work', 'C7'], ['merge', 'M8'], ['artifact', 'A9'], ['release', 'R3'], ['deploy', 'D4']]) {
      if (seen.has(key)) chain.push(name);
    }
    return chain.join(' → ');
  }
  return 'PR #14518 → ' + ticket.head + (seen.has('merge') ? ' → ' + ticket.merge : '');
}

const checkNames = {
  site: 'Classify PR site lane',
  gate: 'Fast gate (typecheck + affected tests)',
  test: 'Auto-revert selftest',
};

function sourceRows(stop) {
  const event = stop.event;
  if (frame.synthetic) {
    const rows = [['Source checked', 'Scenario T+' + stamp(frame.checked)]];
    if (stop.state === 'Blocked') rows.push(['Owner', 'Test steward · fictional role']);
    return rows;
  }
  if (!event) return [['Source checked', 'None for this station']];
  const rows = [['Source checked', event.checked], ['Repository', 'ashlrai/phantom']];
  if (checkNames[stop.key]) rows.push(['Job', String(event.id)], ['Check', checkNames[stop.key]]);
  return rows;
}

function receiptRows(stop) {
  const { synthetic, cut, checked, attempt } = frame;
  if (cut.loss) return [['Source', cut.loss], ['Last sample', 'T+' + stamp(checked)], ['Current work', 'Unknown']];
  const rows = [];
  if (stop.event) {
    const eventTime = synthetic ? 'T+' + stamp(stop.event.second) : stop.event.at;
    rows.push(['Event', eventTime], ['Age at cut', stop.age + ' seconds']);
  }
  rows.push(...sourceRows(stop));
  if (frame.seen.has('gate')) {
    const run = synthetic ? 'Lantern run' : String(ticket.run);
    rows.push(['Run / attempt', run + ' / ' + attempt]);
  }
  rows.push(['Lineage at cut', historyFor()]);
  if (!synthetic) rows.push(['Coverage', 'Three selected jobs. Owner and current activity unknown.']);
  if (attempt === 2) rows.push(['Retry', 'Same patch C7. Attempt 1 timed out. Its passes do not carry forward.']);
  return rows;
}

function openReceipt(rows, separate) {
  dialog.classList.toggle('separate', separate);
  el('citations').hidden = !separate;
  el('details').replaceChildren(...rows.flatMap(([label, value]) => [cell('dt', label), cell('dd', value)]));
  dialog.showModal();
  dialog.scrollTop = 0;
}

function inspect(key, opener) {
  pause();
  opener.focus({ preventScroll: true });
  const stop = frame.stops.find(item => item.key === key);
  el('station').textContent = stop.title + ' · ' + stop.state;
  el('kind').textContent = frame.synthetic ? 'Synthetic receipt · L-17' : 'Public archive · #14518';
  el('reason').textContent = stop.why;
  const link = el('source');
  link.hidden = !stop.event?.href;
  link.removeAttribute('href');
  if (!link.hidden) link.href = stop.event.href;
  el('prior').hidden = !frame.synthetic || frame.attempt < 2;
  openReceipt(receiptRows(stop), false);
}

el('difference').textContent = comparison.tagComparison + ' →';
el('compare').onclick = () => {
  pause();
  el('compare').focus({ preventScroll: true });
  el('source').hidden = true;
  el('source').removeAttribute('href');
  el('prior').hidden = true;
  el('kind').textContent = 'Separate archive · 4.0.17';
  el('station').textContent = comparison.tagComparison;
  el('reason').textContent = 'Do not join by version. The tag and publisher name different revisions. Neither receipt connects this package to PR #14518.';
  el('citations').replaceChildren(...comparison.sources.map(record => {
    const link = cell('a', record.id + ' →');
    link.href = record.url;
    link.rel = 'noopener noreferrer';
    link.referrerPolicy = 'no-referrer';
    link.target = '_blank';
    link.append(cell('small', 'Checked ' + record.checked));
    return link;
  }));
  openReceipt([
    ['npm provenance ↔ publisher run 50348378535 / 1', comparison.runComparison],
    ['Publisher revision', comparison.publisher],
    ['Git tag v4.0.17', comparison.tag],
    ['Desktop', comparison.desktop], ['Deployment', comparison.deployment],
    ['Signature verification', comparison.signing],
    ['Routing', 'Release engineering · suggested owner only. Actual owner and blocker age unknown.'],
    ['Registry ↔ statement · SHA-512', comparison.digest],
  ], true);
};
el('inspect').onclick = () => inspect(focusKey, el('inspect'));
el('back').onclick = el('close').onclick = () => dialog.close();
el('prior').onclick = () => {
  dialog.close();
  seek(rehearsal.findIndex(cut => cut.label === 'Review held'));
};

for (const button of document.querySelectorAll('[data-answer]')) {
  button.onclick = () => {
    pause();
    const reply = {
      release: 'A release announces availability. It cannot confirm delivery.',
      eligible: 'Eligibility records permission only. Look for a destination receipt.',
      deploy: frame.seen.has('deploy') ? 'Correct. D4 names East Pier, R3 and A9.' : 'Correct station. No delivery receipt at this cut. Keep watching.',
    };
    el('answer').textContent = reply[button.dataset.answer];
  };
}

el('play').onclick = () => {
  if (timer) return pause();
  if (frame.index === frame.cuts.length - 1) move(0);
  el('play').textContent = 'Pause';
  timer = setInterval(() => move(frame.index + 1), 2400);
};
el('prev').onclick = () => seek(frame.index - 1);
el('next').onclick = () => seek(frame.index + 1);
el('seek').oninput = el('jump').onchange = event => seek(Number(event.target.value));
el('demo').onclick = () => selectQueue('exercise');
el('record').onclick = () => selectQueue('public');
motion.addEventListener('change', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

el('film').onclick = () => {
  pause();
  const screen = el('screen');
  if (screen.hidden) {
    const pane = document.createElement('iframe');
    pane.title = 'First Shift';
    pane.setAttribute('sandbox', 'allow-scripts');
    pane.srcdoc = film;
    screen.append(pane);
  } else screen.replaceChildren();
  main.hidden = !main.hidden;
  screen.hidden = !main.hidden;
  el('film').textContent = screen.hidden ? 'Watch First Shift →' : '← Job queue';
};
selectQueue('public');
