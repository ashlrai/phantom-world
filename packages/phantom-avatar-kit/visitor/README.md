# The Upgrade Trials · Signal Crew

Run `node build.mjs` here with Node 22 or later. Open **crew-card.html** in a browser that permits local HTML. The generated file is ignored by Git and includes its artwork, character rigs and MIT notice. No installation, server, sign-in or live agent is needed.

## Workshop proposal

From the crew card choose **Write a Workshop brief**. The same editor appears at the press after diagnosis when you address **Stamp 01 · Worker**. To reproduce [the synthetic fixture](workshop-proposal.v1.json), enter “Compare the parcel labels and report missing text.” and choose `loom-demo/parcel`. Select **Review Workshop proposal**, check the JSON, then choose **Download JSON**. Canceling review keeps the editable note. Editing text, changing scope or changing recipient invalidates review. Changing recipient also clears the draft.

Workshop can use the fixture as a display example. Its five fields are fixed for v1.

| Field | Meaning |
| --- | --- |
| `kind` | `world-workshop-proposal` |
| `version` | Integer `1` |
| `workerId` | `stamp-01`, the sole synthetic worker. Player choices and chief names never identify workers. |
| `scope.repositories` | One explicit selection from `loom-demo/beacon`, `loom-demo/parcel` or `loom-demo/spindle`. |
| `transcript` | Reviewed plain text from the editor with outer whitespace trimmed. Nonempty, at most 140 UTF-16 code units. Treat as untrusted text. |

Only the repository scope follows the [Factory Workshop charter](../../factory-workshop/charter.js). The charter rejects this separate proposal format. A future consumer should validate the entire record and show the worker, sample and text for review. No importer, live connection or authorization is included. The file cannot start a run. Use fictional information only. The file stays on the device until you remove it.

## Play a shift

1. **Crew card**. Choose a fictional player and their chief proxy, role, chief shell and signal color. Wave or turn together. The same pair accompanies you to the press. Your visitor card gives you no room seat. The redacted visitor in the workshop is fictional.
2. **Signal press**. Read the pinned work order. Count repeats of each exact lane and sign combination after its first appearance. Name the lane with more repeat cuts, or a tie. A correct diagnosis earns the Brass loupe.
3. **Brief the crew**. Address your chief or the simulated worker Stamp 01. Type a draft or hold the demo talk button and release to insert sample text. Edit before review. The note is displayed verbatim as text and cannot execute commands. Switching recipient, leaving the press or hiding the page clears it. No microphone, recognizer, audio capture or online service is used.
4. Choose a goal and a tick cap per press. Zero only inspects the tape. A smaller cap than the pinned budget blocks the run. The chief suggests a design from the goal. You can replace it. Review the recipient, reason, scope and cost, then decline or accept once in simulation. A new decision is required for each comparison.
5. Inspect the output and cost of every plate. **Keep original** declines the change. **Verify & fit** repeats the matched comparison and fits only a faster, passing design. The Twin rivets record a qualifying build and the Proof seal records an actual local fit. Continue through Noon and Dusk. Replaying the cycle resets the fitted presses and keeps this page’s marks.
6. **Field book**. Select a mark to see its first synthetic receipt. The page recomputes the record from the pinned order and design before showing it as earned. Wear or unpin it on the card. Marks belong to this local playthrough across all looks. They cannot be bought or imported. Receipts are reproducible examples, without authentication or external authority.

## Model and boundaries

Each run starts empty with two slots and a four-tick maximum per job. The original recuts every sign. A cut costs three ticks, a text stamp one and a cache hit one. Ticks are deterministic simulation units. A plate must match the ordered sign, come from its own lane and include the correct Stop or Go text. A failed gate or tie rejects the replacement. The accessibility check here concerns printed labels. It is not a general accessibility certification.

| Shift | Original | Passing example | Ticks |
| --- | ---: | --- | ---: |
| Dawn | 32 | Lane pockets | 17 |
| Noon | 40 | Recent pair | 22 |
| Dusk | 28 | Lane pockets | 22 |

Dawn’s Common stack takes 14 ticks but borrows plates across lanes. Fast ink drops captions. Fixed dies can print a stale sign. The trial is a local algorithm comparison using invented work orders. No outcome changes a real worker, deployment, membership or permissions.

The chief is a scripted proxy. Its greeting reflects your selected callsign and last explicit chief response. Ordinary use stays in memory. Under **Local profile & reset**, Save locally writes one ten-character versioned record to `phantom.signalcrew.visitor.v1`. It holds only bounded indexes for pair, role, shell, color, goal, cap and last chief choice. Recall explicitly reads it. Reset clears the in-page choices and removes this one record. Storage can be blocked or behave differently on file URLs. The profile never stores drafts, transcripts, marks or work orders. An explicit JSON download saves the reviewed note separately. Reset cannot remove that file.

## Access and verification

Tab moves between groups. Arrow keys pick native radio options. Use Space or Enter for actions. Escape stops the pose or returns from a card to editing. System reduced motion holds a single pose. The software renderer handles missing WebGL2. Text details and controls remain when canvas is unavailable.

Run the following from this directory. These checks are separate from the root suite.

```sh
node --test *.test.mjs
node build.mjs
node browser.cjs
node campaign.cjs
node proposal-browser.cjs
```

The three optional browser checks use existing Playwright and Chromium. Set CHROMIUM to the executable if needed. Set SCREENSHOT_DIR to keep local captures. They consume the exact emitted HTML offline, including keyboard, emulated phone touch, reduced motion, storage isolation, denied rendering, recipient changes, cancellations, synthetic transcripts and a complete three-shift run. The unit tests inject a denied transcript source and stale completions. They also check fixture bytes and repository compatibility against Factory Workshop. The proposal browser check compares actual downloaded bytes with the fixture. Physical devices and browser-specific file policies remain separate checks.

The mark is the original `public/mark.svg`. The portrait reuses the MIT Signal Crew wardrobe, poses, stage and Switchyard cosmetic vocabulary. The station and pin drawings are original SVG. Route scout, Signal pilot and Track keeper wear the Ranger, Pilot and Keeper suits. See the kit LICENSE.
