const el = (id) => document.getElementById(id);
const text = (id, value) => {
  if (el(id).textContent !== value) el(id).textContent = value;
};
const pad = (n) => String(n).padStart(2, '0');
const utc = (ms) => new Date(ms).toISOString().slice(11, 19) + ' UTC';
function element(tag, copy, style = '') {
  const node = document.createElement(tag);
  node.className = style;
  node.textContent = copy;
  return node;
}
let current,
  poll,
  pending = Promise.resolve();
function request(op) {
  clearTimeout(poll);
  pending = pending
    .then(async () => {
      const state = await send(op);
      if (!current || state.version !== current.version) {
        paint(state);
        current = state;
      }
    })
    .catch(() => {
      current = null;
      text('sync', 'Desk unavailable. Reload this page to reconnect.');
    })
    .finally(() => {
      clearTimeout(poll);
      if (current?.paired) poll = setTimeout(() => request({ type: 'view' }), 300);
    });
}

function signalDetails(s) {
  if (!s.frame) return 'Your partner reads the job first. The signal will arrive here.';
  const facts = [
    'Queued at ' + utc(s.frame.at) + '. No start receipt yet.',
    'Job ' + s.source.job + ' started. Worker identity unknown.',
    'One second beyond the freshness limit. The exercise hides later updates.',
    'Attempt ' + s.source.attempt + ' passed. The archive has no matching merge at this cut.',
    'Merge ' + s.frame.commit?.slice(0, 10) + ' matches the recorded head. Deployment unknown.',
  ];
  return facts[s.index];
}

