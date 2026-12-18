import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { contract } from './contract.mjs';

function board(row, project) {
  const put = (id, value) => { document.getElementById(id).textContent = value; };
  const time = ms => ms === null ? 'Unknown' : new Date(ms).toISOString().replace('T', ' ').replace('Z', '');
  const reasons = {
    'rate-limited': 'GitHub limited the request. No automatic retry.',
    forbidden: 'Public access was refused.', missing: 'The selected job was not found.',
    stale: 'The observation expired. Refresh explicitly to check again.',
    'identity-mismatch': 'The job or check identity did not match the selection.',
    'attempt-mismatch': 'The attempt did not match the selection.',
    'head-mismatch': 'The full commit did not match the selection.',
    'invalid-clock': 'The observation clock could not be verified.',
    redirect: 'A redirect was refused.', unavailable: 'The public request did not return a usable response.',
    invalid: 'The response did not contain consistent evidence.',
  };
  let timer;
  let last = 0;
  let invalidClock = false;
  function draw() {
    clearTimeout(timer);
    const synthetic = row.origin === 'exercise';
    const now = synthetic ? row.observedAt : Date.now();
    if (now < last) invalidClock = true;
    last = now;
    const view = project(row, invalidClock ? NaN : now);
    const s = view.subject;
    put('source', synthetic ? 'Synthetic fixture · frozen clock' : 'GitHub public REST · one read');
    document.body.dataset.state = view.state;
    put('verdict', view.state === 'unknown' ? 'Unknown' : 'Job · ' + view.state.replaceAll('_', ' '));
    put('detail', view.reason ? reasons[view.reason] : view.completedAt !== null ?
      'Historical result for the selected attempt only.' : 'No final conclusion for this attempt.');
    put('observed', time(view.observedAt));
    put('completion', time(view.completedAt));
    put('run', s.run + ' / ' + s.attempt);
    for (const key of ['job', 'head', 'api', 'page']) put(key, s[key]);
    const remaining = view.expiresAt - now;
    put('expires', synthetic ? 'Offline example. No public read.' :
      remaining > 0 ? 'Observation expires at ' + time(view.expiresAt) + ' UTC.' : 'No current result.');
    if (!synthetic && remaining > 0) timer = setTimeout(draw, remaining);
  }
  draw();
  for (const event of ['pageshow', 'focus', 'visibilitychange']) addEventListener(event, draw);
}

const hash = data => createHash('sha256').update(data).digest('base64');
export function preview(row) {
  const html = readFileSync(new URL('./board.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const css = html.split('<style>')[1].split('</style>')[0];
  const script = ('(' + board.toString() + ')(' + JSON.stringify(row).replaceAll('<', '\\u003c') +
    ',(' + contract.toString() + ')().project);').replace(/\r\n/g, '\n');
  return html.replace('STYLE_HASH', hash(css)).replace('SCRIPT_HASH', hash(script))
    .replace('<!-- SCRIPT -->', () => '<script>' + script + '</script>');
}
