/* MIT, Phantom World. A bounded display projection. Takes strings, never paths or handles. */
'use strict';

const FleetObservatory = (() => {
  const SCHEMA = 'phantom-world.observatory.v1';
  const MAX_AGE_MS = 60_000;
  const MAX_BYTES = 32_768;
  const kinds = ['exercise', 'observation'];
  const tables = ['nodes', 'sessions', 'pools', 'work'];
  const capabilities = ['build', 'test', 'review'];
  const triage = ['healthy', 'stalled', 'guardrail-stall'];

  function requireValue(ok) {
    if (!ok) throw new Error('Invalid display record');
  }

  function keys(row, allowed) {
    requireValue(row !== null && typeof row === 'object' && !Array.isArray(row));
    const names = allowed.split(' ');
    requireValue(names.length === Object.keys(row).length && names.every(name => Object.hasOwn(row, name)));
  }

  const time = value => Number.isSafeInteger(value) && value >= 0;
  const slot = value => Number.isInteger(value) && value >= 1 && value <= 99;
  const optionalFlag = value => value === null || typeof value === 'boolean';

  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }

  // Every permitted string is a fixed ASCII token without spaces. With that grammar
  // a compact round trip also excludes duplicate fields and ambiguous encodings.
  function parse(text) {
    requireValue(typeof text === 'string' && text.length <= MAX_BYTES);
    requireValue(!/[^\x20-\x7e\n\r\t]/.test(text));
    const data = JSON.parse(text);
    requireValue(text.replace(/[ \t\r\n]/g, '') === JSON.stringify(data));
    return data;
  }

  function validate(data) {
    keys(data, 'schema kind source revision observedAt nodes sessions pools work');
    requireValue(data.schema === SCHEMA && kinds.includes(data.kind) && slot(data.source));
    requireValue(time(data.revision) && data.revision > 0 && time(data.observedAt));

    for (const table of tables) {
      const rows = data[table];
      requireValue(Array.isArray(rows) && rows.length <= (table === 'nodes' ? 12 : 32));
      const ids = new Set();
      for (const row of rows) {
        requireValue(row?.share === true && slot(row.id) && !ids.has(row.id));
        requireValue(row.at === null || (time(row.at) && row.at <= data.observedAt));
        ids.add(row.id);
      }
    }

    const nodes = new Set(data.nodes.map(node => node.id));
    for (const node of data.nodes) {
      keys(node, 'id share at platform caps reachable readiness');
      requireValue(['darwin', 'win32', 'linux'].includes(node.platform));
      requireValue(Array.isArray(node.caps) && node.caps.length <= capabilities.length);
      requireValue(node.caps.every(cap => capabilities.includes(cap)) && new Set(node.caps).size === node.caps.length);
      requireValue(optionalFlag(node.reachable));
      requireValue(['ready', 'degraded', 'blocked', 'unknown'].includes(node.readiness));
    }

    const poolNodes = new Map();
    for (const pool of data.pools) {
      keys(pool, 'id share at node connected available lanes busy');
      requireValue(nodes.has(pool.node) && optionalFlag(pool.connected) && optionalFlag(pool.available));
      requireValue(pool.connected === true || pool.available === null);
      if (pool.lanes !== null || pool.busy !== null) {
        requireValue(pool.available === true && time(pool.lanes) && pool.lanes <= 64);
        requireValue(time(pool.busy) && pool.busy <= pool.lanes);
      }
      poolNodes.set(pool.id, pool.node);
    }

    const sessions = new Set();
    for (const session of data.sessions) {
      keys(session, 'id share at node live pool');
      requireValue(nodes.has(session.node) && ['yes', 'no', 'unknown'].includes(session.live));
      requireValue(session.pool === null || poolNodes.get(session.pool) === session.node);
      sessions.add(session.id);
    }

    for (const item of data.work) {
      keys(item, 'id share at session state');
      requireValue(item.session === null || sessions.has(item.session));
      if (item.state === 'claimed-no-worker') requireValue(item.session === null);
      else if (item.state !== 'unknown') requireValue(triage.includes(item.state) && item.session !== null);
    }
    return data;
  }

  // Static validation has no wall clock and confers no trust. Consume live views via create().
  function decode(text) {
    try {
      return freeze(validate(parse(text)));
    } catch {
      throw new TypeError('Invalid observatory frame');
    }
  }

  function evidence(row, now) {
    const ageMs = row.at === null ? null : now - row.at;
    const freshness = ageMs === null ? 'missing' : ageMs > MAX_AGE_MS ? 'stale' : 'fresh';
    return { id: row.id, ageMs, freshness };
  }

  function project(data, now) {
    const nodes = data.nodes.map(node => {
      const meta = evidence(node, now);
      const fresh = meta.freshness === 'fresh';
      return {
        ...meta, platform: node.platform,
        reachable: fresh ? node.reachable : null,
        readiness: fresh ? node.readiness : 'unknown',
        caps: fresh ? [...node.caps] : null,
      };
    });
    const pools = data.pools.map(pool => {
      const meta = evidence(pool, now);
      const fresh = meta.freshness === 'fresh';
      return {
        ...meta, node: pool.node,
        connected: fresh ? pool.connected : null,
        available: fresh ? pool.available : null,
        lanes: fresh ? pool.lanes : null,
        busy: fresh ? pool.busy : null,
        free: fresh && pool.lanes !== null ? pool.lanes - pool.busy : null,
      };
    });
    const sessions = data.sessions.map(session => {
      const meta = evidence(session, now);
      const live = meta.freshness === 'fresh' ? session.live : 'unknown';
      const pool = pools.find(p => p.id === session.pool);
      return {
        ...meta, node: session.node, live,
        pool: live === 'yes' && pool?.freshness === 'fresh' ? session.pool : null,
      };
    });
    const work = data.work.map(item => {
      const meta = evidence(item, now);
      const session = sessions.find(s => s.id === item.session);
      const fresh = meta.freshness === 'fresh';
      const linked = fresh && session?.live === 'yes';
      let state = 'unknown';
      let reason = meta.freshness;
      if (fresh && item.state === 'claimed-no-worker') {
        state = item.state;
        reason = 'claim';
      } else if (fresh && item.state === 'unknown') {
        reason = 'no-triage';
      } else if (fresh && !linked) {
        reason = 'unconfirmed-session';
      } else if (linked) {
        state = item.state;
        reason = 'lane-triage';
      }
      // The row may name a session whose own process observation expired.
      // Expose its timestamp separately from a confirmed live attribution.
      const sessionEvidence = fresh && session
        ? { id: session.id, ageMs: session.ageMs, freshness: session.freshness }
        : null;
      return { ...meta, session: linked ? session.id : null, sessionEvidence, state, reason };
    });
    // Only reported records contribute. Never infer fleet totals, available
    // execution slots or shared provider capacity from this sample.
    const rows = [...nodes, ...sessions, ...pools, ...work];
    const coverage = {
      fresh: rows.filter(r => r.freshness === 'fresh').length,
      stale: rows.filter(r => r.freshness === 'stale').length,
      missing: rows.filter(r => r.freshness === 'missing').length,
      records: rows.length,
      reachable: nodes.filter(n => n.reachable === true).length,
      observed: sessions.filter(s => s.live === 'yes').length,
      connected: pools.filter(p => p.connected === true).length,
      stalled: work.filter(w => w.state === 'stalled').length,
      unknownWork: work.filter(w => w.state === 'unknown').length,
    };
    return { nodes, pools, sessions, work, coverage };
  }

  // Each instance is pinned to a single source. A new connection supersedes the
  // previous callback without resetting the last accepted revision or clock.
  function create({ kind, source }) {
    if (!kinds.includes(kind) || !slot(source)) throw new TypeError('Invalid observatory scope');
    let active = null;
    let highWater = 0;
    let lastTime = 0;
    let lastStamp = 0;
    let current = null;
    let state = 'disconnected';

    function hide(reason) {
      current = null;
      state = reason;
      return reason;
    }

    function advance(now) {
      if (!time(now) || now < lastTime) {
        hide('invalid-clock');
        return false;
      }
      lastTime = now;
      if (current && now - current.observedAt > MAX_AGE_MS) hide('stale');
      return true;
    }

    function connect() {
      const key = {};
      active = key;
      hide('awaiting');
      return Object.freeze({
        receive(text, now) {
          if (active !== key) return 'superseded';
          let data;
          try {
            data = parse(text);
            if (data && kinds.includes(data.kind) && slot(data.source) &&
                (data.kind !== kind || data.source !== source)) return 'foreign';
            validate(data);
          } catch {
            return hide('invalid');
          }
          if (!advance(now)) return state;
          if (data.revision < highWater) return 'older';
          if (data.revision === highWater) {
            if (!current) return 'retired';
            if (JSON.stringify(data) === JSON.stringify(current)) return 'duplicate';
            return hide('conflict');
          }
          if (data.observedAt > now || data.observedAt < lastStamp) return hide('invalid-clock');
          if (now - data.observedAt > MAX_AGE_MS) return hide('stale');
          current = data;
          highWater = data.revision;
          lastStamp = data.observedAt;
          state = 'fresh';
          return 'accepted';
        },
        close() {
          if (active !== key) return 'superseded';
          active = null;
          return hide('disconnected');
        },
      });
    }

    function read(now) {
      advance(now);
      const rows = current ? project(current, now) : { nodes: [], sessions: [], pools: [], work: [], coverage: null };
      return freeze({
        kind, source, authority: 'none', state, revision: highWater || null,
        ageMs: current ? now - current.observedAt : null,
        ...rows,
      });
    }

    return Object.freeze({ connect, read });
  }

  return Object.freeze({ SCHEMA, MAX_AGE_MS, MAX_BYTES, create, decode });
})();

if (typeof module === 'object' && module.exports) module.exports = FleetObservatory;
