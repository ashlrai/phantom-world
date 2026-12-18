export const FRESH = 60_000;

export function timestamp(x) {
  if (typeof x !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(x)) return NaN;
  const ms = Date.parse(x);
  const canonical = x.includes('.') ? x : x.slice(0, -1) + '.000Z';
  if (!Number.isSafeInteger(ms) || ms < 0 || new Date(ms).toISOString() !== canonical) return NaN;
  return ms;
}
