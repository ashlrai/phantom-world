// Synthetic REST shape, using only the selected public metadata from fixtures/phantom-14518.json.
import { subject, select } from './contract.mjs';
export const job = Object.freeze({
  id: subject.job, run_id: subject.run, head_sha: subject.head, run_attempt: 1,
  url: subject.api, run_url: subject.runUrl, html_url: subject.page, check_run_url: subject.checkUrl,
  status: 'completed', conclusion: 'success', created_at: '2026-12-17T22:50:44Z',
  started_at: '2026-12-17T22:51:02Z', completed_at: '2026-12-17T22:53:05Z',
});
export const exerciseClock = Date.parse('2026-12-17T22:53:10Z');
export function exercise() {
  return select(job, exerciseClock, exerciseClock, 'exercise');
}
