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

export function observer({ read, publicKey, now = Date.now }) {
  let value = null,
    high = 0,
    stamp = 0,
    hash = null,
    busy = false,
    prior = null;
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
        const digest = createHash('sha256').update(bytes).digest('hex');
        if (
          projection.source === 'unavailable' ||
          candidate.revision < high ||
          (candidate.revision === high && digest !== hash) ||
          projection.observedAt < stamp
        ) {
          value = null;
          return;
        }
        if (
          prior &&
          candidate.subject.jobId === prior.jobId &&
          candidate.subject.repo === prior.repo &&
          (candidate.subject.attempt < prior.attempt ||
            (candidate.subject.attempt === prior.attempt &&
              (candidate.subject.head !== prior.head || candidate.subject.claimId !== prior.claimId)))
        ) {
          value = null;
          return;
        }
        value = candidate;
        high = candidate.revision;
        stamp = projection.observedAt;
        hash = digest;
        prior = candidate.subject;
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

export async function fileObserver(path, keyPath) {
  let publicKey;
  if (keyPath) {
    const pem = (await readBounded(keyPath, 8192)).toString('ascii');
    if (!pem.startsWith('-----BEGIN PUBLIC KEY-----')) throw Error('Expected a public key.');
    publicKey = createPublicKey(pem);
    if (publicKey.asymmetricKeyType !== 'ed25519') throw Error('Expected an Ed25519 public key.');
  }
  return observer({ read: () => readBounded(path), publicKey });
}
