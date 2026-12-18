import { TAU, scale } from './math.js';
import { rgb } from './mesh.js';

const coal = '#172138',
  seal = '#304664',
  cream = '#fff0c9',
  brass = '#edaf59',
  amber = '#ffd478';

// Rounded octagonal shell with contrasting facets and a bevel at either end.
function shell(m, x, y, z, r, h, base, cap = base, n = 10) {
  m.post(x, y - h * 0.39, z, r * 0.69, r, h * 0.22, base, 0, n);
  m.post(x, y, z, r, r, h * 0.56, base, 0, n);
  m.post(x, y + h * 0.39, z, r, r * 0.65, h * 0.22, cap, 0, n);
}

function companion(m, a, t) {
  const c = a.tint,
    dark = scale(rgb(c), 0.46);
  const wing = Math.sin(t * 5) * 0.22;
  m.yaw(
    [0.78 + Math.sin(t * 0.9) * 0.055, 1.37 + Math.sin(t * 2.7) * 0.075, -0.06],
    -0.22 + Math.sin(t * 1.4) * 0.18,
    () => {
      m.post(0, -0.083, 0, 0.078, 0.2, 0.15, dark);
      m.post(0, -0.12, 0, 0.088, 0.1, 0.035, c, 1);
      m.post(0, 0, 0, 0.2, 0.193, 0.1, coal);
      m.post(0, 0.09, 0, 0.203, 0.125, 0.1, c);
      m.post(0, 0.157, 0, 0.125, 0.055, 0.035, cream);
      m.ring(0, 0.047, 0, 0.202, 0.016, 0.022, brass, 0, 12);
      m.gem(0, -0.009, 0.204, 0.06, 0.11, cream, 1, 8);
      m.halo(0, 0, 0.235, 0.44, c, 0.76);
      m.halo(0, -0.18, 0, 0.6, c, 0.54);
      for (const side of [-1, 1]) {
        if (a.shell === 'Kite') {
          m.roll([side * 0.19, 0, 0], side * (-0.8 + wing), () => {
            m.post(0, 0.097, 0, 0.075, 0.016, 0.25, c, 0, 5);
            m.post(0, 0.225, 0, 0.024, 0, 0.106, cream, 1, 5);
            m.post(0, -0.045, 0, 0.019, 0.076, 0.108, brass, 0, 5);
          });
        } else if (a.shell === 'Moth') {
          for (const [dy, s, l] of [
            [0.07, 1, 0.29],
            [-0.015, -1, 0.2],
          ]) {
            m.roll([side * 0.13, dy, 0], -side * (1.04 + wing * s), () => {
              m.gem(0, l * 0.56 * s, 0, l * 0.3, l * 1.25, brass, 0, 5);
              m.gem(0, l * 0.63 * s, 0.026, l * 0.26, l, c, 0.68, 5);
              m.gem(0, l * 0.78 * s, 0.081, 0.022, 0.065, cream, 1, 5);
            });
          }
          m.rod([0, 0.13, 0], [side * 0.107, 0.26, 0], 0.009, brass);
          m.gem(side * 0.107, 0.26, 0, 0.024, 0.06, amber, 1);
        }
      }
      if (a.shell === 'Orb') {
        m.roll([0, 0.02, 0], 0.4 + Math.sin(t) * 0.35, () => {
          m.ring(0, 0, 0, 0.29, 0.022, 0.022, brass);
          m.gem(0.29, 0, 0, 0.034, 0.067, c, 1);
        });
        m.pitch([0, 0, 0], 1.25, () => m.ring(0, 0, 0, 0.233, 0.018, 0.018, c, 0.7));
      }
    },
  );
}

