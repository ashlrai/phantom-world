// This view has only fixed game data. It never reads the charter or the network.
(() => {
  'use strict';
  const { stations, policies, guards, caps, limit, maxSkips, plates, campaign } = UpgradeTrials;
  const root = document.getElementById('trials');
  const route = typeof WorkshopRoute === 'undefined' ? null : WorkshopRoute;
  const open = document.getElementById('open-trials');
  const $ = id => document.getElementById(id);
  const instructions = [
    'Rush orders are stuck behind long print jobs. Try sorting by deadline, then watch for tickets that wait too long.',
    'A short job can slip through a gap before another order arrives. Try shorter jobs first and a tighter queue guard.',
    'Each plate change costs two ticks. Group similar plates and give them room to cluster before the guard steps in.',
  ];
  const rules = {
    due: 'Print the closest deadline first.',
    short: 'Pick the fewest printing ticks first.',
    batch: 'Keep the mounted plate when another job needs it.',
  };
  const gateNames = {
    correct: 'Correct artwork', isolated: 'Lane isolation',
    legible: 'Readable type', fair: 'Fair queue', budget: 'Press budget',
  };
  const signed = n => n > 0 ? '+' + n : String(n);
  const name = d => policies[d.policy] + ' · Guard ' + (d.guard ?? 'off') + ' · ' + (d.rack === 'fixed' ? 'One plate' : 'Exact plates');
  const plate = id => {
    const item = plates[id];
    return item.art + ' / ' + item.lane + ' / ' + item.type + ' pt';
  };
  const button = (id, text, cls = 'go') => '<button id="' + id + '" class="' + cls + '">' + text + '</button>';
  let game = campaign();
  let run = 0;
  let page = 'brief';

  function machine(state) {
    const active = state.installed.some(part => part.index === state.index);
    const rack = state.installed.map(({ design }, i) =>
      '<g transform="translate(' + (194 + i * 33) + ' 96)"><rect width="24" height="32" rx="4" fill="#9bffcf"/>' +
      '<path d="m6 15 5 6 8-11" fill="none"><title>' + name(design) + '</title></path></g>').join('');
    return `<svg class="plant" viewBox="0 0 410 228" aria-hidden="true" stroke="#112f3c" stroke-width="3.1" stroke-linejoin="round" stroke-linecap="round" fill="#ffbc5e">
      <g fill="none" stroke="#3a7781" stroke-width="1.6">
        <path d="M0 150h28V94h34v56h32V75h80v80h136V79h21l12 15V69h22v62h26v-28h19M0 194h410M45 21v12m-6-6h12m290-5v13m-6-6h12M22 64h7m-3-3v6"/>
        <circle cx="284" cy="60" r="52" stroke-dasharray="2 6"/>
      </g>
      <ellipse cx="201" cy="209" rx="168" ry="12" fill="#0d2533" stroke="none"/>
      <path d="M295 152V53q0-9-9-9h-48V24h55q22 0 22 22v106Z" fill="#7fcac8"/>
      <path d="M291 63h28v14h-28Z" fill="#ffd688"/>
      <path d="M106 78V55h17V27h59V14h53v35h-28v24" fill="#80d4c7"/>
      <path d="M189 28h38m-38 9h38m-38 9h38M134 41h32v14h-32" fill="none"/>
      <path d="M79 61h207v141H79Z" fill="#e18047"/>
      <path d="M81 82h94v120H81Z" fill="#fff0c4"/>
      <path d="M80 97h97v90H80Z" fill="#0d3542"/>
      <path d="M112 76h29v44h-29Z" fill="#76aea9"/>
      <g class="head"><path d="M91 110h72v17H91z"/><path d="M98 127h58v9H98Z" fill="#91d5c2"/></g>
      <rect x="68" y="49" width="224" height="36" rx="8"/>
      <path d="m75 70 9-15m6 15 9-15m6 15 9-15m6 15 9-15M82 77h193M238 64h36" stroke-width="5"/>
      <circle cx="143" cy="65" r="7" fill="${active ? '#7fffc3' : '#fff2be'}"/>
      <rect x="184" y="87" width="108" height="53" rx="7" fill="#244c57"/>
      <path d="M206 102v20m33-20v20m33-20v20" stroke="#0c2d39" stroke-width="10"/>${rack}
      <path d="M221 203v-51h62v51" fill="#4a9291"/>
      <path d="M234 161h36m-36 10h36m-36 10h36"/>
      <g transform="translate(331 148)"><circle r="31" fill="#529692"/><g class="wheel">
        <circle r="24" fill="#24616b"/><path d="M-22 0h44M0-22v44m-16-38 32 32m-32 0 32-32" stroke="#ffbc5e" stroke-width="5"/>
        <circle r="9" fill="#ffedcd"/></g></g>
      <path d="M51 187v19h11v-19m118 0v19h11v-19" fill="#82ada7"/>
      <rect x="23" y="164" width="199" height="26" rx="13" fill="#386d76"/>
      <path d="M39 177h171" stroke="#a7e5d4" stroke-width="12" stroke-dasharray=".1 21"/>
      <g class="cart"><rect x="34" y="133" width="40" height="30" rx="4" fill="${active ? '#8bffd2' : '#fff0c4'}"/><path d="M48 134v12h11v-12M42 156h10" fill="#ffae4e"/></g>
      <path d="M267 32V7l-6 7m6-7 6 7" stroke="#88ffd1" fill="none"/>
    </svg>`;
  }

  function frame(state, heading, body) {
    const stage = stations[state.index];
    const route = stations.map((station, i) => {
      const completed = state.installed.some(part => part.index === i);
      const icon = completed ? '✓' : i + 1;
      return '<div class="stop' + (completed ? ' fitted' : '') + '"' + (i === state.index ? ' aria-current="step"' : '') +
        '><b>' + icon + '</b>' + station.name + '</div>';
    }).join('');
    const slots = state.installed.length;
    root.innerHTML = `<div class="works">
      <div class="mast"><div><div class="mono">Phantom World · Synthetic</div><h1>The Upgrade Trials</h1></div>
        ${button('to-workshop', 'Workshop', 'dim')}</div>
      <div class="rail">${route}</div>
      <div class="bench">
        <div class="island">${machine(state)}
          <div class="under"><div class="mono">Simulation only · No dispatch</div>
          <strong>${page === 'brief' ? 'Founder’s desk' : stage.name}</strong><p>${slots} of 3 upgrades fitted</p></div>
          <details class="manual"><summary>How the press works</summary>
          <p>Each trial has 12 jobs, one press and ${limit} ticks. Jobs arrive every two ticks. The old press takes the oldest ready job. Changing a plate costs two ticks, including the first setup. Ties go to the oldest job.</p>
          <p>Each tick a job finishes past its deadline counts once. Reduce total late ticks on both seeds. Each test starts fresh on exactly the same orders as the incumbent.</p>
          <p>Each job needs its own artwork, lane seal and minimum type size. A waiting job may be passed at most ${maxSkips} times in total. Every job must finish within the budget.</p></details>
        </div>
        <div class="board"><div class="mono">${page === 'brief' ? 'Kit · Your crew lead' : 'Synthetic · ' + stage.name + ' · ' + state.cap + ' moves max'}</div>
          <h2 id="mission-focus" tabindex="-1">${heading}</h2>${body}</div>
      </div></div>`;
    $('to-workshop').onclick = () => {
      root.hidden = true;
      document.body.classList.remove('on-trial');
      open.focus();
    };
    if (page === 'report') {
      progress();
      $('mission-focus').setAttribute('aria-describedby', 'verdict-text');
    }
    $('mission-focus').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if ((page !== 'brief' && innerWidth < 650) || (page === 'report' && innerWidth <= 850)) root.querySelector('.board').scrollIntoView();
  }

  function brief() {
    page = 'brief';
    const tasks = stations.map((s,i) => '<option value="' + i + '">' + s.name + '</option>').join('');
    const limits = caps.map(n => '<option value="' + n + '"' + (n === 8 ? ' selected' : '') + '>' + n + ' moves</option>').join('');
    frame(game.snapshot(), 'Founder, the line is late.', `
      <p>“Our printers want to rush short jobs. Our packers want a fair queue. Give me the first station and a limit. I’ll bring you both sides of the test.”</p>
      <div class="briefing">
        <strong>Prove three upgrades</strong>
        <p>Find a delay, choose a rule and beat the old press on two queues per station. You decide what to fit.</p>
        <div class="legend"><span>1 press</span><span>12 jobs</span><span>64 ticks</span></div>
      </div>
      <div class="knobs"><label>First task<select id="task">${tasks}</select></label>
        <label>Cap per test<select id="cap">${limits}</select></label></div>
      <p class="fine">One move puts a job ahead of older work. Both sides get the same cap. When it runs out, arrival order takes over. Your limit stays fixed for this campaign.</p>
      ${button('delegate', 'Brief Kit & inspect the line →')}
      <p class="fine">10–15 min target · Fictional crew and resources. No jobs leave this tab. Reload resets the shift.</p>`);
    route?.assign();
    $('delegate').onclick = () => {
      game = campaign(Number($('task').value), Number($('cap').value));
      survey();
    };
  }

  function survey() {
    page = 'survey';
    const base = game.baseline();
    const tickets = base.rows.map(row => `<button data-find="${row.id}" class="stub">
      <b>${row.id}</b><span>Due ${row.due}</span><span>End ${row.end}</span>
      <strong>${row.late ? row.late + ' late' : 'On time'}</strong></button>`).join('');
    frame(game.snapshot(), 'Find the jam', `
      <p>Kit · The press prints in arrival order. Which ticket finished the most ticks late? Pick it to start building a better queue.</p>
      <div class="legend"><span>Seed ${base.seed}</span><span>${base.misses} late jobs</span><span>${base.late} late ticks</span></div>
      <div class="stubs">${tickets}</div>
      <p role="status" id="hint-job">Late ticks = finish time minus due time, with zero for early jobs.</p>
      <div id="found-job"></div>`);
    for (const ticket of root.querySelectorAll('[data-find]')) {
      ticket.onclick = () => {
        const row = base.rows.find(job => job.id === ticket.dataset.find);
        const found = game.locate(row.id);
        for (const node of root.querySelectorAll('[data-find]')) node.setAttribute('aria-pressed', String(node === ticket));
        $('hint-job').textContent = row.id + ' waited ' + row.wait + ' ticks and finished ' + row.late + ' ticks late. ' +
          (found ? 'That’s the biggest miss.' : 'Another ticket missed by more. Try again.');
        $('found-job').innerHTML = found ? button('craft', 'Build a challenger →') : '';
        if (found) {
          $('craft').onclick = () => craft();
          $('craft').focus();
        } else $('hint-job').scrollIntoView({ block: 'nearest' });
      };
    }
  }

  function history(state) {
    if (!state.history.length) return '';
    return '<details class="ledger"><summary>Bench notes · ' + state.history.length + ' saved</summary>' +
      state.history.map(entry => '<p><b>' + name(entry.design) + '</b><br>' +
        entry.results.map(r => 'Seed ' + r.seed + ' · ' + lateChange(r.saved) + ' · ' +
          (r.valid ? 'gates clear' : 'rejected')).join('<br>') + '</p>').join('') + '</details>';
  }

  function craft() {
    route?.select(null);
    page = 'craft';
    const state = game.snapshot();
    const d = state.design || { policy: 'due', guard: null, rack: 'exact' };
    const choices = Object.keys(policies).map(key => `<label class="rule">
      <input type="radio" name="policy" value="${key}" ${key === d.policy ? 'checked' : ''}>
      <span><b>${policies[key]}</b><small>${rules[key]}</small></span></label>`).join('');
    const options = guards.map(g => '<option value="' + (g ?? 'off') + '"' + (g === d.guard ? ' selected' : '') + '>' +
      (g === null ? 'Off' : g + (g === 1 ? ' bypass' : ' bypasses')) + '</option>').join('');
    frame(state, 'Build a challenger', `<p>Save late ticks on both queues with the same 64 ticks and one press. Pass every gate to earn a simulated upgrade.</p>
      <fieldset><legend>Dispatch rule</legend>${choices}</fieldset>
      <div class="knobs"><label>Queue guard<select id="guard">${options}</select></label>
      <label>Plate rack<select id="rack"><option value="exact">Exact plates</option><option value="fixed">One plate</option></select></label></div>
      <p class="fine">The guard puts the oldest ticket first after this many bypasses. More than three fails fairness. One plate skips changes but keeps the first job’s artwork, lane and type.</p>
      ${button('run-test', 'Ask Kit to test seed ' + stations[state.index].seeds[0] + ' →')}
      <details><summary>Ask Kit for a hint</summary><p>${instructions[state.index]}</p></details>${history(state)}`);
    $('rack').value = d.rack;
    $('run-test').onclick = () => {
      const guard = $('guard').value;
      if (game.test({ policy: root.querySelector('input[name=policy]:checked').value,
        guard: guard === 'off' ? null : Number(guard), rack: $('rack').value })) {
        route?.select(game.snapshot());
        run = 0;
        report();
      }
    };
  }

  function lateChange(saved) {
    if (!saved) return 'No change in late ticks';
    const count = Math.abs(saved);
    const direction = saved > 0 ? 'fewer' : 'more';
    return `${count} ${direction} late tick${count === 1 ? '' : 's'}`;
  }

  function blockedReason(test) {
    const { gates, rows } = test;
    const id = gates.correct[0] || gates.isolated[0] || gates.legible[0];
    if (id) {
      const errors = [];
      if (gates.correct.includes(id)) errors.push('wrong artwork');
      if (gates.isolated.includes(id)) errors.push('wrong lane');
      if (gates.legible.includes(id)) errors.push('type too small');
      return { id, why: `${id} failed the print check (${errors.join(', ')}). Switch to exact plates.` };
    }
    if (gates.fair.length) {
      const job = rows.find(row => row.id === gates.fair[0]);
      return { id: job.id, why: `${job.id} was passed ${job.skips} times. The limit is ${maxSkips}. Turn on the queue guard.` };
    }
    return { id: gates.budget[0], why: `The press ran past ${limit} ticks. Try grouping plates to cut setup time.` };
  }

  // Use the largest relevant change in lateness. Arrival order breaks ties.
  function example(race) {
    if (!race.valid) return blockedReason(race.test);
    const changes = race.base.rows.map(before => {
      const after = race.test.rows.find(row => row.id === before.id);
      return { id: before.id, saved: before.late - after.late };
    });
    const sign = race.won ? 1 : -1;
    const job = changes.reduce((a, b) => sign * a.saved >= sign * b.saved ? a : b);
    if (!job.saved) return { why: 'Every ticket matched the old delay. Try a different rule to break the tie.' };
    const impact = `${job.id} had ${lateChange(job.saved)}.`;
    if (!race.won) {
      const reason = race.saved ? 'Total delay went up.' : 'The line broke even.';
      return { id: job.id, why: `${impact} ${reason} Try a different rule or guard.` };
    }
    const trade = race.test.misses > race.base.misses ? ' More jobs missed their deadlines.' : '';
    return { id: job.id, why: impact + trade };
  }

  function verdict(race, job) {
    let tone = race.valid ? 'loss' : 'blocked';
    if (race.won) tone = 'win';
    return `<div class="verdict" data-tone="${tone}">
      <div id="verdict-text">
        <div class="net">${lateChange(race.saved)}</div>
        <p class="lead"><b>Kit</b> · ${job.why}${race.won ? ' <span id="stamp-hint"></span>' : ''}</p>
      </div>
      <div class="verdict-actions">
        ${job.id ? button('inspect-case', 'Inspect ' + job.id, 'inspect') : ''}
        ${race.won ? '' : button('edit-case', 'Revise', 'edit')}
      </div>
    </div>`;
  }

  function metrics(race) {
    const { base, test } = race;
    const labels = [
      ['Late ticks', 'late'], ['Late jobs', 'misses'], ['Most bypasses', 'worst'],
      ['Moves used', 'moves'], ['Press ticks', 'ticks'],
    ];
    return `<table><caption>Seed ${race.seed} · Same 12 jobs · 1 press · 64 ticks each</caption>
      <thead><tr><th scope="col">Measure</th><th scope="col">Incumbent</th><th scope="col">Challenger</th></tr></thead>
      <tbody>${labels.map(([label,key]) => '<tr><th scope="row">' + label + '</th><td>' +
        base[key] + '</td><td>' + test[key] + '</td></tr>').join('')}</tbody></table>`;
  }

  function gates(race) {
    return '<div class="seals">' + Object.entries(race.test.gates).map(([key, failed]) =>
      '<span class="' + (failed.length ? 'miss' : '') + '">' + gateNames[key] + (failed.length ?
        ' · Fail ' + failed.join(', ') : ' ✓') + '</span>').join('') + '</div>';
  }

  function ticketButtons(race) {
    return race.base.rows.map(row => {
      const after = race.test.rows.find(j => j.id === row.id);
      const delta = row.late - after.late;
      const flag = Object.values(race.test.gates).some(ids => ids.includes(row.id));
      return `<button class="tab-job ${flag ? 'miss' : ''}" data-show="${row.id}">
        ${row.id}${flag ? ' !' : ''}<b>${signed(delta)}</b></button>`;
    }).join('');
  }

  function detail(race, id) {
    const before = race.base.rows.find(row => row.id === id);
    const after = race.test.rows.find(row => row.id === id);
    const failures = Object.keys(gateNames).filter(key => race.test.gates[key].includes(id));
    const timing = row => `<span>${row.start}–${row.end} · ${row.late} late · ${row.skips} bypasses</span>`;
    return `<div class="trace" tabindex="-1">
      <strong>${id} · In ${before.arrive} · Due ${before.due}</strong>
      <p>Incumbent · ${timing(before)}<br>Challenger · ${timing(after)}</p>
      <p>${after.why} · Waited ${after.wait} ticks, then ${after.setup} setup + ${after.work} print.</p>
      <p>Required · ${plate(before.plate)}<br>Printed · ${plate(after.mounted)}</p>
      <b>${failures.length ? 'Failed · ' + failures.map(k => gateNames[k]).join(', ') :
        lateChange(before.late - after.late)}</b></div>`;
  }

  function progress() {
    const { results, stamps } = game.snapshot();
    const race = results[run];
    const links = $('report-actions');
    let next = '';
    if (results.length === 2 && stamps[1]) next = button('install', 'Fit upgrade in simulation →');
    else if (results.length === 1 && stamps[0]) next = button('second-run', 'Verify on seed ' + stations[game.snapshot().index].seeds[1] + ' →');
    else if (run === 0 && results.length === 2) next = button('see-second', 'See second test →');
    const stamp = stamps[run] ? '✓ Evidence stamped for ' + race.seed : 'Choose a ticket with a positive saving.';
    if (race.won) $('stamp-hint').textContent = stamps[run] ? stamp + '.' : 'Inspect a saving to stamp this run.';
    links.innerHTML = (race.won ? '<p class="stamped">' + stamp + '</p>' : '') +
      next + button('revise', 'Revise design', next ? 'again' : 'go');
    $('revise').onclick = craft;
    if ($('install')) $('install').onclick = () => {
      if (!game.install()) return;
      award();
      route?.show(game.snapshot());
    };
    if ($('second-run')) $('second-run').onclick = () => { if (game.verify()) switchRun(1); };
    if ($('see-second')) $('see-second').onclick = () => switchRun(1);
  }

  function inspectTicket(id) {
    if (!game.inspectJob(run, id)) return;
    for (const node of root.querySelectorAll('[data-show]')) node.setAttribute('aria-pressed', String(node.dataset.show === id));
    $('docket').innerHTML = detail(game.snapshot().results[run], id);
    progress();
    const trace = root.querySelector('.trace');
    trace.focus({ preventScroll: true });
    trace.scrollIntoView({ block: 'nearest' });
    $('report-actions').scrollIntoView({ block: 'nearest' });
  }

  function switchRun(index) {
    run = index;
    report();
  }

  function replay(race) {
    function line(side, tick, title) {
      const current = side.rows.find(row => row.start <= tick && tick < row.end);
      const waiting = side.rows.filter(row => row.arrive <= tick && tick < row.start).sort((a,b) => a.arrive - b.arrive);
      const done = side.rows.filter(row => row.end <= tick);
      let status = 'Idle';
      if (current) status = current.id + (tick < current.start + current.setup ? ' · Setup' : ' · Printing');
      else if (done.length === race.jobs.length) status = 'All jobs complete';
      return `<div class="track"><b>${title}</b> · ${status}
        <progress max="12" value="${done.length}" aria-label="${title} completed jobs"></progress>
        <small>${done.length} done · ${waiting.length} waiting</small>
        <small>${waiting.map(row => row.id).join(' ') || 'Queue empty'}</small></div>`;
    }
    function showTick() {
      const t = Number($('tick').value);
      $('at-tick').textContent = 'Tick ' + t;
      $('heads').innerHTML = line(race.base, t, 'Incumbent') + line(race.test, t, 'Challenger');
    }
    const pressed = race.test.rows.find(row => row.skips > 0);
    $('tick').value = String(pressed ? pressed.start - 1 : Math.floor(race.base.ticks / 2));
    $('tick').oninput = showTick;
    showTick();
  }

  function report() {
    page = 'report';
    const state = game.snapshot();
    const race = state.results[run];
    let status = 'No upgrade';
    if (!race.valid) status = 'Rejected';
    else if (race.won) status = 'Gates clear';
    const flip = state.results.length === 2 ? button('flip', 'View seed ' + state.results[1 - run].seed, 'again') : '';
    const job = example(race);
    frame(state, status, `${verdict(race, job)}
      <p class="fine">${name(state.design)}</p>
      ${metrics(race)}${gates(race)}
      <details class="timebox"><summary>Replay both queues</summary>
        <label for="tick" id="at-tick"></label><input type="range" id="tick" min="0" max="${limit}">
        <div id="heads" aria-live="polite"></div></details>
      <h3>Inspect job savings</h3>
      <p class="fine">Positive numbers save time. A ! marks a failed check.</p>
      <div class="chips">${ticketButtons(race)}</div>
      <div id="docket"></div>
      <div id="report-actions" role="status"></div>${flip}${history(state)}`);
    if (job.id) $('inspect-case').onclick = () => inspectTicket(job.id);
    if (!race.won) $('edit-case').onclick = craft;
    replay(race);
    if ($('flip')) $('flip').onclick = () => switchRun(1 - run);
    for (const node of root.querySelectorAll('[data-show]')) node.onclick = () => inspectTicket(node.dataset.show);
  }

  function requestReview() {
    page = 'request';
    const options = WorkshopReview.tasks.map((task,i) =>
      '<option value="' + i + '">' + task.goal + '</option>').join('');
    frame(game.snapshot(), 'Ask for a review', `
      <p>Kit · You can draft a separate request for a human to review one public Workshop file. No scores, permissions or queue entries transfer.</p>
      <div class="knobs review-knobs"><label>Worker brief<select id="brief-task">${options}</select></label>
      <label>Maximum review time<select id="review-time"><option value="5">5 minutes</option><option value="10">10 minutes</option></select></label></div>
      <p>One file · One human review · No writes, paid use or provider calls.</p>
      ${button('make-preview', 'Preview request')}${button('cancel-preview', 'Cancel', 'again')}
      <p class="fine" id="review-warning" role="status">Unsent · Execution unconfirmed</p>`);
    $('cancel-preview').onclick = () => award('Cancelled');
    $('make-preview').onclick = () => {
      const task = $('brief-task').value;
      const time = $('review-time').value;
      if (!['0', '1', '2'].includes(task) || !['5', '10'].includes(time)) {
        $('review-warning').textContent = 'Outside this workshop. Cancel and choose a listed brief.';
        return;
      }
      const typed = WorkshopReview.brief(Number(task), Number(time));
      showProposal(WorkshopReview.preview(typed));
    };
  }

  function showProposal(draft) {
    page = 'request';
    frame(game.snapshot(), 'Review request preview', `
      <p class="lead"><b>Synthetic · Unsent · Execution unconfirmed</b><br>No receipt. No queue entry.</p>
      <h3>${draft.goal}</h3>
      <p>${draft.leader} → ${draft.worker} · Review owner · ${draft.reviewOwner}</p>
      <div class="briefing"><b>${draft.repository}</b>
        <p class="fine">${draft.revision}</p>
        <p>Read only · ${draft.scope[0]}</p>
        <p>1 human review · ${draft.limits.maxMinutes} min max · No spend, writes or provider calls.</p>
      </div>
      <p><b>Acceptance</b> · ${draft.acceptance}</p>
      <details><summary>Operator review route</summary>
        <p>Only an authorized operator can raise this decision in Phantom Approvals after checking the full brief. The owner can choose review or decline. An answer records a decision only.</p>
        <p>${draft.ownerQuestion.question}</p>
        <p>Keep execution unconfirmed until a separately verified receipt exists. This preview cannot submit or verify one.</p>
      </details>
      <details><summary>Structured proposal</summary><pre id="proposal-data"></pre></details>
      ${button('reject-review', 'Reject this draft', 'again')}${button('cancel-preview', 'Cancel preview', 'again')}`);
    $('proposal-data').textContent = JSON.stringify(draft, null, 2);
    $('reject-review').onclick = () => award('Rejected locally');
    $('cancel-preview').onclick = () => award('Cancelled');
  }

  function award(message = '') {
    page = 'award';
    const state = game.snapshot();
    const done = state.installed.length === stations.length;
    const ledger = state.installed.map(item => {
      const net = item.results.reduce((total, race) => total + race.saved, 0);
      return `<div class="briefing"><strong>✓ ${stations[item.index].name} · ${net} late ticks saved</strong>
        <p>${name(item.design)}</p>
        ${item.results.map(r => '<p class="fine">Seed ' + r.seed + ' · ' + r.base.late + ' → ' + r.test.late +
          ' late ticks · ' + r.test.moves + '/' + state.cap + ' moves · All gates passed</p>').join('')}</div>`;
    }).join('');
    frame(state, done ? 'All three presses upgraded' : 'Upgrade fitted', `<p>Kit · We fitted the new rule in this simulation. Both tests beat arrival order. Your real factory is unchanged.</p>
      ${message ? '<p role="status">' + message + ' · Nothing sent · Execution unconfirmed</p>' : ''}
      ${ledger}${button('advance', done ? 'Plan a new shift →' : 'Inspect next station →')}
      ${button('preview-review', 'Preview a Phantom review request', 'again')}`);
    $('preview-review').onclick = requestReview;
    $('advance').onclick = () => {
      if (done) {
        game = campaign();
        brief();
      } else if (game.next()) survey();
    };
  }

  function launch() {
    root.hidden = false;
    document.body.classList.add('on-trial');
    if (!root.childElementCount) brief();
    else $('mission-focus').focus();
  }
  open.onclick = launch;
  if (route) route.watch(launch);
  else if (document.body.dataset.start === 'trials') launch();
})();
