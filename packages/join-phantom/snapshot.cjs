// Data boundary for local files. Only fixed states, aggregate counts and timestamps leave this module.
const Snapshot = (() => {
  'use strict';

  const MAX_BYTES = 256 * 1024;
  const FRESH_MS = 15 * 60 * 1000;
  const invalid = Object.freeze({ kind: 'invalid' });
  const missing = Object.freeze({ kind: 'missing' });

  function check(ok) {
    if (!ok) throw new TypeError('Unsupported snapshot');
  }

  function fields(value, required, optional = []) {
    check(value && typeof value === 'object' && !Array.isArray(value));
    check(required.every((key) => Object.hasOwn(value, key)));
    check(Object.keys(value).every((key) => required.includes(key) || optional.includes(key)));
  }

  function list(value) {
    check(Array.isArray(value) && value.length <= 64);
    return value;
  }

  function count(value) {
    check(Number.isSafeInteger(value) && value >= 0);
    return value;
  }

  function strings(obj, keys) {
    for (const key of keys) {
      if (Object.hasOwn(obj, key)) check(typeof obj[key] === 'string' && obj[key].length <= 4096);
    }
  }

  // JSON.parse checks syntax but collapses duplicate keys. Scan complete string
  // tokens in the original JSON so escaped duplicates cannot mask a blocker.
  function uniqueKeys(text) {
    const stack = [];
    for (const [token, colon] of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}\[\]]|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g)) {
      if (token === '{' || token === '[') {
        check(stack.length < 24);
        stack.push(new Set());
      } else if (token === '}' || token === ']') {
        stack.pop();
      } else if (colon) {
        const keys = stack.at(-1);
        const key = JSON.parse(token.slice(0, -1));
        check(!keys.has(key) && !['__proto__', 'prototype', 'constructor'].includes(key));
        keys.add(key);
      } else if (!token.startsWith('"')) {
        check(Number.isFinite(Number(token)));
        if (Number.isInteger(Number(token))) check(/^-?\d+$/.test(token));
      }
    }
  }

  function capacity(value, pools, blocked, issues) {
    fields(value, ['lanes', 'busy', 'free']);
    const lanes = count(value.lanes);
    const busy = count(value.busy);
    const free = count(value.free);
    check(busy <= lanes && free === lanes - busy);
    if (pools !== undefined) {
      let total = 0;
      let active = 0;
      for (const pool of list(pools)) {
        fields(pool, ['available', 'laneCapacity', 'lanesBusy'], ['id', 'provider', 'reason']);
        strings(pool, ['id', 'provider', 'reason']);
        check(typeof pool.available === 'boolean' && count(pool.lanesBusy) <= count(pool.laneCapacity));
        if (pool.available) {
          total += pool.laneCapacity;
          active += pool.lanesBusy;
        } else check(issues > 0);
      }
      check(total === lanes && active === busy);
      check(!pools.length || lanes > 0 || blocked);
    }
    return { lanes, free };
  }

  function validateOptionalEvidence(s, blocked, issues) {
    if (s.node !== undefined) {
      const identity = ['id', 'hostname', 'platform', 'arch', 'release'];
      fields(s.node, [], identity);
      strings(s.node, identity);
    }
    if (s.grants !== undefined) {
      for (const grant of list(s.grants)) {
        fields(grant, ['granted'], ['name', 'required']);
        strings(grant, ['name']);
        check(typeof grant.granted === 'boolean');
        check(grant.required === undefined || typeof grant.required === 'boolean');
        if (!grant.granted) check(grant.required === false ? issues > 0 : blocked);
      }
    }
    if (s.cli !== undefined) {
      for (const cli of list(s.cli)) {
        fields(cli, ['status'], ['id', 'label', 'detail']);
        strings(cli, ['id', 'label', 'detail']);
        check(['pass', 'warn', 'fail'].includes(cli.status));
        if (cli.status === 'fail') check(blocked);
        if (cli.status === 'warn') check(issues > 0);
      }
    }
    if (s.laneTriage !== undefined) {
      for (const lane of list(s.laneTriage)) {
        fields(lane, ['state'], ['id', 'path']);
        strings(lane, ['id', 'path']);
        check(['healthy', 'idle', 'stalled', 'guardrail-stall'].includes(lane.state));
        if (lane.state.endsWith('stall') || lane.state === 'stalled') check(issues > 0);
      }
    }
  }

  function node(s, now) {
    fields(s, ['schema', 'schemaVersion', 'generatedAt', 'status', 'capacity', 'blockers'],
      ['node', 'grants', 'cli', 'pools', 'laneTriage']);
    check(s.schema === 'phantom.node-readiness' && s.schemaVersion === 1);
    check(typeof s.generatedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s.generatedAt));
    const timestamp = Date.parse(s.generatedAt);
    check(Number.isSafeInteger(timestamp) && timestamp <= now);
    check(new Date(timestamp).toISOString() === s.generatedAt.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z'));
    let blocking = 0;
    for (const issue of list(s.blockers)) {
      fields(issue, ['severity'], ['id', 'detail', 'fix']);
      strings(issue, ['id', 'detail', 'fix']);
      check(['blocking', 'warning'].includes(issue.severity));
      if (issue.severity === 'blocking') blocking++;
    }
    const issues = s.blockers.length;
    const status = blocking ? 'blocked' : issues ? 'degraded' : 'ready';
    // Upstream caps the blocker array. A truncated list cannot establish a clean bill of health.
    check(s.status === status || (s.status === 'blocked' && issues === 64));
    const blocked = s.status === 'blocked';
    validateOptionalEvidence(s, blocked, issues);
    const totals = capacity(s.capacity, s.pools, blocked, issues);
    return Object.freeze({ kind: 'node', status: s.status, timestamp, blocking, warnings: issues - blocking, ...totals });
  }

  // These pinned status fields are intentionally opaque. None is rendered, executed or retained.
  const privateFields = [
    'repo', 'repoUrl', 'plan', 'workDiscovery', 'readiness', 'nodeJoin', 'guide', 'guideUrl', 'today',
    'localNodes', 'nodePool', 'localNodesStore', 'installedClis', 'capsHint', 'autoCapsHint',
    'localLanes', 'localLaneInit', 'git', 'gitVersion', 'gitIdentity', 'gitSigning', 'npm', 'pnpm',
    'pnpmVersion', 'npmRegistry', 'githubGit', 'githubApi', 'ghAuth', 'ghScopes', 'ghFork', 'ghLogin',
    'providerSignIn', 'providerLogin', 'runtime', 'phm', 'checkout', 'gitRepo', 'tree', 'upstreamRemote',
    'forkRemote', 'pushAuth', 'originSync', 'memory', 'disk', 'capacity', 'nextStep',
  ];
  const groups = [
    ['tools', ['runtime', 'git', 'npm', 'deps', 'phm']],
    ['checkout', ['checkout', 'gitRepo', 'tree', 'upstreamRemote', 'forkRemote', 'originSync']],
    ['connection', ['githubGit', 'githubApi', 'npmRegistry']],
    ['account', ['ghAuth', 'ghScopes', 'ghFork', 'pushAuth', 'gitIdentity', 'gitSigning']],
    ['resources', ['memory', 'disk']],
  ];

  function contributor(s) {
    fields(s, ['schemaVersion', 'command', 'verb', 'readOnly', 'enrolled', 'broker', 'blockers'], privateFields);
    check(s.verb === 'status' && s.broker === 'not-deployed' && s.enrolled === false);
    if (s.repo !== undefined) check(s.repo === 'ashlrai/phantom');
    if (s.repoUrl !== undefined) check(s.repoUrl === 'https://github.com/ashlrai/phantom');
    let first = 'none';
    for (const blocker of list(s.blockers)) {
      fields(blocker, ['verdict'], ['fix']);
      strings(blocker, ['fix']);
      const group = groups.find(([, names]) => names.includes(blocker.verdict));
      check(group);
      if (first === 'none') first = group[0];
    }
    if (s.nextStep !== undefined) {
      if (!s.blockers.length) check(s.nextStep === null);
      else {
        check(typeof s.nextStep === 'string' && s.nextStep.trim().length > 0);
        if (s.blockers[0].fix !== undefined) check(s.nextStep === s.blockers[0].fix);
      }
    }
    return Object.freeze({ kind: 'contributor', blocking: s.blockers.length, first });
  }

  function parse(text, now = Date.now()) {
    if (text === undefined || text === '') return missing;
    try {
      check(typeof text === 'string' && text.length <= MAX_BYTES && Number.isSafeInteger(now));
      check(new TextEncoder().encode(text).length <= MAX_BYTES);
      const report = JSON.parse(text);
      uniqueKeys(text);
      if (report.schema === 'phantom.node-readiness') return node(report, now);
      check(report.schemaVersion === 1 && report.readOnly === true);
      if (report.command === 'contributor') return contributor(report);
      fields(report, ['schemaVersion', 'readOnly', 'command', 'readiness']);
      check(report.command === 'node readiness');
      return node(report.readiness, now);
    } catch {
      return invalid;
    }
  }

  function freshness(result, now = Date.now()) {
    if (result.kind !== 'node') return 'unknown';
    if (!Number.isSafeInteger(now) || now < result.timestamp) return 'invalid';
    return now - result.timestamp <= FRESH_MS ? 'fresh' : 'stale';
  }

  return Object.freeze({ parse, freshness, MAX_BYTES, FRESH_MS, invalid, missing });
})();
if (typeof module === 'object' && module.exports) module.exports = Snapshot;
