import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { recording } from '../../server/archive.js';

// The five puzzles depend on the exact public tape reviewed for First Shift.
const bytes = readFileSync(new URL('../../fixtures/phantom-14518.json', import.meta.url), 'utf8').replaceAll(
  '\r\n',
  '\n',
);
if (
  createHash('sha256').update(bytes).digest('hex') !==
  '7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919'
) {
  throw Error('The public recording changed. Review the five Twin Shift puzzles before playing.');
}
export { recording };
