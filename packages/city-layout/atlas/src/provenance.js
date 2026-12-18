import { catalog, lock } from './catalog.js';
import { archive } from './archive.js';

export const CATALOG_DIGEST = '989ea6ff8b2019012173deaeb7e4fc2da48621c1f7195564f93cf4af04120f8f';
export const REVIEW_DIGEST = '4881e891b85d915b4d2fe05de1940b40615a9d0b0b82f7c2d43e036a588c6dc4';
export const REPLAY_DIGEST = '7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919';

export async function digest(value) {
  if (typeof value !== 'string' || value.length > 65536) throw new TypeError('Invalid verification input');
  if (!globalThis.crypto?.subtle) throw new Error('Local Web Crypto is required for the fixture check');
  const bytes = new TextEncoder().encode(value);
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyCatalog(text = JSON.stringify(catalog)) {
  if (await digest(text) !== CATALOG_DIGEST || await digest(JSON.stringify(catalog.review)) !== REVIEW_DIGEST) {
    throw new Error('Synthetic fixture checksum mismatch');
  }
  return lock({
    kind: 'synthetic', sourceId: catalog.sourceId, version: catalog.version,
    digest: CATALOG_DIGEST, reviewDigest: REVIEW_DIGEST, integrity: 'matched'
  });
}

// Optional, read-only public context. Hash first, then expose only allowlisted facts.
export async function readPublicCheck(text = archive) {
  if (await digest(text) !== REPLAY_DIGEST) throw new Error('Public tape checksum mismatch');
  const record = JSON.parse(text);
  return lock({
    kind: 'public-replay',
    source: 'ashlrai/phantom-world',
    pin: '0431221ef0f8bcbb4b8ff5e976ae141dc1919fe8',
    file: 'fixtures/phantom-14518.json',
    gitBlob: '7e42611d85b1c5c6f3554f98b4192dd68da19862',
    digest: REPLAY_DIGEST,
    repository: record.repo, pr: record.pr, job: record.check.id, head: record.check.head_sha,
    result: record.check.conclusion, at: record.check.completed_at,
    authority: 'historical-reference-only'
  });
}
