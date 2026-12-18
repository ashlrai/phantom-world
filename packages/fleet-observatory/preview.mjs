// Loopback-only example. Serve fixed package assets with no application endpoints.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const assets = new Map(
  ['index.html', 'style.css', 'observatory.js', 'exercise.js', 'skyline.js', 'panel.js'].map(name => [
    '/' + name, {
      type: { html: 'text/html', css: 'text/css', js: 'text/javascript' }[name.split('.').at(-1)],
      body: readFileSync(new URL(name, import.meta.url)),
    },
  ]),
);

export function preview(port = 4187) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new TypeError('Invalid preview port');
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const asset = assets.get(req.url === '/' ? '/index.html' : req.url);
    if (!asset) return res.writeHead(req.url === '/favicon.ico' ? 204 : 404).end();
    res.writeHead(200, { 'Content-Type': asset.type + '; charset=utf-8' });
    res.end(req.method === 'GET' ? asset.body : undefined);
  });
  return server.listen(port, '127.0.0.1');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = preview(Number(process.env.PORT ?? 4187));
  server.on('listening', () => console.log('Fleet observatory · http://127.0.0.1:' + server.address().port + '/'));
  server.on('error', () => {
    console.error('Cannot open the local preview. Choose a different PORT.');
    process.exitCode = 1;
  });
}
