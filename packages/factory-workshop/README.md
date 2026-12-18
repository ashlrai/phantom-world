# Factory Workshop

Design a fictional software factory in a browser. The goal changes the sign on the assembly hall. Each enrolled sample adds a parcel to the conveyor. Reserving a budget fills the meter and brings the stacks to life.

## Try it offline

Open `index.html` in a modern browser with its sibling files present, or use the self-contained **Factory-Workshop.html** edition. There is no installation, server or account. If your browser blocks local files, use an approved static viewer for the package.

### The Upgrade Trials

Open **The Upgrade Trials** from the Workshop or open the portable **Upgrade-Trials.html** directly. This is a synthetic three-station mission designed for 10–15 minutes. The duration is a design target. The crew lead, Kit, uses fixed local text and deterministic results. There are no providers, accounts, command runners, real jobs or approvals.

1. As founder, choose your first task and cap (4, 5 or 8 priority moves per trial). Each move selects a job ahead of one or more older jobs. After the cap, the crew uses arrival order. The cap stays fixed across all three stations. **Workshop** returns to the charter desk and warm-up. Reopening the campaign resumes your place. Reload clears all progress.
2. Inspect the incumbent’s tickets. Find the largest miss, then try earliest deadline, shortest print time or grouping by mounted plate. Adjust the queue guard and plate rack. Ask Kit for a hint when you need one.
3. The incumbent and challenger each get one fictional press, the same 12 orders and 64 ticks on each seed. Every order arrives two ticks after the previous one, beginning at zero. The first plate and each plate change cost two ticks. A job occupies the press until printing ends. Ties favor arrival order.
4. Check the result, scrub **Replay both queues**, then select a ticket to inspect its wait, setup, print, bypasses and proof. A positive saving means the job finished fewer ticks late. Total late ticks sum each job’s positive delay past due. The count of late jobs can rise even as the total falls.
5. A run must reduce total late ticks and keep every gate. Print each job exactly once with matching artwork, a seal from its own lane, type at least as large as specified, no more than three bypasses per ticket, and completion under the shared ceiling. The one-plate experiment deliberately keeps the first fictional plate. Even very fast misprints are rejected.
6. Inspect a positive saving on a winning run to stamp it. Verify on the second seed with the same design. A revision invalidates both stamps. The last twelve designs are visible in bench notes for the current station. **Fit upgrade in simulation** recomputes both results, lights a slot and records your scorecard. You must fit all three before starting a new shift. Nothing is installed outside the page.

The charter and campaign have separate in-memory state. Charter inputs are never used to configure the campaign or a proposal. This package’s compact embedded edition keeps the charter and loading bay within First Shift’s size budget. The source entry, dedicated trials edition and [optional Foundry route](ROUTE.md) contain the full campaign.

### Bounded review preview

After fitting a simulated component, choose **Preview a Phantom review request**. This is a separate, synthetic request to inspect one public file at a pinned Phantom World revision. No gameplay result satisfies a real admission or approval check. Choose a listed worker brief and a five- or ten-minute human review limit. Open **Operator review route** and **Structured proposal** to inspect the precise question and data. Reject or cancel to discard it. Returning to Workshop preserves the current screen until you cancel, reject or reload.

`proposal.js` allows only its closed set of leader, worker, repo, revision, task and minute fields. Scope, acceptance, owner and resource ceilings come from that catalog. The maximum is one human review of one file, zero provider calls, zero writes and zero spend. Time is a proposed review limit. This preview has no execution clock, queue channel, credentials, free-text prompt, operator authentication or receipt ingestion. No state in this page means submitted, accepted, running or verified. The draft is a World description, never a native queue document.

An authorized operator could separately inspect the full draft and ask the owner through existing Phantom Approvals. The two review options record a preference only. Any subsequent action requires separate authority, limits and evidence. This package does not connect to Phantom. The fixture tests cover only the local subset of the public question shape.

Reviewed against Phantom `49f88ec5fcaf0fd0e7e2669ddedd1b095c060bf3`.

