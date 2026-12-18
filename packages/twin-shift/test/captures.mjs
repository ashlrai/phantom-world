import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The caller can opt in to screenshots but cannot choose the destination.
export function captureDirectory(args) {
  if (args.length === 0) return null;
  if (args.length !== 1 || args[0] !== '--capture') {
    throw new Error('Usage: node test/browser.mjs [--capture]');
  }
  return mkdtempSync(join(tmpdir(), 'twin-shift-'));
}
