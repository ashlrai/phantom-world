// Run against exactly the portable bytes, with no server and no external requests.
'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const html = execFileSync(process.execPath, [join(__dirname, 'build.mjs'), '--stdout']);
const url = 'http://127.0.0.1/First-Shift.html';
const errors = [];
const executablePath = process.env.CHROMIUM_PATH ||
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

async function fresh(browser, width, height, mobile, reduced, clock = false, documentBytes = html) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, offline: true,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(4000);
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('websocket', () => errors.push('Unexpected socket'));
  let loads = 0;
  await page.route('**/*', (route) => {
    if (route.request().url() === url && route.request().method() === 'GET' && !loads++) {
      return route.fulfill({ body: documentBytes, contentType: 'text/html; charset=utf-8' });
    }
    errors.push('Unexpected request ' + route.request().url());
    return route.abort();
  });
  if (clock) await page.clock.install(clock === true ? {} : { time: clock });
  await page.goto(url);
  if (!clock) await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length);
  await page.evaluate(() => {
    window.actions = [];
    document.addEventListener('click', () => window.actions.push(performance.now()), true);
  });
  return page;
}

async function fits(page, selector) {
  const visible = await page.locator(selector).evaluateAll((elements) => elements.every((button) => {
    const box = button.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight && box.height >= 44 &&
      box.left >= 0 && box.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
  }));
  assert.ok(visible, 'Expected full-size visible controls ' + selector);
}

async function measure(page, mobile) {
  assert.equal(await page.locator('#toggle').getAttribute('aria-label'), 'Pause replay');
  assert.equal(await page.locator('iframe, audio, video, dialog[open]').count(), 0);
  assert.match(await page.locator('#home').innerText(), /public replay/i);
  await fits(page, '#play,#neighbor,#inspect,#toggle');
  const play = page.getByRole('button', { name: /Contributor/i });
  if (mobile) await play.tap();
  else await play.click();
  await page.locator('#decision').waitFor();
  const stats = await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve({
      fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime,
      actions: window.actions.length, latency: Math.round(performance.now() - window.actions[0]),
      scroll: window.scrollY,
    })));
  }));
  assert.equal(stats.actions, 1);
  assert.equal(stats.scroll, 0);
  assert.equal(await page.locator('#decision button').count(), 2);
  await fits(page, '#decision button');
  const size = page.viewportSize();
  console.log(size.width + 'x' + size.height, mobile ? 'touch' : 'mouse', 'FCP', stats.fcp,
    'ms, 1 activation, 0 scroll, activation to second animation frame', stats.latency, 'ms');
}

async function rehearsal(page, mobile) {
  const act = (selector) => mobile ? page.tap(selector) : page.click(selector);
  const rail = () => page.locator('#yard.open').count();
  const panel = page.locator('#decision [role=status]');
  const feedback = async (state, message) => {
    assert.equal(await panel.getAttribute('data-feedback'), state);
    assert.equal(await panel.getAttribute('aria-atomic'), 'true');
    assert.match(await panel.innerText(), message);
    assert.ok(await panel.evaluate(element => {
      const box = element.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
    }));
  };
  await feedback('awaiting', /signal standing by/i);
  for (const [count, notice] of [[3, /no new receipt/i], [4, /not a merge/i]]) {
    await act('[data-choice=clear]');
    await feedback('blocked', notice);
    await fits(page, '#decision button');
    assert.equal(await rail(), 0);
    await act('#inspect');
    assert.equal(await page.locator('#facts dt').count(), count);
    assert.doesNotMatch(await page.locator('#facts').innerText(), /90d71f5c/);
    await act('#close');
    await act('[data-choice=hold]');
    await feedback('held', /train held.*next recorded receipt/is);
    assert.equal(await rail(), 0);
  }
  await act('#inspect');
  assert.equal(await page.locator('#facts dt').count(), 5);
  await act('#close');
  await act('[data-choice=hold]');
  await feedback('held', /train held.*matching merge/is);
  assert.equal(await rail(), 0);
  await act('[data-choice=clear]');
  await page.locator('#cross').waitFor();
  assert.equal(await rail(), 1);
  assert.match(await page.locator('#cross [data-feedback=clear]').innerText(), /crossing cleared.*matching merge verified/is);
  assert.equal(await page.locator('#cross h2:focus').count(), 1);
  if (await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  }
  await page.keyboard.press('Shift');
  assert.equal(await page.locator('#facts dt').count(), 5);
  assert.match(await page.locator('#facts').innerText(), /90d71f5cd4aba3c1d2cd7fef645094e900983418/);
  await page.keyboard.press('Escape');
  await act('#again');
  await page.locator('#decision').waitFor();
  await feedback('awaiting', /signal standing by/i);
  await act('#back');
  await page.locator('#home').waitFor();
  assert.equal(await page.locator('#play:focus').count(), 1);
}

