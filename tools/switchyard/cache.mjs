// Run from repository root with Node 22+, playwright-core and local Chromium.
// node tools/switchyard/cache.mjs [optional-clean-checkout]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { route } from './route.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const frames = await route('.');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-networking'],
});

async function capture(root, mode, reference) {
  const base = resolve(root, 'public');
  const paths = ['map.js', ...readdirSync(resolve(base, 'art')).filter(n => n.endsWith('.js')).map(n => 'art/' + n)];
  const files = new Map(paths.map(p => ['/' + p, readFileSync(resolve(base, p))]));
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const { origin, pathname } = new URL(r.request().url());
    if (origin === 'https://yard.invalid') {
      if (pathname === '/') return r.fulfill({ contentType: 'text/html', body: '<canvas id="yard"></canvas>' });
      if (files.has(pathname)) return r.fulfill({ contentType: 'text/javascript', body: files.get(pathname) });
    }
    errors.push('Unexpected request');
    return r.abort();
  });
  await page.goto('https://yard.invalid/');
  const result = await page.evaluate(async ({ frames, mode, reference }) => {
    function check(ok, reason) { if (!ok) throw Error(reason); }
    if (mode !== 'webgl2') localStorage.setItem('yard:render', mode);
    const { createScene } = await import('/art/index.js');
    const canvas = document.querySelector('canvas');
    const scene = createScene(canvas);
    check(scene.view === mode, 'unexpected fallback');
    const gl = canvas.getContext('webgl2');
    const draw = gl.drawArrays.bind(gl);
    const alloc = gl.createTexture.bind(gl);
    const free = gl.deleteTexture.bind(gl);
    const live = new Set();
    let count = 0, fail = false;
    gl.drawArrays = (...args) => { count++; draw(...args); };
    gl.createTexture = () => {
      if (fail) return null;
      const tex = alloc();
      live.add(tex);
      return tex;
    };
    gl.deleteTexture = tex => { live.delete(tex); free(tex); };

    const hashes = [];
    async function render(i, width, height, lobby = false) {
      count = 0;
      scene.draw({ ...frames[i], width, height, lobby, dt: 1 / 60 });
      check(gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) === null &&
        gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) === null &&
        gl.getParameter(gl.DEPTH_WRITEMASK) && !gl.isEnabled(gl.BLEND) && !gl.isEnabled(gl.DEPTH_TEST),
        'unexpected GL state after draw');
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      check(!gl.getError() && scene.view === mode, 'GL error');
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))).join('.');
      hashes.push(hash);
      return hash;
    }

    const stock = mode === 'webgl2';
    for (const [w, h] of stock ? [[1280, 720], [390, 844]] : [[480, 270]]) {
      const first = [];
      for (const i of frames.keys()) first.push(await render(i, w, h));
      if (!reference) {
        check(live.size === (stock ? 15 : 4), 'unexpected texture count');
        for (const i of frames.keys()) {
          const hash = await render(i, w, h);
          check(hash === first[i], 'cold/warm pixels changed at frame ' + i);
          if (stock) check(count === 3, 'unexpected static draw on revisit');
        }
        hashes.splice(-frames.length);
      }
      await render(0, w, h, true);
      check(live.size === 4, 'old view textures retained');
      check(await render(0, w, h) === first[0], 'camera change reused stale pixels');
    }

    if (stock) {
      const a = await render(0, 1366, 768);
      await render(5, 1366, 768);
      await render(7, 1366, 768);
      check(await render(0, 1366, 768) === a, 'eviction changed pixels');
      if (!reference) {
        check(live.size === 5 && count === 5, 'larger view did not evict');
        await render(0, 320, 240);
        fail = true;
        await render(5, 320, 240);
        fail = false;
        await render(0, 320, 240);
        check(live.size === 4 && count === 5, 'allocation fallback did not retain one color');
        hashes.splice(-3);

        // An incomplete optional attachment must restore the previous target,
        // release other variants and leave ordinary one-color redraws usable.
        const normal = await render(0, 321, 240);
        const inspected = await render(5, 321, 240);
        const status = gl.checkFramebufferStatus;
        gl.checkFramebufferStatus = () => gl.FRAMEBUFFER_UNSUPPORTED;
        await render(7, 321, 240);
        gl.checkFramebufferStatus = status;
        check(live.size === 4 && await render(0, 321, 240) === normal &&
          await render(5, 321, 240) === inspected, 'incomplete attachment fallback');
        hashes.splice(-5);
      }
      const lost = new Promise(resolve => canvas.addEventListener('webglcontextlost', resolve, { once: true }));
      const extension = gl.getExtension('WEBGL_lose_context');
      extension.loseContext();
      await lost;
      check(scene.kind === 'atlas' && canvas !== document.querySelector('canvas'), 'context loss fallback');
      const atlas = document.querySelector('canvas');
      scene.draw({ ...frames[7], width: 320, height: 240, dt: 1 / 60 });
      // The lost context belongs to a detached canvas. Restoring it must not
      // reclaim the scene, revive cached textures or replace the active Atlas.
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('context restoration timed out')), 5000);
        canvas.addEventListener('webglcontextrestored', () => {
          clearTimeout(timeout);
          resolve();
        }, { once: true });
        setTimeout(() => extension.restoreContext(), 0);
      });
      check(!gl.isContextLost() && scene.kind === 'atlas' && atlas === document.querySelector('canvas'),
        'restored old context replaced Atlas');
      scene.draw({ ...frames[5], width: 390, height: 844, dt: 1 / 60 });
      check(atlas.width === 390 && atlas.height === 844, 'Atlas stopped drawing');
    }
    return hashes;
  }, { frames, mode, reference });
  await page.close();
  assert.deepEqual(errors, []);
  return result;
}

try {
  for (const mode of ['webgl2', 'switchyard']) {
    const hashes = await capture('.', mode, false);
    if (process.argv[2]) assert.deepEqual(hashes, await capture(process.argv[2], mode, true));
    console.log('PASS', mode, hashes.length, 'cold views, warm replay and camera invalidation',
      process.argv[2] ? 'with exact baseline pixels' : '');
  }
} finally {
  await browser.close();
}
