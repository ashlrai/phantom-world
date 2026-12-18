// Independent expiry for each build-time snapshot.
// The panel has no access to game choices, sessions or rendering state.
function describeJob(snapshot) {
  if (snapshot.completedAt !== null) {
    return ['Recorded job', 'Completed ' + new Date(snapshot.completedAt).toISOString() +
      ' · ' + snapshot.state.replaceAll('_', ' ')];
  }
  if (snapshot.state === 'in_progress') return ['Job live at read', 'Job in progress when checked'];
  return ['Job pending at read', 'Job ' + snapshot.state.replaceAll('_', ' ') + ' when checked'];
}

function attachCheck(snapshot, status, clear, label, describe = describeJob, unknown = 'Current check unknown') {
  if (!snapshot) return null;
  const wall = Date.now();
  const start = performance.now();
  let last = wall;
  let timer;
  let active = true;

  function remove(reason) {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    label.textContent = reason;
    status.textContent = reason + ' · ' + unknown;
    if (document.activeElement === clear) document.getElementById('close').focus();
    clear.hidden = true;
  }

  function update() {
    if (!active) return;
    clearTimeout(timer);
    const now = Date.now();
    if (now < last || now < snapshot.observedAt) return remove('Clock invalid');
    last = now;
    const left = snapshot.expiresAt - Math.max(now, wall + performance.now() - start);
    if (left <= 0) return remove('Stale');
    if (!Number.isFinite(left)) return remove('Offline or unavailable');
    const [summary, detail] = describe(snapshot);
    label.textContent = summary;
    status.textContent = detail + ' · Read ' + new Date(snapshot.observedAt).toISOString() +
      ' · Expires ' + new Date(snapshot.expiresAt).toISOString() + ' · One reading only';
    timer = setTimeout(update, Math.max(1, Math.ceil(left)));
  }

  if (snapshot.missing) {
    remove(snapshot.missing);
    return update;
  }
  clear.hidden = false;
  clear.onclick = () => remove('Revoked for this view');
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pageshow', update);
  window.addEventListener('pagehide', () => remove('Disconnected'));
  update();
  return update;
}
