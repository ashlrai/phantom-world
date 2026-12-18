'use strict';

// This module only consumes supplied strings and clocks. No discovery, transport or work API.
const ContributionReceipt = (() => {
  const observatory = typeof module === 'object' && module.exports
    ? require('../observatory.js') : FleetObservatory;
  const slot = n => Number.isInteger(n) && n > 0 && n <= 99;
  const stamp = n => Number.isSafeInteger(n) && n >= 0 && n <= 8_640_000_000_000_000;
  const count = n => Number.isInteger(n) && n >= 0 && n <= 64;
  function check(ok) {
    if (!ok) throw new TypeError('Invalid receipt input');
  }
  function exact(value, fields) {
    const names = fields.split(' ');
    check(value && typeof value === 'object' && !Array.isArray(value));
    check(names.length === Object.keys(value).length && names.every(key => Object.hasOwn(value, key)));
  }

  function parse(text) {
    check(typeof text === 'string' && text.length <= 2048 && !/[^\x20-\x7e\t\r\n]/.test(text));
    const input = JSON.parse(text);
    check(JSON.stringify(input) === text.replace(/[ \t\r\n]/g, ''));
    return input;
  }

  // Phantom names are retained only for the allowlisted readiness and node fields.
  // An independent owner-local measurement is never derived from provider pools.
  function normalize(input) {
    exact(input, 'kind source revision share node readiness local window');
    const { kind, source, revision, node, readiness, local } = input;
    check(input.share === true);
    exact(node, 'heartbeatAt reachable caps');
    exact(readiness, 'schema schemaVersion generatedAt node status');
    exact(readiness.node, 'platform');
    check(readiness.schema === 'phantom.node-readiness' && readiness.schemaVersion === 1);
    const at = Date.parse(readiness.generatedAt);
    check(stamp(at) && new Date(at).toISOString() === readiness.generatedAt);
    check(node.heartbeatAt === null || (stamp(node.heartbeatAt) && node.heartbeatAt <= at));
    if (local !== null) {
      exact(local, 'origin available free validUntil');
      check(local.origin === 'owner-local');
      check(local.available === null || typeof local.available === 'boolean');
      check(local.free === null || count(local.free));
      check(stamp(local.validUntil) && local.validUntil > at);
    }
    const w = input.window;
    exact(w, 'provider pool period startsAt resetAt measuredAt remaining eligible');
    check(slot(w.provider) && slot(w.pool) && w.period === 'weekly');
    for (const tick of [w.startsAt, w.resetAt, w.measuredAt]) check(tick === null || stamp(tick));
    check(w.measuredAt === null || w.measuredAt <= at);
    check(w.remaining === null || (Number.isInteger(w.remaining) && w.remaining >= 0 && w.remaining <= 1e9));
    check(w.eligible === null || typeof w.eligible === 'boolean');
    const frame = {
      schema: observatory.SCHEMA, kind, source, revision, observedAt: at,
      nodes: [{ id: 1, share: true, at: node.heartbeatAt, platform: readiness.node.platform,
        caps: node.caps, reachable: node.reachable, readiness: readiness.status }],
      sessions: [], pools: [], work: [],
    };
    return { wire: JSON.stringify(frame), at, heartbeatAt: node.heartbeatAt, local, window: w };
  }

  // Bound one approval to exactly one source, local project, provider and weekly window.
  function create(options) {
    exact(options, 'kind source project mission provider pool');
    const { kind, source, project, mission, provider, pool } = options;
    check(slot(project) && (mission === null || slot(mission)) && slot(provider) && slot(pool));
    const reader = observatory.create({ kind, source });
    let active = null;
    let evidence = null;
    let grant = null;
    let version = 0;
    let percent = 0;
    let sequence = 0;

    function pause() {
      grant = null;
      version++;
    }
    function clear() {
      pause();
      percent = 0;
      evidence = null;
    }
    function withdraw() {
      active?.close();
      active = null;
      clear();
      return 'disconnected';
    }
    function connect() {
      clear();
      const link = active = reader.connect();
      return Object.freeze({
        receive(text, now) {
          if (active !== link) return 'superseded';
          let value;
          try {
            const input = parse(text);
            if (['exercise', 'observation'].includes(input.kind) && slot(input.source) &&
                (input.kind !== kind || input.source !== source)) return 'foreign';
            value = normalize(input);
            if (value.window.provider !== provider || value.window.pool !== pool) return 'foreign';
          } catch {
            clear();
            return link.receive('', now);
          }
          const result = link.receive(value.wire, now);
          // Include the local slice and window in same-revision equality.
          if (result === 'duplicate' && JSON.stringify(evidence) !== JSON.stringify(value)) {
            link.receive('', now);
            clear();
            return 'conflict';
          }
          if (result === 'accepted') {
            clear();
            evidence = value;
          } else if (!['older', 'duplicate', 'foreign'].includes(result)) clear();
          return result;
        },
        close() { return link === active ? withdraw() : 'superseded'; },
      });
    }

    function setPercent(value) {
      // An invalid or changed choice cannot leave the old offer visible.
      pause();
      percent = 0;
      check(Number.isInteger(value) && value >= 0 && value <= 100);
      percent = value;
    }

    function read(now) {
      const view = reader.read(now);
      if (!view.coverage && evidence) clear();
      const node = view.nodes[0];
      const local = evidence?.local;
      const w = evidence?.window;
      const valid = local && now < local.validUntil && now - evidence.at < observatory.MAX_AGE_MS;
      const free = valid ? local.free : null;
      const ownerAvailable = valid ? local.available : null;
      let status = 'unknown';
      if (node?.freshness === 'fresh' && node.ageMs < observatory.MAX_AGE_MS && valid) {
        if (node.reachable === false || node.readiness === 'blocked' ||
            ownerAvailable === false || free === 0) status = 'unavailable';
        else if (node.reachable === true && node.readiness === 'ready' &&
                 ownerAvailable === true && free > 0) status = 'available';
      }
      let windowState = 'unknown';
      if (w && w.resetAt !== null && now >= w.resetAt) windowState = 'reset';
      else if (w && w.measuredAt !== null && now - w.measuredAt >= observatory.MAX_AGE_MS) windowState = 'stale';
      else if (w && w.eligible === false) windowState = 'ineligible';
      else if (w && w.eligible === true && w.startsAt !== null && w.measuredAt !== null &&
               w.startsAt <= w.measuredAt && w.resetAt !== null && now < w.resetAt &&
               w.remaining !== null) windowState = 'current';
      const remaining = windowState === 'current' ? w.remaining : null;
      const cap = remaining === null || status === 'unknown' ? null :
        status === 'unavailable' ? 0 : Math.floor(remaining * percent / 100);
      if (grant && (now >= grant.expiresAt || !cap)) pause();
      const card = Object.freeze({
        kind, source, project, mission, provider, pool, revision: view.revision, version,
        sourceState: view.state, advertised: node?.caps ?? null, readiness: node?.readiness ?? 'unknown',
        ownerAvailable, free, status, windowState, windowStart: w?.startsAt ?? null, resetAt: w?.resetAt ?? null,
        percent, remaining, cap, reserved: cap === null ? null : remaining - cap, authority: 'none',
      });
      return Object.freeze({ card, publicOffer: grant });
    }

    function offer(request, now) {
      const { card } = read(now);
      try {
        exact(request, 'kind source windowStart resetAt cap revision version provider pool project mission percent ownerApproved capability limit expiresAt showCapability showSlots');
        const { capability, limit, expiresAt, showCapability, showSlots } = request;
        for (const field of ['kind', 'source', 'windowStart', 'resetAt', 'cap', 'revision', 'version', 'provider', 'pool', 'project', 'mission', 'percent']) {
          check(request[field] === card[field]);
        }
        check(!grant && mission !== null && request.ownerApproved === true && card.cap > 0);
        check(card.advertised.includes(capability));
        check(Number.isInteger(limit) && limit >= 1 && limit <= 8 && limit <= card.free);
        check(typeof showCapability === 'boolean' && typeof showSlots === 'boolean');
        check(stamp(expiresAt) && expiresAt > now && expiresAt - now <= 30_000);
        const until = Math.min(expiresAt, evidence.local.validUntil, evidence.window.resetAt,
          evidence.at + observatory.MAX_AGE_MS, evidence.heartbeatAt + observatory.MAX_AGE_MS,
          evidence.window.measuredAt + observatory.MAX_AGE_MS);
        check(until > now);
        grant = Object.freeze({
          schema: 'phantom-world.local-offer.v1', kind, mission, sequence: ++sequence,
          provider, pool, scope: 'owner-local', windowStart: evidence.window.startsAt,
          resetAt: evidence.window.resetAt, cap: card.cap, expiresAt: until, authority: 'none',
          ...(showCapability ? { advertised: capability } : {}),
          ...(showSlots ? { offeredSlots: limit } : {}),
        });
        version++;
        return true;
      } catch {
        return false;
      }
    }

    return Object.freeze({ connect, read, setPercent, offer, pause, withdraw });
  }
  return Object.freeze({ create });
})();

if (typeof module === 'object' && module.exports) module.exports = ContributionReceipt;
