# Public Phantom release observation

This Node 22+ source module reads the latest public stable GitHub release of `ashlrai/phantom`. Import and construction are inert. It has no browser entry, command runner, persistent state, background refresh or dependencies.

Run the offline checks from the repository root.

```sh
node --test packages/public-phantom-release/test/release.test.mjs
```

A local caller can explicitly request one observation.

```js
import { createReleaseReader } from './packages/public-phantom-release/release.mjs';

const reader = createReleaseReader();
await reader.refresh();
const current = reader.read();
console.log(current.state === 'observed' ? current.release.tag : current.reason);
```

Use `reader.read()` whenever presenting a result. Discard previous values on refresh, failure, clock regression or expiry. The return value is a frozen point-in-time snapshot. Previously copied values cannot update themselves. A regressed clock retires that reader. Concurrent refreshes on the same reader share one request. No refresh is triggered by reading an existing observation.

## Limits and meaning

- Exactly one anonymous GET to `https://api.github.com/repos/ashlrai/phantom/releases/latest` per explicit refresh. No selectors, redirects, credentials, retries, alternate sources, release downloads or subsequent lookups. The 8-second deadline covers headers and body. The reader caps both declared length and streamed decoded bytes at 256 KiB.
- Require HTTP 200, the exact response URL, JSON, a valid HTTP Date and consistent GitHub metadata. The release must have explicit false draft and prerelease flags, a positive safe integer ID, its exact repository API URL, and a canonical stable tag matching its exact repository release page. The accepted tag is lowercase `v` and three decimal components of 1–9 digits each, without leading zeros except zero itself. Reject publication before creation or after observation. No title, description, person, target branch, raw error, asset or download URL is returned.
- The short observation lasts at most 60 seconds. HTTP Date and Age can shorten the window. A server Date more than five seconds ahead, an expired response, invalid data, lost access or a failed request yields `unknown` with a null release. A monotonic deadline can retire the observation sooner if the wall clock stalls. All output timestamps are UTC epoch milliseconds. Release publication time is independent of read freshness.
- The observation has schema `phantom-world.public-release.v1`, origin `github-public` and authority `none`. It describes only GitHub's current answer at the fixed endpoint. Canonical URL and tag comparisons establish internal consistency. They do not verify a Git signature, the underlying commit, an artifact, installation, deployment, CI or worker activity. No room, game, observer, Release Dock or control path is modified.
