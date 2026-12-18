'use strict';
const $ = (id) => document.getElementById(id);
const set = (id, str) => {
  if ($(id).textContent !== str) $(id).textContent = str;
};
const clock = (s) =>
  Math.floor(s / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  String(s % 60).padStart(2, '0');
const crew = ['Rook', 'Dawn'];
const dialog = document.querySelector('dialog');
let state,
  busy = false,
  lastKey = '',
  pending = false;
function element(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function button(text, fn) {
  const el = element('button', text);
  el.onclick = fn;
  $('choices').append(el);
}
function pick(options, s) {
  const id = s.id;
  options.forEach((text, i) =>
    button(text, () => {
      const boost = s.phase === 'chart' && $('rush').checked;
      return send({ type: 'play', id, choice: i + (boost ? 3 : 0) });
    }),
  );
}
const marks = (t) => t.lane + ' · R' + t.rev + ' · A' + t.attempt;
const depth = (c) => c.lane + ' · ' + (c.closed ? 'Closed' : c.depth + ' m');
function say(title, hint) {
  set('prompt', title);
  set('clue', hint);
}
function ending(s) {
  const { won, lit, mail, chain, score, stars } = s.summary;
  const delta = s.previous ? score - s.previous.score : 0;
  set('place', won ? 'Home by dawn' : 'Lost in the fog');
  set(
    'tale',
    won
      ? 'The lightkeepers welcome both of you home.'
      : 'Four beacons lead home. Try steady bags on the next voyage.',
  );
  set('signal', lit + ' lights · ' + stars + ' stars · ' + mail + ' bags · Best streak ' + chain);
  say(
    won ? 'The coast sings back.' : 'Try another tide.',
    score +
      ' points' +
      (s.previous ? ' · ' + (delta > 0 ? '+' : '') + delta + ' since last run' : '') +
      '. Both players can vote to trade desks.',
  );
  if (s.votes.includes(s.seat)) set('prompt', 'Waiting for your partner’s vote.');
  else pick(['Swap & replay'], s);
}
function play(s) {
  const channel = s.ticket ? marks(s.ticket) : '';
  set('signal', s.pennant ? channel + ' → ' + s.pennant.label : channel);
  if (s.phase === 'chart') {
    if (s.active) {
      say(
        'Send a channel · draft ' + s.draft + ' m',
        'Pick the shallowest open lane at least ' + s.draft + ' m deep. Steady earns 1 spark.',
      );
      $('wager').hidden = false;
      pick(s.chart.map(depth), s);
    } else say('Watch for the channel.', 'Preview the seals. ' + s.bags.map(marks).join(' / '));
  }
  if (s.phase === 'bag') {
    if (s.active) {
      say('Find the matching bag.', 'Match channel, revision (R) and attempt (A) above.');
      pick(s.bags.map(marks), s);
    } else
      say(
        'Channel sent to ' + s.turn + '.',
        'Wait for the return flag. Fresh starts power the rail. Only matching merges cross.',
      );
  }
  if (s.phase === 'flag') {
    if (s.active) {
      say(
        s.record,
        'Send the flag. A start stays fresh through 60s. Hold stale, failed, queued or mismatched cargo.',
      );
      pick(['Hold', 'Fresh start', 'Check only', 'Matched merge'], s);
    } else
      say(
        s.turn + ' is reading the seal.',
        'Watch for their flag. Waiting at the buoy can be the right move.',
      );
  }
  if (s.phase === 'land') {
    if (s.active) {
      say(
        'Bring the bag ashore.',
        s.pennant.record + '. Power a fresh start. Cross a matching merge. Otherwise wait.',
      );
      pick(['Wait at buoy', 'Power rail', 'Cross bridge'], s);
    } else say('Flag sent to ' + s.turn + '.', 'Your partner chooses the landing. The next channel follows.');
  }
}
function actions(s) {
  const self = s.seat;
  const reader = s.role === 'Inspect';
  if (!s.links[self]) {
    say('Your desk is paused.', 'The clock and both signals are held.');
    button('Reconnect', () => send({ type: 'resume' }));
  } else if (!s.ready[self]) {
    say(
      reader ? 'You check the cargo.' : 'You steer the ferry.',
      reader
        ? 'Route sends a channel. Match all three marks on a bag, then signal what its seal proves.'
        : 'Send a safe channel, then use the return flag to land each bag. Start with a steady crossing.',
    );
    button('Take ' + s.role, () => send({ type: 'take' }));
  } else if (!s.ready[1 - self])
    say('Waiting for ' + crew[1 - self] + '.', 'The clock starts when both players take a seat.');
  else if (!s.links[1 - self]) say('Partner paused.', 'Time is held. They can reconnect or reload.');
  else if (s.phase === 'end') ending(s);
  else play(s);
}
function render(s) {
  if (state && s.version <= state.version) return;
  state = s;
  const end = s.phase === 'end',
    light = s.seals[s.port];
  set('time', clock(s.seconds));
  $('countdown').classList.toggle('low', !end && s.remaining <= 20);
  set('countdown', end ? 'Dawn' : clock(s.remaining) + ' tide');
  const inRush = s.rush !== null;
  set(
    'bag',
    end
      ? 'Run ' + s.run
      : 'Bag ' +
          s.serial +
          (inRush ? ' · ' + (s.rush && !s.errors ? 'Rush ' + s.rush + 's' : 'Rush lost') : ''),
  );
  $('bag').classList.toggle('hot', inRush);
  // A partner's arrival must not replace a seat button under a finger or keyboard focus.
  const key =
    !s.ready[s.seat] && s.links[s.seat]
      ? 'invitation'
      : [s.id, s.links.join(), s.ready.join(), s.votes.join(), s.returns, s.repeats].join('/');
  if (key === lastKey) return;
  lastKey = key;
  const focus = $('choices').contains(document.activeElement) || document.activeElement === $('rush');
  $('choices').replaceChildren();
  $('rush').checked = false;
  $('wager').hidden = true;
  $('pause').hidden = !s.links[s.seat] || !s.ready[s.seat] || end;
  set('role', s.name + ' / ' + s.role);
  document.title = s.role + ' · Last Ferry';
  set('score', s.summary.lit + '/5 lit · ' + s.summary.score + ' pts · Streak ' + s.chain);
  set('signal', '');
  const goal = light < 3 ? light + '/3' : light < 6 ? light + '/6 ★' : '★ Lit';
  set('place', s.islands[s.port].name + ' · ' + goal);
  set(
    'tale',
    light >= 3 && light < 6
      ? 'Light secured. Earn ' + (6 - light) + ' more for a constellation.'
      : s.islands[s.port].story || s.islands[s.port].mission,
  );
  set('note', s.message);
  set('connection', s.connection);
  document.body.dataset.scene = end ? (s.summary.won ? 'win' : 'fog') : 'port' + s.port;
  document.body.classList.toggle('lit', light >= 3 || (end && s.summary.won));
  document.body.classList.toggle('starred', end ? s.summary.stars > 0 : light >= 6);
  const dots = s.islands.map(({ name }, i) => {
    const item = element('li', s.seals[i] >= 6 ? '★ ' + name : name);
    if (i === s.port && !end) item.setAttribute('aria-current', 'step');
    if (s.seals[i] >= 3) item.className = 'on';
    item.setAttribute(
      'aria-label',
      name + ' · ' + s.seals[i] + ' sparks' + (s.seals[i] >= 6 ? ' · constellation' : ''),
    );
    return item;
  });
  $('lights').replaceChildren(...dots);
  actions(s);
  if (focus) ($('choices').querySelector('button') || $('prompt')).focus({ preventScroll: true });
}
async function send(op) {
  if (busy && op.type === 'view') return;
  if (op.type !== 'view') {
    if (pending) return;
    pending = true;
  }
  busy = true;
  try {
    render(await window.twinDesk(op));
  } catch {
    lastKey = '';
    set('connection', 'Desk unavailable. Reload to reconnect.');
  } finally {
    busy = false;
    if (op.type !== 'view') pending = false;
  }
}
function book(guide) {
  set('title', guide ? 'Field guide' : 'Last six bags');
  $('rules').hidden = !guide;
  $('ledger').hidden = guide;
  if (!guide) {
    $('ledger').replaceChildren(
      element('p', 'Practice only · elapsed shift time · ' + state.summary.mail + ' bags finished'),
    );
    for (const item of state.log.slice().reverse()) {
      const row = document.createElement('article');
      row.append(
        element(
          'b',
          clock(item.at) + ' · ' + item.island + ' #' + item.bag + ' · +' + item.sparks + ' sparks',
        ),
        element('p', marks(item.ticket) + ' → ' + item.pennant.label + ' → ' + item.berth),
        element(
          'p',
          (item.express ? 'Rush' : 'Steady') +
            ' · ' +
            item.errors +
            ' corrections · ' +
            item.points +
            ' pts. ' +
            item.lesson,
        ),
      );
      $('ledger').append(row);
    }
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}
$('prompt').tabIndex = -1;
$('guide').onclick = () => book(true);
$('book').onclick = () => book(false);
$('close').onclick = () => dialog.close();
$('pause').onclick = () => send({ type: 'pause' });
window.addEventListener('keydown', (event) => {
  if (dialog.open || event.repeat || event.metaKey || event.altKey || event.ctrlKey) return;
  if (/^[1-4]$/.test(event.key) && state?.active) $('choices').children[Number(event.key) - 1]?.click();
});
send({ type: 'hello' })
  .then(() => setInterval(() => send({ type: 'view' }), 300))
  .catch(() => set('connection', 'Desk startup failed. Reload to reconnect.'));
