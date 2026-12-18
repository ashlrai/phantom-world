import { isDeepStrictEqual } from 'node:util';

// Closed synthetic catalog. These are hand-authored public strings. Never use
// a repository record, an identity or a request receipt to construct a card.
export const showcase = Object.freeze({
  kind: 'Public showcase',
  title: 'Paper Kite',
  description: 'A community workshop for paper gliders and wind maps.',
  repository: 'sample-garden/paper-kite',
});

export const storefront = Object.freeze({
  kind: 'Storefront',
  title: 'Lantern House',
  description: 'A quiet workshop for illustrated maps.',
});

function capsule(cards) {
  return Object.freeze({ version: 1, cards: Object.freeze(cards) });
}

// Public-only snapshots. This closed example allows at most one card of
// each type. The reader accepts only the four reviewed combinations.
export function samplePublication(showcaseOptIn, approvedCopy) {
  const cards = [];
  if (showcaseOptIn === true) cards.push(showcase);
  if (approvedCopy === storefront) cards.push(storefront);
  return capsule(cards);
}

export const shared = samplePublication(true, storefront);
export const withdrawn = samplePublication(true);
const allowed = [capsule([]), withdrawn, capsule([storefront]), shared];

export function publicCapsule(input) {
  const match = allowed.find((candidate) => isDeepStrictEqual(input, candidate));
  if (!match) throw new TypeError('Expected a reviewed synthetic public capsule');
  return match;
}
