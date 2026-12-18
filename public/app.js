import { stations, suits, shells, tints, signs, distance, onFloor, reach, floor } from './map.js';
import { request, subscribe } from './net.js';
import { createScene } from './art/index.js';
import { visualState, viewOfMirror } from './projection.js';
import { chapterCue, instrument } from './sound.js';

const $ = (id) => document.getElementById(id);
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(label, fn, main = false) {
  const b = el('button', label, main ? 'primary' : '');
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}
function row(key, value) {
  const r = el('div', undefined, 'row');
  r.append(el('span', key), el('strong', value));
  return r;
}
function actions(...items) {
  const div = el('div', undefined, 'actions');
  div.append(...items);
  return div;
}
function link(label, url) {
  const a = el('a', label);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

const durable = document.body.dataset.members === 'paired';
const observerPin = !durable && /^#observe=([A-Za-z0-9_-]{32})$/.exec(location.hash)?.[1];
if (observerPin) {
  history.replaceState(null, '', location.pathname);
  $('observerMode').hidden = false;
}
const scene = createScene($('yard'));
const sound = instrument(
  (on) => {
    $('sound').setAttribute('aria-pressed', String(on));
    $('sound').title = on ? 'Mute sound' : 'Enable sound';
  },
  () => toast('Sound is unavailable in this browser.'),
);
let captions = true;
// The optional marker loads only on request and lasts for this page.
let firstAction = null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let state,
  token,
  stop,
  online = false,
  mode = 'duo',
  tint = tints[0];
let inspected = null,
  shiftTap = false;
let latest = 0,
  dialog = '',
  messageTimer,
  prevHud = '',
  busy = false;
const keys = new Set();
const names = [],
  labels = [],
  route = [],
  sprites = [];
const memory = durable ? 'phantom-world:member:v1' : 'phantom-world:seat:v1';
// Storage can be denied even when the browser exposes the property.
// A blocked tab can still play without storing a reconnect credential.
function inSession(fn) {
  try {
    return fn(sessionStorage);
  } catch {
    return null;
  }
}
let receivedAt = 0,
  observerView = null,
  priorFeed = '';
function syncMirror() {
  if (!state || !online) {
    observerView = null;
    $('feed').hidden = true;
    return;
  }
  const at = state.serverTime + Math.max(0, performance.now() - receivedAt);
  observerView = viewOfMirror(state.mirror, at);
  $('feed').hidden = !observerView;
  if (observerView) {
    const labels = {
      exercise: 'Exercise',
      'signed-observer': 'Observer',
      'unsigned-export': 'Export',
      unavailable: 'Feed',
    };
    const next = JSON.stringify(observerView);
    if (next !== priorFeed || !$('feed').textContent) {
      priorFeed = next;
      $('feed').textContent = labels[observerView.source] + ' · ' + observerView.status;
      if (dialog === 'mirror' || dialog === 'shift') fillSheet();
    }
  }
}
setInterval(syncMirror, 250);
const roomClock = () => state.serverTime + Math.max(0, performance.now() - receivedAt);
const myActor = () => state.players[state.seat];
const target = () => stations[state.game.step];

function toast(text, cue = null) {
  clearTimeout(messageTimer);
  $('toast').textContent = text;
  if (cue) $('toast').append(el('span', cue.caption, 'sound-caption ' + cue.kind));
  $('toast').hidden = false;
  messageTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, 3800);
}
function clearCue() {
  $('sheetCue').textContent = '';
  if ($('toast').querySelector('.sound-caption')) {
    $('toast').hidden = true;
    $('toast').textContent = '';
  }
}
function silence() {
  sound.mute(true);
  clearCue();
}
window.addEventListener('pagehide', silence);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) silence();
});
function openSheet(type) {
  dialog = type;
  inspected = null;
  stopWalk();
  fillSheet();
  if (!$('sheet').open) $('sheet').showModal();
  const caption = sound.focus(type === 'shift');
  $('sheetCue').className = 'sound-caption';
  $('sheetCue').textContent = captions ? caption : '';
}
function closedSheet() {
  if ($('sheet').open) return;
  dialog = '';
  sound.focus(false);
  $('sheetCue').textContent = '';
}
function dismiss() {
  $('sheet').close();
  closedSheet();
}
$('sheet').addEventListener('close', closedSheet);
$('sheet').addEventListener('click', (e) => {
  const rect = $('sheet').getBoundingClientRect();
  if (
    e.target === $('sheet') &&
    (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
  )
    dismiss();
});
$('dismiss').onclick = dismiss;
$('help').onclick = () => openSheet('help');
$('crew').onclick = () => openSheet('crew');
$('feed').onclick = () => openSheet('mirror');
$('lens').onclick = () => openSheet('shift');
$('comms').onclick = () => openSheet('signal');
$('showKey').onclick = () => openSheet('key');
$('ping').onclick = () => {
  if (target()) sendInput({ type: 'ping', station: target().id });
};
$('sound').onclick = sound.toggle;

function stationGuideSetting() {
  const guide = button('', async () => {
    guide.disabled = true;
    try {
      firstAction = firstAction ? null : (await import('./arrival.js')).firstAction;
      showSetting();
      if (state) updateHud(true);
    } catch {
      guide.textContent = 'Guide unavailable · Retry';
    } finally {
      guide.disabled = false;
    }
  });
  function showSetting() {
    guide.setAttribute('aria-pressed', String(Boolean(firstAction)));
    guide.textContent = 'First station guide · ' + (firstAction ? 'on' : 'off');
  }
  showSetting();
  return guide;
}

function fillSheet() {
  const page = $('content'),
    active = document.activeElement?.textContent;
  page.replaceChildren();
  const heading = (kicker, title) => {
    const name = el('h2', title);
    name.id = 'sheetTitle';
    page.append(el('small', kicker), name);
  };
  const note = (text) => page.append(el('p', text));
  if (dialog === 'help') {
    heading('Chapter I · Field guide', 'How to play');
    note(
      durable
        ? 'Use your own member key. The host enters first. Accept each incoming handoff to operate your next switch. You can sign out and return to the same room after a restart.'
        : 'In a duo, host a room and give its one-use seat key to your partner on this local server. Choose solo to take both roles yourself.',
    );
    page.append(el('h3', 'View'));
    note(
      scene.kind === 'webgl2'
        ? 'The 3D yard is active. Choose the map to reduce graphics load.'
        : 'The plan view uses the same room and switches as the 3D yard.',
    );
    const viewNote = el('p', 'Nightshift adds rain and blue-hour lighting. Detail adapts to frame time.');
    viewNote.setAttribute('role', 'status');
    const graphics = (label, value) => {
      const active = (scene.view ?? scene.kind) === value;
      const b = button(label, () => {
        if (state && !inSession((s) => s.getItem(memory) === token)) {
          viewNote.textContent = 'This tab cannot restore your seat. Keep playing in the current view.';
          return;
        }
        try {
          localStorage.setItem('yard:render', value);
        } catch {
          viewNote.textContent = 'Browser storage is blocked. Your current view is still available.';
          return;
        }
        if (observerPin && !state) history.replaceState(null, '', '#observe=' + observerPin);
        location.reload();
      }, active);
      b.setAttribute('aria-pressed', String(active));
      return b;
    };
    page.append(
      actions(
        graphics('3D', 'webgl2'),
        graphics('Nightshift', 'switchyard'),
        graphics('Economy 3D', 'economy'),
        graphics('Map', 'atlas'),
      ),
      viewNote,
    );
    if (!state?.revision) page.append(stationGuideSetting());
    page.append(el('h3', 'Sound'));
    note(
      'Use the speaker to enable or mute sound. Two knocks mean a game switch stayed closed. The rising bell marks only the recorded Fast gate check.',
    );
    const volume = el('input');
    volume.type = 'range';
    volume.min = '1';
    volume.max = '100';
    volume.value = sound.volume;
    volume.id = 'cueVolume';
    const level = el('label', 'Volume · ' + sound.volume + '%');
    level.htmlFor = volume.id;
    volume.oninput = () => {
      sound.volume = volume.valueAsNumber;
      level.textContent = 'Volume · ' + sound.volume + '%';
    };
    const toggle = button('', () => {
      captions = !captions;
      renderCaptions();
    });
    function renderCaptions() {
      toggle.setAttribute('aria-pressed', String(captions));
      toggle.textContent = 'Sound captions · ' + (captions ? 'on' : 'off');
      if (!captions) {
        $('toast').querySelector('.sound-caption')?.remove();
        if (!$('toast').textContent) $('toast').hidden = true;
      }
    }
    renderCaptions();
    page.append(level, volume, toggle);
    page.append(el('h3', 'Read the line'));
    note(
      'Tap a station or the travel button. Walk with WASD or arrow keys. E travels to your assigned station. Each operator takes alternate switches. You can scout ahead or signal a partner while you wait.',
    );
    page.append(el('h3', 'Open Shift'));
    note(
      'Press Shift to inspect the recorded evidence. A missing pulse means unknown. An open check is different from a passed check. Only a matching merge lights the crossing.',
    );
    page.append(el('h3', 'Pair the switches'));
    note(
      'Duo bonus · The waiting player can scout the next station. Stay in its circle until the operator makes a safe choice. Pair Crossing with Intake to close the loop. Collect five teamwork marks for a perfect relay.',
    );
    page.append(el('h3', 'Score'));
    note(
      'Each safe switch earns 100 points. A wrong decision costs 20 and leaves the gate closed. Your crew can try again.',
    );
    note(
      'Public replay of Phantom #14518. This room never launches work. Chiefs are local companions. Game actions only change your playthrough.',
    );
  } else if (dialog === 'shift') {
    const e = state.evidence;
    if (inspected !== null && inspected >= e.frames.length) inspected = null;
    const index = inspected ?? e.frames.length - 1,
      f = e.frames[index];
    heading('Shift · Public replay', e.label);
    if (!online) {
      note('Room connection lost. Current signals are unknown.');
      return;
    }
    const timebar = el('div', undefined, 'timeline');
    for (const [n, station] of stations.entries()) {
      const b = button(station.glyph, () => {
        $('sheetCue').textContent = '';
        inspected = n === e.frames.length - 1 ? null : n;
        fillSheet();
        document.querySelectorAll('.timeline button')[n].focus();
      });
      b.disabled = n >= e.frames.length;
      b.setAttribute('aria-label', station.name + ' recording');
      b.setAttribute('aria-pressed', String(n === index));
      timebar.append(b);
    }
    page.append(
      timebar,
      el('small', stations[index].name + ' · ' + f.status),
      el('p', f.reason),
      row('Tape time', new Date(f.at).toISOString().slice(11, 19) + ' UTC'),
      row('Crew route now', state.game.step > 0 ? 'claimed in game' : 'unclaimed'),
      row('Phantom worker claim', f.phantomClaim),
      row('Candidate', e.head.slice(0, 10)),
      row('Workflow / attempt', e.run + ' / ' + e.attempt),
      row('CI job ' + e.job, f.execution),
    );
    if (f.age !== undefined) page.append(row('Signal age · limit 60s', f.age / 1000 + 's'));
    page.append(row(e.name, f.check), row('Publication', f.publication));
    if (f.commit) page.append(row('Merge', f.commit.slice(0, 10)));
    page.append(el('h3', 'Receipts'));
    const links = el('p');
    links.append(
      link('Public PR', 'https://github.com/ashlrai/phantom/pull/' + e.pr),
      '  ·  ',
      link('Recorded check', 'https://github.com/ashlrai/phantom/actions/runs/' + e.run + '/job/' + e.job),
    );
    if (f.commit)
      links.append('  ·  ', link('Merge', 'https://github.com/ashlrai/phantom/commit/' + f.commit));
    const details = el('details');
    details.append(el('summary', 'Full revision IDs'), el('p', 'Candidate'), el('code', e.head));
    if (f.commit) details.append(el('p', 'Merge'), el('code', f.commit));
    page.append(links, details);
    note(
      '17 Dec 2026 · Recorded GitHub events. Later pulses are withheld at Relay to exercise an unknown state. Opening a source reveals the outcome.',
    );
    page.append(el('h3', 'Phantom mirror'));
    if (!observerView) note('No opted-in feed. Compute and live fleet work are unknown.');
    else page.append(actions(button('Inspect separate feed', () => openSheet('mirror'))));
  } else if (dialog === 'mirror') {
    heading('Read-only · Separate from replay', 'Phantom mirror');
    if (!online || !observerView) note('Connection lost. All live signals are unknown.');
    else describeMirror(page, observerView);
  } else if (dialog === 'key') {
    heading('Duo · Private to this room', 'Second seat');
    if (state.key) {
      note(
        'Open this local server in a different browser profile and choose Join a crew. The key works once.',
      );
      const key = el('code', state.key, 'key');
      page.append(
        key,
        button(
          'Copy seat key',
          async (e) => {
            try {
              await navigator.clipboard.writeText(state.key);
              e.target.textContent = 'Copied';
            } catch {
              const range = document.createRange();
              range.selectNodeContents(key);
              getSelection().removeAllRanges();
              getSelection().addRange(range);
            }
          },
          true,
        ),
      );
    } else note('This seat is occupied.');
  } else if (dialog === 'crew') {
    heading('Room · ' + state.mode, 'Your crew');
    for (const p of state.players)
      page.append(
        row(
          p.name + (p.seat === state.seat ? ' · You' : ''),
          p.chief + ' / ' + p.shell + ' · ' + (online && p.online ? 'here' : 'offline'),
        ),
      );
    if (state.key) page.append(actions(button('Show seat key', () => openSheet('key'))));
    if (!durable && state.seat === 0 && state.players[1] && !state.players[1].online && online) {
      page.append(actions(button('Replace offline seat…', () => openSheet('reopen'))));
    }
    if (state.mode === 'duo') page.append(row('Teamwork marks', state.game.paired.length + ' / 5'));
    page.append(el('h3', 'Handoffs'));
    for (const e of state.events.slice(-6).reverse()) {
      page.append(row(state.players[e.seat].name, e.message));
    }
    page.append(el('h3', 'Shift ' + state.game.run + ' · ' + state.game.score + ' pts'));
    if (durable) {
      note('This shift is saved. Sign out on this tab and use the same personal key to return.');
      page.append(actions(button('Sign out', () => reset('Signed out on this tab.'))));
    } else
      note('Reload this tab to reconnect. Closing it loses the seat when the browser clears its session.');
    if (state.seat === 0) page.append(actions(button('Close room…', () => openSheet('exit'))));
    else if (!durable) page.append(actions(button('Disconnect…', () => openSheet('exit'))));
  } else if (dialog === 'reopen') {
    heading('Crew change', 'Replace offline seat?');
    note(
      'This ends the previous second player’s session and clears signal history. The next player inherits the current run and any shared observer feed.',
    );
    page.append(
      actions(
        button('Keep seat', dismiss),
        button('Reopen seat', async () => {
          if (await send({ type: 'reopen' })) dismiss();
        }),
      ),
    );
  } else if (dialog === 'exit') {
    const host = state.seat === 0;
    heading('Leaving the yard', host ? 'Close this room?' : 'Leave your seat?');
    note(
      host
        ? durable
          ? 'Permanently remove this saved room, both member keys and all handoffs.'
          : 'Both seats and this run will be removed.'
        : 'This ends your session. The host can reopen this seat.',
    );
    page.append(
      actions(
        button('Stay', dismiss),
        button(host ? 'Close room' : 'Leave room', async () => {
          if (await send({ type: host ? 'close' : 'leave' })) reset();
        }),
      ),
    );
  } else if (dialog === 'signal') {
    heading('Send to crew', 'Signal');
    for (const sign of signs)
      page.append(
        actions(
          button(sign, () => {
            sendInput({ type: 'signal', sign });
            dismiss();
          }),
        ),
      );
    if (target())
      page.append(
        actions(
          button('Mark ' + target().name, () => {
            $('ping').click();
            dismiss();
          }),
        ),
      );
  }
  if (active && $('sheet').open)
    [...page.querySelectorAll('button')].find((b) => b.textContent === active)?.focus();
}

function describeMirror(page, mirror) {
  const origin = {
    exercise: 'Synthetic exercise',
    'signed-observer': 'Signed observer',
    'unsigned-export': 'Unsigned host export',
    unavailable: 'No observation',
  };
  page.append(row('Source', origin[mirror.source]), row('Work', mirror.status), el('p', mirror.reason));
  if (mirror.source !== 'signed-observer')
    page.append(el('p', 'Unverified input. No evidence of a completed job or publication.'));
  if (mirror.attempt)
    page.append(
      row('Revision / attempt', mirror.revision + ' / ' + mirror.attempt),
      row('Candidate', mirror.head.slice(0, 12)),
      row('Worker claim', mirror.claimed ? 'observed' : 'unknown'),
    );
  if (mirror.commit) page.append(row('Observer-reported merge', mirror.commit.slice(0, 12)));
  page.append(el('h3', 'Opted-in compute'));
  if (!mirror.nodes.length) page.append(el('p', 'No current capacity observation.'));
  for (const n of mirror.nodes) {
    page.append(row('Node ' + n.slot, n.status));
    if (n.capacity) {
      const { busy, lanes, free } = n.capacity;
      const meter = el('div', undefined, 'meter'),
        fill = el('i');
      fill.style.width = (lanes ? (100 * busy) / lanes : 0) + '%';
      meter.append(fill);
      page.append(meter, el('p', busy + ' busy · ' + free + ' free · ' + lanes + ' observed lanes'));
    }
  }
  if (mirror.clocks) {
    page.append(el('h3', 'Recorded medians'));
    for (const [name, ms] of Object.entries(mirror.clocks.medians)) {
      page.append(row(name.replaceAll('_', ' '), ms === null ? 'unmeasured' : ms + ' ms'));
    }
  }
  page.append(
    el('p', 'This feed is independent of player actions. It cannot dispatch work or change the replay.'),
  );
}

function selectMode(selected) {
  mode = selected;
  $('observerMode').hidden = !observerPin || mode === 'join';
  for (const tab of $('modes').children) tab.setAttribute('aria-pressed', String(tab.dataset.mode === mode));
  $('keyrow').hidden = mode !== 'join';
  $('key').required = mode === 'join';
  $('enter').querySelector('span').textContent = {
    solo: 'Start solo',
    join: 'Join room',
    duo: 'Create room',
  }[mode];
  $('entryNote').textContent = {
    solo: 'One player · Both roles · Public replay',
    duo: 'Two players · One seat key · Local server',
    join: 'Use a fresh key from your host on this server.',
  }[mode];
  if (mode === 'join' && $('name').value === 'Echo') {
    $('name').value = 'Nova';
    $('chief').value = 'Lux';
    $('shell').value = shells[1];
    $('suit').value = suits[1];
    $('paint').children[1].click();
  }
}
for (const tab of $('modes').children) tab.onclick = () => selectMode(tab.dataset.mode);
for (const suit of suits) $('suit').add(new Option(suit, suit));
for (const shell of shells) $('shell').add(new Option(shell, shell));
for (const [i, color] of tints.entries()) {
  const swatch = button('', () => {
    tint = color;
    for (const b of $('paint').children) b.setAttribute('aria-pressed', String(b === swatch));
  });
  swatch.style.setProperty('--swatch', color);
  swatch.setAttribute('aria-label', ['Sea glass', 'Amber', 'Iris', 'Sky', 'Rose', 'Sun'][i]);
  swatch.setAttribute('aria-pressed', String(i === 0));
  $('paint').append(swatch);
}
function profile() {
  return {
    name: $('name').value.trim(),
    chief: $('chief').value.trim(),
    shell: $('shell').value,
    suit: $('suit').value,
    tint,
  };
}
if (durable) {
  $('modes').hidden = true;
  $('memberRow').hidden = false;
  $('memberKey').required = true;
  $('enter').querySelector('span').textContent = 'Enter saved room';
  $('entryNote').textContent = 'Host enters first. Returning members keep their saved appearance.';
}
$('setup').onsubmit = async (e) => {
  e.preventDefault();
  $('enter').disabled = true;
  try {
    if (durable) {
      const key = $('memberKey').value.trim();
      $('memberKey').value = '';
      await request('enter', { profile: profile() }, key);
      connect(key);
      return;
    }
    const join = mode === 'join';
    const details = join ? { key: $('key').value.trim() } : { mode };
    if (!join && observerPin) details.observe = observerPin;
    const room = await request(join ? 'join' : 'create', { ...details, profile: profile() });
    $('key').value = '';
    connect(room.token);
  } catch (e) {
    toast(e.message);
  } finally {
    $('enter').disabled = false;
  }
};
async function send(body) {
  if (!online) return false;
  try {
    await request('command', body, token);
    return true;
  } catch (e) {
    if (e.status === 401) reset('This room has closed.');
    else toast(e.message);
    return false;
  }
}
// Movement and signals must not wait for a round trip or retry a command.
// send handles request failures. Keep unexpected UI failures private too.
function sendInput(body) {
  send(body).catch(() => console.error('Unable to show the room command result.'));
}
function reset(message = '') {
  silence();
  stop?.();
  stop = null;
  dismiss();
  online = false;
  state = token = null;
  inSession((s) => s.removeItem(memory));
  sprites.length = 0;
  keys.clear();
  latest = 0;
  prevHud = '';
  document.body.classList.remove('playing');
  $('entry').hidden = false;
  $('linkstate').hidden = true;
  $('play').hidden = true;
  $('crew').hidden = $('lens').hidden = true;
  if (message) toast(message);
}
function connect(bearer) {
  token = bearer;
  inSession((s) => s.setItem(memory, token));
  stop?.();
  stop = subscribe(token, {
    snapshot,
    offline() {
      online = false;
      silence();
      keys.clear();
      $('linkstate').hidden = false;
      if (state) updateHud(true);
      if (state && dialog) fillSheet();
    },
    expired() {
      reset('This session has ended.');
    },
  });
}

function snapshot(next) {
  if (state && state.epoch === next.epoch && state.seq > next.seq) return;
  if (state && state.epoch !== next.epoch) {
    // A new service process starts a fresh transport sequence and offline poses.
    silence();
    latest = 0;
    sprites.length = 0;
    inspected = null;
  }
  if (state && state.game.run !== next.game.run) clearCue();
  const first = !state;
  const last = next.events.at(-1);
  // Reconnection, joining and browsing old receipts never replay sounds.
  const cue =
    online && last.id > latest && !document.hidden && (!dialog || (dialog === 'shift' && inspected === null))
      ? chapterCue(state, next)
      : null;
  const changed =
    !online ||
    first ||
    latest !== last.id ||
    next.players.some((p, i) => state.players[i]?.online !== p.online);
  state = next;
  online = true;
  sprites.length = state.players.length;
  receivedAt = performance.now();
  syncMirror();
  if (first) {
    $('entry').hidden = true;
    $('play').hidden = false;
    $('crew').hidden = $('lens').hidden = false;
    document.body.classList.add('playing');
  }
  $('linkstate').hidden = true;
  if (!first && latest < last.id) {
    let visibleCue = null;
    if (cue) {
      // Use the same projected label as the 3D and map views. Before the
      // first draw (or with no station), the mixer falls back to the center.
      const x = Number.parseFloat(labels[stations.indexOf(cue.station)]?.style.left);
      const played = sound.play(cue, (2 * x) / innerWidth - 1);
      if (captions) visibleCue = played;
    }
    if (dialog === 'shift') {
      $('sheetCue').textContent = visibleCue?.caption ?? '';
      $('sheetCue').className = 'sound-caption ' + (visibleCue?.kind ?? '');
      visibleCue = null;
    }
    if (last.type === 'ping') {
      const marked = labels[stations.findIndex((s) => s.id === last.station)];
      marked.classList.add('marked');
      setTimeout(() => marked.classList.remove('marked'), 3400);
    }
    if (last.type === 'signal' || last.type === 'ping' || last.type === 'arrival') {
      const text = last.type === 'signal' ? state.players[last.seat].name + ' · ' + last.message : last.message;
      toast(text, visibleCue);
    } else if (last.type === 'pass' && !state.game.complete) toast(last.message, visibleCue);
    else if (visibleCue) toast('', visibleCue);
  }
  latest = last.id;
  if (dialog === 'key' && !state.key) dismiss();
  if (dialog && changed) fillSheet();
  updateHud(changed);
}

function travel(s) {
  if (!s || !online) return;
  const side = state.seat ? 1 : -1;
  // Approach from inside the curve, keeping the two operators off the rails.
  const dock =
    s.z > 0
      ? { x: s.x - Math.sign(s.x) * 1.06, z: s.z + side * 0.48 }
      : { x: s.x + side * 0.5, z: s.z + 1.07 };
  sendInput({ type: 'walk', ...dock });
}
for (const [i, s] of stations.entries()) {
  const label = button(s.name, () => travel(s));
  label.dataset.station = s.id;
  const dot = button(s.glyph, () => travel(s));
  dot.setAttribute('aria-label', 'Go to ' + s.name);
  $('tags').append(label);
  labels.push(label);
  $('route').append(dot);
  route.push(dot);
}
for (let i = 0; i < 2; i++) {
  const tag = el('div', '', 'nametag');
  $('players').append(tag);
  names.push(tag);
}

function updateHud(force = false) {
  const { game, players, seat } = state;
  const station = target(),
    me = myActor();
  const near = station && distance(me, station) <= reach;
  const walking = station && me.target && distance(me.target, station) <= reach;
  const key = [state.revision, game.step, game.misses, near, !!walking, online, game.support?.ready].join(
    ':',
  );
  if (key === prevHud && !force) return;
  prevHud = key;
  $('count').textContent =
    players.filter((p) => p.online && online).length + '/' + (state.mode === 'duo' ? 2 : 1);
  $('invitation').hidden = !state.key;
  $('ping').hidden = game.complete;
  for (const [i, s] of stations.entries()) {
    const status = game.step === i ? 'now' : game.step > i ? 'done' : 'next';
    labels[i].dataset.state = route[i].dataset.state = status;
    labels[i].classList.toggle('scout', Boolean(game.support?.next === i && game.turn !== seat));
    route[i].classList.toggle('paired', game.paired.includes(i));
    labels[i].textContent = (status === 'done' ? '✓ ' : '') + s.name;
  }
  const card = $('mission');
  card.replaceChildren();
  if (!online) {
    card.append(
      el('small', 'Connection lost'),
      el('h2', 'Signals unknown'),
      el('p', 'Your seat is reserved. Waiting for the server…'),
    );
    return;
  }
  if (game.complete) {
    card.append(
      el('small', 'Chapter complete · ' + game.score + ' / 500'),
      el('h2', 'The line is alight'),
      el('p', 'Your crew got the carrier across. Phantom #14518 merged into master in the public recording.'),
      el(
        'p',
        game.misses
          ? game.misses + ' course correction' + (game.misses === 1 ? '' : 's')
          : 'Perfect shift · All five signals read correctly',
        'readout',
      ),
    );
    if (state.mode === 'duo')
      card.append(
        el(
          'p',
          game.paired.length === 5
            ? 'Perfect relay · All five teamwork marks'
            : game.paired.length + ' / 5 teamwork marks',
          'readout',
        ),
      );
    const a = actions(button('See receipts', () => openSheet('shift')));
    if (seat === 0)
      a.append(button('Replay', () => send({ type: 'replay', revision: state.revision }), true));
    card.append(a);
    return;
  }
  const mine = seat === game.turn;
  const operator = players[game.turn];
  if (durable && players.length < 2) {
    card.append(
      el('small', 'Saved room  ·  Intake'),
      el('h2', 'Waiting for your partner'),
      el('p', 'Your seat is saved. Both members must sign in with their own key before the first switch.'),
    );
    return;
  }
  if (mine && game.handoff && game.handoff.acceptedAt === null) {
    const { id, from } = game.handoff;
    card.append(
      el('small', station.name + '  ·  Incoming handoff'),
      el('h2', players[from].name + ' passed you the line'),
      el('p', 'Accept to take the next switch. This only changes the game.'),
      actions(
        button(
          'Accept handoff',
          async () => {
            if (busy) return;
            busy = true;
            try {
              await send({ type: 'accept', id });
            } finally {
              busy = false;
            }
          },
          true,
        ),
      ),
    );
    return;
  }
  card.append(
    el(
      'small',
      'Replay  ·  ' +
        station.glyph +
        ' / 05  ·  ' +
        station.name +
        '  ·  ' +
        (mine ? 'Your switch' : operator ? operator.name : 'Seat 2'),
    ),
    el('h2', game.prompt.title),
    el('p', game.prompt.story),
  );
  const f = state.evidence.frames.at(-1);
  const readout =
    {
      queued: 'Job queued · No start receipt',
      running: 'Job active · Matching start',
      unknown:
        f.age !== undefined
          ? 'Last pulse ' + Math.floor(f.age / 1000) + 's ago · Limit 60s'
          : 'Signal unknown',
      checked: 'Fast gate passed · Merge missing',
      merged: 'Merged · ' + f.commit?.slice(0, 8),
      blocked: 'Gate blocked',
    }[f.status] ?? 'Signal unknown';
  card.append(el('p', me.chief + '  /  ' + readout, 'readout'));
  const last = state.events.at(-1);
  if (last.type === 'miss') card.append(el('p', last.message, 'error'));
  if (mine && game.support && players[1 - seat]?.online) {
    const helper = players[1 - seat],
      place = stations[game.support.next];
    const message = game.support.ready
      ? helper.name + ' ready at ' + place.name + ' · Link armed'
      : helper.name + ' can scout ' + place.name + ' for a teamwork mark.';
    card.append(el('p', message, 'teamwork'));
  }
  if (mine && near) {
    const revision = state.revision;
    card.append(
      actions(
        ...game.prompt.options.map((choice, index) =>
          button(choice, async () => {
            if (busy) return;
            busy = true;
            await send({ type: 'choose', choice: index, revision });
            busy = false;
          }),
        ),
      ),
    );
  } else if (mine) {
    const btn = button(
      (walking ? 'Walking to ' : 'Travel to ') + station.name + '  →',
      () => travel(station),
      true,
    );
    btn.disabled = !!walking;
    firstAction?.(btn, labels[game.step], station, state.revision);
    card.append(actions(btn));
  } else if (!operator) {
    card.append(actions(button('Show second seat key', () => openSheet('key'), true)));
  } else {
    const scout = stations[game.support.next];
    const text = !operator.online
      ? operator.name + ' is offline. Their seat is reserved.'
      : game.support.ready
        ? 'Link armed · Stay here until ' + operator.name + ' makes a safe choice.'
        : 'Get to ' + scout.name + ' before ' + operator.name + ' switches for a teamwork mark.';
    const waiting = game.handoff && game.handoff.acceptedAt === null;
    card.append(el('p', waiting ? 'Handoff saved for ' + operator.name + '. ' + text : text, 'teamwork'));
    const go = button(
      game.support.ready ? 'In position' : 'Scout ' + scout.name + ' →',
      () => travel(scout),
      true,
    );
    go.disabled = game.support.ready;
    firstAction?.(go, labels[game.support.next], scout, state.revision);
    card.append(
      actions(
        go,
        button('Signal', () => openSheet('signal')),
      ),
    );
  }
}

const keyMap = {
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
};
window.addEventListener('keydown', (e) => {
  if (!state || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Shift') {
    if (!e.repeat) shiftTap = true;
    return;
  }
  shiftTap = false;
  if (dialog || !online) return;
  if (e.code === 'KeyE' && !e.repeat)
    travel(state.game.turn === state.seat ? target() : stations[state.game.support?.next]);
  if (keyMap[e.code]) {
    keys.add(e.code);
    e.preventDefault();
  }
});
function stopWalk() {
  if (keys.size) {
    keys.clear();
    sendInput({ type: 'halt' });
  }
}
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift' && shiftTap && state) {
    if (dialog === 'shift') dismiss();
    else if (!dialog) openSheet('shift');
    shiftTap = false;
  }
  if (keys.delete(e.code) && !keys.size && state && online) sendInput({ type: 'halt' });
});
window.addEventListener('blur', stopWalk);
setInterval(() => {
  if (!keys.size || !state || !online || dialog) return;
  let dx = 0,
    dz = 0;
  for (const key of keys) {
    dx += keyMap[key][0];
    dz += keyMap[key][1];
  }
  const me = myActor();
  const bound = (v, max) => Math.max(-max, Math.min(max, v));
  sendInput({ type: 'walk', x: bound(me.x + dx * 1.4, floor.x), z: bound(me.z + dz * 1.4, floor.z) });
}, 110);
document.addEventListener('click', (e) => {
  if (e.target !== $('yard') || !state || !online) return;
  const [x, z] = scene.ground(e.clientX, e.clientY);
  if (onFloor(x, z)) sendInput({ type: 'walk', x, z });
});

