# Join Phantom · Private readiness

Open **Join-Phantom.html** in a modern browser that permits local HTML on macOS, Windows or Linux. No installation, sign-in, terminal, existing Phantom installation or real report is required to try the samples.

The existing First Shift public replay starts immediately. Choose **Private readiness** to close it and open the report viewer. **Try a sample** offers a blocked node, a node with no blockers, a warning, a stale report and an undated contributor check. **Choose JSON** reads only the one file you explicitly select. **Clear** discards the summary. **Back to replay** clears the summary and restarts the recording. Opening the viewer closes any nested Workshop draft or Shift Tape playback.

## What this handoff can tell you

- **Node health** describes one recorded advisory check. It does not reserve capacity, admit a node or change any grants. A node can have zero reported lanes and no blockers when no pools were supplied.
- **Code contribution status** lists prerequisites for the fork and pull request path. The viewer shows a broad category for the first blocker, never the suggested command or underlying private details. Optional compute capacity is separate from code contribution.
- **Public compute enrollment is unavailable** at the pinned Phantom revision. The broker is not deployed. The contributor join verb fails closed with exit 1. No report, including one with no blockers, produces an enrollment or permission.

If you already use Phantom and want a report, the two read-only commands below are for your own trusted environment. The page never runs them. Keep the output private. Do not upload it, paste it into chat or include it in a pull request.

| Optional command | What to expect |
| --- | --- |
| `phm node readiness --json` | Advisory node snapshot. Omit `--write`. Phantom can probe installed CLI versions. A blocked report can accompany exit 1. |
| `phm node contributor status --json` | Prerequisites for contributing code. The upstream command may probe credentials, installed tools, local resources and network routes. Read-only does not mean offline. Only run it if you accept those probes. |

To contribute code, start with the upstream guide for a focused docs change via a fork. An owner-controlled local node has a separate guide and authority requirements. The team pool is by invitation. The viewer makes no account, code, compute or enrollment changes.

## Snapshot contract

The local reader accepts UTF-8 JSON up to 256 KiB with a maximum nesting depth of 24 and up to 64 entries per validated evidence list. It rejects duplicate keys, prototype keys, unsupported versions, action or error envelopes, contradictory counts, invalid dates and unknown report fields. It never authenticates a snapshot or infers a live state. The read-only marker describes an input format and cannot prove how someone obtained a file.

- The node envelope requires numeric `schemaVersion: 1`, `command: "node readiness"`, `readOnly: true` and `readiness`. A bare v1 snapshot also works. It requires `schema: "phantom.node-readiness"`, numeric `schemaVersion: 1`, UTC `generatedAt`, `status`, `capacity` with integer `lanes`, `busy`, `free`, and `blockers` with `severity`. Identity, grants, CLI details, pools, lane triage and blocker text may be omitted for privacy. If supplied, node evidence must agree with the status and counts. Blocker counts describe visible entries, which upstream caps at 64.
- A report is **fresh** for at most 15 minutes by the browser clock. This is a viewer convention. A future or impossible time is invalid. Older reports retain their historical label with a stale warning. The viewer rechecks age while open.
- Contributor input requires numeric `schemaVersion: 1`, `command: "contributor"`, `readOnly: true`, `verb: "status"`, `enrolled: false`, `broker: "not-deployed"` and the ordered `blockers` array. Each verdict must be a known upstream category. Fix text and nextStep may be removed. Other recognized probe fields are opaque and discarded. The pinned status response has no collection clock, so its age is always unknown.
- File names, raw JSON, node IDs, hostnames, grants, fixes, paths, provider details, login data and free text are never copied into the view, browser storage, logs or any destination. Only fixed labels, aggregate counts, a timestamp for age calculation and a category survive parsing. A file replaces the previous result, including on validation failure. The detached file picker and transient input buffers are left to the browser for memory reclamation. Clearing the view is not secure erasure.

## Pinned upstream references

The source authority is [ashlrai/phantom at 16acb794eb07a578df18a587a2c36978024bfd54](https://github.com/ashlrai/phantom/tree/16acb794eb07a578df18a587a2c36978024bfd54).

| Behavior | Exact source |
| --- | --- |
| Read-only default, envelope and exit codes | [node-readiness.ts lines 41–64](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/cli/node-readiness.ts#L41-L64) |
| Snapshot schema, capacity and capped blockers | [resource types](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/resources/node-readiness.ts#L24-L82) and [builder](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/resources/node-readiness.ts#L109-L189) |
| Status probes and contributor join refusal | [CLI usage](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/cli/node-contributor.ts#L18-L71) and [unavailable branch](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/cli/node-contributor.ts#L2768-L2775) |
| Broker flags, read-only output and next step | [verb answers](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/drive/nodes/contributor.ts#L1842-L1849), [JSON output](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/cli/node-contributor.ts#L3428-L3495), [ordered blockers](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/drive/nodes/contributor.ts#L1972-L2191) |
| Supported paths | [Code contribution guide](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/docs/CONTRIBUTE-WITH-AN-AGENT.md#L1-L36), [owner-scoped local node](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/docs/add-a-computer.md#L1-L22), [team pool](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/docs/NODES.md#L1-L9) |

## Reproduce

From this package in the Phantom World checkout, with Node 22 or later, run the following commands.

```sh
node build.mjs
node --test test/snapshot.test.cjs
node browser.cjs
```

The first command produces the ignored `index.html`. Add `--stdout` for the same bytes on standard output. The build consumes the existing [First Shift](../first-shift) offline edition. The wrapper removes the inspector button’s load-time autofocus attribute from its in-memory copy because an isolated iframe cannot autofocus. No sibling files are edited. Scripts and styles are hash-pinned. Form destinations and connections are blocked.

The optional browser check uses existing Playwright and Chromium, with `CHROMIUM_PATH` if needed. It fulfills only the initial page from the builder’s exact bytes in offline contexts. Synthetic private markers exercise the real file picker. No test invokes Phantom. The root native test suite also runs the snapshot validator tests.
