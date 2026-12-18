(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const watch = $('watch');
  const desk = $('desk');
  let selection = 0;
  let current = Snapshot.missing;
  let sample = false;
  const suggestions = {
    tools: 'Check the local toolchain and dependencies in Phantom.',
    checkout: 'Review the checkout and repository setup in the contribution guide.',
    connection: 'Review the network route locally before trying the contribution workflow.',
    account: 'Review the local Git and account requirements in the contribution guide.',
    resources: 'Review memory and disk headroom on the machine that produced the report.',
    none: 'For a first contribution, consider a small documentation fix through a fork and pull request.',
  };

  function row(name, value) {
    const entry = document.createElement('div');
    const key = document.createElement('dt');
    const number = document.createElement('dd');
    key.textContent = name;
    number.textContent = value;
    entry.append(key, number);
    $('numbers').append(entry);
  }

  function message(title, detail, next = '') {
    $('title').textContent = title;
    $('detail').textContent = detail;
    $('next').textContent = next;
  }

  function render() {
    const result = current;
    $('numbers').replaceChildren();
    $('examples').hidden = !sample;
    $('clear').hidden = result.kind === 'missing';
    $('origin').textContent = sample ? 'Fictional sample' : 'Local file';
    if (result.kind === 'missing') {
      $('origin').textContent = 'No report';
      message('Nothing selected', 'No local state is known. Choose a sample to see how the handoff works.');
      return;
    }
    const freshness = Snapshot.freshness(result);
    if (result.kind === 'invalid' || freshness === 'invalid') {
      message('Cannot verify this report', 'Use a supported read-only v1 JSON report, up to 256 KiB.',
        'Check the command, file format and device clock. No readiness conclusion is available.');
      return;
    }
    if (result.kind === 'contributor') {
      $('origin').textContent += ' · Code contribution';
      message(result.blocking ? 'Prerequisites blocked' : 'No blockers listed',
        'Contributor status has no timestamp. Check the original output locally before acting.',
        suggestions[result.first]);
      row('Age', 'Unknown');
      row('Blockers', result.blocking);
      row('Public enrollment', 'Unavailable');
      return;
    }
    $('origin').textContent += ' · Node health';
    const status = { ready: 'No blockers listed', degraded: 'Warnings reported', blocked: 'Node blocked' };
    const stale = freshness === 'stale';
    let next = 'This advisory report grants no work or access.';
    if (result.status !== 'ready') next = 'Review the original blocker details privately in Phantom. Repeat the read-only check after addressing them.';
    if (stale) next = 'Select a newer report before drawing conclusions about current readiness.';
    message(stale ? 'Report is stale' : status[result.status],
      'This viewer treats a node report as fresh for 15 minutes. The file is not authenticated.', next);
    row('Report age', stale ? 'Over 15 min' : 'Fresh · ≤15 min');
    row('Reported status', result.status);
    row('Blocking / warning', result.blocking + ' / ' + result.warnings);
    row('Free lanes', result.lanes ? result.free + ' of ' + result.lanes : 'No lanes reported');
    if (result.blocking + result.warnings === 64) row('List limit', 'May be truncated');
  }

  function example() {
    const value = $('scenario').value;
    const status = value === 'stale' ? 'ready' : value;
    const generatedAt = new Date(Date.now() - (value === 'stale' ? 3600000 : 60000)).toISOString();
    const blockers = status === 'ready' ? [] : [{ severity: status === 'blocked' ? 'blocking' : 'warning' }];
    const report = value === 'contributor' ? {
      schemaVersion: 1, command: 'contributor', verb: 'status', readOnly: true,
      enrolled: false, broker: 'not-deployed', blockers: [{ verdict: 'checkout' }],
    } : {
      schemaVersion: 1, command: 'node readiness', readOnly: true,
      readiness: {
        schema: 'phantom.node-readiness', schemaVersion: 1, generatedAt, status,
        capacity: { lanes: 2, busy: 1, free: 1 }, blockers,
      },
    };
    selection++;
    sample = true;
    current = Snapshot.parse(JSON.stringify(report));
    render();
  }

  function clear() {
    selection++;
    current = Snapshot.missing;
    sample = false;
    $('scenario').selectedIndex = 0;
    render();
  }

  async function load(file, id) {
    if (!file || id !== selection) return;
    let result = Snapshot.invalid;
    if (file.size > 0 && file.size <= Snapshot.MAX_BYTES) {
      try {
        const bytes = await file.arrayBuffer();
        result = Snapshot.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      } catch {
        // No exception detail or source text crosses into the UI.
      }
    }
    if (id !== selection) return;
    current = result;
    sample = false;
    render();
  }

  $('choose').onclick = () => {
    // A detached picker keeps even the chosen filename out of the page.
    const id = ++selection;
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.json,application/json';
    picker.onchange = () => {
      const file = picker.files[0];
      picker.value = '';
      load(file, id).catch(() => {
        // A late failure from an older selection must not change the current view.
        if (id !== selection) return;
        current = Snapshot.invalid;
        sample = false;
        render();
      });
    };
    picker.click();
  };
  $('clear').onclick = () => {
    clear();
    $('sample').focus();
  };
  $('sample').onclick = example;
  $('scenario').onchange = example;

  function replay() {
    clear();
    desk.hidden = true;
    watch.hidden = false;
    const frame = document.createElement('iframe');
    frame.title = 'First Shift public replay';
    // The existing Workshop needs local form events and explicit JSON exports.
    // No same-origin, popup or top-navigation privileges. Form destinations are blocked.
    frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-downloads');
    frame.srcdoc = JSON.parse($('film').textContent);
    watch.replaceChildren(watch.querySelector('.bar'), frame);
  }

  $('enter').onclick = () => {
    watch.querySelector('iframe').remove();
    watch.hidden = true;
    desk.hidden = false;
    document.querySelector('h1').focus();
  };
  $('back').onclick = () => {
    replay();
    $('enter').focus();
  };
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !desk.hidden && event.target !== $('scenario')) $('back').click();
  });

  // Re-evaluate age without retaining a file reference or refreshing the screen reader every tick.
  function refresh() {
    if (current.kind !== 'node') return;
    const state = Snapshot.freshness(current);
    if (state === 'invalid') {
      current = Snapshot.invalid;
      render();
    } else if (state === 'stale' && $('title').textContent !== 'Report is stale') render();
  }
  setInterval(refresh, 1000);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pagehide', clear);
  replay();
})();
