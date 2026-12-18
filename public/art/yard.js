import { stations } from '../map.js';
import { random, mix, TAU } from './math.js';
import { track } from './rail.js';

const iron = '#36465b',
  coal = '#1c2a40',
  abyss = '#142235',
  gold = '#d79854',
  brass = '#f0bd78',
  cream = '#ffdf9d';
const tiles = ['#536273', '#566677', '#637380', '#56667a', '#4b5d73', '#697884'];
const steel = '#8a9aa4',
  bronze = '#875843',
  jade = '#287275',
  moss = '#355c69',
  mint = '#69f6d1';
const orange = '#f89455',
  violet = '#b59bce';

function base(m) {
  const rand = random(181);
  m.box(0, -0.63, 0, 16.45, 1.16, 12.5, iron);
  m.box(0, -0.91, 0, 16.67, 0.12, 12.7, gold);
  m.box(0, -1.35, 0, 15.89, 0.62, 12.1, coal);
  m.box(0, -1.9, 0, 14.6, 0.74, 11.56, iron);
  m.box(0, -2.66, 0, 13.66, 0.97, 10.61, abyss);
  for (let i = -8; i < 8; i++)
    for (let j = -6; j < 6; j++) {
      const color = tiles[Math.floor(rand() * tiles.length)];
      m.box(i + 0.5, -0.049, j + 0.5, 0.982, 0.097, 0.982, color);
      if (rand() > 0.56) {
        m.box(i + 0.08, 0.005, j + 0.5, 0.023, 0.004, 0.75, iron);
        m.box(i + 0.22, 0.006, j + 0.15, 0.31, 0.006, 0.02, iron);
        m.box(i + 0.33, 0.006, j + 0.21, 0.083, 0.006, 0.02, steel);
      }
    }
  for (let side of [-1, 1]) {
    m.box(0, -0.126, side * 6.09, 16.53, 0.31, 0.29, steel);
    m.box(0, -0.205, side * 6.26, 16.44, 0.064, 0.04, cream, 0.73);
    m.box(side * 8.12, -0.1, 0, 0.28, 0.29, 12.44, steel);
    for (let j = -3; j <= 3; j++) {
      const x = j * 2.35;
      m.box(x, -1.12, side * 6.25, 0.33, 1.72, 0.21, coal);
      m.box(x, -0.44, side * 6.38, 0.43, 0.133, 0.27, gold);
      m.box(x, -2.2, side * 5.721, 0.322, 1.554, 0.477, iron);
      m.box(x, -2.1, side * 6.001, 0.096, 1.176, 0.037, cream, 0.75);
    }
    for (let j = -3; j <= 3; j++) {
      const z = j * 1.81;
      m.box(side * 8.239, -1.29, z, 0.243, 2.1, 0.291, coal);
      m.box(side * 8.37, -0.64, z, 0.036, 0.67, 0.093, orange, 0.85);
    }
    for (let x = -7.5; x < 8; x += 0.5) {
      m.box(x, 0.009, side * 5.658, 0.41, 0.012, 0.084, brass, 0.17);
    }
    for (const z of [-4, -1, 1, 4]) {
      m.box(side * 7.72, 0.013, z, 0.107, 0.018, 1.85, brass, 0.14);
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-4, 4]) {
      m.post(side * 5.7, -6, z, 1.04, 0.83, 9, iron, 0, 8);
      m.post(side * 5.7, -3.5, z, 0.88, 0.91, 0.31, gold, 0, 8);
    }
  }
  m.post(0, 0.007, 0, 2.37, 2.37, 0.015, iron, 0, 48);
  for (const [r, w, c] of [
    [2.37, 0.039, gold],
    [2.21, 0.073, steel],
    [2.02, 0.038, gold],
    [1.17, 0.019, steel],
    [0.54, 0.058, brass],
  ]) {
    m.ring(0, 0.024, 0, r, w, 0.012, c, 0.12, 52);
  }
  for (let i = 0; i < 32; i++) {
    m.yaw([0, 0, 0], (TAU * i) / 32, () => {
      m.box(0, 0.028, 1.84, 0.049, 0.012, i % 4 ? 0.19 : 0.35, gold, 0.18);
      if (i % 4 === 0) {
        m.tri([-0.17, 0.027, 0.49], [0.17, 0.027, 0.49], [0, 0.027, 1.59], steel, 0.25);
        m.tri([0, 0.031, 0.49], [0.17, 0.031, 0.49], [0, 0.031, 1.59], brass, 0.25);
      }
    });
  }
  m.gem(0, 0.02, 0, 0.39, 0.045, gold, 0.25, 8);
}

