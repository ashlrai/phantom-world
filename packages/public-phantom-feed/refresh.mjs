import { empty, select, subject } from './contract.mjs';

const maximum = 256 * 1024;

async function body(response) {
  if (!response.body || Number(response.headers.get('content-length')) > maximum) throw Error();
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maximum) throw Error();
    chunks.push(chunk);
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
}

// One GET only. Never follow response links, accept another target, retry or print upstream text.
export async function refresh() {
  const reject = reason => empty('github-public', Date.now(), reason);
  let response;
  try {
    response = await fetch(subject.api, {
      method: 'GET', redirect: 'manual', credentials: 'omit', cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'phantom-world-public-ci',
        'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(12_000),
    });
    const { headers, status } = response;
    if (status === 429 || (status === 403 &&
        (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after'))))
      return reject('rate-limited');
    if (status === 403) return reject('forbidden');
    if (status === 404 || status === 410) return reject('missing');
    if (status >= 300 && status < 400) return reject('redirect');
    if (status !== 200) return reject('unavailable');
    if (!/^application\/json(?:;|$)/i.test(headers.get('content-type') ?? '')) return reject('invalid');
    const responseAt = Date.parse(headers.get('date') ?? '');
    const age = headers.get('age');
    if (age !== null && (!/^\d+$/.test(age) || Number(age) >= 60)) return reject('stale');
    let data;
    try { data = await body(response); } catch { return reject('invalid'); }
    return select(data, Date.now(), responseAt, 'github-public');
  } catch {
    return reject('unavailable');
  } finally {
    if (response?.body && !response.bodyUsed) await response.body.cancel().catch(() => {});
  }
}
