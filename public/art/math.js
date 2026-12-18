// Right-handed world, +Y up, positive Z toward a player facing north.
export const TAU = 2 * Math.PI;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a) => scale(a, 1 / (Math.hypot(...a) || 1));
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (a, min, max) => Math.min(max, Math.max(min, a));
export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function camera(width, height, lobby, zoom = 1) {
  const compact = width <= 650;
  const split = !lobby && !compact && height <= 680;
  const eye = lobby ? [2.53, 1.88, 5.73] : [0, 17, 21.5];
  const aim = lobby ? [0, 1.05, 1.7] : [0, 0.2, 0];
  const forward = norm(sub(aim, eye));
  const right = norm(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const cx = width * (split ? 0.695 : lobby && !compact ? 0.68 : 0.5);
  const cy = height * (lobby ? (compact ? 0.19 : 0.56) : compact ? 0.44 : split ? 0.518 : 0.445);
  const focal =
    zoom *
    (lobby
      ? compact
        ? Math.min(width * 0.94, height * 0.45)
        : Math.min(width * 0.67, height * 1.15)
      : Math.min(width / (split ? 35.6 : compact ? 18.9 : 21.6), height / (split ? 16 : 16.55)) *
        Math.hypot(...sub(aim, eye)));
  return {
    eye,
    forward,
    right,
    up,
    cx,
    cy,
    focal,
    width,
    height,
    lens: [(2 * focal) / width, (2 * focal) / height, (2 * cx) / width - 1, 1 - (2 * cy) / height],
    project(x, y, z) {
      const d = sub([x, y, z], eye);
      const k = focal / dot(d, forward);
      return [cx + k * dot(d, right), cy - k * dot(d, up)];
    },
    ground(x, y) {
      const dir = add(forward, add(scale(right, (x - cx) / focal), scale(up, (cy - y) / focal)));
      const hit = add(eye, scale(dir, -eye[1] / dir[1]));
      return [hit[0], hit[2]];
    },
  };
}
