/* Standalone browser example. The only input is the built-in synthetic exercise. */
'use strict';

(() => {
  const el = id => document.getElementById(id);
  function make(tag, name, text) {
    const out = document.createElement(tag);
    if (name) out.className = name;
    if (text !== undefined) out.textContent = text;
    return out;
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#' + name + '-icon');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  }
  const pad = number => String(number).padStart(2, '0');
  const names = { nodes: 'Compute nodes', sessions: 'Worker sessions', pools: 'Provider pools', work: 'Work' };
  const labels = { nodes: 'Node', sessions: 'Session', pools: 'Pool', work: 'Work' };
  const icons = { nodes: 'node', sessions: 'session', pools: 'pool', work: 'work' };
  const types = Object.keys(names);
  const platform = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' };
  const reason = {
    stale: ['Evidence expired', 'The snapshot is older than 60 seconds. All current readings are unknown.'],
    disconnected: ['Source lost', 'The exercise feed closed. No last-known reading is shown as current.'],
    awaiting: ['Awaiting a new revision', 'The connection reopened. A replay of the old snapshot cannot restore the readings.'],
  };
  const states = {
    healthy: ['Healthy', 'good'], stalled: ['Stalled', 'warn'],
    'guardrail-stall': ['Guardrail hold', 'hold'], 'claimed-no-worker': ['Claim only', 'hold'],
    unknown: ['Unknown', 'muted'], ready: ['Ready', 'good'], degraded: ['Degraded', 'warn'],
    blocked: ['Blocked', 'warn'], yes: ['Observed', 'good'], no: ['Not seen', 'muted'],
  };
  const headers = {
    nodes: ['Node', 'Reachability', 'Readiness', 'Evidence'],
    sessions: ['Session', 'Node', 'Process', 'Pool link', 'Evidence'],
    pools: ['Pool', 'Node', 'Connection', 'Free lanes', 'Evidence'],
    work: ['Item', 'Lane signal', 'Session', 'Lane evidence'],
  };
  const filters = {
    nodes: ['Reachable', 'Disconnected', 'Unknown'],
    sessions: ['Observed', 'Not seen', 'Unknown'],
    pools: ['Connected', 'Disconnected', 'Unavailable', 'Unknown'],
    work: ['Stalled', 'Unknown', 'Healthy', 'Guardrail hold', 'Claim only'],
  };
  const all = 'All readings';
  let view;
  let category = 'work';
  let selected = 3;
  let filter = all;
  const narrow = () => matchMedia('(max-width: 850px)').matches;
  const recordName = (type, id) => labels[type] + ' ' + pad(id);

  function status(type, row) {
    if (type === 'sessions') return states[row.live];
    if (type === 'work') return states[row.state];
    const connected = type === 'nodes' ? row.reachable : row.connected;
    if (connected === null) return states.unknown;
    return connected ? [type === 'nodes' ? 'Reachable' : 'Connected', 'good'] : ['Disconnected', 'muted'];
  }

  function tag([label, tone]) {
    return make('span', 'tag ' + tone, label);
  }

  function age(row) {
    if (row.ageMs === null) return 'Missing';
    const fresh = row.freshness === 'fresh';
    const seconds = fresh ? Math.floor(row.ageMs / 1000) : Math.ceil(row.ageMs / 1000);
    return (fresh ? 'Fresh' : 'Stale') + ' · ' + seconds + 's';
  }

  function capacity(pool) {
    if (pool.available === false) return 'Unavailable';
    if (pool.free === null) return 'Unknown';
    return pool.free + ' of ' + pool.lanes;
  }

  function summary(type) {
    if (view.state !== 'fresh') return ['Unknown', ''];
    if (type === 'work') return [view.coverage.stalled + ' stalled', view.coverage.unknownWork + ' unknown'];
    const key = { nodes: 'reachable', sessions: 'observed', pools: 'connected' }[type];
    return [view.coverage[key] + ' / ' + view[type].length, key];
  }

  function loadStep(index) {
    view = FleetExercise.at(FleetObservatory, index);
    filter = all;
    el('rev').textContent = 'Source ' + pad(view.source) +
      (view.coverage ? ' · Revision ' : ' · Last revision ') + view.revision;
    el('evidence-open').disabled = !view.coverage;
    el('coverage').textContent = '';
    el('gaps').replaceChildren();
    el('feed').textContent = view.coverage
      ? view.coverage.fresh + ' of ' + view.coverage.records + ' records fresh'
      : reason[view.state][0] + ' · All unknown';
    ObservatorySky.draw(el('skyline'), view.nodes);
    render();
    el('notice').textContent = FleetExercise.steps[index].label + '. ' + el('feed').textContent;
  }

  function showGaps() {
    const { fresh, stale, missing } = view.coverage;
    el('coverage').textContent = fresh + ' fresh · ' + stale + ' stale · ' + missing + ' missing';
    const gaps = el('gaps');
    gaps.replaceChildren();
    for (const type of types) {
      for (const row of view[type]) {
        if (row.freshness === 'fresh') continue;
        const button = make('button', 'gap');
        const label = recordName(type, row.id) + (type === 'nodes' ? ' · ' + platform[row.platform] : '');
        button.append(icon(icons[type]), make('span', '', label), make('span', 'age ' + row.freshness, age(row)), icon('arrow'));
        button.onclick = () => {
          el('evidence').close();
          inspect(type, row.id);
        };
        gaps.append(button);
      }
    }
    el('evidence').showModal();
  }

  function stationControls() {
    const stations = el('stations');
    stations.replaceChildren();
    for (const [i, name] of ['macOS', 'Windows', 'Linux'].entries()) {
      const id = i + 1;
      const node = view.nodes.find(row => row.id === id);
      const [label, tone] = node ? status('nodes', node) : states.unknown;
      const button = make('button', 'station ' + tone);
      button.dataset.slot = id;
      button.disabled = !node;
      button.setAttribute('aria-pressed', String(category === 'nodes' && selected === id));
      button.setAttribute('aria-label', 'Inspect ' + name + ' node ' + pad(id) + ', ' + label);
      button.append(make('span', 'station-name', name), make('span', 'station-state', label));
      button.addEventListener('click', () => inspect('nodes', id));
      stations.append(button);
    }
  }

  function navigation() {
    const group = el('categories');
    group.replaceChildren();
    for (const type of types) {
      const [main, suffix] = summary(type);
      const button = make('button', 'category');
      button.dataset.type = type;
      button.setAttribute('aria-pressed', String(category === type));
      button.setAttribute('aria-controls', 'board');
      const heading = make('span', 'category-title');
      heading.append(icon(icons[type]), make('span', '', names[type]));
      const count = make('span', 'count');
      count.append(make('strong', '', main), make('span', '', suffix));
      button.append(heading, count);
      button.addEventListener('click', () => {
        category = type;
        selected = null;
        filter = all;
        render();
        el('categories').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
        el('notice').textContent = names[type] + '. ' + main + ' ' + suffix;
      });
      group.append(button);
    }
  }

  function selectedRows() {
    return view[category].filter(row => {
      if (filter === all) return true;
      if (filter === 'Stale evidence') return row.freshness === 'stale';
      if (filter === 'Fresh evidence') return row.freshness === 'fresh';
      if (filter === 'Missing time') return row.freshness === 'missing';
      if (filter === 'Unavailable') return row.available === false;
      return status(category, row)[0] === filter;
    });
  }

  function configureFilter() {
    const select = el('filter');
    el('filter-wrap').hidden = view.state !== 'fresh';
    select.replaceChildren();
    for (const label of [all, ...filters[category], 'Fresh evidence', 'Stale evidence', 'Missing time']) {
      select.add(new Option(label, label, false, filter === label));
    }
  }

  function cells(row) {
    const state = tag(status(category, row));
    const evidence = make('span', 'age ' + row.freshness, age(row));
    const node = id => platform[view.nodes.find(n => n.id === id).platform];
    switch (category) {
      case 'nodes': return [state, tag(states[row.readiness]), evidence];
      case 'sessions': return [node(row.node), state, row.pool ? recordName('pools', row.pool) : 'Unknown', evidence];
      case 'pools': return [node(row.node), state, capacity(row), evidence];
      case 'work': return [state, row.session ? recordName('sessions', row.session)
        : row.state === 'claimed-no-worker' ? 'None observed' : 'Unknown', evidence];
    }
  }

  function recordTable(rows) {
    const records = el('records');
    records.replaceChildren();
    if (view.state !== 'fresh') {
      const [title, body] = reason[view.state];
      const info = make('div', 'empty');
      info.append(icon('scope'), make('h3', '', title), make('p', '', body));
      const recover = make('button', 'text-link', 'View restored exercise');
      recover.append(icon('arrow'));
      recover.onclick = () => {
        el('phase').value = '5';
        loadStep(5);
        el('phase').focus();
      };
      info.append(recover);
      records.append(info);
      return;
    }
    if (!rows.length) {
      const reset = make('button', 'text-link', 'Show all readings');
      reset.onclick = () => { filter = all; render(); el('filter').focus(); };
      const info = make('div', 'empty');
      info.append(make('p', '', 'No readings match this filter.'), reset);
      records.append(info);
      return;
    }
    const table = make('table');
    table.setAttribute('aria-labelledby', 'registry-title');
    const head = table.createTHead().insertRow();
    for (const label of headers[category]) {
      const th = make('th', '', label);
      th.scope = 'col';
      head.append(th);
    }
    const body = table.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      tr.dataset.active = String(row.id === selected);
      const th = make('th');
      th.scope = 'row';
      const shortName = recordName(category, row.id);
      const button = make('button', 'row-button', category === 'nodes' ? platform[row.platform] : shortName);
      button.dataset.id = row.id;
      button.setAttribute('aria-controls', 'details');
      button.setAttribute('aria-pressed', String(row.id === selected));
      button.setAttribute('aria-label', 'Inspect ' + button.textContent + (category === 'nodes' ? ' ' + shortName : ''));
      th.append(button);
      tr.append(th);
      cells(row).forEach((value, i) => {
        const cell = tr.insertCell();
        cell.dataset.label = headers[category][i + 1];
        cell.append(value);
      });
      tr.onclick = () => inspect(category, row.id, true);
    }
    records.append(table);
  }

  function explanation(type, row) {
    if (row.freshness === 'missing') return 'This record has no observation time. Its current state is unknown.';
    if (row.freshness === 'stale') return 'This reading is older than 60 seconds. It cannot establish a current state.';
    if (type === 'nodes') return 'Reachability and readiness are separate reports. Advertised capabilities do not authorize work.';
    if (type === 'sessions') {
      if (row.live === 'no') return 'A fresh process check saw no worker. This does not establish completion.';
      if (row.live === 'unknown') return 'The process check was inconclusive. Worker presence is unknown.';
      return row.pool === null
        ? 'A worker was observed. No fresh pool attribution was supplied for this session.'
        : 'A worker was observed with an explicit pool link. This does not establish progress or billing ownership.';
    }
    if (type === 'pools') {
      if (row.connected !== true) return 'No current pool link is established. Availability and capacity are unknown.';
      if (row.available === false) return 'The node reports a connection, but the pool is unavailable. Its lanes are excluded.';
      if (row.available === null) return 'The node reports a connection. Availability was not established.';
      return row.free === 0 ? 'The pool is available, but all reported lanes are busy.'
        : 'Lane counts are observations. This view cannot allocate a lane or start work.';
    }
    if (row.reason === 'unconfirmed-session') {
      if (row.sessionEvidence?.freshness === 'stale') {
        return recordName('sessions', row.sessionEvidence.id) + ' was checked ' +
          Math.ceil(row.sessionEvidence.ageMs / 1000) +
          ' seconds ago. Its reading expired. The fresh lane report alone cannot establish a stall.';
      }
      return 'The lane report is fresh, but its worker is unconfirmed. A stall cannot be established.';
    }
    return {
      stalled: 'The lane reports no recent progress. Its worker is still observed. The outcome is still unknown.',
      healthy: 'The lane is within its progress window and the worker is still observed. Completion is unconfirmed.',
      'guardrail-stall': 'The lane reports a guardrail hold. The worker is still present. This display cannot grant an approval.',
      'claimed-no-worker': 'A claim exists and a fresh check found no matching worker. The claim alone cannot prove execution.',
      unknown: 'There is no current assessment of this lane.',
    }[row.state];
  }

  function showDetails(row) {
    const panel = el('details');
    panel.replaceChildren();
    panel.hidden = !row;
    el('board').classList.toggle('single', !row);
    if (!row) return;
    const eyebrow = make('div', 'eyebrow');
    eyebrow.append(icon('scope'), make('span', '', 'Evidence detail'));
    const title = make('h3', '', recordName(category, row.id));
    title.id = 'detail-title';
    if (category === 'nodes') title.textContent += ' · ' + platform[row.platform];
    const titleRow = make('div', 'detail-row');
    titleRow.append(title, tag(status(category, row)));
    panel.append(eyebrow, titleRow, make('p', 'explanation', explanation(category, row)));
    const facts = make('dl', 'facts');
    function fact(name, value) {
      facts.append(make('dt', '', name), make('dd', '', value));
    }
    fact('Evidence', age(row));
    if (category === 'nodes') {
      fact('Readiness', states[row.readiness][0]);
      fact('Capabilities', row.caps ? row.caps.join(', ') || 'None listed' : 'Unknown');
    }
    if (category === 'pools') {
      fact('Availability', row.available === null ? 'Unknown' : row.available ? 'Available' : 'Unavailable');
      fact('Free lanes', capacity(row));
    }
    if (category === 'sessions') fact('Pool attribution', row.pool ? recordName('pools', row.pool) : 'Unknown');
    if (category === 'work') {
      fact('Worker presence', row.session ? 'Observed' : row.state === 'claimed-no-worker' ? 'None observed' : 'Unknown');
      if (row.sessionEvidence) fact('Session evidence', age(row.sessionEvidence));
    }
    panel.append(facts);

    const links = make('div', 'related');
    function link(type, id) {
      if (!id) return;
      const target = view[type].find(item => item.id === id);
      const button = make('button', 'related-button');
      const label = type === 'nodes' ? platform[target.platform] : recordName(type, id);
      if (target.freshness !== 'fresh') button.setAttribute('aria-label', label + ', ' + target.freshness);
      button.append(icon(icons[type]), make('span', '', label));
      button.onclick = () => inspect(type, id);
      links.append(button);
    }
    if (category === 'nodes') {
      for (const type of ['sessions', 'pools']) {
        view[type].filter(item => item.node === row.id).forEach(item => link(type, item.id));
      }
    } else if (category === 'work') {
      const worker = view.sessions.find(s => s.id === row.session);
      link('sessions', row.sessionEvidence?.id);
      link('nodes', worker?.node);
      link('pools', worker?.pool);
    } else {
      link('nodes', row.node);
      if (category === 'sessions') {
        link('pools', row.pool);
        view.work.filter(item => item.session === row.id).forEach(item => link('work', item.id));
      } else {
        view.sessions.filter(item => item.pool === row.id).forEach(item => link('sessions', item.id));
      }
    }
    if (links.childElementCount) panel.append(make('h4', '', 'Related records'), links);
    const back = make('button', 'text-link return', 'Back to selected row');
    back.onclick = () => el('records').querySelector('[aria-pressed=true]')?.focus();
    panel.append(back);
  }

  function inspect(type, id, fromRow = false) {
    if (!fromRow || category !== type) filter = all;
    category = type;
    selected = id;
    render();
    el('notice').textContent = el('detail-title').textContent + '. ' + el('details').querySelector('.explanation').textContent;
    if (narrow() || !fromRow) el('details').focus();
    else el('records').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  }

  function render() {
    const rows = selectedRows();
    const row = rows.find(r => r.id === selected) || rows[0];
    selected = row?.id ?? null;
    el('registry-title').textContent = category === 'work' ? 'Work signals' : names[category];
    navigation();
    stationControls();
    configureFilter();
    recordTable(rows);
    showDetails(row);
  }

  FleetExercise.steps.forEach(({ seconds, label }, index) => {
    const time = pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
    el('phase').add(new Option(time + '  ·  ' + label, index));
  });
  el('phase').onchange = () => loadStep(Number(el('phase').value));
  el('filter').onchange = () => {
    filter = el('filter').value;
    selected = null;
    render();
    el('notice').textContent = selectedRows().length + ' matching readings';
  };
  el('evidence-open').onclick = showGaps;
  el('evidence-close').onclick = () => el('evidence').close();
  el('guide-open').onclick = () => el('guide').showModal();
  el('guide-close').onclick = () => el('guide').close();
  // Native modal close restores focus. A delayed close handler would steal the next Tab.
  loadStep(0);
  new ResizeObserver(() => ObservatorySky.draw(el('skyline'), view.nodes)).observe(el('sky'));
})();
