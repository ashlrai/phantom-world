// Optional dev check. Requires an already-installed Playwright and Chromium.
// All requests are intercepted from a strict local allowlist. No socket,
// provider, web server or installation is needed for these tests.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');

const root = resolve(__dirname, '../..');
const origin = 'http://127.0.0.1:37991';
const html = execFileSync(process.execPath, [resolve(__dirname, 'build.mjs')], { encoding: 'utf8' });
const browserPath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

async function offline(browser, variant, check) {
  const context = await browser.newContext({
    offline: true, serviceWorkers: 'block', reducedMotion: 'reduce',
    viewport: { width: 1380, height: 920 }
  });
  const page = await context.newPage();
  const single = variant.startsWith('single');
  const crlf = variant.endsWith('-crlf');
  const probe = variant.endsWith('-policy');
  // Observe enforcement before parsing any markup, including imports during startup.
  await page.addInitScript(() => {
    window.atlasViolations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.atlasViolations.push([event.effectiveDirective, event.disposition, event.blockedURI]);
    });
  });
  function fixture(body, document = false) {
    if (document && probe) {
      // Inert, local sentinels. All four must be refused by the real page policy.
      body = body.replace('<body>', `<body>
        <style>#probe { --element-probe: rejected; }</style>
        <script>window.probeScript = true;</script>
        <button id="probe" style="--attr-probe: rejected" onclick="window.probeHandler = true">Test</button>`);
    }
    return crlf ? body.replace(/\r?\n/g, '\r\n') : body;
  }
  const errors = [], requests = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (probe && m.text().includes('Content Security Policy')) return;
    errors.push(m.text().slice(0, 150));
  });
  await context.route('**/*', async route => {
    const req = route.request();
    const { pathname, origin: incoming } = new URL(req.url());
    requests.push(pathname);
    if (incoming === origin && req.method() === 'GET') {
      if (single && pathname === '/') {
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture(html, true) });
      }
      if (!single && /^\/(?:atlas\/(?:index\.html|style\.css|ui\.js)|(?:atlas\/)?src\/[a-z-]+\.js)$/.test(pathname)) {
        const mime = pathname.endsWith('.css') ? 'text/css'
          : pathname.endsWith('.html') ? 'text/html' : 'text/javascript';
        let body = readFileSync(resolve(root, pathname.slice(1)), 'utf8');
        if (variant === 'bad-catalog' && pathname === '/atlas/src/catalog.js') body = body.replace('r48', 'r49');
        if (variant === 'bad-tape' && pathname === '/atlas/src/archive.js') body = body.replace('success', 'failure');
        return route.fulfill({ contentType: mime + '; charset=utf-8', body: fixture(body, mime === 'text/html') });
      }
    }
    errors.push('Unlisted resource ' + pathname);
    return route.abort();
  });
  try {
    await page.goto(origin + (single ? '/' : '/atlas/index.html'));
    await page.locator('#loading').waitFor({ state: 'detached' });
    await check(page);
    const violations = await page.evaluate(() => window.atlasViolations);
    if (probe) {
      assert.deepEqual(violations.sort(), [
        ['script-src-attr', 'enforce', 'inline'], ['script-src-elem', 'enforce', 'inline'],
        ['style-src-attr', 'enforce', 'inline'], ['style-src-elem', 'enforce', 'inline']
      ]);
    } else {
      assert.deepEqual(violations, []);
      assert.equal(await page.locator('[style]').count(), 0);
    }
    assert.deepEqual(errors, []);
    if (single) assert.deepEqual(requests, ['/']);
    console.log(variant + ' · passed · ' + requests.length + ' in-memory resource(s), 0 external requests');
  } catch (error) {
    if (errors.length) console.error(errors);
    throw error;
  } finally {
    await context.close();
  }
}

function controls(page) {
  const button = (action, key) => page.locator(`button[data-action="${action}"]` +
    (key ? `[data-key="${key}"]` : '')).first();
  const key = (action, id) => button(action, id).press('Enter');
  const visit = district => page.locator(`.district[data-key="${district}"]`).press('Enter');
  const toggle = id => page.locator(`input[value="${id}"]`).press('Space');
  const text = selector => page.locator(selector).innerText();
  const journey = async () => {
    await page.locator('#journal').press('Enter');
    await page.locator('#verify').press('Enter');
    await page.getByText('Exact match. All decisions reproduced locally.', { exact: true }).waitFor();
    const log = await page.locator('#log-json').inputValue();
    await page.keyboard.press('Escape');
    return JSON.parse(log);
  };
  return { button, key, visit, toggle, text, journey };
}

