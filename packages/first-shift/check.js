// Only the existing public reader can supply this build-time snapshot.
// The panel has no access to game choices, sessions or rendering state.
function attachCheck(snapshot, status, clear) {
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
    status.textContent = reason + ' · Current check unknown';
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
    const result = snapshot.completedAt ? 'Historical job result' : 'Job at read';
    status.textContent = result + ' · ' + snapshot.state.replaceAll('_', ' ') +
      ' · Read ' + new Date(snapshot.observedAt).toISOString() +
      ' · Expires ' + new Date(snapshot.expiresAt).toISOString();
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
