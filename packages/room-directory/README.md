# Room directory · offline admission model

Run `npm --prefix packages/room-directory test` from the repository root on
Node 22 or later. The ten tests use built-in modules, synthetic actors and a
manual clock. No install or service is required. The root test runner includes these tests. The existing room pilot is unchanged.

## Walk one request through the model

The public spectator and human sign-in URLs are separate, inert `.invalid`
examples. Neither carries a room, seat or ticket. There is no sign-in
implementation here. Every result has `authentication: 'unverified'` and
`authority: 'none'`, including the simulated admission. A ticket only
correlates a request. Never use any result as a credential, membership
grant, gameplay receipt or proof of work.

From this package directory, run the following with `node --input-type=module`.

```js
import { memoryDirectory, spectator, synthetic } from './directory.js';

const [owner, rook, dawn] = ['keeper', 'rook', 'dawn'].map(synthetic);
const directory = memoryDirectory([{ id: 'yard', owner, candidates: [rook, dawn] }]);
const writer = directory.writer('yard');
const queued = writer.enqueue(rook, 1);
const offer = writer.reserve(owner, rook, queued.ticket, 0);
const accepted = writer.confirm(rook, offer.ticket, offer.seat, offer.offerRevision);
console.log(spectator, queued.state, offer.state, accepted.state, accepted.authentication);
writer.disconnect(rook, accepted.ticket);
writer.release();
```

The organizer controls offers and revocation. Two separate player seats are
available. A roster entry permits asking for a place in the queue. Only an
explicit offer to the oldest waiting subject can hold a free seat. Only that
subject confirming the matching ticket, seat and offer revision can move it
to `admitted`. No timer or vacancy admits a player.

## Invariants and retry rules

- Each room has a fixed roster of 2–256 immutable fixture objects. The owner
  is separate. Matching a label alone has no effect. Room IDs are unique
  within one directory, which holds at most 64 rooms.
- Each candidate has one latest record. Positive integer attempts increase
  per subject and room. Retry the same attempt to see its current state.
  Matching reservation and confirmation retries preserve the revision and
  deadline. Older attempts are stale. Starting a second active attempt or
  changing a held seat gives a conflict.
- Each queue defaults to eight places, configurable from 1 to 64. Full queues,
  out-of-order requests and occupied seats return `retry` with a positive
  delay up to 1,000 ms. Wait at least that long before retrying the same
  action. No extra waiter is stored. Callers should add jitter in a real
  service. The model bounds retained state and supplies feedback only.
- `advanceTo(ms)` moves the shared fixture clock forward from zero. The next
  active writer operation expires records at or after their deadline.
  Queue entries last 30 seconds, offers 10 seconds and confirmed seats 60
  seconds. These are test values. Expiry and explicit disconnect free a place.
  Reenter with a higher attempt. A delayed disconnect cannot remove it.
- `revoke(owner, subject)` permanently bars a subject in that room, even
  before their first request. `close(owner)` retires the writer and keeps
  the room ID closed. Other rooms remain independent.
- The owner snapshot is immutable. At most two distinct records occupy seats.
  A subject cannot occupy a seat and wait in the same queue. A command scans
  at most the bounded queue and two seats for expiry.

## Writer and evidence limits

One memory store serializes each room's synchronous transitions. A second
writer gets `writer-busy`. After explicit release a successor sees the same
records and a higher writer epoch. Retired handles cannot mutate the room or
release the successor. Losing the process loses all records. Creating a second
directory creates independent state. There is no distributed lock or automatic
takeover.

A future durable implementation must enforce one writer per room in storage.
Atomically check the current writer epoch and room revision, enforce unique
live seats and subjects, and commit the queue, deadlines, latest attempt,
revocations and room closure before acknowledging a change. Reject old writers
at commit time. Verify crash recovery, competing processes and ambiguous commits
before claiming durability. Real identity verification, consent, connection
liveness and authorization on every operation require independent review.

The tests submit 128 synthetic requests and a duplicate wave for one remaining
seat. Eight wait, 120 receive retry guidance and one offer wins. They also check
all 24 serial orderings of a duplicate offer, confirmation, disconnect and
revocation. These are deterministic same-process interleavings. They establish
neither network throughput nor multi-process safety.
