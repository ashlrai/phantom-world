import { openWindows } from './desks.mjs';
import { pathToFileURL } from 'node:url';
import { documentFor } from './build.mjs';
import { pair } from './pair.mjs';

export function openDesks({ headless, profiles, solo = false } = {}) {
  return openWindows({ headless, profiles, dispatch: solo ? null : pair(), html: documentFor(!solo) });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const solo = process.argv[2] === '--solo';
  const session = await openDesks({ solo });
  console.log(
    solo
      ? 'Solo practice is open. Close the window to finish.'
      : 'Two offline desks are open. Arrange the windows side by side. Close either to end the shift.',
  );
  process.once('SIGINT', session.close);
  process.once('SIGTERM', session.close);
}
