// Browser-only integration check. Use the unmodified HTTP entry point, sound
// menu, actual room service and separate browser profiles. No injected mode.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import { makeServer } from '../../server/http.js';

const game = makeServer();
game.server.listen(0, '127.0.0.1');
await once(game.server, 'listening');
const origin = 'http://127.0.0.1:' + game.server.address().port;
const errors = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });
const capture = async (p, name) => {
  if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/' + name + '.png' });
};
let browser;
async function open(mobile, fault = null) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 960, height: 720 },
    hasTouch: mobile,
  });
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if (new URL(r.url()).origin !== origin) errors.push('Unexpected origin');
  });
  if (fault) {
    await page.addInitScript(f => {
      const deny = () => { throw new DOMException('Disabled by policy', 'SecurityError'); };
      if (f === 'both' || f === 'local') Object.defineProperty(window, 'localStorage', { get: deny });
      if (f === 'both') Object.defineProperty(window, 'sessionStorage', { get: deny });
      if (f === 'write') {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === 'yard:render') deny();
          return write.call(this, key, value);
        };
      }
    }, fault);
  }
  await page.goto(origin);
  await page.locator('#yard[data-renderer="webgl2"]').waitFor();
  assert.equal(await page.locator('#yard').getAttribute('data-switchyard'), null);
  return page;
}
async function select(page, label, touch = false) {
  await page.click('#help');
  await page.locator('#cueVolume').waitFor();
  const action = button(page, label);
  if (touch) await capture(page, 'mobile-menu');
  await Promise.all([page.waitForEvent('load'), touch ? action.tap() : action.click()]);
  await page.locator('#yard[data-renderer="webgl2"]').waitFor();
  if (label === 'Nightshift') {
    await page.locator('#yard[data-switchyard]').waitFor();
    assert.notEqual(await page.locator('#yard').getAttribute('data-switchyard'), 'high');
  } else assert.equal(await page.locator('#yard').getAttribute('data-switchyard'), null);
  await page.click('#help');
  assert.equal(await button(page, label).getAttribute('aria-pressed'), 'true');
  if (label === 'Nightshift' && !touch) await capture(page, 'nightshift-menu');
  await page.click('#dismiss');
}
async function pair(a, b) {
  const host = await open(false);
  await host.fill('#name', a);
  await host.click('#enter');
  await host.click('#showKey');
  const key = await host.locator('#content .key').innerText();
  await host.click('#dismiss');
  const peer = await open(true);
  await peer.click('[data-mode="join"]');
  await peer.fill('#name', b);
  await peer.fill('#key', key);
  await peer.click('#enter');
  for (const tab of [host, peer]) await tab.locator('#count').filter({hasText: '2/2'}).waitFor();
  return [host, peer];
}
async function advance(pair, step) {
  const captain = pair[step], scout = pair[1 - step];
  await captain.keyboard.press('e');
  await scout.keyboard.press('e');
  await scout.locator('#mission').getByText('Link armed', { exact: false }).first().waitFor();
  await button(captain, step ? 'Power the rail' : 'Claim route').click();
  await captain.locator('#mission h2').filter({hasText: step ? 'Cross the dead zone' : 'Catch the pulse'}).waitFor();
}
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-background-networking'],
  });
  const standard = await pair('Gale', 'Nori');
  const night = await pair('Devi', 'Rook');
  const [one, two] = [...game.rooms.rooms];
  assert.equal(game.rooms.rooms.size, 2);
  const evidence = room => game.rooms.view(room.members[0]).evidence;
  await select(night[0], 'Nightshift');
  await select(night[1], 'Nightshift', true);
  assert.equal(game.rooms.rooms.size, 2);
  assert.deepEqual(one.players.map(x => x.name), ['Gale', 'Nori']);
  assert.deepEqual(two.players.map(x => x.name), ['Devi', 'Rook']);
  await capture(night[0], 'nightshift');
  await capture(standard[0], 'standard');
  for (const page of standard) {
    const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name));
    assert.ok(!loaded.some(x => /\/(switchyard|budget)\.js$/.test(x)));
  }
  await advance(night, 0);
  assert.equal(one.revision, 0);
  assert.equal(two.revision, 1);
  await advance(standard, 0);
  assert.deepEqual(evidence(one), evidence(two));
  await advance(standard, 1);
  assert.equal(two.revision, 1);
  await advance(night, 1);
  assert.deepEqual(evidence(one), evidence(two));
  assert.equal(evidence(one).frames.at(-1).status, 'unknown');
  assert.equal(evidence(one).attempt, 1);
  assert.deepEqual(two.paired, [0, 1]);
  assert.deepEqual(one.paired, two.paired);
  for (const [desktop, mobile] of [standard, night]) {
    await desktop.keyboard.press('Shift');
    await mobile.tap('#lens');
    for (const page of [desktop, mobile]) {
      const content = await page.locator('#content').innerText();
      assert.match(content, /Relay · unknown/i);
      assert.match(content, /61s/);
      assert.match(content, /154739757937/);
      await page.click('#dismiss');
    }
  }
  await select(night[0], '3D');
  await night[0].locator('#mission').getByText('61s', { exact: false }).first().waitFor();
  assert.equal(two.revision, 2);
  assert.equal(game.rooms.rooms.size, 2);
  assert.equal(await night[1].locator('#yard[data-switchyard]').count(), 1);
  for (const tab of [...standard, ...night]) await tab.close();
  console.log('PASS · two separate duos · four profiles · two switches each · 61s unknown · identical public job');
  console.log('PASS · menu on desktop and touch · 3D return preserves seat and partner view');
  for (const fault of ['local', 'write', 'both']) {
    const page = await open(false, fault);
    await page.click('[data-mode="solo"]');
    await page.click('#enter');
    await page.locator('#mission h2').waitFor();
    await page.click('#help');
    await button(page, 'Nightshift').click();
    await page.getByText(fault === 'both' ? /cannot restore your seat/ : /storage is blocked/).waitFor();
    await page.click('#dismiss');
    await page.keyboard.press('Shift');
    await page.getByText('Intake · queued', { exact: false }).waitFor();
    assert.equal(await page.locator('#yard[data-switchyard]').count(), 0);
    await page.close();
    console.log('PASS · storage blocked:', fault, '· standard remains playable');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await game.stop();
}
