// Optional single-writer adapter. This module is loaded only for --room-dir
// and the provisioning CLI. Node's built-in SQLite needs no installed service.
import { DatabaseSync } from 'node:sqlite';
import { closeSync, lstatSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { newShift, readShift } from './shift.js';
import { profile, token, verifier } from './membership.js';

const schema = `
  CREATE TABLE rooms (
    id TEXT PRIMARY KEY,
    version INTEGER NOT NULL DEFAULT 0,
    progress TEXT NOT NULL
  ) STRICT;
  CREATE TABLE members (
    room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    seat INTEGER NOT NULL CHECK (seat IN (0,1)),
    digest TEXT UNIQUE NOT NULL,
    profile TEXT,
    PRIMARY KEY (room,seat)
  ) STRICT;
  CREATE TABLE receipts (
    room TEXT NOT NULL,
    id TEXT NOT NULL,
    recipient INTEGER NOT NULL,
    receipt TEXT NOT NULL,
    PRIMARY KEY (room,id),
    FOREIGN KEY(room,recipient) REFERENCES members(room,seat) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE watermarks (
    room TEXT PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
    mark TEXT NOT NULL
  ) STRICT;
  PRAGMA application_id = 1347899981;
  PRAGMA user_version = 1;
`;

function privatePath(path, directory) {
  const s = lstatSync(path);
  if (directory ? !s.isDirectory() : !s.isFile() || s.nlink !== 1) throw Error('Unexpected store path.');
  if (process.getuid && (s.uid !== process.getuid() || (s.mode & 0o077) !== 0)) {
    throw Error('Use a private directory owned by the current user.');
  }
  return s;
}

function one(result) {
  if (result.changes !== 1) throw Error('Outdated room version.');
}

// A confirmed rollback can be retried. If rollback itself fails there is
// no reliable in-process answer, especially on Node versions which lack
// db.isTransaction. Pause the writer and rebuild from disk on restart.
export function transactions(db) {
  let paused = false;
  return {
    get paused() {
      return paused;
    },
    run(fn) {
      if (paused) throw Error('Room store needs a restart.');
      db.exec('BEGIN EXCLUSIVE');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        try {
          db.exec('ROLLBACK');
        } catch {
          paused = true;
        }
        throw error;
      }
    },
  };
}