function lamp(m, x, z, h, lit = cream) {
  m.post(x, 0.145, z, 0.211, 0.169, 0.31, coal);
  m.post(x, 0.354, z, 0.123, 0.117, 0.135, gold);
  m.post(x, h * 0.5, z, 0.069, 0.046, h, iron);
  m.post(x, h - 0.2, z, 0.114, 0.168, 0.122, gold);
  m.post(x, h + 0.031, z, 0.137, 0.13, 0.34, lit, 1, 6);
  m.post(x, h + 0.239, z, 0.221, 0.074, 0.119, jade, 0, 6);
  m.post(x, h + 0.354, z, 0.058, 0, 0.153, gold);
  m.halo(x, h + 0.075, z + 0.12, 2.03, lit, 0.58);
}

function fence(m, x1, x2, z) {
  m.box((x1 + x2) / 2, 0.147, z, x2 - x1, 0.251, 0.15, coal);
  m.box((x1 + x2) / 2, 0.644, z, x2 - x1, 0.06, 0.088, gold);
  const n = Math.ceil((x2 - x1) / 0.64);
  for (let i = 0; i <= n; i++) m.box(mix(x1, x2, i / n), 0.344, z, 0.05, 0.62, 0.07, iron);
}
function tree(m, x, z, h, seed, warm = false) {
  const rng = random(seed);
  m.post(x, 0.21, z, 0.513, 0.582, 0.45, iron, 0, 8);
  m.post(x, 0.418, z, 0.616, 0.614, 0.088, gold);
  m.post(x, 0.484, z, 0.54, 0.52, 0.084, moss);
  m.post(x, h * 0.49, z, 0.158, 0.044, h * 0.92, bronze, 0, 6);
  const palette = warm
    ? ['#f19a52', '#da5645', '#e77850', '#f3af5f']
    : ['#3b8a76', '#27726c', '#56a47e', '#3a977f'];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.41,
      k = 0.25 + 0.5 * rng(),
      r = h * (0.17 + 0.105 * rng());
    const px = x + Math.cos(a) * k,
      pz = z + Math.sin(a) * k,
      py = h * (0.67 + 0.43 * rng());
    m.rod([x, h * 0.58, z], [px, py, pz], 0.062, bronze, 0, 5, 0.015);
    const col = palette[Math.floor(rng() * 4)];
    m.post(px, py - r * 0.16, pz, r * 0.61, r, r * 0.61, col, 0, 6, a);
    m.post(px, py + r * 0.48, pz, r, r * 0.48, r * 0.72, col, 0, 6, a);
  }
}
function bridge(m, s) {
  m.box(s * 20, -0.324, 2.55, 24, 0.565, 1.84, iron);
  m.box(s * 20, -0.534, 3.49, 24, 0.082, 0.054, brass);
  for (let i = 0; i < 6; i++) {
    const x = s * (8.36 + i * 4.04);
    m.post(x, -6.11, 2.55, 0.88, 0.496, 11.25, coal, 0, 6);
    m.box(x, -1, 2.55, 1.28, 0.85, 1.91, iron);
    m.box(x, -1.16, 2.55, 1.37, 0.14, 2, gold);
    m.rod([x, -3.64, 2.55], [x + s * 1.98, -0.624, 2.55], 0.207, iron, 0, 4);
    m.rod([x, -3.64, 2.55], [x - s * 1.98, -0.624, 2.55], 0.207, iron, 0, 4);
    if (i !== 0) lamp(m, x, 1.783, 1.31);
  }
  for (let i = 0; i < 3; i++) {
    const x = s * (8.66 + i * 1.67);
    for (const z of [1.57, 3.53]) {
      m.post(x, 1.45, z, 0.123, 0.092, 2.94, jade);
      m.post(x, 2.833, z, 0.162, 0.146, 0.25, gold);
      m.gem(x, 3.102, z, 0.141, 0.336, cream, 0.85);
    }
    m.box(x, 2.766, 2.55, 0.196, 0.112, 2.178, gold);
  }
}

