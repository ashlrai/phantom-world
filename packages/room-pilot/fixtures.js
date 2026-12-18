import { spawnSync } from 'node:child_process';
import { createPrivateKey, generateKeyPairSync, X509Certificate } from 'node:crypto';
import fs, { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

function privateText(dir, file) {
  const path = join(dir, file);
  const s = fs.lstatSync(path);
  if (
    !s.isFile() ||
    s.nlink !== 1 ||
    s.size > 4096 ||
    (process.getuid && (s.uid !== process.getuid() || s.mode & 0o077))
  )
    throw Error('Expected private pilot file.');
  return readFileSync(path, 'utf8');
}

export function readPrivate(dir, file) {
  return JSON.parse(privateText(dir, file));
}

// Only system installation paths. Never search PATH, the working directory
// or a caller-supplied prefix, even if the preferred installation is absent.
function issuerExecutable() {
  const locations =
    process.platform === 'win32'
      ? ['C:\\Program Files\\OpenSSL\\bin\\openssl.exe', 'C:\\Program Files\\OpenSSL-Win64\\bin\\openssl.exe']
      : ['/usr/bin/openssl'];
  const executable = locations.find((file) => fs.lstatSync(file, { throwIfNoEntry: false })?.isFile());
  if (!executable) throw Error('No supported system OpenSSL installation.');
  return executable;
}

// A fresh server leaf per scratch fixture. No CA key, system trust changes,
// shell, user-supplied OpenSSL flags or private key on the command line.
function issueLeaf(dir) {
  const executable = issuerExecutable();
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  writePrivate(dir, 'transport.pem', privateKey.export({ type: 'pkcs8', format: 'pem' }));
  // Use a standalone config rather than platform-specific defaults, stdin
  // filename conventions or the newer -addext command-line extension.
  writePrivate(
    dir,
    'loopback.cnf',
    `[req]
prompt = no
distinguished_name = name
x509_extensions = leaf
[name]
CN = Room pilot
[leaf]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = IP:127.0.0.1
`,
  );
  const result = spawnSync(
    executable,
    ['req', '-config', 'loopback.cnf', '-new', '-x509', '-key', 'transport.pem', '-sha256', '-days', '2'],
    { cwd: dir, env: { PATH: dirname(executable) }, shell: false, timeout: 10000 },
  );
  if (result.status !== 0) throw Error('OpenSSL required.');
  writePrivate(dir, 'loopback.pem', result.stdout);
  transport(dir);
}

export function transport(dir) {
  const cert = new X509Certificate(privateText(dir, 'loopback.pem'));
  const key = privateText(dir, 'transport.pem');
  const now = Date.now();
  if (
    cert.ca ||
    cert.subjectAltName !== 'IP Address:127.0.0.1' ||
    !cert.checkPrivateKey(createPrivateKey(key)) ||
    !cert.verify(cert.publicKey) ||
    !(cert.validFromDate.getTime() <= now && now < cert.validToDate.getTime())
  )
    throw Error('Invalid or expired pilot certificate.');
  return { key, cert: cert.toString(), minVersion: 'TLSv1.3' };
}

// Explicit, offline only. Never adopt a supplied room or add a seat on login.
// Publish the pilot marker last. An interrupted init cannot become a pilot.
export function init(dir, extra = false) {
  mkdirSync(dir, { mode: 0o700 });
  issueLeaf(dir);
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
  const s = fs.lstatSync(dir);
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
