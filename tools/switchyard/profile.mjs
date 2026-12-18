// Run from the patched checkout, passing a clean copy of the pinned main.
// Launch a fresh browser per mode. Each scene replays the same 40 frames 4x.
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { route } from './route.mjs';

const [base, output = 'switchyard-results.json'] = process.argv.slice(2);
assert(base, 'Pass an unmodified checkout of 43987ce as the first argument');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(digest(await readFile(resolve(base, 'public/art/index.js'))), '22e2ccca2afa3348045336c41e7900d756da71000f9754107a2dcdb01fd2a7c1');
const frames = await route(base);
assert.deepEqual(await route('.'), frames);
const report = { pin: '43987ce8d26fd6a04af7efb1fec4f5913310ce73',
  routeSHA256: digest(JSON.stringify(frames)), width: 1280, height: 720, runs: [] };
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-networking'];
async function measure(root, version, preference) {
  const { makeServer } = await import(pathToFileURL(resolve(root, 'server/http.js')));
  const service = makeServer();
  service.server.listen(0, '127.0.0.1');
  await once(service.server, 'listening');
  const origin = 'http://127.0.0.1:' + service.server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args });
    const errors = [];
    const page = await browser.newPage({ viewport: { width: report.width, height: report.height } });
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', req => {
      const url = new URL(req.request().url());
      if (url.origin !== origin) { errors.push('Off-loopback request'); return req.abort(); }
      // Only the harness markup changes. Use the actual served game modules.
      if (url.pathname === '/') return req.fulfill({ contentType: 'text/html',
        body: '<style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas id="yard"></canvas>' });
      return req.continue();
    });
    await page.goto(origin);
    const harness = await page.evaluateHandle(async preference => {
      if (preference) localStorage.setItem('yard:render', preference);
      const start = performance.now();
      const { createScene } = await import('/art/index.js');
      const canvas = document.querySelector('canvas');
      const scene = createScene(canvas);
      if (scene.kind !== 'webgl2') throw Error('WebGL required for comparisons');
      const initMs = performance.now() - start;
      const gl = canvas.getContext('webgl2');
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const validate = frame => scene.draw({ ...frame, width: innerWidth, height: innerHeight, dt: 1/60 });
      async function capture(inputs) {
        function freeze(o) {
          if (!o || typeof o !== 'object') return o;
          Object.values(o).forEach(freeze);
          return Object.freeze(o);
        }
        const route = inputs.map(freeze);
        const next = () => new Promise(requestAnimationFrame);
        const queries = [], samples = [];
        let start = await next(), dt = 1 / 60;
        for (const input of route) {
          const frame = Object.freeze({ ...input, width: innerWidth, height: innerHeight, dt });
          const q = timer && gl.createQuery();
          if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
          const t = performance.now();
          scene.draw(frame);
          const submitMs = performance.now() - t;
          if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(q); }
          const end = await next();
          samples.push({ ms: end - start, submitMs, width: canvas.width, height: canvas.height,
            tier: canvas.dataset.switchyard ?? 'stock' });
          dt = Math.min(.1, (end - start) / 1000);
          start = end;
        }
        for (let i = 0; queries.length && i < 30 &&
          !gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE); i++) await next();
        const disjoint = timer && gl.getParameter(timer.GPU_DISJOINT_EXT);
        queries.forEach((q, i) => {
          if (!disjoint && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
            samples[i].queryMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          }
          gl.deleteQuery(q);
        });
        if (gl.getError() || scene.kind !== 'webgl2') throw Error('WebGL failure');
        return samples;
      }
      const meta = { initMs, timer: !!timer, renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) };
      return { meta, capture, validate };
    }, preference);
    const meta = await harness.evaluate(api => api.meta);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable', { timeDomain: 'timeTicks' });
    async function cpu() {
      const m = (await cdp.send('Performance.getMetrics')).metrics;
      return m.find(i => i.name === 'ThreadTime')?.value;
    }
    const result = { version, ...meta, browser: browser.version(), captures: [] };
    for (const name of ['cold', 'warm1', 'warm2', 'warm3']) {
      const start = await cpu();
      const samples = await harness.evaluate((api, inputs) => api.capture(inputs), frames);
      const threadMs = ((await cpu()) - start) * 1000 / samples.length;
      assert.equal(samples.length, frames.length);
      assert.equal(samples[0].tier === 'stock', !preference);
      const mean = samples.reduce((s, r) => s + r.ms, 0) / samples.length;
      result.captures.push({ name, mean, threadMs, samples });
      console.log(version, name, mean.toFixed(2), samples.at(-1).tier);
    }
    // Outside timing, compare full pixels and draw submissions before and
    // during Shift, at the finish and on replay. Readback stalls are excluded.
    result.validation = await harness.evaluate(async (api, records) => {
      const canvas = document.querySelector('canvas');
      const gl = canvas.getContext('webgl2');
      const call = gl.drawArrays.bind(gl);
      const counts = [];
      gl.drawArrays = (type, start, count) => {
        counts.push([type, count]);
        call(type, start, count);
      };
      const checks = [];
      for (const frame of records) {
        // Compare cold draw order across revisions. A warm camera may now
        // legitimately skip the sky and land, so invalidate it before counting.
        api.validate({ ...frame, lobby: true });
        counts.length = 0;
        api.validate(frame);
        const { width, height } = canvas;
        const rgba = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        const hash = await crypto.subtle.digest('SHA-256', rgba);
        checks.push({ width, height, draws: counts.slice(),
          hash: [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, '0')).join('') });
      }
      return checks;
    }, [frames[18], frames[19], frames[20], frames[37], frames[39]]);
    await harness.dispose();
    assert.deepEqual(errors, []);
    report.runs.push(result);
    await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  } finally {
    await browser?.close();
    await service.stop();
  }
}
const sequence = [[base, 'baseline', null], ['.', 'adaptive', 'switchyard'], ['.', 'unchanged-default', null]];
if (process.argv.includes('--reverse')) sequence.reverse();
if (process.argv.includes('--high')) sequence.push(['.', 'high', 'switchyard-high']);
for (const entry of sequence) await measure(...entry);
assert.deepEqual(report.runs.find(r => r.version === 'baseline').validation,
  report.runs.find(r => r.version === 'unchanged-default').validation);
console.log('PASS · Five stock RGBA hashes and ordered WebGL draws match exactly');
