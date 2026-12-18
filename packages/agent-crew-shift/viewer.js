// The builder places this after the same ESM source used by the CLI.
const $ = id => document.getElementById(id);
const desk = createShift();
let live = desk.status();
let timer = null;
const names = { idle: 'Awaiting enrollment', active: 'Enrolled', paused: 'Paused', stale: 'Claims expired', finished: 'Shift complete' };

function skyline() {
  function rect(x, y, width, height, fill) {
    const block = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [key, value] of Object.entries({ x, y, width, height, fill })) block.setAttribute(key, value);
    $('city').append(block);
  }
  for (let i = 0; i < 25; i++) {
    const x = 31 * i;
    const y = 79 + (i * 107 % 53);
    rect(x, y, 33, 180 - y, '#674365');
    rect(x + 3, y - 7, 16, 8, '#674365');
    if (i % 3 === 0) rect(x + 8, y - 27, 2, 26, '#674365');
  }
  for (let i = 0; i < 20; i++) {
    const x = 39 * i - 6;
    const y = 109 + (i * 79 % 35);
    rect(x, y, 42, 170 - y, '#302c50');
    rect(x + 7, y + 4, 26, 154 - y, 'url(#windows)');
  }
}
skyline();

function row(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function renderJobs(events, tick) {
  $('jobs').replaceChildren();
  for (const ticket of tickets) {
    const related = events.filter(e => e.job === ticket.job);
    let state = tick ? 'Queued' : 'Unassigned';
    if (related.some(e => e.kind === 'retry')) state = 'Retry';
    if (related.some(e => e.kind === 'checked')) state = 'Checked';
    if (tick >= ticket.due) state = 'Missed';
    if (related.some(e => e.kind === 'completed')) state = 'Confirmed';
    const card = row('div', '');
    card.className = 'job';
    card.dataset.state = state;
    card.append(row('b', ticket.job + ' · ' + ticket.revision), row('small', 'Due turn ' + ticket.due), row('span', state));
    $('jobs').append(card);
  }
}

function renderAgent({ actor, propose }, events) {
  const own = events.filter(e => e.actor === actor);
  const move = own.findLast(e => e.claim && e.kind !== 'expired');
  const claim = own.findLast(e => e.kind === 'claim' || e.kind === 'expired');
  const card = $(actor);
  card.querySelector('.decision').textContent = move ? '#' + move.id + ' / ' + move.kind + (move.ref ? ' · ' + move.ref : '')
    : claim ? 'Role accepted' : 'Role available';
  card.querySelector('.reason').textContent = move?.reason ?? propose().reason;
  let note = 'No claim';
  if (claim?.kind === 'claim') note = 'Lease #' + claim.id + ' · through T' + claim.through;
  if (claim?.kind === 'expired') note = 'Lease #' + claim.claim + ' closed';
  card.querySelector('small').textContent = note;
}

function cut() {
  const events = timeline(live.events);
  if (live.mode !== 'finished' || Number($('history').value) === 12) return events;
  // Each completed Lux move closes its turn. Keep the proposal with trial one's final cut.
  const turn = Number($('history').value);
  const boundary = turn === 6 ? events.find(e => e.kind === 'proposal').id
    : events.filter(e => e.actor === 'Lux' && e.claim && e.kind !== 'expired')[turn - 1].id;
  return events.slice(0, boundary);
}

function ledger(events) {
  const filter = $('filter').value;
  const rows = events.filter(e => filter === 'All' || filter === e.actor);
  $('count').textContent = String(events.length).padStart(2, '0');
  $('ledger').replaceChildren();
  for (const e of rows.reverse()) {
    const item = row('li', '');
    item.dataset.actor = e.actor;
    item.append(row('b', receiptLabel(e)), e.reason);
    $('ledger').append(item);
  }
  $('ledger').scrollTop = 0;
  $('empty').hidden = rows.length > 0;
  $('empty').querySelector('p').textContent = events.length ? 'No matching receipts yet.' : 'Decisions appear here after enrollment.';
  $('json').textContent = JSON.stringify(events, null, 2);
}

function message(events) {
  if (live.mode === 'idle') return 'Enroll this toy project for two six-turn trials. Confirm matching checks and merges by each deadline.';
  if (live.mode === 'stale') return 'The clock changed or 30 seconds passed without a step. Inspect the ledger and re-enroll to renew claims.';
  if (live.mode === 'paused') return 'Both agents are paused. Resume explicitly within 30 seconds or re-enroll after expiry.';
  const last = events.at(-1);
  if (last.kind === 'comparison' || last.kind === 'proposal') return last.reason;
  if (live.mode === 'finished') return 'Reviewing recorded decisions. Move the slider to inspect another turn.';
  return last.trial === 1 ? 'Pip reads checks in arrival order. Lux can only review an earlier handoff.' :
    'Pip now prioritizes the nearest deadline. Same six turns, same evidence.';
}

function render() {
  const events = cut();
  const { trial = 0, tick = 0 } = events.at(-1) ?? {};
  const current = events.filter(e => e.trial === trial);
  const { mode } = live;
  $('mode').textContent = timer ? 'Running' : names[mode];
  $('phase').textContent = ['Two agents · Three changes', '01 / Arrival order', '02 / Deadline order'][trial];
  $('turn').textContent = trial ? 'Turn ' + tick + ' / 6' : '';
  $('tram').setAttribute('transform', 'translate(' + (28 + tick * 100) + ',128)');
  $('message').textContent = message(events);
  $('enroll').hidden = mode !== 'idle';
  $('step').hidden = $('run').hidden = mode !== 'active' || Boolean(timer);
  $('pause').hidden = mode !== 'active';
  $('resume').hidden = mode !== 'paused';
  $('rearm').hidden = mode !== 'stale';
  $('review').hidden = mode !== 'finished';
  document.querySelector('.buttons').hidden = mode === 'finished';
  $('cursor').textContent = $('history').value + ' / 12';
  for (const [index, label] of ['arrival', 'deadline'].entries()) {
    $(label).textContent = events.some(e => e.trial === index + 1) ? score(events, index + 1).length + ' / 3' : '—';
  }
  renderJobs(current, tick);
  for (const agent of agents) renderAgent(agent, current);
  ledger(events);
}

function stop() {
  clearInterval(timer);
  timer = null;
}

function send(kind) {
  const previous = live;
  live = desk.send(kind, previous.version, Date.now(), PROJECT);
  if (live.mode !== 'active') stop();
  if (live.version !== previous.version) render();
}

for (const kind of ['enroll', 'resume', 'rearm', 'pause']) $(kind).onclick = () => send(kind);
$('step').onclick = () => send('next');
$('run').onclick = () => {
  if (timer || live.mode !== 'active' || document.hidden) return;
  timer = setInterval(() => {
    if (timer && live.mode === 'active') send(document.hidden ? 'pause' : 'next');
  }, 1600);
  send('next');
};
$('history').oninput = render;
$('filter').onchange = () => ledger(cut());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && live.mode === 'active') send('pause');
});
setInterval(() => {
  if (live.mode === 'active' || live.mode === 'paused') send('poll');
}, 500);
render();
