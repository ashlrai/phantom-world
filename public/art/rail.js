import { stations } from '../map.js';
import { mix, clamp } from './math.js';

const anchors = [{ x: -32, z: 2.55 }, { x: -9, z: 2.55 }, ...stations, { x: 9, z: 2.55 }, { x: 36, z: 2.55 }];
const wood = '#875646',
  steel = '#617184',
  dark = '#15263b',
  brass = '#cf944e',
  trim = '#ffe094';
const rail = '#92a4ae',
  engine = '#1d6872';

function spline(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
export function along(t) {
  const i = clamp(Math.floor(t + 2), 0, anchors.length - 2);
  const f = t + 2 - i;
  const at = (k, s) =>
    spline(
      anchors[i - 1]?.[k] ?? anchors[i][k],
      anchors[i][k],
      anchors[i + 1][k],
      anchors[i + 2]?.[k] ?? anchors[i + 1][k],
      s,
    );
  const x = at('x', f),
    z = at('z', f);
  return { x, z, angle: Math.atan2(at('x', f + 0.001) - x, at('z', f + 0.001) - z) };
}
const samples = [];
let length = 0;
for (let i = 0; i <= 640; i++) {
  const pos = along(i / 80 - 2);
  if (i) length += Math.hypot(pos.x - samples[i - 1].x, pos.z - samples[i - 1].z);
  samples.push({ ...pos, t: i / 80 - 2, length });
}
export function atLength(l) {
  const i = samples.findIndex((s) => s.length >= l);
  if (i <= 0) return i < 0 ? samples.at(-1) : samples[0];
  const a = samples[i - 1],
    b = samples[i];
  return along(mix(a.t, b.t, (l - a.length) / (b.length - a.length)));
}
export function stopAt(step) {
  return step >= 5 ? samples.at(-1).length - 1 : samples[(step + 2) * 80].length - 1.45;
}

export function track(m, railMaterial = 0) {
  for (let l = 0; l < length; l += 0.33) {
    const { x, z, angle } = atLength(l);
    m.yaw([x, 0, z], angle, () => {
      m.box(0, 0.01, 0, 1.17, 0.06, 0.38, dark);
      m.box(0, 0.057, 0, 0.99, 0.062, 0.16, wood);
      for (const s of [-1, 1]) {
        m.box(s * 0.33, 0.115, 0, 0.075, 0.086, 0.395, rail, railMaterial);
        m.box(s * 0.438, 0.086, 0, 0.072, 0.041, 0.078, steel);
      }
    });
  }
}

function wheels(m, z) {
  for (const s of [-1, 1]) {
    m.rod([s * 0.25, 0.302, z], [s * 0.403, 0.302, z], 0.155, dark, 0, 10);
    m.rod([s * 0.402, 0.302, z], [s * 0.422, 0.302, z], 0.12, brass, 0, 10);
    m.rod([s * 0.421, 0.302, z], [s * 0.44, 0.302, z], 0.071, steel, 0, 8);
  }
}

export function drawTrain(m, l, time, step) {
  if (l >= length - 1.01) return;
  const { x, z, angle } = atLength(l);
  const lamp = step === 5 ? '#73ffdc' : trim;
  m.yaw([x, 0, z], angle, () => {
    for (const offset of [-0.55, -0.15, 0.265, 0.63]) wheels(m, offset);
    m.box(0, 0.443, 0, 0.87, 0.143, 1.65, dark);
    m.box(0, 0.52, 0, 0.89, 0.055, 1.69, brass);
    m.box(0, 0.623, 0.08, 0.66, 0.214, 1.39, engine);
    m.rod([0, 0.822, -0.2], [0, 0.822, 0.774], 0.321, engine, 0, 12);
    for (const p of [-0.1, 0.25, 0.59, 0.772])
      m.rod([0, 0.822, p], [0, 0.822, p + 0.034], 0.333, brass, 0, 12);
    m.rod([0, 0.822, 0.804], [0, 0.822, 0.841], 0.237, dark, 0, 12);
    m.rod([0, 0.822, 0.839], [0, 0.822, 0.869], 0.11, lamp, 1, 10);
    m.halo(0, 0.822, 0.922, 1.6, lamp, 0.87);
    m.post(0, 1.214, 0.491, 0.12, 0.16, 0.28, dark);
    m.post(0, 1.346, 0.49, 0.17, 0.178, 0.044, brass);
    m.post(0, 1.16, 0.045, 0.105, 0.09, 0.13, brass);
    m.box(0, 0.942, -0.486, 0.794, 0.86, 0.63, engine);
    m.box(0, 1.157, -0.473, 0.812, 0.32, 0.472, lamp, 0.83);
    m.box(0, 1.188, -0.469, 0.835, 0.36, 0.042, brass);
    m.box(0, 1.235, -0.154, 0.66, 0.186, 0.038, lamp, 0.85);
    m.box(0, 1.414, -0.48, 0.956, 0.096, 0.797, dark);
    m.box(0, 1.479, -0.48, 0.88, 0.059, 0.682, engine);
    m.box(0, 1.383, -0.479, 0.96, 0.025, 0.81, brass);
    for (let i = 0; i < 5; i++) {
      const t = (time * 0.53 + i / 5) % 1;
      m.halo(
        Math.sin(6 * t) * 0.043,
        1.41 + t * 0.76,
        0.49 - 0.66 * t,
        0.45 + t * 0.68,
        '#cfdeff',
        0.19 * (1 - t),
      );
    }
  });
  for (let j = 1; j <= 2; j++) {
    const p = atLength(l - 1.33 * j - 0.29);
    m.yaw([p.x, 0, p.z], p.angle, () => {
      wheels(m, -0.37);
      wheels(m, 0.37);
      m.box(0, 0.44, 0, 0.821, 0.14, 1.19, dark);
      m.box(0, 0.61, 0, 0.827, 0.222, 1.18, engine);
      m.box(0, 0.74, 0, 0.866, 0.055, 1.21, brass);
      if (j === 1) {
        m.gem(0, 1.013 + Math.sin(time * 3) * 0.038, 0, 0.24, 0.574, lamp, 1);
        m.ring(0, 1.012, 0, 0.32, 0.035, 0.028, brass, 0, 14);
        m.halo(0, 1.16, 0.04, 1.4, lamp, 0.44);
      } else {
        m.box(0, 0.95, 0, 0.72, 0.41, 1.14, engine);
        for (const o of [-0.35, 0, 0.35]) m.box(0, 0.969, o, 0.735, 0.228, 0.25, lamp, 0.76);
        m.box(0, 1.205, 0, 0.862, 0.112, 1.243, dark);
      }
    });
  }
}

export function drawRoute(m, step, time) {
  const from = stopAt(0) - 1,
    to = stopAt(step);
  const hue = step === 5 ? '#73ffdc' : '#ffca76';
  for (let l = from + 0.72 * (time % 1); l < to; l += 0.72) {
    const { x, z, angle } = atLength(l);
    m.yaw([x, 0.125, z], angle, () => m.box(0, 0, 0, 0.046, 0.049, 0.22, hue, 1));
    m.halo(x, 0.18, z, 0.52, hue, 0.35);
  }
}
