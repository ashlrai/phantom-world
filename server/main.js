import { makeServer } from './http.js';

const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Choose an integer PORT from 1 to 65535.');
const app = makeServer();
app.server.listen(port, '127.0.0.1', () => {
  console.log('Phantom World · The Switchyard · http://127.0.0.1:' + port);
  console.log('Local room · public replay · no Phantom connection or work dispatch.');
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.stop());
