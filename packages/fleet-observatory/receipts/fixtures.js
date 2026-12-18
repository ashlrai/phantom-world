'use strict';

// Synthetic fixtures, deliberately unrelated to a device, account or provisioned fleet.
const ReceiptFixtures = (() => {
  const start = Date.UTC(2026, 0, 1, 18);
  function snapshot(scenario = 'ready', revision = 41, at = start, provider = 1, pool = 1) {
    const value = {
      kind: 'exercise', source: 7, revision, share: true,
      node: { heartbeatAt: at - 2000, reachable: true, caps: provider === 1 ? ['build', 'test'] : ['review'] },
      readiness: {
        schema: 'phantom.node-readiness', schemaVersion: 1, generatedAt: new Date(at).toISOString(),
        node: { platform: 'linux' }, status: 'ready',
      },
      window: {
        provider, pool, period: 'weekly', startsAt: start - (provider === 1 ? 4 : 2) * 86_400_000,
        resetAt: start + (provider === 1 ? 3 : 5) * 86_400_000, measuredAt: at - 2000,
        remaining: provider === 1 ? 125 : 80, eligible: true,
      },
      local: { origin: 'owner-local', available: true, free: 3, validUntil: at + 20_000 },
    };
    switch (scenario) {
      case 'ready': break;
      case 'no-allowance': value.window.remaining = null; break;
      case 'no-reset': value.window.resetAt = null; break;
      case 'expired-reading': value.window.measuredAt = at - 62_000; break;
      case 'ineligible': value.window.eligible = false; break;
      case 'reset-soon': value.window.resetAt = at + 10_000; value.window.startsAt = value.window.resetAt - 604_800_000; break;
      case 'missing': value.local.free = null; break;
      case 'full': value.local.free = 0; break;
      case 'withheld': value.local = null; break;
      case 'blocked': value.readiness.status = 'blocked'; break;
      case 'paused': value.local.available = false; break;
      case 'stale': value.node.heartbeatAt = at - 62_000; break;
      default: throw new Error('Unknown fixture');
    }
    return value;
  }
  function request(card, now, showCapability = false, showSlots = false) {
    const { kind, source, windowStart, resetAt, cap, revision, version, provider, pool, percent, project, mission } = card;
    return {
      kind, source, windowStart, resetAt, cap, revision, version, provider, pool, project, mission, percent, ownerApproved: true,
      capability: provider === 1 ? 'build' : 'review', limit: 1, expiresAt: now + 15_000, showCapability, showSlots,
    };
  }
  return Object.freeze({ start, snapshot, request });
})();

if (typeof module === 'object' && module.exports) module.exports = ReceiptFixtures;
