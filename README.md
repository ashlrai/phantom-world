# Phantom World

Walk through a software factory while [Phantom](https://github.com/ashlrai/phantom) does the real work. Bring a crew chief, meet another builder, and follow a change from intake through testing and release. The world's activity comes from evidence, not from a simulation guessing what the fleet is doing.

**Status:** Early development. The first district, **The Switchyard**, is being built. This repository does not yet ship a playable build or connect to a live fleet.

## First district: The Switchyard

A release train is stopped. Press **Shift** to see what holds the track together: claims, attempts and checks. Follow a passing check back to the source it actually tested. Compare notes with another player, or take the same problem into a rehearsal to try a different route. A rehearsal can teach the crew something without touching a real queue.

The first playable milestone is two people in the same room with their own chiefs, watching one real public Phantom work item. They'll be able to tell when a worker is running, when a claim has no worker, and when the source has gone stale.

## Two systems, one source of truth

- **Phantom owns work.** Scheduler, execution, approvals, usage limits and publication stay there. A node, a worker, a person and a provider pool are different things.
- **Phantom World owns the experience.** Rendering, multiplayer presence, replay, and cosmetic customization live here. A player message or an experiment is never converted into verified engineering evidence.
- **Generate the city, never the facts.** The same read-only evidence drives what you see in 3D, the accessible view and the timeline. Public evidence has a source; rehearsal data is labeled; missing or stale data stays unknown.

## Contributing

Useful first contributions include accessible scene navigation, original low-cost assets, or deterministic replay fixtures based on public evidence. Use only synthetic or deliberately public data. Do not include private workloads, credentials, prompt histories, internal host details or third-party assets without a compatible license. For work touching ingest or multiplayer, document what can be observed, who can write, and what happens when the source or connection fails.

Code is [MIT licensed](LICENSE). New assets should include their provenance and license.
