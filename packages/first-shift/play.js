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
  'Fast gate passed for this revision. A test result cannot show that the change reached master.',
  'The merge names the same pull request and full revision as the test. That is what opens the rail. The resulting commit has its own ID.',
];
let view = 'home';
let position = 0;
let timer;
let anchor;
let resumeReplay = false;
const triggers = new Map();
let extras;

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
  yard.classList.toggle('open', cut.supported);
  // Motion is illustrative. Recorded clocks and the bridge depend only on the pinned cut.
  let x = 0;
  if (cut.supported) x = reduced.matches ? 404 : Math.min(404, Math.max(0, (ms - 56800) / 23));
  else if (!reduced.matches) x = Math.min(0, -115 + ms / 90);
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
  if (view === 'home') paint(position);
};

function inspect() {
  if (dialog.open || yard.hidden) return;
  playback(false);
  // The decision offers both receipts. A hold inspects only the selected test cut.
  const exerciseTime = view === 'hold' ? 42000 : LENGTH;
  const cut = frame(recording, view === 'home' ? position : exerciseTime);
  byId('reason').textContent = cut.valid ? explanations[cut.chapter] : 'The recording could not be verified.';
  byId('facts').replaceChildren();
  for (const row of cut.rows) {
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = (row.clock ? row.clock.slice(11, 19) : 'Unknown') + ' · ' + row.label;
    detail.textContent = row.detail;
    byId('facts').append(term, detail);
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}
byId('inspect').onclick = inspect;
byId('close').onclick = byId('resume').onclick = () => dialog.close();

let shiftOnly = false;
document.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  shiftOnly = event.key === 'Shift' && !event.altKey && !event.ctrlKey && !event.metaKey;
  if (event.altKey || event.ctrlKey || event.metaKey || dialog.open || yard.hidden) return;
  if (event.key.toLowerCase() === 'i') inspect();
  if (event.key === 'Escape' && view !== 'home') back();
});
document.addEventListener('keyup', (event) => {
  if (shiftOnly && event.key === 'Shift') inspect();
  shiftOnly = false;
});
window.addEventListener('blur', () => { shiftOnly = false; });

function display(target) {
  const previous = view;
  view = target;
  if (dialog.open) dialog.close();
  document.body.dataset.view = view;
  extra.querySelector('iframe')?.remove();
  const embedded = view === 'tape' || view === 'workshop';
  yard.hidden = embedded;
  extra.hidden = !embedded;
  if (embedded) {
    const tape = view === 'tape';
    byId('kind').textContent = tape ? 'Public replay' : 'Local simulation';
    extras ??= JSON.parse(byId('pages').textContent);
    const frameElement = document.createElement('iframe');
    frameElement.title = tape ? 'Shift Tape' : 'Factory Workshop';
    // Workshop needs local submit events. CSP still blocks navigation by form and all connections.
    frameElement.setAttribute('sandbox', tape ? 'allow-scripts' : 'allow-scripts allow-forms allow-downloads');
    frameElement.srcdoc = extras[view];
    extra.append(frameElement);
    byId('return').focus();
    return;
  }
  for (const section of document.querySelectorAll('.deck section')) section.hidden = section.id !== view;
  const watching = view === 'home';
  byId('paths').hidden = !watching;
  byId('back').hidden = watching;
  if (watching) {
    paint(position);
    playback(resumeReplay && !document.hidden);
  } else {
    byId('train').removeAttribute('transform');
    yard.classList.toggle('open', view === 'cross');
  }
  window.scrollTo(0, 0);
  const returning = previous === 'tape' || previous === 'workshop' || watching;
  const heading = byId(view).querySelector('h1,h2');
  const originButton = triggers.get(view);
  const restore = returning && originButton?.getClientRects().length;
  (restore ? originButton : heading).focus();
}

const parents = { decision: 'home', hold: 'decision', cross: 'decision' };
function remember(target) {
  try {
    history.pushState({ firstShift: target }, '');
  } catch {
    // Some file viewers disallow session history. The visible controls use parents instead.
  }
}

function visit(target, button) {
  if (view === 'home') {
    resumeReplay = Boolean(timer);
    playback(false);
  }
  if (button) triggers.set(view, button);
  if (target === 'tape' || target === 'workshop') parents[target] = view;
  remember(target);
  display(target);
}
function back() {
  if (history.state?.firstShift === view) history.back();
  else display(parents[view] || 'home');
}
window.onpopstate = (event) => {
  playback(false);
  display(event.state?.firstShift || 'home');
};
byId('back').onclick = byId('return').onclick = byId('retry').onclick = byId('again').onclick = back;
byId('play').onclick = (event) => visit('decision', event.currentTarget);
for (const button of document.querySelectorAll('[data-choice]')) {
  button.onclick = () => {
    const cut = frame(recording, button.dataset.choice === 'merge' ? LENGTH : 42000);
    visit(cut.supported ? 'cross' : 'hold');
  };
}
for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => visit(button.dataset.open, button);
}
paint(0);
playback(!document.hidden);
