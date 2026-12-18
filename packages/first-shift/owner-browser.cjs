'use strict';
const assert = require('node:assert/strict');

module.exports = async function owner(browser, fresh) {
  const { exerciseOwner } = await import('./test/owner-build.mjs');
  const runs = await exerciseOwner();
  for (const [bytes, status] of [[runs.fresh.html, 'Fresh · Synthetic exercise'], [runs.stale.html, 'Stale'],
    [runs.unknown.html, 'Unknown'], [runs.disconnected, 'Disconnected or different World']]) {
    for (const [width, height, touch] of [[320, 568, true], [1280, 800, false]]) {
      const page = await fresh(browser, width, height, touch, true, true, bytes);
      const open = selector => touch ? page.tap(selector) : page.locator(selector).press('Enter');
      await open('#owner-entry');
      assert.equal(await page.locator('#worker-receipt summary:focus').count(), 1);
      assert.equal(await page.locator('#owner-state').textContent(), status);
      assert.equal(await page.locator('#job-state').textContent(), 'Recorded only');
      assert.ok(await page.locator('#setup').isVisible());
      await open('#worker-receipt summary');
      const detail = page.locator('#worker-detail');
      assert.ok(await detail.isVisible());
      if (status.startsWith('Fresh')) {
        assert.match(await detail.textContent(), /Matching worker observed .*Revision 7 .*Attempt 1/);
        if (touch) await page.clock.fastForward(61000);
        else await open('#forget');
        assert.equal(await page.locator('#owner-state').textContent(), touch ? 'Stale' : 'Revoked for this view');
      }
      assert.match(await detail.textContent(), /Worker unknown/);
      assert.equal(await page.locator('#forget').isVisible(), false);
      assert.equal(await page.locator('dialog[open]').evaluate(el => el.scrollWidth > el.clientWidth), false);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#owner-entry:focus').count(), 1);
      await page.context().close();
    }
  }
  console.log('PASS scratch World + separate exercise export, worker receipt, expiry, clear, stale, unknown, disconnect at 320 and 1280');
};
