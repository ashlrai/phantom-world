function createWorkshopRoute(film, district, brief, fromWorkshop) {
  'use strict';
  const root = document.getElementById('trials');
  const shell = document.createElement('section');
  shell.id = 'journey';
  document.body.append(shell);
  const stage = document.createElement('div');
  const shadow = stage.attachShadow({ mode: 'open' });
  shadow.innerHTML = district;
  const render = SwitchyardDistrict.mount(shadow.getElementById('district'));
  const $ = id => document.getElementById(id);
  const { workerId: worker, transcript, scope: { repositories: [sample] } } = brief;

  function watch(enter) {
    document.body.classList.add('on-trial');
    shell.innerHTML = `<div class="lookout"><div><strong>Overlook · North Relay</strong>
      <p>Offline broadcast · Starts in rehearsal</p></div>
      <button id="meet">Meet Kit →</button></div>`;
    const scene = document.createElement('iframe');
    scene.title = 'North Relay · Offline broadcast';
    scene.setAttribute('sandbox', 'allow-scripts');
    scene.srcdoc = film;
    shell.append(scene);
    $('meet').onclick = () => {
      shell.replaceChildren();
      shell.hidden = true;
      enter();
    };
  }

  function assign() {
    const card = document.createElement('div');
    card.className = 'briefing';
    card.id = 'crew-note';
    const heading = document.createElement('strong');
    heading.textContent = 'Sample brief · ' + worker + ' · ' + sample;
    const quote = document.createElement('p');
    quote.textContent = transcript;
    const context = document.createElement('p');
    context.textContent = 'Kit · This worker joins our queue test. We’ll take proven upgrades to Signal Foundry. The note stays unsent. Checking for missing text is outside this trial.';
    card.append(heading, quote, context);
    $('task').closest('.knobs').before(card);
  }

  let activeId = null;
  function select(state) {
    render(null);
    activeId = state ? TrialHandoff.selection(state, worker) : null;
  }

  function show(state) {
    render(null);
    const packet = TrialHandoff.project(state, worker);
    const view = fromWorkshop(activeId, TrialHandoff.foundryReceipt(packet));
    render(view);
    if (view?.state !== 'proven') return;
    const { trialId, score, scenario } = packet;
    root.hidden = true;
    shell.hidden = false;
    shell.innerHTML = `<div class="lookout"><div>
      <strong tabindex="-1" id="receipt-title">${worker} · ${score.saved} late ticks saved</strong>
      <p>Workshop · Synthetic proof · No real dispatch</p></div>
      <button id="back-to-kit">Back to Kit</button></div>
      <div class="manifest">
        <h2>${UpgradeTrials.stations[scenario.station].name} · All gates passed</h2>
        <p>Arrival order → ${UpgradeTrials.policies[packet.candidate.policy]} · Guard ${packet.candidate.guard ?? 'off'} · ${scenario.moves} moves max</p>
        <details id="${trialId}"><summary>Inspect both test receipts</summary>
          <p>Late ticks · Incumbent ${score.baseline} → Challenger ${score.challenger}</p>
          <p>Each test used the same 12 jobs, one press and 64 ticks per side. Artwork, isolation, type size, fairness and budget passed.</p>
          <div id="tapes"></div>
          <details><summary>Handoff v1</summary><pre></pre></details>
        </details>
      </div>`;
    shell.querySelector('.manifest').before(stage);
    for (const race of state.results) {
      const p = document.createElement('p');
      p.textContent = 'Seed ' + race.seed + ' · ' + race.base.late + ' → ' + race.test.late +
        ' late ticks · ' + race.test.moves + ' moves · Most bypasses ' + race.test.worst;
      $('tapes').append(p);
    }
    shell.querySelector('pre').textContent = JSON.stringify(packet, null, 2);
    $('receipt-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    $('back-to-kit').onclick = () => {
      select(null);
      shell.replaceChildren();
      shell.hidden = true;
      root.hidden = false;
      $('mission-focus').focus();
    };
  }
  return { watch, assign, select, show };
}
