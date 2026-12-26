// Shapes as distances: negative inside, positive outside, in metres. The body becomes a grid of distances, so that clothes and hair can be made from its surface.
export const V = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]), unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Joining, cutting and overlapping with a soft seam of width k. */
export const join = (a, b, k = 0) => (k <= 0 ? Math.min(a, b) : Math.min(a, b) - Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k)), both = (a, b, k = 0) => -join(-a, -b, k), cut = (a, b, k = 0) => both(a, -b, k);
/** A curve through points given as [x, value], without overshooting. */
export function curve(points) {
  const n = points.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0])); for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= points[0][0]) return points[0][1]; if (x >= points[n - 1][0]) return points[n - 1][1]; let i = 0; while (x > points[i + 1][0]) i++; const h = points[i + 1][0] - points[i][0], t = (x - points[i][0]) / h, u = t * t, w = u * t; return (2 * w - 3 * u + 1) * points[i][1] + (w - 2 * u + t) * h * m[i] + (3 * u - 2 * w) * points[i + 1][1] + (w - u) * h * m[i + 1]; };
}
export const ball = (c, r) => p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
export const egg = (c, r) => p => { const a = (p[0] - c[0]) / r[0], b = (p[1] - c[1]) / r[1], d = (p[2] - c[2]) / r[2], k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2]); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
export const box = (c, h, r = 0) => p => { const x = Math.abs(p[0] - c[0]) - h[0] + r, y = Math.abs(p[1] - c[1]) - h[1] + r, z = Math.abs(p[2] - c[2]) - h[2] + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; };
export const rod = (a, b, ra, rb = ra) => p => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)); return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t, p[2] - a[2] - ab[2] * t) - mix(ra, rb, t); };
export const ring = (c, R, r, flat = 1) => p => { const x = p[0] - c[0], y = (p[1] - c[1]) / flat, z = p[2] - c[2]; return Math.hypot(Math.hypot(x, z) - R, y) - r; };
/** Distance to the outline of a heart that is about 2 wide and high, in its own plane. */
export const heart = (X, Y) => { const x = Math.abs(X) * 0.6, y = Y * 0.55 + 0.52; return (x + y > 1 ? Math.hypot(x - 0.25, y - 0.75) - Math.SQRT2 / 4 : Math.sqrt(Math.min(x * x + (y - 1) ** 2, (x - 0.5 * Math.max(x + y, 0)) ** 2 + (y - 0.5 * Math.max(x + y, 0)) ** 2)) * Math.sign(x - y)) / 0.6; };
/** Even noise between -1 and 1. */
export function noise(x, y, z) { const f = Math.floor, ix = f(x), iy = f(y), iz = f(z), u = x - ix, v = y - iy, w = z - iz, s = t => t * t * (3 - 2 * t), h = (a, b, c) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 - 1); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; }, a = s(u), b = s(v), c = s(w), l = (p, q, t) => p + (q - p) * t; return l(l(l(h(ix, iy, iz), h(ix + 1, iy, iz), a), l(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), a), b), l(l(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), a), l(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), a), b), c); }

