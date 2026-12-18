// Optional development check. Requires local Playwright and Chromium.
// Both the original ESM modules and the portable HTML run in an offline context.
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');

const root = resolve(__dirname, '..');
const origin = 'http://127.0.0.1:38111';
const offline = execFileSync(process.execPath, [resolve(root, 'tools/offline.mjs')], { encoding: 'utf8' });
const read = file => readFileSync(resolve(root, file));
const viewports = [320, 375, 390, 520, 680, 860, 861, 880, 1024, 1366, 1920];

async function inBounds(page, width) {
  await page.setViewportSize({ width, height: 900 });
  const defects = await page.evaluate(() => {
    const issues = [];
    const stage = document.querySelector('.stage').getBoundingClientRect();
    if (document.documentElement.scrollWidth > window.innerWidth) issues.push('page overflow');
    const controls = [...document.querySelectorAll('button.stop')];
    const boxes = controls.map(node => node.getBoundingClientRect());
    boxes.forEach((a, i) => {
      if (a.left < stage.left - 1 || a.right > stage.right + 1 ||
          a.top < stage.top - 1 || a.bottom > stage.bottom + 1) issues.push('clipped station ' + i);
      for (const b of boxes.slice(i + 1)) {
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
          issues.push('overlap at station ' + i);
        }
      }
    });
    for (const b of [...document.querySelectorAll('button,select')]) {
      const r = b.getBoundingClientRect();
      if (!b.getAttribute('aria-label') && !b.textContent.trim()) issues.push('empty button');
      if (r.width < 44 || r.height < 44) issues.push('small target ' + b.textContent);
    }
    return issues;
  });
  assert.deepEqual(defects, [], 'viewport ' + width + ' px, ' + defects.join(', '));
}

async function verify(page, mode, expected) {
  const text = id => page.locator('#' + id).textContent();
  const snapshot = page.getByRole('combobox', { name: 'Foundry snapshot' });
  const locate = pattern => page.getByRole('button', { name: pattern });
  const choose = value => snapshot.selectOption(value);
  await page.locator('#station').getByText('Evidence gate').waitFor({ state: 'visible' });
  assert.equal(await text('state'), 'held');
  assert.equal(await text('source'), 'yard-held / current');
  assert.equal(await page.locator('.causal').count(), 2);
  assert.equal(await page.getByRole('button', { pressed: true }).count(), 2);
  assert.equal(await page.locator('#stops button').count(), 5);
  assert.equal(await page.locator('#grid button').count(), 6);
  assert.equal(await page.locator('#rails li').count(), 5);
  assert.match(await text('route'), /Switchyard → Release beacon → Evidence gate/);
  assert.match(await text('text'), /rehearsal \/ yard-held \/ current/);
  assert.equal(await text('text'), expected.text);

  // This imports the same ESM through the source tree and through the portable
  // page's import map. Compare the entire JS serialization against Node.
  const json = await page.evaluate(async standalone => {
    const prefix = standalone ? 'atlas/' : '/';
    const api = await import(prefix + 'src/index.js');
    const demo = await import(prefix + 'example/rehearsal.js');
    const input = demo.rehearsal();
    input.projects.reverse();
    input.links.reverse();
    input.projects.forEach(p => p.evidence.reverse());
    return JSON.stringify(api.layoutCity(input, demo.SEED));
  }, mode === 'offline');
  assert.equal(json, expected.json);

  for (const width of viewports) await inBounds(page, width);
  await locate(/^Reported cause/).focus();
  await page.keyboard.press('Enter');
  assert.equal(await text('station'), 'Test track');
  assert.equal(await text('state'), 'failed');
  assert.ok(await locate(/^Test track failed/).evaluate(el => el === document.activeElement));
  await locate(/^Reported effect/).press('Space');
  assert.equal(await text('station'), 'Evidence gate');
  await locate(/^Reported effect/).press('Enter');
  assert.equal(await text('station'), 'Release beacon');
  assert.equal(await text('record'), 'wait-47 / r47');
  assert.match(await text('notice'), /Reported cause was Evidence gate held/);

  await choose('open');
  assert.equal(await text('state'), 'open');
  assert.equal(await page.locator('.causal').count(), 1);
  await locate(/^Release beacon unknown/).click();
  assert.equal(await text('state'), 'unknown (no evidence)');
  assert.equal(await text('record'), 'None supplied');
  await choose('published');
  await locate(/^Release beacon published/).click();
  assert.equal(await text('state'), 'published');
  await choose('mismatch');
  assert.equal(await text('target'), 'r48');
  assert.equal(await text('state'), 'unknown (different revision)');
  assert.equal(await text('record'), 'pass-47 / r47');
  assert.equal(await page.locator('.causal').count(), 0);
  await choose('stale');
  assert.equal(await text('state'), 'unknown (stale projection)');
  assert.equal(await page.locator('.causal').count(), 0);
  assert.equal(await page.locator('.trace-row').count(), 0);
  assert.ok((await page.locator('.signal').allTextContents()).every(s => s === 'unknown'));
  await choose('held');
  for (const id of ['quay', 'freight', 'signal', 'copper', 'gearbox', 'foundry']) {
    await locate(new RegExp('^' + id + ' at row')).press('Enter');
    assert.equal(await text('district'), id);
    assert.equal(await text('station'), 'Switchyard');
    assert.ok(await page.locator('.stop').first().evaluate(el => el === document.activeElement));
    await inBounds(page, 320);
    await inBounds(page, 880);
  }
  await page.locator('summary').press('Enter');
  assert.ok(await page.locator('#text').isVisible());
  assert.match(await text('text'), /Dependency cycle gearbox/);
  await inBounds(page, 320);
  await page.locator('summary').press('Enter');
  await page.emulateMedia({ forcedColors: 'active' });
  await inBounds(page, 320);
  await page.emulateMedia({ forcedColors: 'none' });
  for (const [size, width] of [[24, 390], [32, 320], [32, 880]]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + 'px'; }, size);
    await choose('published');
    await inBounds(page, width);
    assert.equal(await page.locator('#lines').isVisible(), width > 390);
    await locate(/^Release beacon published/).press('Space');
    assert.equal(await text('state'), 'published');
  }
}

