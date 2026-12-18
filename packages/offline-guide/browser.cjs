const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

// Optional offline smoke test. Serve no files and start no listener.
if (!process.argv[2]) throw new Error('Supply the extracted edition folder');
const root = resolve(process.argv[2]);
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const pages = [
  ['shift-tape.html', '#mode option[value="text"]'],
  ['broadcast.html', '#mode option[value="R1"]'],
  ['observatory.html', '#records button'],
  ['atlas.html', '.district'],
  ['factory.html', '#goals input']
];
const allowed = new Set(['index.html', 'LICENSE.txt', ...pages.map(([name]) => name)]);
const base = 'http://127.0.0.1:37991/';

async function checkTargets(page) {
  const boxes = await page.locator('.actions a, .locations a').evaluateAll(links => links.map(link => {
    const { left, top, right, bottom, height, width } = link.getBoundingClientRect();
    return { left, top, right, bottom, height, width };
  }));
  assert.equal(boxes.length, 13);
  for (const [i, box] of boxes.entries()) {
    assert.ok(box.width >= 44 && box.height >= 44, 'Action needs a full touch target');
    for (const other of boxes.slice(i + 1)) {
      assert.ok(box.right <= other.left || box.bottom <= other.top, 'Overlapping actions');
    }
  }
  assert.ok(await page.locator('.locations li').evaluateAll(rows => rows.every(row => {
    const link = row.querySelector('a').getBoundingClientRect();
    return link.top - row.querySelector('span').getBoundingClientRect().bottom >= 4 &&
      row.querySelector('p').getBoundingClientRect().top - link.bottom >= 4;
  })), 'Project focus outline needs clear space');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

(async () => {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    console.log('Chromium ' + browser.version());
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
    page.on('pageerror', e => errors.push(e.message));
    await context.route('**/*', route => {
      const url = route.request().url();
      const name = url.slice(base.length);
      if (!url.startsWith(base) || !allowed.has(name)) {
        errors.push('Unlisted request ' + name);
        return route.abort();
      }
      return route.fulfill({ body: readFileSync(resolve(root, name)),
        contentType: (name.endsWith('.html') ? 'text/html' : 'text/plain') + '; charset=utf-8' });
    });
    await page.goto(base + 'index.html');
    assert.equal(await page.getByRole('heading', { name: 'Offline editions' }).count(), 1);
    assert.equal(await page.getByRole('navigation', { name: 'Browse editions' }).count(), 1);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
    await page.keyboard.press('Enter');
    const repo = 'https://github.com/ashlrai/phantom';
    for (const [name, url] of [
      ['Explore', 'shift-tape.html'],
      ['Star on GitHub', repo],
      ['Contribute', repo + '/blob/master/CONTRIBUTING.md']
    ]) {
      await page.keyboard.press('Tab');
      const link = page.getByRole('link', { name, exact: true });
      assert.ok(await link.evaluate(el => document.activeElement === el), name);
      assert.equal(await link.getAttribute('href'), url);
      assert.equal(await link.getAttribute('target'), name === 'Explore' ? null : '_blank');
    }
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('summary').evaluate(el => document.activeElement === el));
    console.log('Explore, Star on GitHub, Contribute and text recap in tab order');
    await page.locator('summary').press('Enter');
    assert.equal(await page.locator('details[open] li').count(), 3);
    await page.locator('summary').press('Enter');
    for (const id of ['replay', 'synthetic', 'local', 'projects']) {
      await page.locator('nav a[href="#' + id + '"]').press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    const locations = page.getByRole('list', { name: 'Projects in the Phantom district' });
    assert.equal(await locations.getByRole('listitem').count(), 10);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#access');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'access');
    await page.locator('.directory-link').press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'projects');
    await page.keyboard.press('Tab');
    const projectLinks = locations.getByRole('link');
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      const link = projectLinks.nth(i);
      assert.ok(await link.evaluate(el => document.activeElement === el));
      assert.equal(await link.getAttribute('target'), '_blank');
      assert.ok((await link.getAttribute('href')).startsWith('https://github.com/ashlrai/'));
    }
    console.log('District jump, skip link and all ten repository links passed in keyboard order');
    for (const width of [320, 390, 680, 768, 1024, 1360]) {
      await page.setViewportSize({width,height:910});
      await checkTargets(page);
    }
    console.log('Keyboard skip, all section jumps, disclosure, 320–1360 px, touch targets at least 44 × 44 passed');
    for(const [name, selector] of pages) {
      await page.locator('a[href="' + name + '"]').press('Enter');
      await page.waitForURL(base + name);
      await page.locator(selector).first().waitFor({state:'attached'});
      if (name === 'broadcast.html') {
        assert.equal(await page.locator('#mode').inputValue(), 'S1');
        await page.locator('#mode').selectOption('R1');
        assert.equal(await page.locator('#mode').inputValue(), 'R1');
      }
      if (name === 'atlas.html') assert.equal(await page.locator('.district').count(), 6);
      if (name === 'shift-tape.html') assert.equal(await page.locator('#mode').inputValue(), 'text');
      console.log(name, await page.title(), selector, await page.locator(selector).count());
      await page.goBack();
      await page.locator('h1').waitFor();
      assert.equal(await page.locator('h1').innerText(), 'Offline editions');
    }
    await page.emulateMedia({forcedColors:'active'});
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.setFontSizes',{fontSizes:{standard:32}});
    await page.setViewportSize({width:320,height:800});
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize),'32px');
    await checkTargets(page);
    await page.locator('a[href="LICENSE.txt"]').press('Enter');
    await page.waitForURL(base + 'LICENSE.txt');
    assert.match(await page.locator('body').innerText(), /MIT License/);
    assert.deepEqual(errors, []);
    console.log('Forced colors, enlarged text at 320 px, zero external requests and zero runtime errors');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
