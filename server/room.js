import { randomBytes, randomUUID } from 'node:crypto';
import { advance, distance, onFloor, reach, signs, stations } from '../public/map.js';
import { recording } from './archive.js';
import { promptFor } from './chapter.js';
import { check, exact, acceptId, newShift, transition } from './shift.js';
import { Membership, token, profile, distinct } from './membership.js';
import { connectStream, disconnect, broadcast } from './presence.js';
export { check, exact } from './shift.js';

const MAX_ROOMS = 64;
const IDLE_TTL = 30 * 60_000;
const newKey = () => randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g).join('-');
function emptyRoom(mode, now, observe) {
  return {
    mode,
    observe,
    players: [],
    members: [],
    lastActive: now,
    key: null,
    seq: 0,
    sent: 0,
    eventId: 0,
    events: [],
    ...newShift(now),
  };
}

function spawn(p, seat) {
  return { ...p, seat, x: seat ? 1.3 : -1.3, z: 3.8, target: null, online: false };
}

export class Rooms {
  constructor({ now = Date.now, mirror = null, store = null, observeRoom = null } = {}) {
    this.now = now;
    this.mirror = mirror;
    this.rooms = new Set();
    this.sessions = new Map();
    this.keys = new Map();
    this.lastTick = now();
    this.epoch = randomUUID();
    this.store = store;
    if (!store) return;
    this.membership = new Membership();
    for (const { id, version, members, shift } of store.load()) {
      const room = { ...emptyRoom('duo', now(), !!mirror && id === observeRoom), id, version, ...shift };
      this.membership.register(room, members);
      this.rooms.add(room);
      for (const m of members) {
        if (m.profile) this.attach(room, m.profile, m.digest);
      }
      check(!room.revision || room.members.length === 2, 'Invalid persisted membership.');
      if (room.members.length) this.event(room, 0, 'restored', 'Saved shift restored. Waiting for crew.');
    }
  }

  // Repeating enrollment restores the same seat. Neither a callsign nor a
  // client-provided role can create a principal or replace another player.
  enter(bearer, body) {
    this.requireReady();
    check(this.store, 'Member sign-in unavailable.', 404);
    const { room, seat, digest } = this.membership.identify(bearer);
    exact(body, 'profile');
    const p = profile(body.profile);
    if (!room.members[seat]) {
      check(room.members.length === seat, 'The host must enter first.', 409);
      if (seat) distinct(room.players[0], p);
      this.store.enroll(room.id, seat, digest, p);
      this.attach(room, p, digest);
      this.event(room, seat, 'arrival', p.name + ' entered with ' + p.chief + '.');
      this.emit(room);
    }
    return { seat, state: this.view(room.members[seat]) };
  }

  create(body) {
    check(!this.store, 'This service requires a member key.', 403);
    const observe = Object.hasOwn(body ?? {}, 'observe');
    if (observe) {
      exact(body, 'mode', 'profile', 'observe');
      check(this.mirror && this.mirror.pin === body.observe, 'Invalid observer capability.', 403);
      check(![...this.rooms].some((r) => r.observe), 'An observer room is already open.', 409);
    } else exact(body, 'mode', 'profile');
    check(['solo', 'duo'].includes(body.mode));
    check(this.rooms.size < MAX_ROOMS, 'The yard is full. Try again later.', 503);
    const owner = profile(body.profile);
    const room = emptyRoom(body.mode, this.now(), observe);
    if (body.mode === 'duo') {
      room.key = newKey();
      this.keys.set(room.key, room);
    }
    this.rooms.add(room);
    return this.add(room, owner);
  }

  join(body) {
    check(!this.store, 'This service requires a member key.', 403);
    exact(body, 'key', 'profile');
    check(typeof body.key === 'string' && body.key.length <= 32);
    const room = this.keys.get(body.key.toUpperCase().trim());
    check(room, 'This seat key is invalid or has already been used.', 403);
    const guest = profile(body.profile);
    distinct(room.players[0], guest);
    this.keys.delete(room.key);
    room.key = null;
    return this.add(room, guest);
  }

  attach(room, p, identity) {
    const seat = room.players.length;
    const actor = spawn(p, seat);
    const member = {
      seat,
      actor,
      room,
      streams: new Set(),
      token: identity,
      allowance: 40,
      last: this.now(),
    };
    room.players.push(actor);
    room.members.push(member);
    this.sessions.set(member.token, member);
    return member;
  }

