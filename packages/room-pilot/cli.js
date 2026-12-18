import { init } from './fixtures.js';
import { start } from './pilot.js';

const [action, dir, option, ...extra] = process.argv.slice(2);
try {
  if (action === 'init' && dir && !extra.length && (option === undefined || option === '--isolation-pair')) {
    init(dir, Boolean(option));
    console.log('Local fixtures ready. Each subject has a separate .key file in the new directory.');
  } else if (action === 'start' && dir && option === undefined) {
    const pilot = await start(dir);
    let stopping = false;
    async function stop() {
      if (stopping) return;
      stopping = true;
      await pilot.stop();
    }
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    console.log(JSON.stringify(pilot.urls));
  } else {
    console.error('Usage: node packages/room-pilot/cli.js init NEW_DIR [--isolation-pair] | start DIR');
    process.exitCode = 2;
  }
} catch {
  console.error(
    action === 'init'
      ? 'Pilot setup failed. Check the openssl CLI and use a new private directory.'
      : 'Pilot unavailable. Check the private fixture, certificate lifetime, single owner and saved loopback ports.',
  );
  process.exitCode = 1;
}
