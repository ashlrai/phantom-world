import { writeSync } from 'node:fs';
import { busy, loadStore, requirement } from '../server/store-runtime.js';

if (process.argv.length !== 3 || process.argv[2].startsWith('-')) {
  console.error('Usage: node scripts/provision-room.js PRIVATE_DIRECTORY');
  process.exit(1);
}

const adapter = await loadStore();
if (!adapter) {
  console.error(requirement);
  process.exit(1);
}
let writing = false;
try {
  const store = adapter.openStore(process.argv[2], { provision: true });
  try {
    store.provision(({ id, keys }) => {
      const output = Buffer.from(
        [
          'Room ID    ' + id,
          'Host key   ' + keys[0],
          'Peer key   ' + keys[1],
          'Save each member key privately. They are shown only once.',
          '',
        ].join('\n'),
      );
      // A single small, checked write avoids asynchronous stdout failures
      // arriving after COMMIT. An incomplete write also cancels the pair.
      writing = true;
      if (writeSync(1, output) !== output.length) return false;
      writing = false;
      return true;
    });
  } finally {
    store.close();
  }
} catch (error) {
  console.error(
    writing
      ? 'Could not deliver both member keys. Discard partial output and retry provisioning.'
      : busy(error)
        ? 'Room store is busy. Discard any displayed keys and stop the service before retrying.'
        : 'Could not provision a pair. Discard any displayed keys and check the private directory.',
  );
  process.exitCode = 1;
}
