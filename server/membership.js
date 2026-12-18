import { createHash, randomBytes } from 'node:crypto';
import { shells, suits, tints } from '../public/map.js';
import { check, exact } from './shift.js';

export const token = () => randomBytes(32).toString('base64url');

export function verifier(secret) {
  check(typeof secret === 'string' && /^[A-Za-z0-9_-]{43}$/.test(secret), 'Member key required.', 401);
  return createHash('sha256').update('phantom-world/member/v1\0').update(secret).digest('hex');
}

export function profile(p) {
  exact(p, 'name', 'chief', 'shell', 'tint', 'suit');
  for (const name of [p.name, p.chief]) {
    check(
      typeof name === 'string' &&
        /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,15}$/u.test(name) &&
        name.trim() === name,
      'Use 1–16 letters or numbers for each name.',
    );
  }
  check(shells.includes(p.shell) && suits.includes(p.suit) && tints.includes(p.tint), 'Invalid outfit.');
  return { name: p.name, chief: p.chief, shell: p.shell, tint: p.tint, suit: p.suit };
}

export function distinct(host, guest) {
  check(
    guest.name.normalize('NFKC').toLowerCase() !== host.name.normalize('NFKC').toLowerCase(),
    'Choose a different callsign from the other player.',
    409,
  );
}

// Only a verifier from local provisioning can name a durable room or seat.
// Profiles are cosmetic. HTTP requests never supply a room ID, role or subject.
export class Membership {
  #directory = new Map();

  register(room, members) {
    check(members.length === 2 && members[0].seat === 0 && members[1].seat === 1);
    check(!members[1].profile || members[0].profile);
    for (const { seat, digest } of members) {
      check(/^[a-f0-9]{64}$/.test(digest) && !this.#directory.has(digest));
      this.#directory.set(digest, { room, seat });
    }
  }

  identify(secret) {
    const digest = verifier(secret);
    const item = this.#directory.get(digest);
    check(item, 'Unknown member key.', 401);
    return { ...item, digest };
  }

  revoke(room) {
    for (const [digest, entry] of this.#directory) {
      if (entry.room === room) this.#directory.delete(digest);
    }
  }
}
