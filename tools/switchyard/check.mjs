import { chromium } from 'playwright-core';
import { makeServer } from '../../server/http.js';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { camera } from '../../public/art/math.js';

const service = makeServer();
service.server.listen(0, '127.0.0.1');
await once(service.server, 'listening');
const origin = 'http://127.0.0.1:' + service.server.address().port;
const errors = [];
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-networking'],
  });
  for (const [mode, fault, kind] of [
    [null, '', 'webgl2'], ['economy', '', 'webgl2'], ['atlas', '', 'atlas'],
    ['switchyard', 'missing', 'webgl2'], ['switchyard', 'unavailable', 'atlas'],
    ['switchyard', 'resize', 'atlas'], ['switchyard-high', '', 'webgl2'], ['switchyard', '', 'webgl2'],
  ]) {
    const mobile = mode === 'switchyard' && !fault;
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
    const page = await browser.newPage({ viewport, hasTouch: mobile });
    const requests = [], moves = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.origin !== origin) errors.push('External resource');
      requests.push(url.pathname);
      if (url.pathname === '/api/command') moves.push(request.postDataJSON());
    });
    if (fault === 'missing') await page.route('**/art/switchyard.js', r => r.abort());
    await page.addInitScript(({ mode, fault }) => {
      if (mode) localStorage.setItem('yard:render', mode);
      if (fault === 'unavailable') {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
          return type === 'webgl2' ? null : get.call(this, type, ...args);
        };
      }
      if (fault === 'resize') {
        const check = WebGL2RenderingContext.prototype.checkFramebufferStatus;
        let n = 0;
        WebGL2RenderingContext.prototype.checkFramebufferStatus = function(...args) {
          return ++n === 2 ? this.FRAMEBUFFER_UNSUPPORTED : check.apply(this, args);
        };
      }
    }, { mode, fault });
    await page.goto(origin);
    await page.locator('#yard[data-renderer="' + kind + '"]').waitFor();
    await page.locator('#paint button').first().waitFor();
    const optedIn = mode?.startsWith('switchyard') && !fault;
    const yard = page.locator('#yard');
    if (optedIn) {
      await page.locator('#yard[data-switchyard]').waitFor();
      if (!mobile) assert.equal(await yard.getAttribute('data-switchyard'), 'high');
      await page.click('[data-mode="solo"]');
      await page.click('#enter');
      await page.locator('#mission h2').waitFor();
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      if (process.env.CAPTURES) await page.screenshot({
        path: process.env.CAPTURES + '/' + (mobile ? 'touch' : 'high') + '.png',
      });
      const command = () => page.waitForRequest(r => r.url().endsWith('/api/command') &&
        r.postDataJSON().type === 'walk');
      const [px, py] = camera(viewport.width, viewport.height, false).project(1, 0, 0);
      const walk = command();
      if (mobile) await page.touchscreen.tap(px, py);
      else await page.mouse.click(px, py);
      const pos = (await walk).postDataJSON();
      assert.ok(Math.abs(pos.x - 1) < .08 && Math.abs(pos.z) < .08);
      if (mobile) await page.tap('#lens');
      else {
        const keyboard = command();
        await page.keyboard.down('d');
        await keyboard;
        await page.keyboard.up('d');
        await page.keyboard.press('Shift');
      }
      await page.getByText('Intake · queued').waitFor();
      await page.click('#dismiss');
      assert.ok(moves.every(m => ['walk', 'halt'].includes(m.type)));
    } else {
      assert.equal(await yard.getAttribute('data-switchyard'), null);
      if (!fault) assert.ok(!requests.some(x => /\/(budget|switchyard)\.js$/.test(x)));
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('yard:render')), mode);
    console.log('PASS', mode ?? 'default', fault || 'normal', kind, mobile ? 'tap and Shift' : '');
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await service.stop();
}
