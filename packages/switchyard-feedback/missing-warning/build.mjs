// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const pin = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const page = read('page.html').replace('@score@', () => read('feedback.mjs'));
const [, script] = page.match(/<script type="module">([\s\S]*?)<\/script>/);
const [, style] = page.match(/<style>([\s\S]*?)<\/style>/);
process.stdout.write(page.replace('@style@', pin(style)).replace('@script@', pin(script)));
