import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { job, exerciseClock } from '../../public-phantom-feed/fixture.mjs';

const here = file => new URL(file, import.meta.url);
export const fixture = { ...job, runner_name: 'NEVER_FORWARD', steps: [{ name: 'NEVER_FORWARD' }] };

// Run the real one-shot builder with a synthetic response and a frozen clock.
export function buildFixture(raw, status = 200) {
  const code = `
    import assert from 'node:assert/strict';
    Date.now = () => ${exerciseClock};
    let calls = 0;
    globalThis.fetch = async (url, options) => {
      calls++;
      assert.equal(url, 'https://api.github.com/repos/ashlrai/phantom/actions/jobs/154739757937');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'manual');
      return new Response(${JSON.stringify(JSON.stringify(raw))}, {
        status: ${status}, headers: {'content-type':'application/json', date:new Date(Date.now()).toUTCString()}
      });
    };
    await import(process.argv[1]);
    assert.equal(calls, 1);
  `;
  const html = execFileSync(process.execPath, ['--input-type=module', '-e', code,
    here('../build.mjs').href, '--stdout', '--public-check'], { encoding: 'utf8' });
  assert.doesNotMatch(html, /NEVER_FORWARD/);
  return html;
}
