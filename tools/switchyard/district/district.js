// MIT · presentation only. Synchronous, same-realm local snapshots.
// The host owns freshness and invalidates the view on edits or expiry.
(function (scope) {
  const views = ['Yard', 'Drive', 'Intake'];
  const names = ['Waiting', 'Running', 'Rejected', 'Proven'];
  const descriptions = [
    'Drive parked. The train waits beside the gold line.',
    'Blue test lights. The lift is partway up.',
    'Drive offline. The train stays at Intake.',
    'Lift raised. The feeder reaches the rail and the engine advances.',
  ];
  const gates = [
    ['pinned', 'Matched inputs'], ['budget', 'Budget'], ['improved', 'Improvement'],
    ['correct', 'Correctness'], ['isolated', 'Isolation'], ['accessible', 'Accessibility'],
  ];
  // A caller maps its own edition and expiry rules to a parked state. Never
  // infer a current trial from historical, invalid or stale spectator records.
  const fields = new Set(['state', 'id', 'proof', 'index', 'builds']);
  const proofFields = new Set(['id', 'complete', ...gates.map(([key]) => key)]);
  const known = (value, keys) => value !== null && typeof value === 'object' &&
    !Array.isArray(value) && Object.keys(value).every(key => keys.has(key));
  function parked(label) {
    return { stage:0, badge:label, source:'Current state unknown', detail:'Offline · No current gameplay receipt.' };
  }
  function project(snapshot) {
    const state = snapshot?.state;
    if (state === 'historical' || snapshot?.source === 'historical') return parked('Historical replay');
    if (state === 'stale' || snapshot?.stale === true || snapshot?.current === false) return parked('Stale');
    if (snapshot != null && (!known(snapshot, fields) ||
        (snapshot.proof != null && !known(snapshot.proof, proofFields)))) return parked('Unknown');
    const source = 'Synthetic simulation';
    if (snapshot == null || state === 'waiting') {
      return { stage:0, badge:names[0], source, detail:'Offline · No gameplay receipt yet.' };
    }
    if (state === 'running') {
      return { stage:1, badge:names[1], source, detail:'Comparison in progress. No result yet.' };
    }
    if (state === 'rejected' && !snapshot.proof) {
      return { stage:2, badge:'Rejected', source, detail:'Offline · Trial rejected. Upgrade withheld.' };
    }
    if (state !== 'rejected' && state !== 'proven') return parked('Unknown');
    const { proof, id } = snapshot;
    const complete = typeof id === 'string' && id.trim().length > 0 &&
      proof?.id === id && proof.complete === true &&
      gates.every(([key]) => typeof proof[key] === 'boolean');
    if (!complete) {
      return { stage:2, badge:'Unverified', source, detail:'Offline · No matching complete receipt. Upgrade withheld.' };
    }
    const failed = gates.filter(([key]) => !proof[key]).map(([, label]) => label);
    const proven = state === 'proven' && failed.length === 0;
    const stage = proven ? 3 : 2;
    let detail = 'Gameplay receipt · Rejected by the trial.';
    if (proven) detail = 'Gameplay receipt · All six checks passed. Simulated lift unlocked.';
    else if (failed.length) detail = 'Gameplay receipt · Failed checks — ' + failed.join(', ') + '.';
    const { index, builds } = snapshot;
    if (Number.isSafeInteger(index) && Number.isSafeInteger(builds) &&
        index > 0 && builds > 0 && builds <= index && proof.improved === (builds < index)) {
      detail += ' Builds ' + index + ' → ' + builds + '.';
    }
    return { stage, badge:names[stage], source, detail: proven ? detail : 'Offline · ' + detail };
  }

  function mount(root) {
    const lens = root.querySelector('[data-lens]');
    const title = root.querySelector('[data-state]');
    const caption = root.querySelector('[data-caption]');
    const source = root.querySelector('[data-source]');
    const receipt = root.querySelector('[data-receipt]');
    const controls = [...root.querySelectorAll('button[data-view]')];
    const pictures = [...lens.querySelectorAll('img')];
    let stage = -1;
    let camera = 0;

    function paint() {
      for (let i = 0; i < pictures.length; i++) pictures[i].hidden = i !== camera * 4 + stage;
      for (const [i, button] of controls.entries()) button.setAttribute('aria-pressed', String(i === camera));
      root.dataset.phase = names[stage];
      caption.textContent = views[camera] + ' · ' + descriptions[stage];
    }
    for (const [i, button] of controls.entries()) {
      button.addEventListener('click', () => {
        camera = i;
        paint();
      });
      button.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const next = controls[(i + (event.key === 'ArrowLeft' ? 2 : 1)) % 3];
        next.focus();
        next.click();
      });
    }
    function render(snapshot) {
      const next = project(snapshot);
      // Receipt changes can keep the same picture, e.g. stale to unknown.
      if (title.textContent !== next.badge) title.textContent = next.badge;
      if (source.textContent !== next.source) source.textContent = next.source;
      if (receipt.textContent !== next.detail) receipt.textContent = next.detail;
      if (stage !== next.stage) {
        stage = next.stage;
        paint();
      }
    }
    render(null);
    return render;
  }
  scope.SwitchyardDistrict = Object.freeze({ mount, phase: snapshot => project(snapshot).stage });
})(globalThis);
