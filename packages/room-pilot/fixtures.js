import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifier } from '../../server/membership.js';
import { openStore } from '../../server/store.js';

const teams = [
  ['rook', 'dawn'],
  ['fern', 'ash'],
];
const issuer = 'local-synthetic-v1';

export function writePrivate(dir, file, data) {
  writeFileSync(join(dir, file), data, { flag: 'wx', mode: 0o600, flush: true });
}

export function readPrivate(dir, file) {
  const path = join(dir, file);
  const s = lstatSync(path);
  if (
    !s.isFile() ||
    s.nlink !== 1 ||
    s.size > 4096 ||
    (process.getuid && (s.uid !== process.getuid() || s.mode & 0o077))
  )
    throw Error('Expected private pilot file.');
  return JSON.parse(readFileSync(path, 'utf8'));
}

// Explicit, offline only. Never adopt a supplied room or add a seat on login.
// Publish the pilot marker last. An interrupted init cannot become a pilot.
export function init(dir, extra = false) {
  mkdirSync(dir, { mode: 0o700 });
  const store = openStore(dir, { provision: true });
  const grants = [];
  try {
    for (const team of teams.slice(0, extra ? 2 : 1)) {
      store.provision(({ id, keys }) => {
        for (const [seat, subject] of team.entries()) {
          writePrivate(dir, subject + '.key', keys[seat] + '\n');
          grants.push({ subject, room: id, seat, digest: verifier(keys[seat]) });
        }
        return true;
      });
    }
  } finally {
    store.close();
  }
  writePrivate(dir, 'pilot.json', JSON.stringify({ issuer, grants }));
}

export function readFixture(dir) {
  const s = lstatSync(dir);
  if (!s.isDirectory() || (process.getuid && (s.uid !== process.getuid() || s.mode & 0o077)))
    throw Error('Expected private pilot directory.');
  const fixture = readPrivate(dir, 'pilot.json');
  const grants = fixture?.grants;
  if (fixture?.issuer !== issuer || !Array.isArray(grants) || ![2, 4].includes(grants.length))
    throw Error('Unknown fixture.');
  return grants;
}

// Internal boundary only. Never deserialize a principal from the request.
// The local authenticator below supplies both fields. A future identity
// adapter would need its own verified session and seat authorization.
export function allows(grant, principal) {
  return (
    principal?.issuer === issuer && typeof grant?.subject === 'string' && principal.subject === grant.subject
  );
}

export function directory(grants, store) {
  const rooms = new Map(store.load().map((row) => [row.id, row]));
  const identities = new Map();
  const active = new Map();
  for (const [index, grant] of grants.entries()) {
    const { subject, room, seat, digest } = grant;
    if (
      seat !== index % 2 ||
      subject !== teams[Math.floor(index / 2)][seat] ||
      typeof room !== 'string' ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(room) ||
      (seat === 1 && grants[index - 1].room !== room) ||
      (index === 2 && room === grants[0].room) ||
      !/^[a-f0-9]{64}$/.test(digest) ||
      identities.has(digest)
    )
      throw Error('Invalid pilot grant.');
    const saved = rooms.get(room);
    if (!saved) continue; // A deliberately closed pair stays closed.
    if (saved.members[seat]?.digest !== digest) throw Error('Seat changed.');
    identities.set(digest, { issuer, subject });
    active.set(subject, { subject, room, seat });
  }
  if (!active.size || active.size !== rooms.size * 2) throw Error('Missing or unrelated rooms.');
  return {
    active,
    observeRoom: grants[0].room,
    // Local simulation only. Each individual proof identifies one subject.
    // The saved-room handler independently checks the original bearer.
    authenticate(authorization) {
      const proof = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization)?.[1];
      return proof ? identities.get(verifier(proof)) : undefined;
    },
  };
}
