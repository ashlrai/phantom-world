import { TAU, add, sub, scale, cross, norm } from './math.js';

const colors = new Map();
export function rgb(hex) {
  if (Array.isArray(hex)) return hex;
  if (!colors.has(hex)) {
    const n = parseInt(hex.slice(1), 16);
    colors.set(hex, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
  }
  return colors.get(hex);
}

const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  O = [0, 0, 0];
export class Mesh {
  constructor(size = 10240) {
    this.data = new Float32Array(size);
    this.length = 0;
    this.lights = [];
    this.basis = [X, Y, Z, O];
  }
  clear() {
    this.length = 0;
    this.lights.length = 0;
  }
  vector([x, y, z]) {
    const [a, b, c] = this.basis;
    return [x * a[0] + y * b[0] + z * c[0], x * a[1] + y * b[1] + z * c[1], x * a[2] + y * b[2] + z * c[2]];
  }
  point(p) {
    return add(this.vector(p), this.basis[3]);
  }
  group(origin, axes, draw) {
    const prev = this.basis;
    this.basis = [...axes.map((a) => this.vector(a)), this.point(origin)];
    draw();
    this.basis = prev;
  }
  yaw(origin, angle, fn) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    this.group(origin, [[c, 0, -s], Y, [s, 0, c]], fn);
  }
  pitch(origin, angle, fn) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    this.group(origin, [X, [0, c, s], [0, -s, c]], fn);
  }
  roll(origin, angle, fn) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    this.group(origin, [[c, s, 0], [-s, c, 0], Z], fn);
  }
  reserve(n) {
    if (this.length + n > this.data.length) {
      const data = new Float32Array(Math.max(this.length + n, this.data.length * 2));
      data.set(this.data);
      this.data = data;
    }
  }
  vertex(p, n, c, e) {
    const a = this.data;
    let j = this.length;
    a[j++] = p[0];
    a[j++] = p[1];
    a[j++] = p[2];
    a[j++] = n[0];
    a[j++] = n[1];
    a[j++] = n[2];
    a[j++] = c[0];
    a[j++] = c[1];
    a[j++] = c[2];
    a[j++] = e;
    this.length = j;
  }
  face(a, b, c, d, color, glow = 0, normal) {
    const n = normal ? this.vector(normal) : norm(cross(sub(b, a), sub(c, a)));
    const tint = rgb(color);
    this.reserve(d ? 60 : 30);
    this.vertex(a, n, tint, glow);
    this.vertex(b, n, tint, glow);
    this.vertex(c, n, tint, glow);
    if (d) {
      this.vertex(a, n, tint, glow);
      this.vertex(c, n, tint, glow);
      this.vertex(d, n, tint, glow);
    }
  }
  tri(a, b, c, col, e) {
    this.face(this.point(a), this.point(b), this.point(c), null, col, e);
  }
  quad(a, b, c, d, col, e) {
    this.face(this.point(a), this.point(b), this.point(c), this.point(d), col, e);
  }
  box(x, y, z, w, h, d, col, e = 0) {
    const l = x - w / 2,
      r = x + w / 2,
      lo = y - h / 2,
      hi = y + h / 2,
      f = z + d / 2,
      k = z - d / 2;
    const a = this.point([l, lo, f]),
      b = this.point([r, lo, f]),
      c = this.point([r, hi, f]),
      u = this.point([l, hi, f]);
    const g = this.point([l, lo, k]),
      j = this.point([r, lo, k]),
      m = this.point([r, hi, k]),
      n = this.point([l, hi, k]);
    this.face(a, b, c, u, col, e, Z);
    this.face(j, g, n, m, col, e, [0, 0, -1]);
    this.face(u, c, m, n, col, e, Y);
    this.face(g, j, b, a, col, e, [0, -1, 0]);
    this.face(b, j, m, c, col, e, X);
    this.face(g, a, u, n, col, e, [-1, 0, 0]);
  }
  // A tapered post, with caps. The final optional argument rotates the facets.
  post(x, y, z, bottom, top, h, col, e = 0, sides = 8, offset = 0) {
    const base = this.point([x, y - h / 2, z]),
      tip = this.point([x, y + h / 2, z]);
    let a, b;
    for (let i = 0; i <= sides; i++) {
      const theta = (TAU * i) / sides + offset;
      const dir = this.vector([Math.sin(theta), 0, Math.cos(theta)]);
      const c = add(base, scale(dir, bottom)),
        d = add(tip, scale(dir, top));
      if (i) {
        if (bottom && top) this.face(a, c, d, b, col, e);
        else if (bottom) this.face(a, c, tip, null, col, e);
        else this.face(base, d, b, null, col, e);
        if (bottom) this.face(base, c, a, null, col, e, [0, -1, 0]);
        if (top) this.face(tip, b, d, null, col, e, Y);
      }
      a = c;
      b = d;
    }
  }
  rod(a, b, r, col, e = 0, n = 6, end = r) {
    const v = sub(b, a),
      l = Math.hypot(...v);
    if (l < 0.0001) return;
    const y = scale(v, 1 / l),
      x = norm(cross(y, Math.abs(y[2]) > 0.94 ? X : Z));
    this.group(scale(add(a, b), 0.5), [x, y, cross(x, y)], () => this.post(0, 0, 0, r, end, l, col, e, n));
  }
  ring(x, y, z, r, w, h, col, e = 0, n = 32) {
    let inner0, inner1, outer0, outer1;
    for (let i = 0; i <= n; i++) {
      const s = Math.sin((i * TAU) / n),
        c = Math.cos((i * TAU) / n);
      const at = (radius, dy) => this.point([x + s * radius, y + dy, z + c * radius]);
      const a = at(r - w / 2, -h / 2),
        b = at(r - w / 2, h / 2),
        u = at(r + w / 2, -h / 2),
        v = at(r + w / 2, h / 2);
      if (i) {
        this.face(outer0, u, v, outer1, col, e);
        this.face(a, inner0, inner1, b, col, e);
        this.face(outer1, v, b, inner1, col, e, Y);
        this.face(inner0, a, u, outer0, col, e, [0, -1, 0]);
      }
      inner0 = a;
      inner1 = b;
      outer0 = u;
      outer1 = v;
    }
  }
  gem(x, y, z, r, h, col, e = 0, n = 6) {
    this.post(x, y - h * 0.25, z, 0, r, h * 0.5, col, e, n);
    this.post(x, y + h * 0.25, z, r, 0, h * 0.5, col, e, n);
  }
  halo(x, y, z, r, col, opacity = 0.5) {
    this.lights.push(...this.point([x, y, z]), r, ...rgb(col), opacity);
  }
}