async function fits(page, widths = [320, 390, 768, 1024, 1380]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const failures = await page.evaluate(() => {
      const seen = [];
      if (document.documentElement.scrollWidth > innerWidth) seen.push('page');
      for (const e of document.querySelectorAll('dialog[open],.panel,.pin,.counts,button:not([hidden]),.proposal,table')) {
        if (!e.offsetWidth) continue;
        if (e.scrollWidth > e.clientWidth + 1) seen.push(e.id || e.className || e.tagName);
      }
      const map = document.querySelector('.terrain')?.getBoundingClientRect();
      for (const d of document.querySelectorAll('.district')) {
        if (d.hasAttribute('style')) seen.push('inline position');
        if (getComputedStyle(d).position === 'static') continue;
        const box = d.getBoundingClientRect();
        const x = map.left + (Number(d.dataset.column) + 0.5) * map.width / 3;
        const y = map.top + (Number(d.dataset.row) + 0.5) * map.height / 2;
        if (Math.abs(box.left + box.width / 2 - x) > 1 || Math.abs(box.top + box.height / 2 - y) > 1) {
          seen.push('misplaced district ' + d.dataset.key);
        }
      }
      const pins = [...document.querySelectorAll('.pin')].map(e => e.getBoundingClientRect());
      for (let i = 0; i < pins.length; i++) {
        const a = pins[i];
        for (const b of pins.slice(i + 1)) {
          if (a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top) {
            seen.push('overlapping district names');
          }
        }
      }
      return seen;
    });
    assert.deepEqual(failures, [], 'Layout at ' + width + 'px: ' + failures.join(', '));
  }
}

async function campaign(page) {
  const { button, key, visit, toggle, text, journey } = controls(page);
  assert.equal(await page.getByRole('button', { name: /, (Source lock|Pulse guard)/ }).count(), 6);
  await fits(page, [320, 360, 375, 390, 520, 768, 860, 1024, 1280, 1920, 1380]);
  await page.locator('.links summary').press('Enter');
  assert.equal(await page.locator('.links li').count(), 5);
  assert.equal(await page.locator('.links code').count(), 5);
  await page.locator('#workshop').press('Enter');
  assert.match(await text('#contents'), /always optional/);
  assert.equal(await button('offer').count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'workshop');
  const start = await journey();
  await page.locator('#replay').press('Enter');
  await page.getByText('One recorded check', { exact: true }).waitFor();
  assert.match(await text('#contents'), /154739757937/);
  await page.locator('#contents summary').press('Enter');
  assert.match(await text('#contents'), /0431221ef0f8bcbb4b8ff5e976ae141dc1919fe8/);
  await page.keyboard.press('Escape');
  assert.deepEqual(await journey(), start);

  const cases = [
    { source: 'kiln', target: 'slipway', shared: 'mill', scope: 'revision', deck: 'handoff',
      toggle: ['same-head', 'same-project'], privateBenefit: /4 repeat inspections/, sharedBenefit: /4 repeat inspections/ },
    { source: 'beacon', target: 'viaduct', shared: 'mast', scope: 'presence', deck: 'gaps',
      toggle: ['claimed', 'running', 'pair', 'fresh'], privateBenefit: /75s of retry wait/, sharedBenefit: /60s of retry wait/ }
  ];
  for (const c of cases) {
    await visit(c.source);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'focus');
    await page.locator('.record summary').press('Enter');
    assert.match(await text('.record'), /SHA-256 matched/);
    assert.match(await text('.record'), /sample:/);
    await fits(page);
    await key('join-local');
    await key('start', c.deck);
    assert.equal(await page.getByRole('checkbox').count(), 6);
    assert.equal(await page.locator('tbody tr').count(), 5);
    assert.equal(await button('propose').isDisabled(), true);
    await key('trial');
    assert.equal(await button('trial').isDisabled(), true);
    for (const id of c.toggle) await toggle(id);
    assert.equal(await button('propose').isDisabled(), true);
    await key('trial');
    assert.equal(await text('#practice-heading'), '5 / 5 correct');
    await key('pick', '1');
    await key('pick', '2');
    await fits(page);
    await key('propose');
    assert.match(await text('.report-info'), /private blueprint earned/i);
    assert.match(await text('.spectator'), /24 mandatory checks/);
    await key('return');
    await visit(c.target);
    await key('join-local');
    await key('reuse');
    assert.match(await text('.report h1'), c.privateBenefit);
    assert.match(await text('.spectator'), /Nothing was sent/);
    await fits(page);

    const before = await journey();
    await key('workshop');
    assert.match(await text('#contents'), /No repository data or compute/);
    await page.keyboard.press('Escape');
    assert.deepEqual(await journey(), before);
    await key('workshop');
    const id = 'phantom-' + c.scope;
    for (const [step, name, status] of [
      ['offer', 'bp/1/forge/' + c.source, /Copy offered locally/],
      ['review-offer', id, /Replay pending/],
      ['reproduce', id, /Independent replay matched/]
    ]) {
      await key(step, name);
      assert.equal(await page.evaluate(() => document.activeElement.closest('.proposal')?.dataset.scope), c.scope);
      assert.match(await text(`.proposal[data-scope="${c.scope}"]`), status);
      if (step !== 'reproduce') assert.equal(await button('visit-shared', c.shared).count(), 0);
    }
    await fits(page);
    await key('visit-shared', c.shared);
    await key('inspect');
    await key('reuse-phantom', id);
    assert.match(await text('.report h1'), c.sharedBenefit);
    assert.match(await text('.spectator'), /Phantom rehearsal.*simulated/);
    await key('return');
  }
  assert.match(await text('.side'), /Both patterns proved/);
  assert.match(await text('.counts'), /11/);
  assert.match(await text('.counts'), /195s/);
  await fits(page);
  await page.locator('#journal').press('Enter');
  assert.match(await text('#contents'), /4 successful transfers/);
  assert.match(await text('#contents'), /7 rechecks avoided · 135s retry wait saved/);
  assert.match(await text('#contents'), /4 rechecks avoided · 60s retry wait saved/);
  await fits(page);
  await page.keyboard.press('Escape');
  const { replayAtlas } = await import(pathToFileURL(resolve(root, 'atlas/src/game.js')).href);
  const replay = await replayAtlas(await journey());
  const state = replay.read();
  assert.equal(state.reports.length, 6);
  assert.equal(state.enrolled.length, 4);
  assert.ok(state.proposals.every(p => p.status === 'ready' && p.independentMatch));
  assert.ok(state.reports.every(r => r.audit.before.checks === 24 && r.audit.after.checks === 24));
  return state;
}