async function main() {
  const api = await import(pathToFileURL(resolve(root, 'src/index.js')));
  const demo = await import(pathToFileURL(resolve(root, 'example/rehearsal.js')));
  const city = api.layoutCity(demo.rehearsal(), demo.SEED);
  const expected = { json: JSON.stringify(city), text: api.describeCity(city) };
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_BIN || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  });
  try {
    console.log('Chromium', browser.version(), '| Node', process.version);
    for (const mode of ['source', 'offline']) {
      const context = await browser.newContext({ offline: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const failures = [];
      page.on('pageerror', err => failures.push(err.message));
      page.on('console', m => { if (m.type() === 'error') failures.push(m.text()); });
      let served = 0;
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (mode !== 'source' || url.origin !== origin ||
          !/^\/(example|src)\/[a-z-]+\.(html|css|js)$/.test(url.pathname)) {
          failures.push('Unexpected request ' + url.pathname);
          await route.abort();
          return;
        }
        served++;
        const type = { html: 'text/html', js: 'text/javascript', css: 'text/css' }[url.pathname.split('.').at(-1)];
        await route.fulfill({ contentType: type + '; charset=utf-8', body: read(url.pathname.slice(1)) });
      });
      if (mode === 'offline') await page.setContent(offline);
      else await page.goto(origin + '/example/index.html');
      assert.deepEqual(failures, []);
      await verify(page, mode, expected);
      assert.deepEqual(failures, []);
      console.log('PASS', mode, '| in-memory asset requests', served,
        '| 5 snapshots, 6 districts, keyboard, text alternative, forced colors, 200% text, widths', viewports.join(','));
      await context.close();
    }
    console.log('PASS Node and Chromium serialize the same city SHA-256',
      createHash('sha256').update(expected.json).digest('hex'));
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
