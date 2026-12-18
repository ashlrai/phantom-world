// NDJSON delivery ends here. The membership directory and shift reducer do not
// need an HTTP request, response, or connection identifier to recover.
import { check } from './shift.js';

export function connectStream(member, stream, offline) {
  check(member.streams.size < 3, 'Too many tabs for this seat.', 429);
  member.streams.add(stream);
  member.actor.online = true;
  stream.once('error', () => stream.destroy());
  stream.once('close', () => {
    if (!member.streams.delete(stream) || member.streams.size) return;
    member.actor.online = false;
    member.actor.target = null;
    offline();
  });
}

export function broadcast(member, snapshot) {
  const line = JSON.stringify(snapshot) + '\n';
  for (const stream of member.streams) {
    if (stream.writableEnded || stream.destroyed) continue;
    if (stream.writableLength > 128 * 1024) stream.destroy();
    else stream.write(line);
  }
}

export function disconnect(member) {
  // Detach before end(). A delayed close must not affect a later session.
  const active = [...member.streams];
  member.streams.clear();
  member.actor.online = false;
  member.actor.target = null;
  for (const stream of active) if (!stream.writableEnded && !stream.destroyed) stream.end();
}
