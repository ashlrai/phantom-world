// Node-only, single-purpose GitHub metadata reader. No request occurs at import.
import { performance } from 'node:perf_hooks';
import { Buffer } from 'node:buffer';

const API = 'https://api.github.com/repos/ashlrai/phantom/releases';
const LATEST = API + '/latest';
const TAG_PAGE = 'https://github.com/ashlrai/phantom/releases/tag/';
const MAX_BYTES = 256 * 1024;
const DEADLINE_MS = 8_000;
const TTL_MS = 60_000;
const stable = /^v(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}$/;
const time = n => Number.isSafeInteger(n) && n > 0 && n <= 8_640_000_000_000_000 - TTL_MS;
const common = {
  schema: 'phantom-world.public-release.v1', origin: 'github-public', authority: 'none',
  repo: 'ashlrai/phantom', source: LATEST,
};

function unknown(reason, observedAt = null) {
  return Object.freeze({
    ...common, state: 'unknown', reason, observedAt: time(observedAt) ? observedAt : null,
    responseAt: null, expiresAt: null, release: null,
  });
}

// JSON.parse checks syntax first. Reject duplicate keys (including escaped equivalents),
// excessive depth and ambiguous numeric representations of GitHub IDs.
function decode(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const raw = JSON.parse(text);
  const scope = [];
  for (const [token, colon] of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}[\]]|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g)) {
    if (token === '{' || token === '[') {
      if (scope.length >= 24) return null;
      scope.push(new Set());
    } else if (token === '}' || token === ']') scope.pop();
    else if (colon) {
      const key = JSON.parse(token.slice(0, -1));
      if (scope.at(-1).has(key)) return null;
      scope.at(-1).add(key);
    } else if (!token.startsWith('"') && !/^-?\d+$/.test(token)) return null;
  }
  return raw;
}

async function json(response) {
  const length = response.headers.get('content-length');
  if (!response.body || (length !== null && (!/^\d{1,9}$/.test(length) || Number(length) > MAX_BYTES)))
    return null;
  const buffer = Buffer.alloc(MAX_BYTES);
  let size = 0;
  for await (const part of response.body) {
    if (part.byteLength > MAX_BYTES - size) return null;
    buffer.set(part, size);
    size += part.byteLength;
  }
  return decode(buffer.subarray(0, size));
}

function utc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return NaN;
  const t = Date.parse(value);
  return time(t) && new Date(t).toISOString().replace('.000Z', 'Z') === value ? t : NaN;
}

function select(raw, responseAt, observedAt) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { id, tag_name: tag } = raw;
  if (!Number.isSafeInteger(id) || id < 1 || raw.url !== API + '/' + id ||
      raw.draft !== false || raw.prerelease !== false ||
      typeof tag !== 'string' || tag.length > 30 || !stable.test(tag) ||
      raw.html_url !== TAG_PAGE + tag) return null;
  const createdAt = utc(raw.created_at);
  const publishedAt = utc(raw.published_at);
  if (!time(createdAt) || !time(publishedAt) || createdAt > publishedAt ||
      publishedAt > Math.min(responseAt, observedAt)) return null;
  return Object.freeze({ id, tag, publishedAt, page: TAG_PAGE + tag });
}

async function request(signal, clock) {
  const fail = reason => unknown(reason, clock().wall);
  let response;
  try {
    response = await fetch(LATEST, {
      method: 'GET', credentials: 'omit', redirect: 'manual', cache: 'no-store', signal,
      headers: {
        Accept: 'application/vnd.github+json', 'User-Agent': 'phantom-world-public-release',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
  } catch { return fail('unavailable'); }

  const { status, headers } = response;
  if (response.redirected || response.url !== LATEST || (status >= 300 && status < 400))
    return fail('redirect');
  if (status === 429 || (status === 403 &&
      (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after'))))
    return fail('rate-limited');
  if (status === 404 || status === 410) return fail('missing');
  if (status !== 200) return fail('unavailable');
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers.get('content-type') ?? ''))
    return fail('invalid');
  const date = headers.get('date');
  const responseAt = Date.parse(date ?? '');
  const age = headers.get('age') ?? '0';
  const received = clock();
  if (!time(responseAt) || new Date(responseAt).toUTCString() !== date ||
      responseAt > received.wall + 5000 || !/^(?:0|[1-9][0-9]{0,9})$/.test(age))
    return fail('invalid-clock');
  const expiresAt = Math.min(received.wall - Number(age) * 1000, responseAt) + TTL_MS;
  if (received.wall >= expiresAt) return fail('stale');

  let raw;
  try { raw = await json(response); } catch { return fail('invalid'); }
  const observedAt = clock().wall;
  if (observedAt >= expiresAt) return fail('stale');
  const release = select(raw, responseAt, observedAt);
  if (!release) return fail('invalid');
  return Object.freeze({
    ...common, state: 'observed', reason: null, observedAt, responseAt, expiresAt, release,
  });
}

export function createReleaseReader() {
  if (arguments.length) throw new TypeError('No configuration accepted');
  let current = unknown('missing');
  let flight = null;
  let lastWall = 0;
  let lastMono = 0;
  let deadline = 0;
  let badClock = false;

  function clock() {
    const wall = Date.now();
    const mono = performance.now();
    if (!time(wall) || wall < lastWall || !Number.isFinite(mono) || mono < lastMono) badClock = true;
    lastWall = wall;
    lastMono = mono;
    return { wall, mono };
  }

  function read() {
    const { wall, mono } = clock();
    if (badClock) current = unknown('invalid-clock');
    else if (current.release && (wall >= current.expiresAt || mono >= deadline))
      current = unknown('stale', current.observedAt);
    return current;
  }

  async function once() {
    current = unknown('refreshing');
    const start = clock();
    if (badClock) return read();
    const controller = new AbortController();
    let timer;
    try {
      const timeout = new Promise(resolve => {
        timer = setTimeout(() => resolve(unknown('timeout', clock().wall)), DEADLINE_MS);
      });
      const row = await Promise.race([request(controller.signal, clock), timeout]);
      const end = clock();
      if (end.mono - start.mono >= DEADLINE_MS || end.wall - start.wall >= DEADLINE_MS)
        current = unknown('timeout', end.wall);
      else {
        current = row;
        // Start the monotonic cap at request start so a stalled wall clock cannot extend the read.
        deadline = start.mono + Math.min(TTL_MS, row.expiresAt - end.wall);
      }
    } catch { current = unknown('unavailable', clock().wall); }
    finally {
      clearTimeout(timer);
      controller.abort();
    }
    return read();
  }

  function refresh() {
    if (arguments.length) throw new TypeError('No selectors accepted');
    if (!flight) flight = once().finally(() => { flight = null; });
    return flight;
  }
  return Object.freeze({ read, refresh });
}