/** A grid of distances to a closed mesh. */
export class Grid {
  constructor(lo, n, h, data) { Object.assign(this, { lo, n, h, data }); }
  static from(position, index, h = 0.004, band = 5, edge = 0.05) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < position.length; i++) { lo[i % 3] = Math.min(lo[i % 3], position[i]); hi[i % 3] = Math.max(hi[i % 3], position[i]); } for (let c = 0; c < 3; c++) { lo[c] -= edge; hi[c] += edge; }
    const n = lo.map((v, c) => Math.ceil((hi[c] - v) / h) + 1), [nx, ny, nz] = n, d = new Float32Array(nx * ny * nz).fill(1e3), cross = Array.from({ length: ny * nz }, () => null);
    for (let t = 0; t < index.length; t += 3) {
      const a = [0, 1, 2].map(c => position[index[t] * 3 + c]), b = [0, 1, 2].map(c => position[index[t + 1] * 3 + c]), e = [0, 1, 2].map(c => position[index[t + 2] * 3 + c]), from = [0, 1, 2].map(c => Math.max(0, Math.floor((Math.min(a[c], b[c], e[c]) - lo[c]) / h) - band)), to = [0, 1, 2].map(c => Math.min(n[c] - 1, Math.ceil((Math.max(a[c], b[c], e[c]) - lo[c]) / h) + band)), far = triangle(a, b, e);
      for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) { const y = lo[1] + j * h, z = lo[2] + k * h; for (let i = from[0]; i <= to[0]; i++) { const at = i + nx * (j + ny * k), v = far(lo[0] + i * h, y, z); if (v < d[at]) d[at] = v; } }
      // Where lines along x pass through the skin; a hair beside the grid so that corners are never hit.
      const J0 = Math.max(0, Math.ceil((Math.min(a[1], b[1], e[1]) - lo[1]) / h)), J1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1], e[1]) - lo[1]) / h)), K0 = Math.max(0, Math.ceil((Math.min(a[2], b[2], e[2]) - lo[2]) / h) - 1), K1 = Math.min(nz - 1, Math.floor((Math.max(a[2], b[2], e[2]) - lo[2]) / h) + 1), area = (b[1] - a[1]) * (e[2] - a[2]) - (e[1] - a[1]) * (b[2] - a[2]); if (Math.abs(area) < 1e-14) continue;
      for (let k = K0; k <= K1; k++) for (let j = Math.max(0, J0 - 1); j <= Math.min(ny - 1, J1 + 1); j++) { const y = lo[1] + j * h + 1.13e-6, z = lo[2] + k * h + 0.77e-6, u = ((b[1] - y) * (e[2] - z) - (e[1] - y) * (b[2] - z)) / area, v = ((e[1] - y) * (a[2] - z) - (a[1] - y) * (e[2] - z)) / area, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; (cross[j + ny * k] ??= []).push([u * a[0] + v * b[0] + w * e[0], area > 0 ? 1 : -1]); }
    }
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const c = cross[j + ny * k]?.sort((p, q) => p[0] - q[0]) ?? []; let q = 0, deep = 0; for (let i = 0; i < nx; i++) { const x = lo[0] + i * h; while (q < c.length && c[q][0] < x) deep += c[q++][1]; if (deep) d[i + nx * (j + ny * k)] *= -1; } }
    // Further away the distance grows from cell to cell; good enough for loose clothes.
    const steps = []; for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j || k) steps.push([i, j, k, Math.hypot(i, j, k) * h]); const half = [steps.filter(s => s[2] < 0 || !s[2] && (s[1] < 0 || !s[1] && s[0] < 0)), steps.filter(s => s[2] > 0 || !s[2] && (s[1] > 0 || !s[1] && s[0] > 0))];
    for (const way of [0, 1]) { const at = (N, q) => (way ? N - 1 - q : q); for (let kk = 0; kk < nz; kk++) for (let jj = 0; jj < ny; jj++) for (let ii = 0; ii < nx; ii++) { const i = at(nx, ii), j = at(ny, jj), k = at(nz, kk), o = i + nx * (j + ny * k), v = d[o]; if (Math.abs(v) < band * h * 0.9) continue; const s = v < 0 ? -1 : 1; let best = Math.abs(v); for (const [a, b, c, l] of half[way]) { const x = i + a, y = j + b, z = k + c; if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue; const w = Math.abs(d[x + nx * (y + ny * z)]) + l; if (w < best) best = w; } d[o] = s * best; } }
    return new Grid(lo, n, h, d);
  }
  at(p) {
    const { lo, n, h, data } = this; let x = (p[0] - lo[0]) / h, y = (p[1] - lo[1]) / h, z = (p[2] - lo[2]) / h, out = 0; const X = clamp(x, 0, n[0] - 1.001), Y = clamp(y, 0, n[1] - 1.001), Z = clamp(z, 0, n[2] - 1.001); if (X !== x || Y !== y || Z !== z) out = Math.hypot(x - X, y - Y, z - Z) * h; const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = X - i, v = Y - j, w = Z - k, a = i + n[0] * (j + n[1] * k), b = n[0], c = n[0] * n[1];
    const l = (o) => { const r = data[o] + (data[o + 1] - data[o]) * u, s = data[o + b] + (data[o + b + 1] - data[o + b]) * u; return r + (s - r) * v; }, f = l(a); return f + (l(a + c) - f) * w + out;
  }
  slope(p, e = 0.004) { const g = [0, 1, 2].map(c => { const a = p.slice(), b = p.slice(); a[c] += e; b[c] -= e; return this.at(a) - this.at(b); }); return V.unit(g); }
  /** Softens the grid itself: folds of the skin disappear, as under cloth. */
  soft(times) { const { n, lo, h } = this, [nx, ny, nz] = n; let a = this.data; for (let q = 0; q < times; q++) for (const s of [1, nx, nx * ny]) { const b = Float32Array.from(a); for (let o = s; o < a.length - s; o++) b[o] = (a[o - s] + 2 * a[o] + a[o + s]) / 4; a = b; } return new Grid(lo, n, h, a); }
}
/** Distance to one triangle. */
function triangle(a, b, c) {
  const ab = V.sub(b, a), ac = V.sub(c, a), bc = V.sub(c, b);
  return (x, y, z) => {
    const ax = x - a[0], ay = y - a[1], az = z - a[2], d1 = ab[0] * ax + ab[1] * ay + ab[2] * az, d2 = ac[0] * ax + ac[1] * ay + ac[2] * az; if (d1 <= 0 && d2 <= 0) return Math.hypot(ax, ay, az);
    const bx = x - b[0], by = y - b[1], bz = z - b[2], d3 = ab[0] * bx + ab[1] * by + ab[2] * bz, d4 = ac[0] * bx + ac[1] * by + ac[2] * bz; if (d3 >= 0 && d4 <= d3) return Math.hypot(bx, by, bz); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return Math.hypot(ax - ab[0] * v, ay - ab[1] * v, az - ab[2] * v); }
    const cx = x - c[0], cy = y - c[1], cz = z - c[2], d5 = ab[0] * cx + ab[1] * cy + ab[2] * cz, d6 = ac[0] * cx + ac[1] * cy + ac[2] * cz; if (d6 >= 0 && d5 <= d6) return Math.hypot(cx, cy, cz); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return Math.hypot(ax - ac[0] * w, ay - ac[1] * w, az - ac[2] * w); }
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return Math.hypot(bx - bc[0] * w, by - bc[1] * w, bz - bc[2] * w); }
    const s = 1 / (va + vb + vc), v = vb * s, w = vc * s; return Math.hypot(ax - ab[0] * v - ac[0] * w, ay - ab[1] * v - ac[1] * w, az - ab[2] * v - ac[2] * w);
  };
}
