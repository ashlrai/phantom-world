import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { documentFor } from './build.mjs';
import { pair } from './pair.mjs';

const url = 'https://twin-shift.invalid/';
export async function openDesks({ headless = false, profiles = [{}, {}], solo = false } = {}) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const dispatch = solo ? null : pair();
  const html = documentFor(!solo);
  const errors = [],
    pages = [],
    browsers = [];
  let closing = false;
  async function close() {
    if (closing) return;
    closing = true;
    await Promise.all(browsers.map((browser) => browser.close()));
  }
  try {
    for (let i = 0; i < (solo ? 1 : 2); i++) {
      const browser = await chromium.launch({
        headless,
        args: headless ? [] : ['--window-size=625,815', '--window-position=' + i * 632 + ',0'],
        executablePath:
          process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      });
      browsers.push(browser);
      const context = await browser.newContext({
        viewport: headless ? { width: 1100, height: 830 } : null,
        ...profiles[i],
        offline: true,
        serviceWorkers: 'block',
      });
      const page = await context.newPage();
      await context.route('**/*', (route) => {
        const req = route.request();
        if (
          req.url() === url &&
          req.method() === 'GET' &&
          req.isNavigationRequest() &&
          req.frame() === page.mainFrame()
        )
          return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
        errors.push('Unexpected request');
        return route.abort();
      });
      if (dispatch)
        await page.exposeBinding('twinDesk', ({ frame }, op) => {
          if (frame !== page.mainFrame() || frame.url() !== url)
            throw Error('Only the offline desk can play.');
          return dispatch(i, op);
        });
      page.on('crash', () => dispatch?.(i, { type: 'pause' }));
      page.on('websocket', () => errors.push('Unexpected socket'));
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('close', () => {
        if (!closing) void close();
      });
      pages.push(page);
      await page.goto(url);
      await page.locator('#choices button').first().waitFor({ timeout: 5000 });
    }
    return { pages, errors, close };
  } catch (error) {
    await close();
    throw error;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const solo = process.argv[2] === '--solo';
  const session = await openDesks({ solo });
  console.log(
    solo
      ? 'Solo practice is open. Close the window to finish.'
      : 'Two offline desks are open. Arrange the windows side by side. Close either to end the shift.',
  );
  process.once('SIGINT', session.close);
  process.once('SIGTERM', session.close);
}