function house(m, x, z, w, h, d, col, roofColor = jade) {
  m.box(x, h / 2, z, w, h, d, col);
  m.box(x, h - 0.1, z, w + 0.18, 0.211, d + 0.124, gold);
  m.box(x, h + 0.125, z, w + 0.301, 0.236, d + 0.27, coal);
  const top = h + w * 0.329;
  const front = z + d * 0.57,
    back = z - d * 0.57;
  m.quad(
    [x - w * 0.568, h + 0.23, front],
    [x + w * 0.568, h + 0.23, front],
    [x + w * 0.296, top, z],
    [x - w * 0.296, top, z],
    roofColor,
  );
  m.quad(
    [x + w * 0.568, h + 0.23, back],
    [x - w * 0.568, h + 0.23, back],
    [x - w * 0.296, top, z],
    [x + w * 0.296, top, z],
    roofColor,
  );
  for (const side of [-1, 1]) {
    m.tri(
      [x + side * w * 0.568, h + 0.23, back],
      [x + side * w * 0.568, h + 0.23, front],
      [x + side * w * 0.296, top, z],
      roofColor,
    );
    m.rod(
      [x + side * w * 0.565, h + 0.251, front],
      [x + side * w * 0.295, top + 0.022, z],
      0.048,
      gold,
      0,
      5,
    );
    for (let i = 0; i < 3; i++) {
      const dx = side * w * (0.086 + i * 0.158);
      m.box(x + dx, h * 0.55, z + d * 0.506, w * 0.105, h * 0.55, 0.092, coal);
      m.box(x + dx, h * 0.55, z + d * 0.536, w * 0.073, h * 0.434, 0.036, cream, 0.71);
      m.box(x + dx, h * 0.55, z + d * 0.556, w * 0.105, 0.093, 0.068, iron);
    }
  }
  m.box(x, top + 0.04, z, w * 0.68, 0.099, 0.103, gold);
}

