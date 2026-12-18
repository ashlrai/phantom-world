// The builder supplies Shift Tape's frame(), LENGTH and the pinned recording.
const byId = (id) => document.getElementById(id);
const yard = byId('yard');
const dialog = document.querySelector('dialog');
const extra = byId('extra');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const labels = [
  'Change proposed', 'Check queued', 'Check running', 'No new evidence',
  'One check passed', 'Merged into master',
];
const explanations = [
  'The change was proposed. Nothing here shows that a test ran or a merge happened.',
  'The test was queued. A place in line does not prove it started.',
  'The test started. Its result and the merge are still unknown.',
  'This replay skips intermediate steps. The last recorded event is a start. Silence proves neither success nor failure.',
  'Fast gate passed. Watch for a merge that names the same revision. Only that opens the rail.',
  'The merge names the same pull request and full revision as the test. That is what opens the rail. The resulting commit has its own ID.',
];
/** @typedef {'home'|'decision'|'cross'|'tape'|'workshop'} FirstShiftView */
/** @type {{current: FirstShiftView}} */
const firstShiftNavigation = { current: 'home' };
let position = 0;
let timer;
let anchor;
let resumeReplay = false;
const triggers = new Map();
let extras;
const initialSignal = Object.freeze({ index: 0, cleared: false, feedback: 'awaiting', message: 'The rail is closed.' });
let signal = initialSignal;

function timecode(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function paint(ms) {
  const cut = frame(recording, ms);
  position = cut.ms;
  byId('cue').textContent = cut.valid ? labels[cut.chapter] : 'Record unavailable';
  byId('clock').textContent = cut.clock + ' UTC';
  const seconds = Math.floor(position / 1000);
  byId('seek').value = seconds;
  byId('timer').textContent = timecode(seconds) + ' / 1:15';
  paintYard(cut, cut.supported);
}

function paintYard(cut, opened) {
  yard.classList.toggle('open', opened);
  // Motion is illustrative. Recorded clocks and the bridge depend only on the pinned cut.
  let x = 0;
  if (opened) x = reduced.matches ? 404 : Math.min(404, Math.max(0, (cut.ms - 56800) / 23));
  else if (!reduced.matches) x = Math.min(0, -115 + cut.ms / 90);
  byId('train').setAttribute('transform', 'translate(' + x + ' 0)');
}

function playback(start) {
  clearInterval(timer);
  timer = undefined;
  if (start) {
    if (position === LENGTH) paint(0);
    anchor = performance.now() - position;
    timer = setInterval(() => {
      paint(performance.now() - anchor);
      if (position === LENGTH) playback(false);
    }, 200);
  }
  yard.classList.toggle('paused', !start);
  byId('toggle').setAttribute('aria-label', start ? 'Pause replay' : 'Play replay');
  byId('glyph').setAttribute('d', start ? 'M5 4h5v16H5zm9 0h5v16h-5z' : 'M6 3v18l15-9Z');
}
byId('toggle').onclick = () => playback(!timer);
byId('seek').oninput = (event) => {
  playback(false);
  paint(Number(event.target.value) * 1000);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) playback(false);
});
reduced.onchange = () => {
  if (firstShiftNavigation.current === 'home') paint(position);
  else if (firstShiftNavigation.current === 'decision' || firstShiftNavigation.current === 'cross') paintSignal();
};

// Sandboxed sibling editions cannot open tabs. Keep a selectable citation there.
if (window.top !== window) {
  for (const link of document.querySelectorAll('.citations a')) {
    const citation = document.createElement('span');
    citation.textContent = link.href;
    link.replaceWith(citation);
  }
}
const holdAt = signalCuts[1];
const follow = byId('follow');
const readout = attachCheck(publicCheck, byId('check-status'), byId('revoke'), byId('job-state'));

function inspect() {
  if (document.querySelector('dialog[open]') || yard.hidden) return;
  playback(false);
  const cut = frame(recording, firstShiftNavigation.current === 'home' ? position : signalCuts[signal.index]);
  readout?.();
  byId('cut-time').textContent = 'Replay · ' + timecode(Math.floor(cut.ms / 1000));
  byId('hold-proof').hidden = !cut.valid || cut.chapter !== 4;
  follow.hidden = firstShiftNavigation.current !== 'home' || !cut.valid || cut.ms !== holdAt;
  byId('reason').textContent = cut.valid ? explanations[cut.chapter] : 'The recording could not be verified.';
  byId('facts').replaceChildren();
  for (const row of cut.rows) {
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = (row.clock ? row.clock.slice(11, 19) : 'Unknown') + ' · ' + row.label;
    detail.textContent = row.detail;
    byId('facts').append(term, detail);
  }
  byId('meet').open = false;
  byId('meet').hidden = firstShiftNavigation.current !== 'home';
  dialog.showModal();
  dialog.scrollTop = 0;
}
byId('inspect').onclick = inspect;
byId('moment').onclick = () => {
  playback(false);
  paint(holdAt);
  inspect();
};
follow.onclick = () => {
  dialog.close();
  byId('toggle').focus();
  playback(true);
};
byId('close').onclick = byId('resume').onclick = () => dialog.close();

