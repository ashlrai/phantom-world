# Phantom World offline start card

Extract the whole archive. Open **Phantom-World-Offline/START.html** in a browser that permits local HTML. Keep the Trips folder beside it. Tab moves between cards. Press Enter or tap a card. Use browser Back to return.

| Choose | First screen | What to try |
| --- | --- | --- |
| Watch First Shift | Historical recording of Phantom #14518 | Choose Receipt 0:42 to see why the train waited after a passing test. |
| Job Queue | Public replay of three recorded jobs | Inspect the Fast gate receipt. Synthetic trial is a separate exercise. |
| Local co-op setup | Shared keyboard instructions and optional two-window setup | Open Twin Shift and choose Play both desks. Take turns inspecting and routing. |
| Lantern Hill | Fictional ferry game | Choose Find the delay to compare printing and rework. |

The start card and setup page use only native links and embedded styles. Playing needs no account or connection. External GitHub links inside editions are optional. Nothing here shows current work. The setup page launches no process and admits no player.

## What can you tell from a receipt?

Follow **Watch First Shift → Receipt 0:42**. The Fast gate test passed, but this cut has no matching merge yet. In **Job Queue**, choose **Fast gate** to find the same recorded GitHub job. Both are views of public history.

In **Local co-op setup**, open **Twin Shift → Play both desks**. The first stop shows an earlier event in the same recording. The job is queued. Choose **Awaiting start**, then **Hold here**. Open **Receipt book** and check which choices earned points. Use browser Back to return to setup and open **After the first stop, what did we change?** The receipt records a local decision. It cannot trigger a real job or establish a deployment.

## Build from a source checkout

With Node 22 or newer, run these commands from the repository root. The builder creates a fresh folder in the current directory and refuses to overwrite it. Move an existing copy before rebuilding.

```sh
node --test packages/district-walkthrough/offline-start/routes.test.mjs
node packages/district-walkthrough/offline-start/build.mjs
```

Open **Phantom-World-Offline/START.html**. To test an archive with existing Python 3, Playwright for Node and Chromium, run the following from the same directory. Set CHROMIUM_PATH to an existing browser executable if necessary.

```sh
python3 -m zipfile -c Phantom-World-Offline.zip Phantom-World-Offline
python3 -m zipfile -t Phantom-World-Offline.zip
python3 -m zipfile -e Phantom-World-Offline.zip review
node packages/district-walkthrough/offline-start/browser.cjs --extracted
```

Keep the fresh `Phantom-World-Offline` folder in place. With `--extracted`, the checker compares the six HTML files and license in `review/Phantom-World-Offline` against that build before opening the extracted bytes. Omit that flag to check just the fresh build. Folder arguments are refused. Chromium receives those bytes offline in memory. No web server runs. Optional `--proof` writes the start card, first receipt and explanation at both widths. A single selection means one tap or one Enter on the focused link. Tab traversals and follow-up actions inside the destination are separate. The test checks the first action inside each edition, including both links to the same recorded job, the shared practice receipt, the local explanation and the first Forge choice. It checks browser Back, touch target bounds, unexpected requests and enlarged text. It cannot establish file policy support or human comprehension.

## Two windows on one computer

For separate desks, start from a Phantom World checkout on a graphical desktop with Node 22+, Playwright and Chromium already available. Run `npm --prefix packages/twin-shift start` for the recorded exercise or `npm --prefix packages/twin-shift run ferry` for the timed fictional game. Each needs its own local process pair. Each player accepts one desk. Closing either window ends that pair. The portable shared keyboard edition is a single practice session.

## Source boundaries

The folder uses the regular [First Shift](../../first-shift) and [Job Queue](../../first-shift/queue) builders with only `--stdout`, the default [Twin Shift](../../twin-shift) standalone builder and the [Lantern Hill](../lantern-hill) builder. Each page is tested byte for byte against its source build. No alpha artifact is read or substituted. This optional package leaves World Entry, the offline guide, the normal game and all four builders independent. The illustrations are original. The archive includes the repository MIT notice.
