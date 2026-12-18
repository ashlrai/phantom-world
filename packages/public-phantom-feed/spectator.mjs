// This is a local display adapter for trusted CLI output, never an authenticated event.
import { project } from './contract.mjs';

export function spectator(receipt, now) {
  const view = project(receipt?.origin === 'github-public' ? receipt : null, now);
  return Object.freeze({
    label: 'Public CI observation', authority: 'none', subject: view.subject,
    state: view.state, reason: view.reason, observedAt: view.observedAt,
    completedAt: view.completedAt, expiresAt: view.expiresAt,
  });
}
