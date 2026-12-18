import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { publicCapsule } from './capsule.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const hash = (text) => createHash('sha256').update(text).digest('base64');
const literal = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');

// Each argument is already public. A synthetic refresh can remove cards only.
export function buildVisitor(current, refreshed) {
  const start = publicCapsule(current);
  const next = publicCapsule(refreshed);
  const { cards } = start;
  if (next.cards.some((card) => !cards.includes(card))) {
    throw new TypeError('This refresh example only removes cards');
  }

  // Bundle only the illustrations shown in this release.
  const art = {};
  if (cards.some((card) => card.kind === 'Public showcase')) art.day = read('day.svg');
  if (cards.some((card) => card.kind === 'Storefront')) art.dusk = read('dusk.svg');
  const script = [
    "(() => { 'use strict';",
    'const data = ' + literal({ start, next }) + ';',
    'const art = ' + literal(art) + ';',
    read('render.js'),
    read('visitor.js'),
    '})();',
  ].join('\n');
  const style = read('style.css');
  const fields = {
    style, script, scriptHash: hash(script), styleHash: hash(style), license: read('LICENSE'),
  };
  return read('page.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!Object.hasOwn(fields, key)) throw new Error('Unknown build field');
    return fields[key];
  });
}
