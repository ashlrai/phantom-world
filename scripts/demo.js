import { example } from '../fixtures/observation.js';
import { observer } from '../server/observer.js';
import { makeServer } from '../server/http.js';

const port = Number(process.env.PORT || 4173);
let revision = 0;
const mirror = observer({
  read: async () => {
    const value = example(Date.now(), revision + 1, revision % 3);
    revision++;
    return Buffer.from(JSON.stringify(value));
  },
});
await mirror.refresh();
const timer = setInterval(() => mirror.refresh(), 9000);
timer.unref();
const app = makeServer({ mirror });
app.server.listen(port, '127.0.0.1', () => {
  console.log('Exercise · synthetic observations · no fleet connection.');
  console.log('Host only · http://127.0.0.1:' + port + '/#observe=' + mirror.pin);
});
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    clearInterval(timer);
    app.stop();
  });
