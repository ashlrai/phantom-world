import { LIMITS, compare, list, requireValue } from './projection.js';

// Distances are inclusive, measured from district centers in local plan units.
// Per-level caps bound visible work. Overflow falls through to cheaper levels.
export const LOD = Object.freeze([
  Object.freeze({ level: 'detail', distance: 180, cap: 6 }),
  Object.freeze({ level: 'block', distance: 450, cap: 18 }),
  Object.freeze({ level: 'silhouette', distance: 960, cap: 48 })
]);

/** Supply visible project IDs after frustum/occlusion tests, or omit for all. */
export function planLOD(city, { x, z, visible = null }) {
  const valid = n => Number.isFinite(n) && Math.abs(n) <= 1000000;
  requireValue(valid(x) && valid(z), 'view.position');
  let allowed = null;
  if (visible !== null) {
    list(visible, LIMITS.projects, 'view.visible');
    const known = new Set(city.districts.map(d => d.id));
    allowed = new Set(visible);
    requireValue(allowed.size === visible.length && visible.every(id => known.has(id)), 'view.visible');
  }
  const ranked = city.districts.map(d => ({
    id: d.id, distanceSquared: (d.x - x) ** 2 + (d.z - z) ** 2
  })).sort((a, b) => a.distanceSquared - b.distanceSquared || compare(a.id, b.id));
  const used = LOD.map(() => 0);
  return ranked.map(item => {
    if (allowed && !allowed.has(item.id)) return { ...item, level: 'culled', reason: 'hidden' };
    for (let index = 0; index < LOD.length; index++) {
      const tier = LOD[index];
      if (item.distanceSquared > tier.distance ** 2 || used[index] >= tier.cap) continue;
      used[index]++;
      return { ...item, level: tier.level, reason: null };
    }
    const reason = item.distanceSquared > LOD[LOD.length - 1].distance ** 2 ? 'distance' : 'budget';
    return { ...item, level: 'culled', reason };
  });
}