function terminal(m) {
  house(m, 0, -8.58, 7.886, 3.37, 3.76, iron);
  for (const s of [-1, 1]) {
    house(m, s * 5.96, -8.533, 3.68, 2.21, 3.12, bronze);
    m.post(s * 3.583, 2.981, -7.336, 0.267, 0.218, 5.962, coal);
    m.post(s * 3.583, 5.678, -7.336, 0.31, 0.326, 0.475, gold);
    m.post(s * 3.583, 6.364, -7.336, 0.271, 0.15, 1.021, iron);
    for (let i = 0; i < 3; i++) {
      const p = s * (1.347 + 0.95 * i);
      m.box(p, 1.256, -6.126, 0.105, 2.7, 0.1, jade);
      m.box(p, 2.265, -6.126, 0.166, 0.165, 0.16, gold);
      m.rod([p, 1.912, -6.126], [p + s * 0.442, 2.598, -6.126], 0.045, gold);
    }
    m.box(s * 2.521, 2.614, -6.566, 3.12, 0.155, 1.305, jade);
    m.box(s * 2.521, 2.523, -5.926, 3.12, 0.057, 0.049, cream, 0.81);
  }
  m.box(0, 3.568, -7.311, 2.58, 7.216, 2.446, coal);
  m.box(0, 2.445, -6.047, 2.798, 0.215, 0.263, gold);
  for (const s of [-1, 1]) {
    m.box(s * 1.164, 3.5, -6.039, 0.172, 7.216, 0.237, steel);
    m.box(s * 1.165, 3.5, -5.908, 0.07, 7.22, 0.035, gold);
  }
  for (const x of [-0.65, 0, 0.65]) {
    m.box(x, 1.154, -6.054, 0.516, 2.213, 0.135, jade);
    m.box(x, 1.554, -5.964, 0.352, 1.169, 0.059, cream, 0.82);
    m.box(x, 1.55, -5.905, 0.052, 1.174, 0.058, bronze);
  }
  m.post(0, 7.174, -7.311, 2.053, 2.053, 0.29, gold, 0, 4, Math.PI / 4);
  m.post(0, 7.672, -7.311, 2.21, 1.288, 0.771, jade, 0, 4, Math.PI / 4);
  m.post(0, 8.438, -7.311, 1.288, 1.226, 0.794, iron, 0, 4, Math.PI / 4);
  for (const x of [-0.48, 0, 0.48]) m.box(x, 8.436, -6.413, 0.225, 0.644, 0.084, cream, 0.95);
  m.post(0, 9.748, -7.311, 1.51, 0.108, 1.944, jade, 0, 4, Math.PI / 4);
  m.post(0, 10.696, -7.311, 0.158, 0.033, 1.549, gold);
  m.gem(0, 11.612, -7.311, 0.256, 0.728, cream, 1);
  m.halo(0, 11.615, -7.311, 2.47, cream, 0.7);
  m.pitch([0, 5.26, -5.831], Math.PI / 2, () => {
    m.post(0, 0, 0, 1.192, 1.192, 0.225, gold, 0, 32);
    m.post(0, 0.117, 0, 1.088, 1.088, 0.098, coal, 0, 32);
    m.ring(0, 0.182, 0, 0.979, 0.048, 0.035, cream, 0.88);
    for (let i = 0; i < 12; i++)
      m.yaw([0, 0.182, 0], (i * TAU) / 12, () => {
        m.box(0, 0.014, 0.821, 0.052, 0.052, i % 3 ? 0.125 : 0.224, brass, 0.85);
      });
    for (const [a, l] of [
      [-2.66, 0.493],
      [0.888, 0.683],
    ])
      m.yaw([0, 0.236, 0], a, () => {
        m.box(0, 0, l / 2, 0.067, 0.059, l, cream, 0.91);
      });
    m.gem(0, 0.266, 0, 0.16, 0.192, brass);
  });
  m.box(0, 3.372, -5.876, 1.537, 0.071, 0.066, mint, 0.98);
  m.box(0, 3.118, -5.876, 1.137, 0.071, 0.066, mint, 0.98);
}

function skyline(m) {
  const rand = random(7188);
  for (let i = 0; i < 104; i++) {
    const a = (TAU * i) / 104,
      r = 15 + rand() * 33;
    const x = r * Math.sin(a),
      z = -r * Math.cos(a);
    const w = 1.04 + rand() * 4.4,
      top = -2.4 + rand() * 11.5;
    if (z > 3 && Math.abs(x) < 11) continue;
    const col = [coal, iron, '#534461', '#25334b'][i % 4];
    m.box(x, (top - 16) * 0.5, z, w, top + 16, w * 0.78, col);
    m.box(x, top - 0.69, z, w + 0.245, 0.201, w * 0.78 + 0.211, steel);
    m.box(x, top + 0.588, z, w * 0.6, 1.17, w * 0.544, col);
    if (i % 3 === 0) {
      m.post(x, top + 2.18, z, 0.32, 0.06, 3.84, coal, 0, 5);
      m.gem(x, top + 4.14, z, 0.152, 0.516, cream, 0.87);
    }
    for (let k = 0; k < 4; k++) {
      const y = top - 1.469 - k * 1.373;
      for (let j = -1; j <= 1; j++) {
        if (rand() < 0.46) continue;
        m.box(
          x + w * j * 0.276,
          y,
          z + w * 0.399,
          w * 0.135,
          0.516,
          0.146,
          rand() > 0.31 ? cream : mint,
          0.85,
        );
      }
    }
  }
}