let shiftOnly = false;
document.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  shiftOnly = event.key === 'Shift' && !event.altKey && !event.ctrlKey && !event.metaKey;
  if (event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]') || yard.hidden) return;
  if (event.key.toLowerCase() === 'i') inspect();
  if (event.key === 'Escape' && firstShiftNavigation.current !== 'home') back();
});
document.addEventListener('keyup', (event) => {
  if (shiftOnly && event.key === 'Shift') inspect();
  shiftOnly = false;
});
window.addEventListener('blur', () => { shiftOnly = false; });

async function openWorkshop(frameElement) {
  try {
    const bytes = Uint8Array.from(atob(extras.workshopDeflate), ch => ch.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    const html = await new Response(stream).text();
    // Back may have removed this particular frame while decoding.
    if (frameElement.isConnected) frameElement.srcdoc = html;
  } catch {
    if (!frameElement.isConnected) return;
    frameElement.remove();
    byId('kind').textContent = 'Workshop unavailable in this browser. Return to First Shift.';
  }
}

function display(target) {
  const previous = firstShiftNavigation.current;
  firstShiftNavigation.current = target === 'cross' && !signal.cleared ? 'decision' : target;
  document.querySelector('dialog[open]')?.close();
  document.body.dataset.view = firstShiftNavigation.current;
  extra.querySelector('iframe')?.remove();
  const embedded = firstShiftNavigation.current === 'tape' || firstShiftNavigation.current === 'workshop';
  yard.hidden = embedded;
  extra.hidden = !embedded;
  if (embedded) {
    const tape = firstShiftNavigation.current === 'tape';
    byId('kind').textContent = tape ? 'Public replay' : 'Local simulation';
    extras ??= JSON.parse(byId('pages').textContent);
    const frameElement = document.createElement('iframe');
    frameElement.title = tape ? 'Shift Tape' : 'Factory Workshop';
    // Workshop needs local submit events. CSP still blocks navigation by form and all connections.
    frameElement.setAttribute('sandbox', tape ? 'allow-scripts' : 'allow-scripts allow-forms allow-downloads');
    if (tape) frameElement.srcdoc = extras.tape;
    extra.append(frameElement);
    if (!tape) void openWorkshop(frameElement);
    byId('return').focus();
    return;
  }
  for (const section of document.querySelectorAll('.deck section')) section.hidden = section.id !== firstShiftNavigation.current;
  const watching = firstShiftNavigation.current === 'home';
  byId('paths').hidden = !watching;
  byId('back').hidden = watching;
  if (watching) {
    paint(position);
    playback(resumeReplay && !document.hidden);
  } else paintSignal();
  window.scrollTo(0, 0);
  const returning = previous === 'tape' || previous === 'workshop' || watching;
  const heading = byId(firstShiftNavigation.current).querySelector('h1,h2');
  const originButton = triggers.get(firstShiftNavigation.current);
  const restore = returning && originButton?.getClientRects().length;
  (restore ? originButton : heading).focus();
}

const parents = { decision: 'home', cross: 'decision' };
function remember(target) {
  try {
    history.pushState({ firstShift: target }, '');
  } catch {
    // Some file viewers disallow session history. The visible controls use parents instead.
  }
}

function visit(target, button) {
  if (firstShiftNavigation.current === 'home') {
    resumeReplay = Boolean(timer);
    playback(false);
  }
  if (button) triggers.set(firstShiftNavigation.current, button);
  if (target === 'tape' || target === 'workshop') parents[target] = firstShiftNavigation.current;
  remember(target);
  display(target);
}
function back() {
  if (history.state?.firstShift === firstShiftNavigation.current) history.back();
  else display(parents[firstShiftNavigation.current] || 'home');
}
window.onpopstate = (event) => {
  playback(false);
  display(event.state?.firstShift || 'home');
};
function paintSignal() {
  const verdict = { awaiting: 'Signal standing by', held: 'Train held', blocked: 'Crossing not cleared' };
  const cut = frame(recording, signalCuts[signal.index]);
  paintYard(firstShiftNavigation.current === 'cross' ? frame(recording, LENGTH) : cut, firstShiftNavigation.current === 'cross' && cut.supported);
  if (firstShiftNavigation.current !== 'decision') return;
  byId('signal-step').textContent = (signal.index + 1) + ' / ' + signalCuts.length;
  byId('signal-brief').textContent = cut.valid
    ? (cut.chapter === 3 ? 'No new receipt' : 'New receipt') + ' · ' + cut.clock + ' UTC. Inspect before deciding.'
    : 'Record unavailable. The rail stays closed.';
  // Back from a completed crossing is a closed practice view again.
  const feedback = signal.cleared ? initialSignal : signal;
  const panel = byId('signal-result'), title = byId('signal-verdict'), message = byId('signal-message');
  panel.dataset.feedback = feedback.feedback;
  if (title.textContent !== verdict[feedback.feedback]) title.textContent = verdict[feedback.feedback];
  if (message.textContent !== feedback.message) message.textContent = feedback.message;
}

function startSignal(button) {
  signal = initialSignal;
  if (firstShiftNavigation.current === 'cross') back();
  else visit('decision', button);
}
byId('back').onclick = byId('return').onclick = back;
byId('again').onclick = () => startSignal();
byId('play').onclick = (event) => startSignal(event.currentTarget);
for (const button of document.querySelectorAll('[data-choice]')) {
  button.onclick = () => {
    const next = chooseSignal(recording, signal.index, button.dataset.choice);
    signal = next;
    if (next.cleared) visit('cross');
    else paintSignal();
  };
}
for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => visit(button.dataset.open, button);
}
paint(0);
playback(!document.hidden);
