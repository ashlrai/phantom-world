(() => {
  'use strict';

  const { goals, repositories, limit, maxBytes, describe, parse, serialize } = FactoryCharter;
  const $ = (selector) => document.querySelector(selector);
  const all = (selector) => [...document.querySelectorAll(selector)];
  const goalLabels = [
    ['Fix a bug', 'Track down a defect and outline a fix.', 'bug'],
    ['Add a feature', 'Plan a new capability for your project.', 'cube'],
    ['Write docs', 'Make the project easier to understand.', 'book'],
  ];
  const samples = ['Status dashboard', 'Package tracker', 'Component library'];
  const steps = all('.step');
  const dialog = $('#import-dialog');
  const units = $('#units');
  const scale = $('#scale');
  let stage = 0;

  function choice(container, type, value, title, caption, icon) {
    const label = document.createElement('label');
    label.className = 'choice';
    const tile = document.createElement('span');
    tile.className = 'icon';
    tile.setAttribute('aria-hidden', 'true');
    const art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(art.namespaceURI, 'use');
    use.setAttribute('href', '#' + icon);
    art.append(use);
    tile.append(art);
    const description = document.createElement('span');
    const name = document.createElement('strong');
    const detail = document.createElement('small');
    name.textContent = title;
    detail.textContent = caption;
    description.append(name, detail);
    const control = document.createElement('input');
    Object.assign(control, { type, value, name: container.id });
    label.append(tile, description, control);
    container.append(label);
    return control;
  }

  const radios = goals.map((goal, i) => choice($('#goals'), 'radio', goal, ...goalLabels[i]));
  const checks = repositories.map((repo, i) => choice($('#repos'), 'checkbox', repo, repo, samples[i], 'repo'));
  radios[0].checked = true;

  function selection() {
    return checks.filter((item) => item.checked).map((item) => item.value);
  }

  function amount() {
    return /^[1-9]\d{0,2}$/.test(units.value) && Number(units.value) <= limit ? Number(units.value) : 0;
  }

  function summary(id, value, fallback) {
    $(id).textContent = value || fallback;
    $(id).classList.toggle('empty', !value);
  }

  function preview() {
    const index = radios.findIndex((radio) => radio.checked);
    const repos = selection();
    const current = amount();
    const budget = stage >= 2 && current;
    $('#error').textContent = '';
    $('#status').textContent = '';
    $('#chosen').textContent = goalLabels[index][0];
    summary('#scope', repos.join(', '), 'None enrolled');
    summary('#budget', budget && current + (current === 1 ? ' unit' : ' units') +
      (stage === 3 ? ' reserved' : ' proposed'), 'Not reserved');
    $('#tag').textContent = stage === 3 ? 'Review' : 'Draft';
    $('aside').classList.toggle('reserved', stage === 3);
    $('#emblem').setAttribute('href', '#' + goalLabels[index][2]);
    all('#cargo use').forEach((box, i) => box.classList.toggle('missing', i >= repos.length));
    all('#cells rect').forEach((cell, i) => cell.classList.toggle('lit', i * 20 < budget));
    if (current) scale.value = String(current);
    units.setAttribute('aria-invalid', String(!current));
  }

  function charterText() {
    return serialize(describe($('input[name=goals]:checked').value, selection(), amount()));
  }

  function show(target) {
    stage = target;
    steps.forEach((step, i) => { step.hidden = i !== stage; });
    all('ol li').forEach((item, i) => {
      item.classList.toggle('done', i < stage);
      if (i === stage) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.querySelector('b').textContent = i < stage ? '✓' : String(i + 1);
    });
    $('#back').hidden = !stage;
    $('#next span').textContent = ['Continue', 'Enroll selected', 'Reserve & review', 'Export charter'][stage];
    $('#next use').setAttribute('href', stage === 3 ? '#import' : '#arrow');
    $('details').open = false;
    $('#json').textContent = stage === 3 ? charterText() : '';
    preview();
    steps[stage].querySelector('h2').focus();
  }

  $('#setup').addEventListener('input', (event) => {
    if (event.target === scale) units.value = scale.value;
    preview();
  });
  for (const [id, delta] of [['#more', 1], ['#less', -1]]) {
    $(id).onclick = () => {
      units.value = String(Math.min(limit, Math.max(1, Number(scale.value) + delta)));
      preview();
    };
  }
  $('#back').onclick = () => show(stage - 1);
  $('#setup').onsubmit = (event) => {
    event.preventDefault();
    if (stage === 1 && !selection().length) {
      $('#error').textContent = 'Select at least one sample repository to continue.';
      checks[0].focus();
    } else if (stage === 2 && !amount()) {
      $('#error').textContent = 'Enter a whole number from 1 to 100.';
      units.focus();
    } else if (stage < 3) {
      show(stage + 1);
    } else {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([charterText()], { type: 'application/json' }));
      link.download = 'factory-charter.v1.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      $('#status').textContent = 'JSON export requested. Nothing was run.';
    }
  };

  const source = $('#source');
  const paste = $('#paste');
  const issue = $('#issue');
  let readId = 0;
  let pending = null;
  function clearPreview() {
    readId++;
    pending = null;
    $('#incoming').hidden = true;
    $('#apply').textContent = 'Preview charter';
  }
  $('#load').onclick = () => {
    paste.value = source.value = issue.textContent = '';
    clearPreview();
    dialog.showModal();
  };
  $('#close').onclick = () => dialog.close();
  dialog.onclose = clearPreview;
  source.onchange = () => {
    paste.value = issue.textContent = '';
    clearPreview();
  };
  paste.oninput = () => {
    source.value = issue.textContent = '';
    clearPreview();
  };
  $('#apply').onclick = async () => {
    if (pending) {
      // Require an explicit second click after showing the incoming scope.
      radios.forEach((radio) => { radio.checked = radio.value === pending.goal; });
      checks.forEach((check) => { check.checked = pending.scope.repositories.includes(check.value); });
      units.value = String(pending.compute.units);
      dialog.close();
      show(3);
      $('#status').textContent = 'Charter loaded for review. No access was granted.';
      return;
    }
    const id = ++readId;
    const file = source.files[0];
    try {
      if (file && file.size > maxBytes) throw new Error('Choose a JSON file up to 4 KiB.');
      let text = paste.value;
      if (file) {
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
        } catch {
          throw new Error('Could not read this file as UTF-8.');
        }
      }
      if (id !== readId || !dialog.open) return;
      pending = parse(text);
      const name = goalLabels[goals.indexOf(pending.goal)][0];
      const count = pending.compute.units;
      $('#proposal').textContent = [name, pending.scope.repositories.join(', '),
        count + (count === 1 ? ' simulated unit' : ' simulated units')].join(' · ');
      $('#incoming').hidden = false;
      $('#apply').textContent = 'Enroll and review';
      $('#proposal').focus();
    } catch (error) {
      if (id === readId && dialog.open) issue.textContent = error.message;
    }
  };
  preview();
})();

