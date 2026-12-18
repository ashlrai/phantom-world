import { parseArgs } from 'node:util';
import { makeServer } from './http.js';
import { fileObserver } from './observer.js';

const { values } = parseArgs({
  options: {
    observe: { type: 'string' },
    'observer-key': { type: 'string' },
    help: { type: 'boolean' },
  },
});
if (values.help) {
  console.log('npm start -- [--observe FILE [--observer-key PUBLIC.pem]]');
  console.log('Loopback only. No network ingest. Supply only a scoped, opted-in observation.');
  process.exit(0);
}
if (values['observer-key'] && !values.observe) throw Error('Supply --observe FILE to use an observer key.');
const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error('Choose an integer PORT from 1 to 65535.');
let mirror, poll;
if (values.observe) {
  try {
    mirror = await fileObserver(values.observe, values['observer-key']);
  } catch {
    console.error('Unable to load the configured public observer key.');
    process.exit(1);
  }
  await mirror.refresh();
  poll = setInterval(() => mirror.refresh(), 1000);
  poll.unref();
}
const app = makeServer({ mirror });
app.server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + port;
  console.log('Phantom World · The Switchyard · ' + url);
  console.log('Local room · public replay · no work dispatch.');
  if (mirror) {
    console.log('Observer host only. Keep this local URL private. Use the in-game seat key for player two.');
    console.log(url + '/#observe=' + mirror.pin);
  }
});
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    clearInterval(poll);
    app.stop();
  });
