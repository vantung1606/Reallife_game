// A mesh from a distance: one corner per cell that the surface passes, moved onto the surface.
/** f: distance at [x, y, z]; lo, hi: corners of the space to look in; h: size of a cell. */
export function mesh(f, lo, hi, h, { settle = 3 } = {}) {
  const n = lo.map((v, c) => Math.ceil((hi[c] - v) / h) + 1), [nx, ny, nz] = n, d = new Float32Array(nx * ny * nz), p = [0, 0, 0], C = 4;
  // Rough look first: blocks of cells far from the surface are not looked at in detail.
  const slack = h * C * 1.9; for (let k = 0; k < nz; k += C) for (let j = 0; j < ny; j += C) for (let i = 0; i < nx; i += C) { p[0] = lo[0] + (i + C / 2) * h; p[1] = lo[1] + (j + C / 2) * h; p[2] = lo[2] + (k + C / 2) * h; const v = f(p), far = Math.abs(v) > slack; for (let c = k; c < Math.min(nz, k + C); c++) for (let b = j; b < Math.min(ny, j + C); b++) for (let a = i; a < Math.min(nx, i + C); a++) { if (!far) { p[0] = lo[0] + a * h; p[1] = lo[1] + b * h; p[2] = lo[2] + c * h; } d[a + nx * (b + ny * c)] = far ? v : f(p); } }
  const id = new Int32Array(d.length).fill(-1), out = [], face = [], at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k), v = [d[o], d[o + 1], d[o + nx], d[o + nx + 1], d[o + nx * ny], d[o + nx * ny + 1], d[o + nx * ny + nx], d[o + nx * ny + nx + 1]]; let s = 0; for (const q of v) if (q < 0) s++; if (s === 0 || s === 8) continue; let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of EDGES) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++; }
    id[o] = out.length / 3; out.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (k + z / m) * h);
  }
  const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; const D = (p, q) => (out[p * 3] - out[q * 3]) ** 2 + (out[p * 3 + 1] - out[q * 3 + 1]) ** 2 + (out[p * 3 + 2] - out[q * 3 + 2]) ** 2; const t = D(a, c) < D(b, e) ? [a, b, c, a, c, e] : [a, b, e, b, c, e]; if (flip) face.push(t[0], t[2], t[1], t[3], t[5], t[4]); else face.push(...t); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = at(i, j, k), s = d[o] < 0; if (d[o + 1] < 0 !== s) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s); if (d[o + nx] < 0 !== s) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i - 1, j, k)], s); if (d[o + nx * ny] < 0 !== s) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s); }
  // Onto the surface itself, and even spacing along it.
  const position = Float32Array.from(out), e = h * 0.35, grad = q => { const g = [0, 0, 0]; for (let c = 0; c < 3; c++) { const v = q[c]; q[c] = v + e; const a = f(q); q[c] = v - e; g[c] = (a - f(q)) / (2 * e); q[c] = v; } return g; };
  for (let r = 0; r < settle; r++) for (let i = 0; i < position.length; i += 3) { const q = [position[i], position[i + 1], position[i + 2]], v = f(q), g = grad(q), l = g[0] ** 2 + g[1] ** 2 + g[2] ** 2; if (l < 1e-3) continue; const k = Math.max(-h * 0.6, Math.min(h * 0.6, v / Math.max(l, 0.3))); for (let c = 0; c < 3; c++) position[i + c] -= g[c] * k; }
  relax(position, face, e / 0.35 * 0.5);
  const normal = new Float32Array(position.length); for (let i = 0; i < position.length; i += 3) { const g = grad([position[i], position[i + 1], position[i + 2]]), l = Math.hypot(...g) || 1; for (let c = 0; c < 3; c++) normal[i + c] = g[c] / l; }
  return { position, normal, index: Uint32Array.from(face) };
}
/** Takes the steps out of sharp edges, which otherwise follow the cells; the shape keeps its size. */
function relax(position, face, most) {
  const n = position.length / 3, sum = new Float32Array(position.length), count = new Uint16Array(n), start = position.slice(); for (const k of [0.55, -0.57, 0.55, -0.57, 0.55, -0.57]) {
    sum.fill(0); count.fill(0); for (let i = 0; i < face.length; i += 3) for (let a = 0; a < 3; a++) { const p = face[i + a], q = face[i + (a + 1) % 3]; for (let c = 0; c < 3; c++) { sum[p * 3 + c] += position[q * 3 + c]; sum[q * 3 + c] += position[p * 3 + c]; } count[p]++; count[q]++; }
    for (let i = 0; i < n; i++) if (count[i]) for (let c = 0; c < 3; c++) position[i * 3 + c] += k * (sum[i * 3 + c] / count[i] - position[i * 3 + c]);
  }
  for (let i = 0; i < n; i++) { const d = [0, 1, 2].map(c => position[i * 3 + c] - start[i * 3 + c]), l = Math.hypot(...d); if (l > most) for (let c = 0; c < 3; c++) position[i * 3 + c] = start[i * 3 + c] + d[c] / l * most; }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