// The loading bay has no input from the charter, storage or a live factory.
(() => {
  'use strict';
  const get = (id) => document.getElementById(id);
  const bay = get('bay');
  const title = get('bay-title');
  const samples = [
    { button: 'labels', id: 'PL-04', part: 'Label template', need: 4, found: 3 },
    { button: 'guide', id: 'IG-07', part: 'Diagram set', need: 7, found: 7 },
  ];
  let selected = null;

  function showBay(view, heading) {
    bay.dataset.view = view;
    title.textContent = heading;
    get('jobs').hidden = view !== 'pick';
    get('slip').hidden = get('repick').hidden = view === 'pick';
    get('decide').hidden = view !== 'inspect';
    get('choice-row').hidden = get('receipt').hidden = view !== 'receipt';
    const descriptions = { pick: 'brief', inspect: 'slip rule', receipt: 'outcome reason slip' };
    title.setAttribute('aria-describedby', descriptions[view]);
    if (bay.open) title.focus({ preventScroll: true });
    bay.scrollTop = 0;
  }

  function pick() {
    selected = null;
    delete bay.dataset.result;
    showBay('pick', 'Pick a sample job');
  }

  function inspect(job) {
    selected = job;
    delete bay.dataset.result;
    get('job-name').textContent = get(job.button).textContent;
    get('job-id').textContent = job.id;
    get('part').textContent = job.part;
    get('need').textContent = 'Revision ' + job.need;
    get('found').textContent = 'Revision ' + job.found;
    showBay('inspect', 'Check the parts');
  }

  function decide(move) {
    if (!selected || bay.dataset.view !== 'inspect') return;
    const matches = selected.need === selected.found;
    const moved = move && matches;
    bay.dataset.result = moved ? 'review' : 'held';
    get('call').textContent = move ? 'Move to review' : 'Hold';
    get('outcome').textContent = moved ? 'Parcel in review' : 'Parcel held';
    if (!matches) {
      const feedback = move ? 'Gate blocked the move.' : 'Good call.';
      get('reason').textContent = feedback + ' Revision ' + selected.found + ' is too old for this job.';
    } else {
      get('reason').textContent = moved ? 'The revisions match. The gate opened.' :
        'The revisions match. You chose to keep the parcel here.';
    }
    showBay('receipt', 'Sample receipt');
  }

  get('play-job').onclick = () => {
    pick();
    bay.showModal();
    title.focus();
  };
  get('leave').onclick = () => bay.close();
  for (const job of samples) get(job.button).onclick = () => inspect(job);
  get('hold').onclick = () => decide(false);
  get('move').onclick = () => decide(true);
  get('repick').onclick = pick;
  get('retry').onclick = () => inspect(selected);
})();
