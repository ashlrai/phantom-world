# Factory Workshop

Design a fictional software factory in a browser. The goal changes the sign on the assembly hall. Each enrolled sample adds a parcel to the conveyor. Reserving a budget fills the meter and brings the stacks to life.

## Try it offline

Open `index.html` in a modern browser with its sibling files present, or use the self-contained **Factory-Workshop.html** edition. There is no installation, server or account. If your browser blocks local files, use an approved static viewer for the package.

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
node --test test/charter.test.cjs
node test/browser.cjs
node standalone.cjs > Factory-Workshop.html
```

Only the second command requires pre-existing Playwright and Chromium. Set `CHROMIUM_PATH` if needed. The browser suite loads the actual package entry and the portable edition in separate headless contexts. Playwright fulfills only known static GETs from memory or disk and fails the test on unexpected requests. No listener starts. The final command is optional and writes the portable edition to standard output, redirected above in a POSIX shell.

The repository's root test runner has a fixed suite list. Run these tests separately. Source, icons and factory illustration are MIT licensed under the included [license](LICENSE).