function cable(m, a, b, sag, n = 12) {
  let previous = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      p = a.map((v, k) => mix(v, b[k], t));
    p[1] -= sag * 4 * t * (1 - t);
    m.rod(previous, p, 0.024, coal, 0, 4);
    if (i !== n && i % 2 === 1) {
      m.post(p[0], p[1] - 0.083, p[2], 0.054, 0.061, 0.154, cream, 0.97, 6);
      m.halo(p[0], p[1] - 0.125, p[2], 0.928, cream, 0.45);
    }
    previous = p;
  }
}

function fixtures(m) {
  for (const [i, s] of stations.entries()) {
    m.post(s.x, 0.054, s.z, 0.831, 0.801, 0.064, iron, 0, 24);
    m.ring(s.x, 0.098, s.z, 0.816, 0.068, 0.046, gold, 0, 24);
    const x = s.x + (i === 0 ? -0.66 : i === 4 ? 0.66 : 0),
      z = s.z - (i === 2 ? 0.793 : 1.074);
    m.post(x, 0.22, z, 0.364, 0.319, 0.453, coal);
    m.post(x, 0.48, z, 0.315, 0.325, 0.097, gold);
    m.post(x, 0.832, z, 0.232, 0.204, 0.69, jade);
    m.post(x, 1.176, z, 0.316, 0.329, 0.092, brass);
    if (i === 1 || i === 3) {
      m.pitch([x, 1.826, z], 1.57, () => {
        m.ring(0, 0, 0, 0.647, 0.083, 0.146, gold);
        m.ring(0, 0, 0, 0.749, 0.042, 0.075, iron);
      });
    } else {
      for (const side of [-1, 1])
        m.rod([x + side * 0.24, 1.204, z], [x + side * 0.394, 1.956, z], 0.049, brass, 0, 5, 0.027);
    }
  }
}

export function populate(m, railMaterial = 0) {
  base(m);
  track(m, railMaterial);
  terminal(m);
  skyline(m);
  fixtures(m);
  for (const side of [-1, 1]) {
    bridge(m, side);
    fence(m, side < 0 ? -7.8 : 1.65, side < 0 ? -1.65 : 7.8, 5.892);
    lamp(m, side * 7.67, 5.79, 2.21);
    lamp(m, side * 1.621, 5.849, 1.331);
    lamp(m, side * 7.629, -1.263, 2.618);
    lamp(m, side * 3.621, -5.41, 2.102);
    tree(m, side * 7.433, -4.988, 2.97, 145 + side, true);
    tree(m, side * 4.837, 5.351, 1.876, 476 + side, false);
    tree(m, side * 7.554, 0.485, 1.428, 152 + side, true);
    cable(m, [side * 3.583, 6.38, -7.336], [side * 12.841, 4.157, 1.611], 2.436);
    cable(m, [side * 3.583, 6.38, -7.336], [side * 15.162, 3.831, -9.11], 1.682);
  }
  cable(m, [-12.841, 4.157, 1.611], [12.841, 4.157, 1.611], 0.691, 30);
}

export function drawSignals(m, step, time) {
  for (const [i, s] of stations.entries()) {
    const x = s.x + (i === 0 ? -0.66 : i === 4 ? 0.66 : 0),
      z = s.z - (i === 2 ? 0.793 : 1.074);
    const hue = i === step ? cream : i < step ? mint : violet;
    const glow = i <= step ? 1.06 : 0.27;
    const y = 1.76 + 0.047 * Math.sin(time * 2.1 + i);
    m.yaw([x, y, z], time * (i === step ? 1 : 0.24), () => {
      m.gem(0, 0, 0, 0.216, 0.717, hue, glow, 5);
      if (i === 1)
        for (let j = 0; j < 4; j++)
          m.yaw([0, 0, 0], (j * TAU) / 4, () => m.gem(0, 0, 0.365, 0.086, 0.251, hue, glow, 4));
      if (i === 3) m.roll([0, 0, 0], 0.67, () => m.ring(0, 0, 0, 0.443, 0.039, 0.044, gold));
    });
    m.halo(x, y, z + 0.193, i === step ? 2.43 : 1.46, hue, i <= step ? 0.7 : 0.19);
    if (i <= step) {
      m.ring(s.x, 0.109, s.z, 0.82, 0.033, 0.029, hue, 0.92, 24);
      if (i === step) {
        const phase = (time * 0.63) % 1;
        m.ring(s.x, 0.096, s.z, 0.89 + phase * 0.432, 0.022, 0.027, hue, (1 - phase) * 0.78, 32);
      }
    }
  }
}

