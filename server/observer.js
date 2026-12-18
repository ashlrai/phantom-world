import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import { projectObservation, unavailable } from './phantom.js';

const MAX_BYTES = 256 * 1024;

// Regular file only. No URL, shell, provider, home-directory scan or write.
export async function readBounded(path, max = MAX_BYTES) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > max) throw Error('Invalid observation file.');
    const bytes = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    if (bytesRead !== stat.size) throw Error('Observation changed during read.');
    return bytes.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

export function decodeObservation(bytes, publicKey) {
  if (bytes.length > MAX_BYTES) throw Error('Input too large.');
  const wrapper = JSON.parse(bytes.toString('utf8'));
  if (!publicKey) {
    if (wrapper?.schema !== 'phantom-world.observe.v1') throw Error('Unknown schema.');
    return wrapper;
  }
  if (
    wrapper?.schema !== 'phantom-world.signed.v1' ||
    typeof wrapper.payload !== 'string' ||
    typeof wrapper.signature !== 'string' ||
    !/^[\w-]+$/.test(wrapper.payload) ||
    !/^[\w-]{86}$/.test(wrapper.signature) ||
    publicKey.asymmetricKeyType !== 'ed25519'
  )
    throw Error('Invalid envelope.');
  const payload = Buffer.from(wrapper.payload, 'base64url');
  const signature = Buffer.from(wrapper.signature, 'base64url');
  if (
    signature.toString('base64url') !== wrapper.signature ||
    payload.toString('base64url') !== wrapper.payload ||
    !verify(null, payload, publicKey, signature)
  )
    throw Error('Untrusted observation.');
  return JSON.parse(payload.toString('utf8'));
}

const sha = (data) => createHash('sha256').update(data).digest('hex');

// Retain only rollback guards. A saved mark can reject an older observation,
// but cannot reconstruct any execution, check, capacity or publication.
function makeMark(candidate, observedAt, bytes) {
  const { jobId, repo, attempt, head, claimId } = candidate.subject;
  return {
    revision: candidate.revision,
    observedAt,
    digest: sha(bytes),
    job: sha(JSON.stringify([repo, jobId])),
    attempt,
    scope: sha(JSON.stringify([head, claimId])),
  };
}

function rollsBack(prior, next) {
  if (!prior) return false;
  if (next.revision < prior.revision || next.observedAt < prior.observedAt) return true;
  if (next.revision === prior.revision && next.digest !== prior.digest) return true;
  return (
    next.job === prior.job &&
    (next.attempt < prior.attempt || (next.attempt === prior.attempt && next.scope !== prior.scope))
  );
}

export function observer({ read, publicKey, now = Date.now, watermark }) {
  let value = null,
    busy = false,
    prior = watermark?.read();
  const pin = randomBytes(24).toString('base64url');
  return {
    pin,
    async refresh() {
      if (busy) return;
      busy = true;
      try {
        const bytes = await read();
        const candidate = decodeObservation(bytes, publicKey);
        const projection = projectObservation(candidate, now(), Boolean(publicKey));
        if (projection.source === 'unavailable') {
          value = null;
          return;
        }
        const next = makeMark(candidate, projection.observedAt, bytes);
        if (rollsBack(prior, next)) {
          value = null;
          return;
        }
        if (prior?.digest !== next.digest) watermark?.write(next);
        value = candidate;
        prior = next;
      } catch {
        value = null;
      } finally {
        busy = false;
      }
    },
    snapshot() {
      if (!value) return unavailable();
      return projectObservation(value, now(), Boolean(publicKey));
    },
  };
}

export async function fileObserver(path, keyPath, watermark) {
  let publicKey;
  if (keyPath) {
    const pem = (await readBounded(keyPath, 8192)).toString('ascii');
    if (!pem.startsWith('-----BEGIN PUBLIC KEY-----')) throw Error('Expected a public key.');
    publicKey = createPublicKey(pem);
    if (publicKey.asymmetricKeyType !== 'ed25519') throw Error('Expected an Ed25519 public key.');
  }
  return observer({ read: () => readBounded(path), publicKey, watermark });
}