function position(node, [x, y]) {
  const left = Math.round(x) + 'px',
    top = Math.round(y) + 'px';
  if (node.style.left !== left) node.style.left = left;
  if (node.style.top !== top) node.style.top = top;
}
let lastT = 0;
function draw(ms) {
  const dt = Math.min(0.1, (ms - lastT) / 1000);
  lastT = ms;
  const actors = state
    ? state.players.map((p, i) => {
        const a = (sprites[i] ??= { ...p, heading: 0 });
        const dx = p.x - a.x,
          dz = p.z - a.z;
        const k = 1 - Math.exp(-dt * 15);
        a.x += dx * k;
        a.z += dz * k;
        a.online = online && p.online;
        a.moving = Math.hypot(dx, dz) > 0.055;
        if (a.moving) a.heading = Math.atan2(dx, dz);
        return a;
      })
    : [{ ...profile(), x: 0, z: 1.7, seat: 0, online: true, heading: 0 }];
  scene.draw({
    ...visualState(state, online, observerView),
    width: innerWidth,
    height: innerHeight,
    time: reduced.matches ? 0 : ms / 1000,
    dt,
    actors,
    paired: state?.game.paired ?? [],
    support: online ? state?.game.support : null,
    elapsed: state ? Math.max(0, (roomClock() - state.game.switchedAt) / 1000) : 0,
    lobby: !state,
    step: state?.game.step ?? 0,
    shift: dialog === 'shift',
    online,
  });
  if (state) {
    for (const [i, s] of stations.entries()) position(labels[i], scene.project(s.x, 1.4, s.z));
    for (const [i, node] of names.entries()) {
      const actor = actors[i];
      node.hidden = !actor || !actor.online;
      if (node.hidden) continue;
      const near = stations.some((s) => distance(actor, s) < 1.38);
      position(node, scene.project(actor.x, near ? -0.85 : 1.75, actor.z));
      node.style.color = actor.tint;
      const label = actor.name + (actor.seat === state.seat ? ' · You' : '');
      if (node.textContent !== label) node.textContent = label;
    }
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
const saved = inSession((s) => s.getItem(memory));
if (saved && !observerPin) connect(saved);
