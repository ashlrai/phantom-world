import { memoryDirectory, synthetic } from '../room-directory/directory.js';

// A fixed fixture owner offers each desk before the windows open. Virtual
// directory time stays at zero, independent of game time. No live sessions.
export function seatOffers() {
  const [owner, ...actors] = ['keeper', 'rook', 'dawn'].map(synthetic);
  const store = memoryDirectory([{ id: 'twin', owner, candidates: actors }]);
  const writer = store.writer('twin');
  const offers = actors.map((actor, seat) => {
    const queued = writer.enqueue(actor, 1);
    return writer.reserve(owner, actor, queued.ticket, seat);
  });
  return (seat) => {
    const { ticket, offerRevision } = offers[seat];
    const row = writer.confirm(actors[seat], ticket, seat, offerRevision);
    return (
      row.state === 'admitted' &&
      row.seat === seat &&
      row.authentication === 'unverified' &&
      row.authority === 'none'
    );
  };
}
