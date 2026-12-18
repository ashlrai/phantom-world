# Architecture and operational limits

## Boundary

Phantom World is a separate application. The Node process runs one loopback HTTP server and optionally reads one host-selected observation file. The in-memory static allowlist includes `public/` and one fixed alias, `/yard-mixer.js`, for the [standalone mixer](../packages/switchyard-feedback/src/sound.mjs). The default runtime makes no outbound requests. Source links in the evidence dialog open GitHub only when selected. The browser has no path to a scheduler, provider, shell, Git, claim write, signing key or publication API.

The server owns all game state. Network presence, replay cursor and external observations occupy different fields in a snapshot. A route claim, score, signal, appearance, encounter or reconnect cannot create a fleet observation. An observer is optional and display-only. It cannot complete a switch.

## Room protocol v1

This section describes the default in-memory service. The opt-in [saved pair service](durable-rooms.md) uses the same loopback transport with preassigned membership, explicit handoff acceptance and transactional recovery.

| HTTP operation | Authorization | Result |
| --- | --- | --- |
| `POST /api/create` | Local visitor, plus a separate host capability for an observer room | New solo or duo, owner session, one-use seat key for a duo |
| `POST /api/join` | Unused seat key and a distinct profile | Second session, key consumed |
| `GET /api/state` | Session bearer | Only that session’s room |
| `GET /api/stream` | Session bearer | Newline-delimited JSON snapshots, including a full initial snapshot |
| `POST /api/command` | Connected member bearer | One allowlisted room action |

- A profile supplies `name`, `chief`, `suit`, `shell` and `tint`. The server assigns seat IDs. Accepted profile values and station coordinates are in [map.js](../public/map.js). No free-form chat or external avatar URLs.
- Bearers use 32 random bytes. A second seat uses 10 random bytes grouped for transcription. The host receives the key only while the seat is open. Server-generated keys are room capabilities, independent from external user identities. A person holding a bearer controls that seat. Use independent browser profiles, not duplicated tabs. Do not distribute the observer host URL.
- Host and origin checks are limited to loopback names. Commands are bounded JSON. There is no cross-origin API. The game does not add TLS to localhost HTTP. Use only an authenticated private tunnel to reach a loopback port on another machine. This is a local game server, not an internet-facing identity or anti-abuse service.
- `walk` sets a bounded floor target. The server advances at a fixed speed about 14 times per second. `halt` clears movement. `ping` and `signal` use closed vocabularies. A `choose` requires the current revision, turn, proximity and a choice index. Duplicate or late choices fail. A connected scout at the next station earns a shared teamwork mark when the operator reads the signal correctly. The marks are cosmetic and never affect observations or evidence.
- Only the host may `replay` after completion or `close`. A guest may `leave` to revoke their session. A host may `reopen` a disconnected second seat after confirmation. That invalidates the previous bearer, drops earlier event history and issues a new single-use seat key. The puzzle state and shared observer remain in the room. Unknown command keys fail.
- The snapshot sequence advances on motion, events and two-second heartbeats. The game revision advances on decisions and resets. The event log retains the latest 32 entries. The server validates one action synchronously before receiving the next action. Only the current step is actionable.
- Dropping the final stream for a seat clears presence and destination. It does not reissue that seat. The browser reconnects with the same session and receives a complete snapshot. There is no automatic command retry. A 6.5-second stream timeout clears client trust in current signals. The server holds up to 64 rooms, with a 30-minute disconnected grace period. An in-memory server restart clears rooms, sessions and ingest high-water marks.

## Chapter and rendering

[archive.js](../server/archive.js) reconstructs checkpoints from the bounded public tape and a virtual clock. [chapter.js](../server/chapter.js) maps those states to game choices, including a deliberately stale sample. The prompt contains neither the correct index nor a way to choose the next frame. The client can independently revisit previously revealed receipts in Shift. Its inspector cursor is private to that client.

The [renderer adapter](../public/art/index.js) returns `draw(frame)`, `project(x,y,z)`, `ground(screenX,screenY)` and `kind`. Screen units are CSS pixels. The yard is right-handed, Y-up. Positive Z points toward the front edge. The floor is the Y=0 plane. The same [stations](../public/map.js) and server-side proximity test govern both views. Use [visualState](../public/projection.js) to integrate new artwork.

| Renderer input | Meaning |
| --- | --- |
| `version` | 1 |
| `participants[]` | Server seat ID, display alias, avatar style and tint, chief alias and shell, presence and nearest station ID or null |
| `actors[]` | Smoothed X/Z poses, heading and movement for drawing. Outside a room this is a single cosmetic preview |
| `evidence` | Read-only replay source, exact candidate SHA, CI job, attempt, virtual observation time, work and publication state |
| `observer` | Separate optional observer source, revision, attempt, head, work and scoped capacity by node slot |
| `support`, `paired` | Scout target and teamwork marks, separate from evidence |
| `step`, `elapsed` | Shared game progress and seconds since the server switched stations, for the carrier animation |
| `width`, `height`, `time`, `dt` | Viewport, cosmetic clock and bounded animation delta |
| `lobby`, `shift`, `online` | Interface mode and connectivity |

Do not give a replacement renderer session capabilities, file paths, the room store, full source reports or a command callback. The HUD owns interaction. The render loop interpolates complete snapshots without waiting on the network. Geometry, shader colors, ornamental buildings, trees and particles are generated locally. The landscape and depth are cached. The train, operators, chiefs, active lights and capacity meters update independently. The map works without WebGL. **Help** allows opting into the map or lower resolution 3D. Reduced-motion preferences stop decorative animation.

## Failure policy

Missing or malformed evidence stays unknown. A healthy no-match can show a claim without a worker. A failed signed required check stays blocked. A matching merge is a source publication, not a deployment. The optional [observer contract](observer.md) lists schema, timing and trust limits. A lost connection never manufactures an idle node or a completed task. Room activity is independent of provider authorization.
