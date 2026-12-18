// Shared by the file:// demo and Node. No DOM, capabilities, or persistent state.
const FactoryCharter = (() => {
  'use strict';

  const goals = Object.freeze(['fix-bug', 'add-feature', 'write-docs']);
  const repositories = Object.freeze(['loom-demo/beacon', 'loom-demo/parcel', 'loom-demo/spindle']);
  const limit = 100;
  const maxBytes = 4096;

  function requireValue(valid, message) {
    if (!valid) throw new TypeError(message);
  }

  // Inspect own data properties only. Never consult a getter, iterator, or toJSON on a record.
  function fields(value, keys, label, list = false) {
    const valid = value !== null && typeof value === 'object' &&
      (list ? Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype
            : !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype);
    const message = label + ' must contain only ' + keys.join(', ') + '.';
    requireValue(valid && Reflect.ownKeys(value).length === keys.length, message);
    return keys.map((key) => {
      const property = Object.getOwnPropertyDescriptor(value, key);
      requireValue(property && Object.hasOwn(property, 'value') &&
        (property.enumerable || (list && key === 'length')), message);
      return property.value;
    });
  }

  function normalize(input) {
    const [kind, version, goal, scope, compute] = fields(
      input, ['kind', 'version', 'goal', 'scope', 'compute'], 'A charter',
    );
    requireValue(kind === 'factory-workshop' && version === 1, 'Expected a Factory Workshop v1 charter.');
    requireValue(goals.includes(goal), 'Choose a listed goal.');
    const [repos] = fields(scope, ['repositories'], 'Scope');
    requireValue(Array.isArray(repos) && repos.length >= 1 && repos.length <= repositories.length,
      'Enroll between one and three sample repositories.');
    const keys = Array.from({ length: repos.length }, (_, i) => String(i));
    const enrolled = fields(repos, [...keys, 'length'], 'The repository list', true).slice(0, -1);
    requireValue(enrolled.every((repo) => repositories.includes(repo)), 'Use only the listed sample repositories.');
    requireValue(new Set(enrolled).size === enrolled.length, 'Enroll each repository only once.');
    const [mode, units] = fields(compute, ['mode', 'units'], 'Compute');
    requireValue(mode === 'local-simulation', 'Only local simulation is supported.');
    requireValue(Number.isSafeInteger(units) && units >= 1 && units <= limit,
      'Reserve a whole number from 1 to 100.');
    return {
      kind, version, goal,
      scope: { repositories: enrolled.sort() },
      compute: { mode, units },
    };
  }

  function describe(goal, repos, units) {
    return normalize({
      kind: 'factory-workshop', version: 1, goal,
      scope: { repositories: repos }, compute: { mode: 'local-simulation', units },
    });
  }

  function serialize(input) {
    return JSON.stringify(normalize(input), null, 2) + '\n';
  }

  function parse(text) {
    requireValue(typeof text === 'string' && text.length <= maxBytes &&
      new TextEncoder().encode(text).length <= maxBytes, 'Use JSON up to 4 KiB.');
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      throw new TypeError('Check the JSON syntax and try again.');
    }
    // JSON.parse keeps only the last duplicate and can round near-integers.
    // Scan complete tokens after syntax validation. All v1 member names are globally unique.
    const seen = new Set();
    for (const [token, colon] of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g)) {
      if (colon) {
        const key = JSON.parse(token.slice(0, -1));
        requireValue(!seen.has(key), 'Remove duplicate JSON fields.');
        seen.add(key);
      } else if (!token.startsWith('"')) {
        requireValue(/^\d+$/.test(token), 'Use whole numbers without decimals or exponents.');
      }
    }
    return normalize(value);
  }

  return Object.freeze({ goals, repositories, limit, maxBytes, describe, parse, serialize });
})();

if (typeof module === 'object' && module.exports) module.exports = FactoryCharter;