- [Owner questions and decisions](https://github.com/ashlrai/phantom/blob/49f88ec5fcaf0fd0e7e2669ddedd1b095c060bf3/docs/AGENT-OPERATIONS.md#L1226-L1240) and [question constraints](https://github.com/ashlrai/phantom/blob/49f88ec5fcaf0fd0e7e2669ddedd1b095c060bf3/src/core/fleet/approvals.ts#L159-L177)
- [Live queue requirements](https://github.com/ashlrai/phantom/blob/49f88ec5fcaf0fd0e7e2669ddedd1b095c060bf3/docs/QUEUE.md#L38-L62) and [bounded child proposals](https://github.com/ashlrai/phantom/blob/49f88ec5fcaf0fd0e7e2669ddedd1b095c060bf3/docs/QUEUE.md#L1747-L1773). A claimed parent and its owner are required for the latter. Workshop has neither.
- [Native work post and result fields](https://github.com/ashlrai/phantom/blob/49f88ec5fcaf0fd0e7e2669ddedd1b095c060bf3/src/core/agents/bus-v2-schema.ts#L528-L548) and [evidence classification](https://github.com/ashlrai/phantom/blob/49f88ec5fcaf0fd0e7e2669ddedd1b095c060bf3/src/core/comms/work-item-state.ts#L32-L42). The preview emits no work post, claim, dispatch field, decision or receipt.


### Play a sample job

Choose **Play a sample job** from the first screen. All jobs and receipts are synthetic. This exercise uses no charter inputs, changes no draft or budget, and dispatches nothing.

1. Pick **Print parcel labels** or **Illustrate a guide**. Compare the required dependency revision with the one on file.
2. Choose **Hold** or **Move to review**. The parcel can pass the gate only if the revisions match. You can always hold it.
3. The sample receipt shows the job ID, dependency, both revisions, decision, outcome and reason. **Try again** revisits the same job. **Pick another job** returns to the pair. Escape closes the bay and returns focus to the launcher. Reopening starts at job selection.

Use Tab or Shift+Tab to move and Enter or Space to choose. Reduced motion skips belt and gate movement while preserving the final position and text.

### Design a charter

1. Choose **Fix a bug**, **Add a feature** or **Write docs** and continue.
2. Check at least one fictional repository and choose **Enroll selected**. None starts checked.
3. Set a shared budget of 1–100 simulated units with the number field, slider or step buttons. Choose **Reserve & review**. Returning to this step makes the reservation a proposal again.
4. Review the fixed approval preview. Open **View charter JSON** to inspect the exact text, or **Export charter** to download it. **Back** preserves selections for editing.
5. Use **Import charter** with the included [sample](example.v1.json), an exported file or pasted JSON. Inspect the proposed scope before pressing **Enroll and review**. Editing the input invalidates the preview. Cancel with Escape or the close button to keep the draft.

Use Tab and Shift+Tab to move, the arrow keys for goals and the slider, Space to check a repository, and Enter to continue. The draft lives in this tab's memory. Reload to start over. Only a downloaded file persists.

## What the charter means

A charter is a description. It conveys no authority, instructions or scheduling information. Local preview covers fictional samples only. Code changes, pull requests, merging, publication and deployment would need human approval in a real system. Other repositories and excess units are out of scope. These labels are fixed educational text. There is no approval control, execution path, billing or resource allocation.

The demo has no runtime dependencies or external assets. It reads only a selected JSON file or pasted text. It does not resolve repository names, contact a provider, load credentials, invoke tools, dispatch workers or interact with Phantom World services. The page's content security policy blocks connections and form submission. The single-file edition pins its scripts and styles by SHA-256.

## v1 format

| Field | Required value |
| --- | --- |
| `kind` | `"factory-workshop"` |
| `version` | Integer `1` |
| `goal` | `fix-bug`, `add-feature` or `write-docs` |
| `scope.repositories` | Nonempty, unique subset of `loom-demo/beacon`, `loom-demo/parcel`, `loom-demo/spindle` |
| `compute.mode` | `local-simulation` |
| `compute.units` | Integer from 1 to 100 inclusive |

These fictional names are exact, case-sensitive labels. No transports, paths, wildcard expansion or extra fields are accepted. V1 uses UTF-8 JSON up to 4,096 bytes. Duplicate keys, missing members, unknown versions, numeric strings, decimal points and exponents fail validation. Every member name is unique across the v1 schema. Revisit that invariant before adding another version.

The CommonJS entry point `charter.js` exposes `describe(goal, repositories, units)`, `parse(text)`, `serialize(value)` and the frozen catalogs. Use `parse` for untrusted JSON. Object APIs are for ordinary same-realm data, not arbitrary JavaScript proxies. Serialization validates again and emits the [sample](example.v1.json) field order, sorted repository labels, two spaces per level and one final LF. There are no clocks, random IDs or serialized policy decisions.

## Verify locally

From this directory with Node 22 or later, run the following commands.

```sh
node --test test/charter.test.cjs test/trial.test.cjs test/review.test.cjs
node test/browser.cjs
node test/campaign.cjs
node standalone.cjs > Factory-Workshop.html
node standalone.cjs --trials > Upgrade-Trials.html
```

The browser commands require pre-existing Playwright and Chromium. Set `CHROMIUM_PATH` if needed. They exercise the package entry and both portable editions with known local bytes and no listener. The final two commands are optional POSIX redirections. Keep generated files outside git. The root native suite includes Workshop. Run the browser suites separately.

Source, icons and illustrations are MIT licensed under the included [license](LICENSE).
