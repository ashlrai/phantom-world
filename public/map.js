// World units. Positive Z points toward the viewer at the default camera angle.
export const stations = [
  { id: 'depot', name: 'Intake', x: -6.4, z: 2.55, glyph: '01' },
  { id: 'coil', name: 'Dynamo', x: -5.5, z: -3.2, glyph: '02' },
  { id: 'relay', name: 'Relay', x: 0, z: -4.6, glyph: '03' },
  { id: 'prism', name: 'Prism', x: 5.5, z: -3.2, glyph: '04' },
  { id: 'gate', name: 'Crossing', x: 6.4, z: 2.55, glyph: '05' },
];
export const tints = ['#6bf7d1', '#ffab68', '#c4a0ff', '#76ceff', '#ff809c', '#f7dc71'];
export const shells = ['Kite', 'Moth', 'Orb'];
export const suits = ['Ranger', 'Pilot', 'Keeper'];
export const signs = ['On my way', 'Hold here', 'Check Shift', 'All clear', 'Good work'];
export const floor = { x: 7.6, z: 5.6 };
export const reach = 1.45;
export const speed = 5.5;
export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
export function onFloor(x, z) {
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= floor.x && Math.abs(z) <= floor.z;
}
export function advance(actor, dt) {
  const target = actor.target;
  if (!target) return false;
  const d = distance(actor, target);
  if (d <= speed * dt) {
    actor.x = target.x;
    actor.z = target.z;
    actor.target = null;
  } else {
    actor.x += ((target.x - actor.x) * speed * dt) / d;
    actor.z += ((target.z - actor.z) * speed * dt) / d;
  }
  return true;
}