export function openStore(dir, { provision = false } = {}) {
  if (provision) mkdirSync(dir, { recursive: true, mode: 0o700 });
  privatePath(dir, true);
  const path = join(dir, 'switchyard.sqlite');
  if (provision) {
    try {
      closeSync(openSync(path, 'wx', 0o600));
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
  }
  const before = privatePath(path, false);
  const db = new DatabaseSync(path);
  const writer = transactions(db);
  try {
    // An exclusive connection prevents two divergent in-memory presence views.
    // SQLite releases the lock on process death and recovers its own hot journal.
    db.exec('PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; PRAGMA locking_mode=EXCLUSIVE;');
    writer.run(() => {
      // A first bootstrap can stop between private file creation and schema
      // commit. Only provisioning may initialize a still-empty, locked file.
      // BEGIN EXCLUSIVE can make page_count report one on a zero-byte file.
      const locked = privatePath(path, false);
      if (locked.dev !== before.dev || locked.ino !== before.ino) throw Error('Room store changed.');
      if (
        provision &&
        before.size === 0 &&
        locked.size === 0 &&
        db.prepare('PRAGMA application_id').get().application_id === 0 &&
        db.prepare('PRAGMA user_version').get().user_version === 0 &&
        !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()
      )
        db.exec(schema);
      if (
        db.prepare('PRAGMA application_id').get().application_id !== 1347899981 ||
        db.prepare('PRAGMA user_version').get().user_version !== 1
      )
        throw Error('Unknown room schema.');
      if (
        db.prepare('PRAGMA quick_check').get().quick_check !== 'ok' ||
        db.prepare('PRAGMA foreign_key_check').get()
      )
        throw Error('Room store failed inspection.');
    });
  } catch (e) {
    db.close();
    throw e;
  }

  const lookup = db.prepare('SELECT receipt FROM receipts WHERE room=? AND recipient=? AND id=?');
  function receipt(room, recipient, id) {
    const row = lookup.get(room, recipient, id);
    return row ? JSON.parse(row.receipt) : null;
  }
  const exists = db.prepare('SELECT 1 FROM rooms WHERE id=?');
  const hasRoom = (id) => Boolean(exists.get(id));
  return {
    hasRoom,
    close: () => db.close(),
    get paused() {
      return writer.paused;
    },
    provision(deliver) {
      if (!provision) throw Error('Provisioning is offline only.');
      return writer.run(() => {
        if (db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n >= 64) throw Error('Room limit reached.');
        const id = randomUUID();
        const keys = [token(), token()];
        db.prepare('INSERT INTO rooms(id,progress) VALUES (?,?)').run(
          id,
          JSON.stringify(newShift(Date.now())),
        );
        const add = db.prepare('INSERT INTO members(room,seat,digest) VALUES (?,?,?)');
        keys.forEach((key, seat) => add.run(id, seat, verifier(key)));
        const pair = { id, keys };
        // Synchronous delivery is part of provisioning. Never commit a pair
        // if the CLI couldn't hand off both keys. In-process callers may use
        // the returned pair directly.
        if (deliver !== undefined && deliver(pair) !== true) throw Error('Incomplete key delivery.');
        return pair;
      });
    },
    load() {
      const list = db.prepare('SELECT seat,digest,profile FROM members WHERE room=? ORDER BY seat');
      return db
        .prepare('SELECT id,version,progress FROM rooms')
        .all()
        .map(({ id, version, progress }) => {
          const members = list
            .all(id)
            .map((m) => ({ ...m, profile: m.profile === null ? null : profile(JSON.parse(m.profile)) }));
          const shift = readShift(JSON.parse(progress));
          if (version !== shift.revision) throw Error('Inconsistent saved revision.');
          const h = shift.handoff;
          if (h && !isDeepStrictEqual(receipt(id, h.to, h.id), h.acceptedAt === null ? null : h))
            throw Error('Inconsistent handoff.');
          return { id, version, members, shift };
        });
    },
    enroll(room, seat, digest, appearance) {
      writer.run(() =>
        one(
          db
            .prepare('UPDATE members SET profile=? WHERE room=? AND seat=? AND digest=? AND profile IS NULL')
            .run(JSON.stringify(profile(appearance)), room, seat, digest),
        ),
      );
    },
    commit(room, version, next, accepted) {
      if (next.revision !== version + 1) throw Error('Outdated room version.');
      writer.run(() => {
        one(
          db
            .prepare('UPDATE rooms SET progress=?,version=version+1 WHERE id=? AND version=?')
            .run(JSON.stringify(readShift(next)), room, version),
        );
        if (accepted)
          db.prepare('INSERT INTO receipts(room,id,recipient,receipt) VALUES (?,?,?,?)').run(
            room,
            accepted.id,
            accepted.to,
            JSON.stringify(accepted),
          );
      });
    },
    receipt,
    remove(room, version) {
      writer.run(() => one(db.prepare('DELETE FROM rooms WHERE id=? AND version=?').run(room, version)));
    },
    watermark(room) {
      if (!hasRoom(room)) throw Error('Unknown observer room.');
      return {
        read() {
          const value = db.prepare('SELECT mark FROM watermarks WHERE room=?').get(room);
          return value ? JSON.parse(value.mark) : null;
        },
        write(mark) {
          if (writer.paused) throw Error('Room store needs a restart.');
          db.prepare(
            'INSERT INTO watermarks(room,mark) VALUES (?,?) ON CONFLICT(room) DO UPDATE SET mark=excluded.mark',
          ).run(room, JSON.stringify(mark));
        },
      };
    },
  };
}
