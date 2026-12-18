import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

// Two fixed local main frames or one self-contained rehearsal. No listening socket.
const url = 'https://twin-shift.invalid/';
export async function openWindows({ headless = false, profiles = [{}, {}], dispatch, html }) {
  const { chromium } = createRequire(import.meta.url)('playwright');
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
    for (let i = 0; i < (dispatch ? 2 : 1); i++) {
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