export function drawOperator(m, a, t, hero = false) {
  if (!a.online) return;
  const c = a.tint,
    dark = scale(rgb(c), 0.48),
    mid = scale(rgb(c), 0.78);
  const pilot = a.suit === 'Pilot',
    keeper = a.suit === 'Keeper';
  const phase = t * 11 + a.seat * 1.6;
  const step = a.moving ? Math.sin(phase) : 0;
  const breath = Math.sin(t * 2.5) * 0.013 + (a.moving ? 0.046 * Math.abs(step) : 0);
  const z = a.z,
    x = a.x;
  const body = pilot ? '#eee4c8' : keeper ? '#49415c' : '#22455d';
  const edge = keeper ? brass : mid;
  // A contact disk under each character anchors their feet to the platform.
  m.post(x, 0.042, z, 0.34, 0.34, 0.007, '#17283d', 0, 14);
  m.yaw([x, 0.06, z], hero ? 0.23 : a.heading, () => {
    companion(m, a, t);
    for (const side of [-1, 1]) {
      const stride = side * step * 0.53;
      m.pitch([side * 0.12, 0.57 + breath, 0], stride, () => {
        m.post(0, -0.145, 0, 0.094, 0.116, 0.29, coal);
        m.pitch([0, -0.28, 0], 0.12 + Math.max(0, -stride) * 0.68, () => {
          m.post(0, -0.085, 0, 0.094, 0.1, 0.21, body);
          m.box(0, -0.164, 0.04, 0.196, 0.143, 0.293, coal);
          m.box(0, -0.213, 0.051, 0.21, 0.052, 0.305, seal);
          m.box(0, -0.145, 0.176, 0.17, 0.051, 0.035, edge);
          m.box(0, -0.07, 0.094, 0.112, 0.063, 0.031, brass);
        });
      });
    }
    m.yaw([0, breath, 0], step * 0.08, () => {
      // Satchel, mantle and belt.
      m.box(0, 0.826, -0.205, 0.456, 0.44, 0.22, coal);
      m.box(0, 0.814, -0.328, 0.393, 0.35, 0.045, seal);
      m.box(0, 0.859, -0.361, 0.263, 0.032, 0.024, c, 0.85);
      m.post(0, 0.78, 0, 0.234, 0.288, 0.52, body, 0, 10);
      m.post(0, 0.567, 0, 0.262, 0.258, 0.088, coal, 0, 10);
      m.box(0, 0.57, 0.255, 0.109, 0.068, 0.029, brass);
      for (const side of [-1, 1]) {
        m.box(0.17 * side, 0.591, 0.176, 0.092, 0.111, 0.065, seal);
        m.box(0.17 * side, 0.619, 0.214, 0.081, 0.022, 0.019, brass);
        m.box(side * 0.129, 0.806, 0.215, 0.062, 0.352, 0.058, coal);
        m.box(side * 0.128, 0.834, 0.25, 0.041, 0.067, 0.02, edge);
        m.pitch([side * 0.302, 0.952, 0], side * step * 0.42 - 0.08, () => {
          m.roll([0, 0, 0], side * 0.14, () => {
            m.post(0, -0.09, 0, 0.083, 0.11, 0.265, body);
            shell(m, 0, 0.005, 0, 0.138, 0.164, dark, edge, 8);
            m.post(0, -0.183, 0, 0.087, 0.093, 0.035, brass);
            m.pitch([0, -0.21, 0], -0.19, () => {
              m.post(0, -0.072, 0, 0.089, 0.085, 0.172, body);
              m.post(0, -0.146, 0, 0.094, 0.097, 0.06, edge);
              shell(m, 0, -0.219, 0.007, 0.088, 0.132, coal, seal, 7);
              m.box(-side * 0.04, -0.206, 0.07, 0.053, 0.073, 0.063, seal);
            });
          });
        });
      }
      // A double scarf and a brass enamel compass.
      m.post(0, 1.035, 0, 0.334, 0.293, 0.096, mid, 0, 12);
      m.post(0, 1.096, 0, 0.295, 0.342, 0.082, c, 0, 12);
      m.gem(0, 0.907, 0.287, 0.061, 0.155, brass);
      m.gem(0, 0.91, 0.329, 0.032, 0.076, c, 0.9);
      const flutter = Math.sin(t * 2.8) * 0.043;
      m.quad(
        [-0.23, 1.07, -0.15],
        [-0.43, 0.997, -0.28],
        [-0.84, 0.81 + flutter, -0.34],
        [-0.45, 0.847, -0.27],
        dark,
      );
      m.quad(
        [-0.23, 1.08, -0.15],
        [-0.43, 1.12, -0.28],
        [-0.74, 1.06 + flutter, -0.29],
        [-0.28, 0.95, -0.18],
        mid,
      );
      if (keeper) {
        m.post(0, 0.71, 0, 0.349, 0.266, 0.42, '#544c73', 0, 10);
        m.post(0, 0.516, 0, 0.356, 0.349, 0.042, brass, 0, 10);
      }
      m.yaw([0, 1.382, 0], hero ? -0.045 + Math.sin(t * 0.85) * 0.09 : 0.0, () => {
        m.pitch([0, 0, 0], hero ? -0.045 : 0.06, () => {
          shell(m, 0, 0, 0, 0.359, 0.547, body, pilot ? cream : mid, 12);
          m.post(0, 0.091, 0, 0.366, 0.368, 0.103, edge, 0, 12);
          // Brass inset visor and luminous eyes.
          m.box(0, -0.029, 0.309, 0.51, 0.248, 0.1, brass);
          m.box(0, -0.031, 0.338, 0.478, 0.216, 0.08, '#0e1b32');
          m.box(0, 0.057, 0.379, 0.376, 0.014, 0.007, '#5a7b93');
          for (const side of [-1, 1]) {
            const blink = t % 4.8 > 4.65;
            m.box(0.093 * side, -0.034, 0.385, 0.047, blink ? 0.014 : 0.073, 0.016, c, 1.15);
            m.halo(0.093 * side, -0.034, 0.394, 0.18, c, 0.52);
            m.rod([side * 0.306, -0.022, 0], [side * 0.383, -0.022, 0], 0.105, coal, 0, 10);
            m.rod([side * 0.379, -0.022, 0], [side * 0.411, -0.022, 0], 0.08, brass, 0, 10);
            m.rod([side * 0.411, -0.022, 0], [side * 0.425, -0.022, 0], 0.041, c, 1, 10);
          }
          if (pilot) {
            m.rod([0.34, 0.04, 0], [0.39, 0.37, -0.02], 0.017, coal);
            m.gem(0.39, 0.38, -0.02, 0.043, 0.095, c, 1);
            m.post(0, 0.249, 0, 0.245, 0.14, 0.11, cream);
            m.box(0, 0.207, 0.22, 0.074, 0.139, 0.117, brass);
          } else if (keeper) {
            m.post(0, 0.17, 0, 0.487, 0.398, 0.1, coal, 0, 12);
            m.post(0, 0.153, 0, 0.486, 0.492, 0.029, brass, 0, 12);
            m.post(0, 0.306, 0, 0.321, 0.244, 0.212, body, 0, 12);
            m.post(0, 0.245, 0, 0.305, 0.302, 0.06, mid, 0, 12);
            m.gem(0, 0.246, 0.316, 0.055, 0.105, amber, 0.85);
          } else {
            m.post(0, 0.17, 0, 0.376, 0.344, 0.126, mid, 0, 12);
            m.post(0, 0.247, 0, 0.345, 0.208, 0.078, mid, 0, 12);
            m.box(0, 0.127, 0.294, 0.536, 0.037, 0.24, coal);
            m.box(0, 0.142, 0.395, 0.514, 0.024, 0.053, edge);
            m.gem(0, 0.21, 0.335, 0.051, 0.1, brass);
          }
        });
      });
    });
  });
}

export function fireflies(m, t, rand) {
  for (let i = 0; i < 68; i++) {
    const x = (rand() - 0.5) * 22,
      y = 0.6 + rand() * 4,
      z = (rand() - 0.5) * 16;
    const p = t * 0.46 + rand() * TAU;
    const size = 0.008 + rand() * 0.015;
    const px = x + Math.sin(p) * 0.47,
      py = y + Math.sin(p * 2.3) * 0.33;
    m.gem(px, py, z, size, size * 2.3, amber, 0.84, 4);
    m.halo(px, py, z, size * 16, amber, 0.56 + 0.37 * Math.sin(p));
  }
}
