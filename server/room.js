import { randomBytes } from 'node:crypto';
import { advance, distance, onFloor, reach, shells, signs, stations, suits, tints } from '../public/map.js';
import { recording } from './archive.js';
import { promptFor, resolveSwitch } from './chapter.js';

const MAX_ROOMS = 64;
const IDLE_TTL = 30 * 60_000;
const token = () => randomBytes(32).toString('base64url');
const newKey = () => randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g).join('-');
export function check(ok, message = 'Invalid request', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function exact(obj, ...keys) {
  check(
    obj !== null &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length &&
      keys.every((k) => Object.hasOwn(obj, k)),
  );
}

function profile(p) {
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

function spawn(p, seat) {
  return { ...p, seat, x: seat ? 1.3 : -1.3, z: 3.8, target: null, online: false };
}

export class Rooms {
  constructor({ now = Date.now, mirror = null } = {}) {
    this.now = now;
    this.mirror = mirror;
    this.rooms = new Set();
    this.sessions = new Map();
    this.keys = new Map();
    this.lastTick = now();
  }

  create(body) {
    const observe = Object.hasOwn(body ?? {}, 'observe');
    if (observe) {
      exact(body, 'mode', 'profile', 'observe');
      check(this.mirror && this.mirror.pin === body.observe, 'Invalid observer capability.', 403);
      check(![...this.rooms].some((r) => r.observe), 'An observer room is already open.', 409);
    } else exact(body, 'mode', 'profile');
    check(['solo', 'duo'].includes(body.mode));
    check(this.rooms.size < MAX_ROOMS, 'The yard is full. Try again later.', 503);
    const owner = profile(body.profile);
    const room = {
      observe,
      players: [],
      members: [],
      lastActive: this.now(),
      mode: body.mode,
      key: null,
      step: 0,
      paired: [],
      switchedAt: this.now(),
      run: 1,
      misses: 0,
      events: [],
      seq: 0,
      revision: 0,
      eventId: 0,
      sent: 0,
    };
    if (body.mode === 'duo') {
      room.key = newKey();
      this.keys.set(room.key, room);
    }
    this.rooms.add(room);
    return this.add(room, owner);
  }

  join(body) {
    exact(body, 'key', 'profile');
    check(typeof body.key === 'string' && body.key.length <= 32);
    const room = this.keys.get(body.key.toUpperCase().trim());
    check(room, 'This seat key is invalid or has already been used.', 403);
    const guest = profile(body.profile);
    check(
      guest.name.normalize('NFKC').toLowerCase() !== room.players[0].name.normalize('NFKC').toLowerCase(),
      'Choose a different callsign from the other player.',
      409,
    );
    this.keys.delete(room.key);
    room.key = null;
    return this.add(room, guest);
  }

  add(room, p) {
    const seat = room.players.length;
    const actor = spawn(p, seat);
    const member = { seat, actor, room, streams: new Set(), token: token(), allowance: 40, last: this.now() };
    room.players.push(actor);
    room.members.push(member);
    this.sessions.set(member.token, member);
    this.event(room, seat, 'arrival', p.name + ' entered with ' + p.chief + '.');
    this.emit(room);
    return { token: member.token, seat, state: this.view(member) };
  }

  auth(bearer) {
    const member = this.sessions.get(bearer);
    check(member, 'Session ended. Open a new room.', 401);
    return member;
  }

  activeSeat(room) {
    return room.mode === 'duo' ? room.step % 2 : 0;
  }

  support(room) {
    if (room.mode !== 'duo' || room.step === stations.length) return null;
    const captain = this.activeSeat(room);
    const scout = room.players[1 - captain];
    const next = (room.step + 1) % stations.length;
    return {
      next,
      ready: Boolean(
        room.players[captain]?.online && scout?.online && distance(scout, stations[next]) <= reach,
      ),
    };
  }

  view(member) {
    const room = member.room;
    const complete = room.step === stations.length;
    const current = Math.min(room.step, stations.length - 1);
    return {
      protocol: 1,
      serverTime: this.now(),
      seq: room.seq,
      revision: room.revision,
      seat: member.seat,
      mode: room.mode,
      key: member.seat === 0 ? room.key : null,
      players: room.players,
      game: {
        step: room.step,
        switchedAt: room.switchedAt,
        run: room.run,
        misses: room.misses,
        complete,
        turn: complete ? null : this.activeSeat(room),
        prompt: promptFor(room.step),
        support: this.support(room),
        paired: [...room.paired],
        score: Math.max(0, 100 * room.step - 20 * room.misses),
      },
      events: room.events,
      evidence: { ...recording, frames: recording.frames.slice(0, current + 1) },
      mirror: room.observe ? this.mirror.snapshot() : null,
    };
  }

  event(room, seat, type, message, station = null) {
    room.events.push({ at: this.now(), id: ++room.eventId, seat, type, message, station, step: room.step });
    if (room.events.length > 32) room.events.shift();
    room.lastActive = this.now();
  }

  connect(member, stream) {
    check(member.streams.size < 3, 'Too many tabs for this seat.', 429);
    member.streams.add(stream);
    member.actor.online = true;
    member.room.lastActive = this.now();
    stream.once('error', () => stream.destroy());
    stream.once('close', () => {
      if (!member.streams.delete(stream)) return;
      if (member.streams.size === 0) {
        member.actor.online = false;
        member.actor.target = null;
        member.room.lastActive = this.now();
        if (this.rooms.has(member.room)) this.emit(member.room);
      }
    });
    this.emit(member.room);
  }

  emit(room) {
    room.seq++;
    room.sent = this.now();
    for (const m of room.members) {
      if (!m.streams.size) continue;
      const line = JSON.stringify(this.view(m)) + '\n';
      for (const stream of m.streams) {
        if (stream.writableEnded || stream.destroyed) continue;
        if (stream.writableLength > 128 * 1024) stream.destroy();
        else stream.write(line);
      }
    }
  }

  disconnect(member) {
    // HTTP 'close' may arrive after end(). Detach all the seat's streams
    // before broadcasting a leave or allowing a replacement to connect.
    const active = [...member.streams];
    member.streams.clear();
    member.actor.online = false;
    member.actor.target = null;
    for (const stream of active) if (!stream.writableEnded && !stream.destroyed) stream.end();
  }

  close(room) {
    this.rooms.delete(room);
    this.keys.delete(room.key);
    for (const m of room.members) {
      this.sessions.delete(m.token);
      this.disconnect(m);
    }
  }

  tick() {
    const now = this.now();
    const dt = Math.min(0.2, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    for (const room of this.rooms) {
      if (!room.players.some((p) => p.online) && now - room.lastActive >= IDLE_TTL) {
        this.close(room);
        continue;
      }
      let moved = false;
      for (const actor of room.players) if (advance(actor, dt)) moved = true;
      if (moved || now - room.sent >= 2000) this.emit(room);
    }
  }

  command(member, body) {
    const { room, actor, seat } = member;
    const now = this.now();
    member.allowance = Math.min(40, member.allowance + (now - member.last) / 50);
    member.last = now;
    check(member.allowance >= 1, 'Slow down a little.', 429);
    member.allowance--;
    check(this.sessions.has(member.token), 'Session ended.', 401);
    check(actor.online, 'Reconnect to the room first.', 409);
    switch (body?.type) {
      case 'walk':
        exact(body, 'type', 'x', 'z');
        check(onFloor(body.x, body.z), 'Stay on the platform.');
        actor.target = { x: body.x, z: body.z };
        break;
      case 'halt':
        exact(body, 'type');
        actor.target = null;
        break;
      case 'ping': {
        exact(body, 'type', 'station');
        const station = stations.find((s) => s.id === body.station);
        check(station);
        this.event(room, seat, 'ping', actor.name + ' marked ' + station.name + '.', station.id);
        break;
      }
      case 'signal':
        exact(body, 'type', 'sign');
        check(signs.includes(body.sign));
        this.event(room, seat, 'signal', body.sign);
        break;
      case 'choose': {
        exact(body, 'type', 'choice', 'revision');
        check(body.choice === 0 || body.choice === 1);
        check(body.revision === room.revision && room.step < stations.length, 'Switch already changed.', 409);
        check(this.activeSeat(room) === seat, 'Wait for your handoff.', 403);
        const station = stations[room.step];
        check(distance(actor, station) <= reach, 'Move closer to ' + station.name + '.', 409);
        const result = resolveSwitch(room.step, body.choice);
        room.revision++;
        const paired = result.passed && this.support(room)?.ready;
        if (paired) room.paired.push(room.step);
        this.event(
          room,
          seat,
          result.passed ? 'pass' : 'miss',
          paired ? 'Linked! ' + result.message : result.message,
          station.id,
        );
        if (result.passed) {
          room.step++;
          room.switchedAt = now;
        } else room.misses++;
        break;
      }
      case 'replay':
        exact(body, 'type', 'revision');
        check(seat === 0, 'Only the host can restart.', 403);
        check(
          body.revision === room.revision && room.step === stations.length,
          'Finish this run first.',
          409,
        );
        room.revision++;
        room.run++;
        room.switchedAt = now;
        room.step = room.misses = 0;
        room.paired = [];
        room.events = [];
        for (const p of room.players) Object.assign(p, spawn(p, p.seat), { online: p.online });
        this.event(room, seat, 'restart', 'New shift. The rail is waiting.');
        break;
      case 'leave':
        exact(body, 'type');
        check(seat === 1, 'A host must close the room.', 403);
        this.sessions.delete(member.token);
        this.disconnect(member);
        this.event(room, seat, 'departure', actor.name + ' left the room.');
        break;
      case 'reopen': {
        exact(body, 'type');
        check(seat === 0 && room.mode === 'duo', 'Only the host can reopen a seat.', 403);
        const guest = room.members[1];
        check(guest && !guest.actor.online && guest.streams.size === 0, 'That seat is not offline.', 409);
        this.sessions.delete(guest.token);
        room.players.pop();
        room.members.pop();
        // The replacement gets the current puzzle, never earlier conversations.
        room.events = [];
        room.revision++;
        room.key = newKey();
        this.keys.set(room.key, room);
        this.event(room, seat, 'reopen', 'The second seat has reopened.');
        break;
      }
      case 'close':
        exact(body, 'type');
        check(seat === 0, 'Only the host can close this room.', 403);
        this.close(room);
        return;
      default:
        check(false, 'Unknown room action.');
    }
    this.emit(room);
  }
}
