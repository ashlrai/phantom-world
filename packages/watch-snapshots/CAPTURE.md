# Public GitHub history · evidence and reproduction

This historical edition uses public GitHub metadata for `ashlrai/phantom`. The archive is frozen. All source timestamps use UTC. The times below are on 17 or 18 December 2026. The [Phantom World reference revision](https://github.com/ashlrai/phantom-world/tree/2be8b31161a9352c9b2b1ca6bdc07cfd8a669279) supplies the public reader contracts and [original PR fixture](https://github.com/ashlrai/phantom-world/blob/2be8b31161a9352c9b2b1ca6bdc07cfd8a669279/fixtures/phantom-14518.json), Git blob `7e42611d85b1c5c6f3554f98b4192dd68da19862`. The fixture identifies the Fast gate label and [PR #14518](https://github.com/ashlrai/phantom/pull/14518).

## Four reads, three independent subjects

| Public source | Retrieval UTC on 18 Dec | Retained facts |
| --- | --- | --- |
| [Latest stable release response](https://api.github.com/repos/ashlrai/phantom/releases/latest) | 02:48:27 | [v4.0.10](https://github.com/ashlrai/phantom/releases/tag/v4.0.10), release 485865804. Created 17 Dec 04:47:00. Published 17 Dec 05:50:36. Draft and prerelease flags were false. |
| [Release by ID](https://api.github.com/repos/ashlrai/phantom/releases/485865804) | 02:48:38 | The same selected fields matched the latest response. The latest endpoint can change. |
| [Tag reference](https://api.github.com/repos/ashlrai/phantom/git/ref/tags/v4.0.10) | 02:49:06 | The ref then pointed directly to [commit a87ee221c8f3daa4617209c5b5d7610525e015b4](https://github.com/ashlrai/phantom/commit/a87ee221c8f3daa4617209c5b5d7610525e015b4). A tag can move. No signature was examined. |
| [Run 50177037388, attempt 1, jobs](https://api.github.com/repos/ashlrai/phantom/actions/runs/50177037388/attempts/1/jobs) | 02:49:07 | Selected [job 154739757937](https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937) at [head 41d43461d7242b1d9e868a9ac1b7e9cb8786962d](https://github.com/ashlrai/phantom/commit/41d43461d7242b1d9e868a9ac1b7e9cb8786962d). Created 17 Dec 22:50:44, started 22:51:02, completed 22:53:05 with conclusion success. |

The job, run and check URLs in the saved job row are exact metadata comparisons. They do not count as additional reads. The CI head and release tag target differ. The capture establishes neither a merge nor all checks, signed publication, installation, deployment, active work or worker identity. The tag lookup is a separate historical observation. The chart's tag time is retrieval time, never a claim about when a tag was created.

## Reproduction and selection

The complete sanitized input is `history.json`, SHA-256 `1b5d394ac5b8b7b03611da4b2083e2633dfdc4b666e9d4f79ac769cd5dcd0047` after LF normalization. The build requires that digest and checks all five projected receipts. Run `node build.mjs` and `node --test test/history.test.mjs` offline. The tests replay the sanitized fields through the allowlist with extra discarded properties, and reject contradictory identities, incomplete release data, missing fragments and changes to pinned bytes.

The original reads were through the public GitHub connector. Receipt capture time is the local UTC clock sampled just after each response. No HTTP Date or Age was available. The viewer never creates a fresh reader receipt from these values. The source URLs in the viewer are inert text. No transport code, logs, step details, names, account IDs, credentials, release body or asset information is bundled.

For independent review, use the four public metadata sources above. The offline `capture.mjs` round-trip utility accepts a JSON object on standard input with `jobs` (attempt jobs array), `latest` (release object), `byId` (release object) and `ref` (tag ref object). Supply only public metadata. Run `node capture.mjs < selected.json` to emit a canonical copy on standard output. Only one exact matching job is allowed. The two release selections must agree. The utility keeps the original retrieval envelope and reconstructs the data fields. It accepts only a byte-identical reproduction. It cannot establish a new retrieval time. A later version at the latest endpoint or a moved tag causes rejection. Do not substitute a newer release or rewrite history to make a match. The portable build and replay need none of these external reads.

## Separate merged-reader checks

From this package inside the pinned upstream tree run `node --test test/contracts.mjs`. The tests import the [CI contract](https://github.com/ashlrai/phantom-world/blob/2be8b31161a9352c9b2b1ca6bdc07cfd8a669279/packages/public-phantom-feed/contract.mjs), its refresh and spectator adapters, and the [release reader](https://github.com/ashlrai/phantom-world/blob/2be8b31161a9352c9b2b1ca6bdc07cfd8a669279/packages/public-phantom-release/release.mjs). A local fetch stub supplies the sanitized fields and explicitly simulated response headers. A simulated clock exercises expiry, fragmented body reads and incomplete results. No generated test observation is exported to the film. The two contracts retain their own semantics. A release observation has no commit claim. The independent ref lookup supplies the archived commit target.