// Separate from the track. Only bounded node aggregates drive these two
// towers. A dark diamond is unknown, never spare compute.
export function drawNodes(m, observer, time) {
  if (!observer) return;
  for (const node of observer.nodes) {
    const side = node.slot === 1 ? -1 : 1;
    const color = { ready: mint, degraded: cream, blocked: orange, unknown: steel }[node.status];
    m.yaw([side * 3.36, 0, 0.38], -0.16 * side, () => {
      m.post(0, 0.14, 0, 0.456, 0.394, 0.29, coal, 0, 8);
      m.post(0, 0.308, 0, 0.427, 0.427, 0.065, gold, 0, 8);
      m.box(0, 0.723, 0, 0.633, 0.741, 0.454, iron);
      m.box(0, 0.726, 0.232, 0.521, 0.632, 0.032, abyss);
      const c = node.capacity;
      if (c && c.lanes > 0) {
        const n = Math.min(c.lanes, 6);
        for (let i = 0; i < n; i++) {
          const filled = i * c.lanes < n * c.busy;
          m.box(
            0,
            0.496 + (i * 0.517) / n,
            0.263,
            0.402,
            0.321 / n,
            0.021,
            filled ? color : steel,
            filled ? 0.89 : 0,
          );
        }
      }
      m.post(0, 1.139, 0, 0.413, 0.36, 0.094, coal);
      m.gem(0, 1.408 + Math.sin(time * 2) * 0.032, 0, 0.141, 0.374, color, c?.lanes ? 0.74 : 0.08);
      if (c) m.halo(0, 1.471, 0, 1.153, color, 0.47);
    });
  }
}

// Cosmetic feedback is keyed solely to game outcomes. These sparks and the
// co-op link are distinct from the observer's node towers.
export function drawCelebration(m, frame) {
  const { support, actors, step, time, elapsed, paired } = frame;
  if (support?.ready && actors.length === 2) {
    const a = actors[step % 2],
      b = actors[1 - (step % 2)];
    for (let i = 0; i < 16; i++) {
      const u = (i / 16 + time * 0.19) % 1;
      const x = mix(a.x, b.x, u),
        z = mix(a.z, b.z, u),
        y = 1.48 + Math.sin(u * Math.PI) * 0.76;
      m.gem(x, y, z, 0.03, 0.084, mint, 0.91, 4);
      m.halo(x, y, z, 0.36, mint, 0.5);
    }
  }
  if (step !== stations.length) return;
  const rand = random(941);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 3.52;
    const hue = paired.includes(i) ? mint : cream;
    const a = time * 0.9 + i * 2;
    const height = 3.48 + 0.14 * Math.sin(a);
    m.yaw([x, height, -4.36], a, () => m.gem(0, 0, 0, 0.147, 0.641, hue, 1, 5));
    m.halo(x, height, -4.36, 1.79, hue, 0.81);
  }
  if (time === 0 || elapsed > 9) return;
  for (let i = 0; i < 132; i++) {
    const t = (elapsed * 0.29 + rand()) % 1;
    const x = (rand() - 0.5) * 15,
      y = (1 - t) * 7,
      z = (rand() - 0.5) * 10;
    const col = [cream, mint, '#ffa6aa', '#aaa6e8'][i % 4];
    m.roll([x + Math.sin(6 * t + i) * 0.541, y, z], time * 3 + i, () => {
      m.box(0, 0, 0, 0.057, 0.152, 0.017, col, 0.79);
    });
  }
}