function paint(s) {
  const focus = el('choices').contains(document.activeElement);
  const acting = s.phase === 'inspect' ? s.inspector : s.router;
  el('scene').classList.toggle('clear', s.complete);
  const checking = s.paired ? s.seat === s.inspector : s.phase === 'inspect';
  const desk = checking ? 'Inspect' : 'Route';
  const own = s.crew[s.seat];
  const ready = s.ready.every(Boolean),
    linked = s.links.every(Boolean),
    here = s.links[s.seat];
  document.title = (s.paired ? own + ' · ' : '') + 'Twin Shift';
  document.documentElement.style.setProperty('--accent', checking ? 'var(--mint)' : 'var(--sun)');
  text('run', 'Shift ' + pad(s.run) + ' / ' + (s.paired ? 'Pair' : 'Solo'));
  text('points', s.summary.points + ' / 500');
  el('train').style.left = 10 + Math.min(4, s.index) * 20 + '%';
  Array.from(el('stations').children).forEach((item, i) => {
    item.classList.toggle('done', i < s.index);
    if (i === s.index) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  el('crew').replaceChildren(
    ...s.crew.map((name, i) => {
      const role = i === s.inspector ? 'Inspect' : 'Route';
      let suffix = role;
      if (!s.ready[i]) suffix = 'invited';
      if (!s.links[i]) suffix = 'paused';
      return element(
        'span',
        s.paired ? name + ' · ' + suffix : 'Solo practice · Both desks',
        !s.links[i] ? 'away' : role.toLowerCase(),
      );
    }),
  );
  text('sync', s.linkNote || (s.paired ? 'Two local windows · No account' : 'One player · No timer'));
  el('link').hidden = !s.paired || !s.ready[s.seat];
  text('link', here ? 'Pause link' : 'Reconnect');
  el('repeat').hidden = !s.canRepeat;
  text('count', 'Move ' + pad(s.revision) + ' · ' + s.duplicates + ' repeats · ' + s.reconnects + ' rejoins');
  text('book', 'Receipt book · ' + s.slips.length + '/5');
  text('role', s.paired ? own + ' / ' + desk : desk + ' desk');
  text('stage', s.complete ? 'Shift clear' : pad(s.index + 1) + ' / ' + s.station);
  const frame = s.frame;
  let stamp = '#14518';
  if (s.complete) stamp = 'Filed';
  else if (!frame) stamp = 'Pending';
  else if (s.signal) stamp = 'Relayed';
  text('stamp', stamp);
  text(
    'slipTitle',
    s.complete ? 'Merge recorded' : s.signal?.label || (frame ? 'Fast gate' : 'Awaiting signal'),
  );
  text(
    'slipText',
    s.complete
      ? 'The recorded change reached master. Deployment and live activity remain unknown.'
      : signalDetails(s),
  );
  text('time', frame ? utc(frame.at) : 'Clock held');
  text('head', 'Head ' + s.source.head.slice(0, 8));
  const choices = el('choices');
  choices.replaceChildren();
  function action(label, op) {
    const key = choices.childElementCount + 1;
    const button = element('button', label);
    button.type = 'button';
    const hint = element('kbd', key);
    hint.setAttribute('aria-hidden', 'true');
    button.prepend(hint);
    button.addEventListener('click', () => request(op));
    choices.append(button);
  }
  const play = (choice) => ({ type: 'play', choice, revision: s.revision });
  let title,
    clue,
    feedback = '';
  if (!here) {
    title = 'Desk paused';
    clue = 'Both desks are on hold. Reconnect to recover the same move.';
  } else if (!s.ready[s.seat]) {
    title = s.paired ? 'Take the ' + desk + ' desk' : 'Bring the train across';
    if (!s.paired)
      clue =
        'Read five recorded signals, then choose the safe track for each. Play both roles at your own pace.';
    else
      clue = checking
        ? 'Read the recorded job and send one signal to Dawn. Together, cross five stops.'
        : 'Read Rook’s signal and choose when to hold, power the rail or cross the bridge.';
    action(s.paired ? 'Take ' + desk : 'Play both desks', { type: 'take' });
    feedback = '100 points per clean stop. Each correction costs 20.';
  } else if (!ready || !linked) {
    title = !ready ? 'Waiting for the other desk' : 'Partner paused';
    clue = !ready
      ? 'Choose the other role in the second window.'
      : 'Your moves are held until your partner reconnects.';
  } else if (s.complete) {
    title = s.summary.points === 500 ? 'Perfect crossing' : 'Train across';
    const diff = s.previous ? s.summary.points - s.previous.points : null;
    const next = s.paired ? 'Swap desks to improve together.' : 'Replay to improve your score.';
    clue =
      s.summary.clean +
      '/5 clean stops · ' +
      s.summary.points +
      ' points. ' +
      (diff === null
        ? next
        : (diff > 0 ? '+' : '') + diff + ' points vs ' + s.previous.points + ' last shift.');
    if (!s.swaps.includes(s.seat)) action(s.paired ? 'Swap & replay' : 'Replay shift', play('again'));
    feedback = s.note;
  } else if (s.active) {
    title = checking ? s.question : 'Which track is safe?';
    clue = checking ? s.reading + '.' : s.signal.label + ' · ' + s.reading + '.';
    s.actions.forEach((label, i) => action(label, play(i)));
    feedback = s.note;
    if (s.previous?.corrections[s.index] && !s.note.startsWith('Try again')) {
      feedback = 'Practice stop · ' + s.previous.corrections[s.index] + ' corrections last run. ' + feedback;
    }
  } else {
    title = checking ? 'Signal sent' : 'Watch for the signal';
    clue = checking
      ? s.signal.label + ' · ' + s.crew[acting] + ' is choosing the track.'
      : s.crew[acting] + ' is reading the record. Your route controls will unlock when the signal arrives.';
    feedback = s.note.startsWith('Try again') ? 'Your partner is checking the evidence again.' : s.note;
  }
  text('prompt', title);
  text('clue', clue);
  text('feedback', feedback);
  el('feedback').classList.toggle('error', feedback.startsWith('Try again'));
  if (focus) el('prompt').focus({ preventScroll: true });
}

function sheet(guide) {
  const s = current;
  if (!s) return;
  const content = el('content');
  content.replaceChildren();
  text('heading', guide ? 'How to play' : 'Receipt book');
  const line = (copy) => content.append(element('p', copy));
  if (guide) {
    line(
      'Inspect · Read the visible receipt and select the strongest claim it supports. The replay hides intermediate steps at Relay.',
    );
    line(
      'Route · Hold when queued, when a start is over 60 seconds old, or when only the check has passed. Power a fresh start. Cross only on a matching merge.',
    );
    line(
      'Each stop is worth 100 points. Corrections cost 20 each, down to zero. Retry freely. There is no timer.',
    );
    line('Use 1, 2 or 3, tap a choice, or navigate with Tab and Enter. Press Escape to close.');
    line(
      s.paired
        ? 'Pause either link to hold both desks. Reconnect or reload that window to resume. Repeat last move tests a duplicate without scoring again. Closing either window ends this rehearsal.'
        : 'Play both roles in turn. Reloading this file starts a new practice session.',
    );
    line('Synthetic desks only. No account, real approvals, deployment or job control.');
  } else {
    line(s.source.repo + ' · PR #' + s.source.pr + ' · 17 Dec 2026');
    line('Fast gate · Job ' + s.source.job + ' · Run ' + s.source.run + ' · Attempt ' + s.source.attempt);
    line('Head ' + s.source.head);
    line(
      'Historical public replay · No authority. Worker claim, deployment and current activity are unknown.',
    );
    if (!s.slips.length) line('Complete a stop together to file its first receipt.');
    for (const [i, slip] of s.slips.entries()) {
      const article = element('article', '');
      const f = slip.frame;
      article.append(
        element('h3', pad(i + 1) + ' · ' + slip.station + ' · +' + slip.points),
        element(
          'p',
          utc(f.at) + ' · ' + f.status + ' · Moves ' + slip.signal.revision + ' → ' + slip.revision,
        ),
        element('p', slip.inspect + ' · ' + slip.signal.label + ' → ' + slip.routeBy + ' · ' + slip.route),
        element('p', f.reason + ' ' + (f.commit ? 'Merge ' + f.commit : '')),
        element('p', 'Corrections · Inspect ' + slip.misses[0] + ' / Route ' + slip.misses[1]),
      );
      content.append(article);
    }
  }
  el('sheet').showModal();
  el('sheet').scrollTop = 0;
}
el('book').onclick = () => sheet(false);
el('guide').onclick = () => sheet(true);
el('dismiss').onclick = () => el('sheet').close();
el('link').onclick = () => current && request({ type: current.links[current.seat] ? 'pause' : 'resume' });
el('repeat').onclick = () => request({ type: 'repeat' });
document.addEventListener('keydown', (event) => {
  if (
    !current ||
    event.repeat ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    el('sheet').open ||
    !/^[123]$/.test(event.key)
  )
    return;
  el('choices').children[Number(event.key) - 1]?.click();
});
request({ type: 'hello' });
