import { stopOnSignals } from './shutdown.js';
import { parseArgs } from 'node:util';
import { makeServer } from './http.js';
import { fileObserver, observerInput } from './observer.js';
import { busy, loadStore, requirement } from './store-runtime.js';

const { values } = parseArgs({
  options: {
    observe: { type: 'string' },
    'room-dir': { type: 'string' },
    'observe-room': { type: 'string' },
    'observer-key': { type: 'string' },
    help: { type: 'boolean' },
  },
});
if (values.help) {
  console.log('npm start -- [--observe FILE [--observer-key PUBLIC.pem]]');
  console.log(
    'npm start -- --room-dir DIR [--observe-room ROOM_ID --observe FILE [--observer-key PUBLIC.pem]]',
  );
  console.log(requirement);
  console.log('Use .json and .pem files directly in the working directory or PHANTOM_WORLD_OBSERVER_DIR.');
  console.log('Loopback only. No network ingest. Supply only a scoped, opted-in observation.');
  process.exit(0);
}
if (values['observer-key'] && !values.observe) throw Error('Supply --observe FILE to use an observer key.');
const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw Error('Choose an integer PORT from 0 to 65535.');
const dir = values['room-dir'];
const observeRoom = values['observe-room'];
if (dir === '' || observeRoom === '' || Boolean(observeRoom) !== Boolean(dir && values.observe)) {
  throw Error(
    'A durable observer requires --room-dir DIR, --observe FILE and --observe-room ROOM_ID together.',
  );
}
let mirror, poll, store;
if (dir) {
  const adapter = await loadStore();
  if (!adapter) {
    console.error(requirement);
    process.exit(1);
  }
  try {
    store = adapter.openStore(dir);
  } catch (error) {
    console.error(
      busy(error)
        ? 'Room store is busy. Stop the other writer before starting this service.'
        : 'Unable to open a private, initialized room store.',
    );
    process.exit(1);
  }
}
if (values.observe && store && !store.hasRoom(observeRoom)) {
  // A closed pair must never redirect its observer to a surviving pair.
  // Skip both file and key access, and do not schedule a poll.
  console.error('Observer offline. The selected room no longer exists. No observer is attached.');
} else if (values.observe) {
  try {
    // No command-line argument, including --room-dir, selects the trusted root.
    const root = process.env.PHANTOM_WORLD_OBSERVER_DIR ?? process.cwd();
    const source = observerInput(root, values.observe, '.json');
    const key = values['observer-key'];
    const pem = key === undefined ? undefined : observerInput(root, key, '.pem');
    mirror = await fileObserver(source, pem, store?.watermark(observeRoom));
  } catch {
    console.error('Check the observer directory, JSON file and optional public PEM key. See --help.');
    process.exit(1);
  }
  await mirror.refresh();
  poll = setInterval(() => mirror.refresh(), 1000);
  poll.unref();
}
const app = makeServer({ mirror, store, observeRoom });
app.server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + app.server.address().port;
  console.log('Phantom World · The Switchyard · ' + url);
  console.log('Local room · public replay · no work dispatch.');
  if (store) console.log('Durable pairs · each person signs in with their own key.');
  if (mirror && !store) {
    console.log('Observer host only. Keep this local URL private. Use the in-game seat key for player two.');
    console.log(url + '/#observe=' + mirror.pin);
  }
});
stopOnSignals({ stop: () => app.stop(), timer: poll });
