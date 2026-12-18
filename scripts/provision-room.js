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
try {
  const store = adapter.openStore(process.argv[2], { provision: true });
  try {
    const { id, keys } = store.provision();
    console.log('Room ID    ' + id);
    console.log('Host key   ' + keys[0]);
    console.log('Peer key   ' + keys[1]);
    console.log('Save each member key privately. They are shown only once.');
  } finally {
    store.close();
  }
} catch (error) {
  console.error(
    busy(error)
      ? 'Room store is busy. Stop the service before provisioning a new pair.'
      : 'Could not provision a pair. Use a private room directory.',
  );
  process.exitCode = 1;
}