  add(room, p) {
    const member = this.attach(room, p, token());
    const { seat } = member;
    this.event(room, seat, 'arrival', p.name + ' entered with ' + p.chief + '.');
    this.emit(room);
    return { token: member.token, seat, state: this.view(member) };
  }

  requireReady() {
    check(!this.store?.paused, 'Room storage needs a restart. Signals paused.', 503);
  }

  auth(bearer) {
    this.requireReady();
    const member = this.sessions.get(this.store ? this.membership.identify(bearer).digest : bearer);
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
      ...(this.store && { roomId: room.id, epoch: this.epoch }),
      serverTime: this.now(),
      seq: room.seq,
      revision: room.revision,
      seat: member.seat,
      mode: room.mode,
      key: member.seat === 0 ? room.key : null,
      players: room.players,
      game: {
        step: room.step,
        ...(this.store && { handoff: room.handoff }),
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
    this.requireReady();
    check(this.sessions.get(member.token) === member, 'Session ended.', 401);
    connectStream(member, stream, () => {
      member.room.lastActive = this.now();
      if (this.rooms.has(member.room)) this.emit(member.room);
    });
    member.room.lastActive = this.now();
    this.emit(member.room);
  }

  emit(room) {
    if (this.store?.paused) return;
    room.seq++;
    room.sent = this.now();
    for (const m of room.members) if (m.streams.size) broadcast(m, this.view(m));
  }

  // Process shutdown detaches ephemeral resources. Only an explicit game close
  // removes the durable pair and invalidates both membership verifiers.
  detach(room) {
    this.rooms.delete(room);
    this.keys.delete(room.key);
    this.membership?.revoke(room);
    for (const m of room.members) {
      this.sessions.delete(m.token);
      disconnect(m);
    }
  }

  close(room) {
    this.store?.remove(room.id, room.version);
    this.detach(room);
  }

  shutdown() {
    for (const room of this.rooms) this.detach(room);
    this.store?.close();
  }

  tick() {
    if (this.store?.paused) {
      // Stop issuing snapshots from a possibly stale in-memory copy. Reconnects
      // receive 503 and retain their credentials until a clean restart.
      for (const room of this.rooms)
        for (const member of room.members) if (member.streams.size) disconnect(member);
      return;
    }
    const now = this.now();
    const dt = Math.min(0.2, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    for (const room of this.rooms) {
      if (!this.store && !room.players.some((p) => p.online) && now - room.lastActive >= IDLE_TTL) {
        this.close(room);
        continue;
      }
      let moved = false;
      for (const actor of room.players) if (advance(actor, dt)) moved = true;
      if (moved || now - room.sent >= 2000) this.emit(room);
    }
  }

  command(member, body) {
    this.requireReady();
    const { room, actor, seat } = member;
    const now = this.now();
    member.allowance = Math.min(40, member.allowance + (now - member.last) / 50);
    member.last = now;
    check(member.allowance >= 1, 'Slow down a little.', 429);
    member.allowance--;
    check(this.sessions.get(member.token) === member, 'Session ended.', 401);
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
      case 'accept':
      case 'choose':
      case 'replay': {
        if (body.type === 'accept') {
          check(this.store, 'No pending handoff.', 409);
          const receipt = this.store.receipt(room.id, seat, acceptId(body));
          if (receipt) return receipt;
        }
        check(!this.store || room.members.length === 2, 'Wait for both members to enter.', 409);
        const station = stations[room.step];
        const { next, receipt, event, message } = transition(room, body, {
          seat,
          now,
          durable: !!this.store,
          duo: room.mode === 'duo',
          near: station && distance(actor, station) <= reach,
          paired: this.support(room)?.ready,
        });
        // Apply only after the store transaction succeeds. No client sees a
        // handoff that could disappear on a failed write or process restart.
        if (this.store) {
          this.store.commit(room.id, room.version, next, receipt);
          room.version++;
        }
        if (event === 'restart') {
          room.events = [];
          for (const p of room.players) Object.assign(p, spawn(p, p.seat), { online: p.online });
        }
        if (event !== 'restart') this.event(room, seat, event, message, station?.id);
        Object.assign(room, next);
        if (event === 'restart') this.event(room, seat, event, message);
        this.emit(room);
        return receipt;
      }
      case 'leave':
        check(!this.store, 'Sign out locally to keep your seat.', 403);
        exact(body, 'type');
        check(seat === 1, 'A host must close the room.', 403);
        this.sessions.delete(member.token);
        disconnect(member);
        this.event(room, seat, 'departure', actor.name + ' left the room.');
        break;
      case 'reopen': {
        check(!this.store, 'Member seats cannot be reassigned.', 403);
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
