# World Entry

A small offline starting page for one recording, [First Shift v0.1.0-alpha.1](https://github.com/ashlrai/phantom-world/releases/tag/v0.1.0-alpha.1). The train illustrates a historical Phantom change. No login, live feed, shared room or participation is required. There is no project directory or navigation to external sites.

- **Watch** opens the silent 75-second replay directly. To keep your place, choose **Shift Evidence** inside the replay. This pauses the film. Close the inspector to stay at that time. At 1:15 all five receipts are visible.
- **Explore from 0:00** starts a fresh replay and targets **Shift Evidence**. After Watch → Back → Explore, the opening has one receipt. The entry saves no playback position.
- **Play** targets **Rehearse the crossing**. Activate it to try the fictional decision. A passing test alone leaves the train on hold.

The latter two links are ordinary fragments. They never make a choice for the visitor. If a browser does not focus a fragment, select the named button. Escape leaves the inspector or steps back in the exercise. Browser Back returns from the replay to the entry.

## Package offline

Use Node 22 or newer in this directory. Supply the unmodified [First-Shift.html release asset](https://github.com/ashlrai/phantom-world/releases/download/v0.1.0-alpha.1/First-Shift.html) on standard input. The commands below assume you already have the file outside the checkout. Replace the example path with its location. Use a shell with binary input redirection, such as Bash or cmd.exe.

```sh
node build.mjs --release < /path/to/First-Shift.html
```

Open `index.html` inside the printed output directory with a browser that permits local HTML. Keep both HTML files and the license together. The entry needs no JavaScript. The shipped replay uses its own scripts and retains its own optional extras.

The builder checks the exact length (118,258 bytes) and [published SHA-256](https://github.com/ashlrai/phantom-world/releases/download/v0.1.0-alpha.1/SHA256SUMS) before writing a single copy of the replay.

```text
7a56bad214e55854da503f00ff1e4b811ffa5d42ecb06fdcf4e872f6f4a796ce  First-Shift.html
```

A different build, including the newer First Shift on main, cannot substitute for this asset. The builder never searches directories, executes supplied content, or downloads files. Run `node build.mjs` without input to preview the held state. An invalid stream with `--release` also produces a held page and exits with status 1. Each build uses a fresh ignored directory. File removal or replacement after packaging cannot be detected by this static page.

## Verify

```sh
node --test entry.test.mjs
node entry.test.mjs --release < /path/to/First-Shift.html
python3 browser.py < /path/to/First-Shift.html
```

The first command covers unavailable and rejected inputs. The second also tests the released bytes, the three links and a single-byte mutation. The optional browser check requires an existing Python Playwright and Chromium installation. Set `CHROMIUM` to the executable path if needed. Run these package checks separately from the root test matrix.

Chromium runs offline against the exact documents fulfilled in memory with service workers blocked. Tests exercise normal and reduced motion, keyboard navigation, native fragment focus, touch input at phone width, in-place inspection, Back followed by a fresh replay and the held state at 320 × 568 and 1280 × 800. This does not certify individual local-file policies.

The complete entry is limited to 10 KiB raw and 3,900 bytes gzip. Counts exclude headers. The replay loads only on navigation. No tracking, prefetch, server, storage, sound or animation is added to the entry.