async function refusal(page) {
  const { key, visit, text, journey } = controls(page);
  await page.emulateMedia({ forcedColors: 'active' });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '32px');
  await fits(page, [320, 390, 768, 1280]);
  await visit('mill');
  await key('join-local');
  await key('start', 'gaps');
  await key('trial');
  await fits(page, [320, 390, 768]);
  await key('propose');
  assert.match(await text('.report h1'), /declined/i);
  assert.match(await text('.report-info'), /No savings credited/);
  await fits(page, [320, 390, 768]);
  await key('return');
  await visit('mill');
  await key('inspect');
  assert.match(await text('.report h1'), /declined/i);
  assert.equal((await journey()).events.filter(e => e.type === 'propose').length, 1);
}

async function blocked(page) {
  assert.equal(await page.locator('.district').count(), 6);
  await page.locator('#probe').click();
  await page.waitForFunction(() => window.atlasViolations.length >= 4);
  assert.deepEqual(await page.evaluate(() => {
    const style = getComputedStyle(document.getElementById('probe'));
    return [Boolean(window.probeScript), Boolean(window.probeHandler),
      style.getPropertyValue('--element-probe'), style.getPropertyValue('--attr-probe')];
  }), [false, false, '', '']);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: browserPath });
  try {
    console.log('Chromium ' + browser.version() + ' · local intercepted resources only');
    let source;
    await offline(browser, 'modules', async page => { source = await campaign(page); });
    for (const variant of ['single', 'modules-crlf', 'single-crlf']) {
      await offline(browser, variant, async page => { assert.deepEqual(await campaign(page), source); });
    }
    await offline(browser, 'modules-policy', blocked);
    await offline(browser, 'single-policy', blocked);
    await offline(browser, 'large-text-refusal', refusal);
    await offline(browser, 'bad-catalog', async page => {
      assert.match(await page.locator('main').innerText(), /Rehearsal unavailable/);
      assert.equal(await page.locator('.district').count(), 0);
      assert.equal(await page.locator('#workshop').isDisabled(), true);
    });
    await offline(browser, 'bad-tape', async page => {
      await page.locator('#replay').click();
      await page.getByText('Record unavailable', { exact: true }).waitFor();
      assert.doesNotMatch(await page.locator('#contents').innerText(), /154739757937/);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.district').count(), 6);
    });
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