async function evidence(page) {
  await page.waitForFunction(() => Number(document.querySelector('#seek').value) >= 1);
  await page.click('#toggle');
  const seek = page.locator('#seek');
  await seek.press('Home');
  for (const [at, count, clock] of [[0, 1, '22:50:40'], [9, 2, '22:50:44'], [18, 3, '22:51:02'],
    [30, 3, '22:51:02'], [42, 4, '22:53:05'], [55, 4, '22:53:05'], [56, 5, '22:56:30'], [0, 1, '22:50:40']]) {
    await seek.fill(String(at));
    assert.equal(await page.locator('#clock').textContent(), clock + ' UTC');
    assert.equal(await page.locator('#yard.open').count(), Number(at >= 56));
    await page.keyboard.press('i');
    assert.equal(await page.locator('#facts dt').count(), count);
    assert.equal((await page.locator('#facts').innerText()).includes('90d71f5c'), at >= 56);
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await seek.press('End');
  await page.click('#toggle');
  assert.equal(await seek.inputValue(), '0');
  await page.click('#toggle');
}

async function siblings(page) {
  await page.click('#home [data-open=tape]');
  const tape = page.frameLocator('iframe[title="Shift Tape"]');
  await tape.locator('#play').click();
  await tape.locator('#scrub').press('End');
  await tape.locator('#inspect').click();
  assert.match(await tape.locator('#facts').innerText(), /90d71f5cd4/);
  await page.click('#return');
  await page.locator('#home').waitFor();
  assert.equal(await page.locator('iframe').count(), 0);
  await page.click('#neighbor');
  const workshop = page.frameLocator('iframe[title="Factory Workshop"]');
  const next = workshop.locator('#next');
  await next.waitFor();
  const source = await page.locator('iframe[title="Factory Workshop"]').getAttribute('srcdoc');
  assert.equal(source, require('../factory-workshop/standalone.cjs'));
  await next.click();
  assert.equal(await workshop.locator('#repos input:checked').count(), 0);
  await workshop.locator('#repos label').first().click();
  await next.click();
  await next.click();
  assert.match(await workshop.locator('#json').textContent(), /local-simulation/);
  await page.click('#return');
  await page.locator('#home').waitFor();
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
}

async function unavailableWorkshop(browser) {
  const broken = html.toString().replace(/"workshopDeflate":"[^"]+"/, '"workshopDeflate":"AA=="');
  const page = await fresh(browser, 320, 568, true, true, false, Buffer.from(broken));
  await page.tap('#neighbor');
  await page.getByText(/Workshop unavailable/).waitFor();
  assert.equal(await page.locator('iframe').count(), 0);
  await page.tap('#return');
  await page.locator('#home').waitFor();
  await page.tap('#moment');
  assert.equal(await page.locator('#seek').inputValue(), '42');
  await page.context().close();
  console.log('PASS unavailable Workshop keeps Back and the public receipt usable');
}

async function firstVisit(browser, width, height, touch, reduced) {
  const page = await fresh(browser, width, height, touch, reduced, true);
  const context = page.context();
  const target = reduced ? 'https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937'
    : 'https://github.com/ashlrai/phantom/pull/14518';
  const requests = [];
  // Fulfill only the explicit second activation, locally, in the new tab.
  await context.route('**/*', route => {
    requests.push(route.request().url());
    return route.fulfill({ body: 'Offline destination check', contentType: 'text/plain' });
  });
  const activate = selector => touch ? page.tap(selector) : page.click(selector);
  await fits(page, '#moment');
  await activate('#moment');
  await fits(page, '#source-link, #job-link');
  assert.equal(await page.locator('#close:focus').count(), 1);
  assert.equal(await page.locator('#seek').inputValue(), '42');
  assert.equal(await page.locator('#facts dt').count(), 4);
  assert.equal(await page.locator('#hold-proof').isVisible(), true);
  assert.equal(await page.locator('#yard.open').count(), 0);
  assert.equal(await page.locator('#job-state').textContent(), 'Recorded only');
  assert.equal(await page.locator('#check-status').textContent(), 'Recorded job · Offline replay, no live feed');
  assert.deepEqual(requests, []);
  const nextTab = context.waitForEvent('page');
  await activate(reduced ? '#job-link' : '#source-link');
  const destination = await nextTab;
  await destination.waitForLoadState();
  assert.deepEqual(requests, [target]);
  assert.deepEqual(await destination.evaluate(() => [document.referrer, window.opener]), ['', null]);
  assert.deepEqual(await page.evaluate(() => [window.actions.length, scrollY, document.querySelector('dialog').scrollTop]), [2, 0, 0]);
  await destination.close();
  await page.bringToFront();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#moment:focus').count(), 1);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#source-link:focus').count(), 1);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#job-link:focus').count(), 1);
  await activate('#follow');
  assert.equal(await page.locator('#toggle:focus').count(), 1);
  await page.clock.fastForward(13000);
  assert.equal(await page.locator('#yard.open').count(), 0);
  await page.clock.fastForward(1500);
  assert.equal(await page.locator('#yard.open').count(), 1);
  await page.keyboard.press('Shift');
  assert.equal(await page.locator('#facts dt').count(), 5);
  assert.equal(await page.locator('#hold-proof').isVisible(), false);
  assert.equal(await page.locator('#follow').isVisible(), false);
  if (reduced) assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  console.log(width + 'x' + height, 'reduced', reduced, reduced ? 'job' : 'PR', '2 activations, 0 scroll, no external traffic, replay PASS');
  await context.close();
}

async function checkReadings(browser) {
  const { fixture, buildFixture } = await import('./test/public-build.mjs');
  const { exerciseClock } = await import('../public-phantom-feed/fixture.mjs');
  const cases = [
    [buildFixture({}, 403), 'Offline or unavailable'],
    [buildFixture(fixture), 'Recorded job'],
    [buildFixture({ ...fixture, status: 'in_progress', completed_at: null, conclusion: null }), 'Job live at read'],
  ];
  for (const [bytes, label] of cases) {
    for (const [width, height, touch] of [[320, 568, true], [1280, 800, false]]) {
      const page = await fresh(browser, width, height, touch, true, new Date(exerciseClock), bytes);
      const state = page.locator('#job-state');
      assert.equal(await state.textContent(), label);
      await fits(page, '#moment');
      await page.locator('#moment').click();
      await fits(page, '#job-link, #source-link');
      const status = page.locator('#check-status');
      if (label === 'Offline or unavailable') {
        assert.match(await status.textContent(), /Current check unknown/);
        assert.ok(await page.locator('#revoke').isHidden());
      } else if (label === 'Recorded job') {
        assert.match(await status.textContent(), /Completed .*success/);
        await page.locator('#revoke').click();
        assert.equal(await state.textContent(), 'Revoked for this view');
      } else {
        assert.match(await status.textContent(), /in progress when checked/);
        await page.clock.fastForward(61000);
        assert.equal(await state.textContent(), 'Stale');
      }
      await page.keyboard.press('Escape');
      await page.keyboard.press('i');
      assert.equal(await page.locator('#seek').inputValue(), '42');
      assert.equal(await page.locator('#yard.open').count(), 0);
      assert.match(await status.textContent(), /Current check unknown/);
      assert.equal(await page.locator('#facts dt').count(), 4);
      await page.context().close();
    }
  }
  console.log('PASS synthetic read, expiry, recorded completion, clear and outage at 320 and 1280');
}

async function test(browser) {
  console.log('Chromium', browser.version(), 'Playwright', require('playwright/package.json').version, html.length, 'bytes');
  await checkReadings(browser);
  await unavailableWorkshop(browser);
  await require('./owner-browser.cjs')(browser, fresh);
  const trials = require('./trial-browser.cjs');
  await trials(await fresh(browser, 320, 568, true, true), fits, true);
  await trials(await fresh(browser, 1280, 800, false, false), fits, false);
  for (const reduced of [false, true]) {
    await firstVisit(browser, 320, 568, true, reduced);
    await firstVisit(browser, 1280, 800, false, reduced);
  }
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true], [360, 740, true], [1280, 720, false], [320, 568, true], [844, 390, true]]) {
    const page = await fresh(browser, width, height, mobile, width === 360);
    await measure(page, mobile);
    if (width === 360) assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await rehearsal(page, mobile);
    if (width === 1440 || width === 390) {
      await evidence(page);
      await siblings(page);
    }
    await page.close();
  }
  const spectator = await fresh(browser, 1280, 800, false, false, true);
  await spectator.clock.fastForward(43000);
  assert.equal(await spectator.locator('#cue').innerText(), 'One check passed');
  assert.equal(await spectator.locator('#yard.open').count(), 0);
  await spectator.clock.fastForward(15000);
  assert.equal(await spectator.locator('#yard.open').count(), 1);
  await spectator.clock.fastForward(19000);
  assert.equal(await spectator.locator('#toggle').getAttribute('aria-label'), 'Play replay');
  assert.equal(await spectator.locator('#seek').inputValue(), '75');
  assert.equal(await spectator.evaluate(() => window.actions.length), 0);
  await spectator.close();
  console.log('PASS silent autoplay through check, matching merge and stop at 75s with zero input (virtual clock)');
  const page = await fresh(browser, 1280, 800, false, false);
  for (const id of ['inspect', 'toggle', 'seek', 'moment', 'trial-entry']) {
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#' + id + ':focus').count(), 1);
  }
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#home [data-open=tape]:focus').count(), 1);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#play:focus').count(), 1);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  for (const expected of ['2 / 3', '3 / 3']) {
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#signal-step').innerText(), expected);
    assert.equal(await page.locator('#yard.open').count(), 0);
    assert.equal(await page.locator('[data-choice=hold]:focus').count(), 1);
  }
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.locator('#cross').waitFor();
  await page.goBack();
  await page.locator('#decision').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#home').waitFor();
  await page.close();
  assert.deepEqual(errors, []);
  console.log('PASS both outcomes, inspector cutoffs, replay controls, reduced motion, keyboard, touch, Back');
  console.log('PASS embedded Shift Tape playback and receipts, Workshop enrollment and review, zero unexpected requests or warnings');
}

(async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    await test(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
