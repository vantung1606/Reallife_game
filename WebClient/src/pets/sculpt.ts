/** Soft bodies from round shapes that melt into each other: a field of distances, and a smooth skin drawn round it. No three.js here, so the tool that writes pets.bin can use it, too. */
export type V3 = [number, number, number]; export type Rgb = [number, number, number];
/** A round cone from a to b. bone: what it moves with. soft: metres over which it melts into its neighbours. flat: a direction in which it is thinner, and how much. */
export interface Lump { bone: number; a: V3; b: V3; ra: number; rb: number; color: Rgb; soft?: number; flat?: [V3, number]; /** Takes away instead of adding. */ dent?: boolean }
/** A ball that keeps its edge: eyes, nose, beak and claws. shine: 0 fur, 1 wet. */
export interface Bead { bone: number; at: V3; r: V3; color: Rgb; shine: number; turn?: number; /** Slides along the way from here through at until it lies on the skin, so deep below it (or above, when negative). */ from?: V3; deep?: number }
export interface Sculpture { bones: { name: string; parent: number; at: V3 }[]; lumps: Lump[]; beads: Bead[]; /** Colour of the coat at a place; base is what the lumps there would give. */ coat?: (p: V3, base: Rgb, normal: V3) => Rgb; /** Metres the coat stands out or lies in: curls and tufts. */ curl?: (p: V3) => number }
export interface Skin { position: Float32Array; normal: Float32Array; color: Float32Array; shine: Float32Array; bone: Uint8Array; weight: Float32Array; index: Uint32Array }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function away(l: Lump, x: number, y: number, z: number) {
  const [ax, ay, az] = l.a, dx = l.b[0] - ax, dy = l.b[1] - ay, dz = l.b[2] - az, long = dx * dx + dy * dy + dz * dz, t = long ? clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / long, 0, 1) : 0; let px = x - ax - dx * t, py = y - ay - dy * t, pz = z - az - dz * t;
  if (l.flat) { const [n, k] = l.flat, s = (px * n[0] + py * n[1] + pz * n[2]) * (k - 1); px += n[0] * s; py += n[1] * s; pz += n[2] * s; }
  return Math.hypot(px, py, pz) - (l.ra + (l.rb - l.ra) * t);
}
/** The distance to the skin, negative inside. */
export function field(s: Sculpture, x: number, y: number, z: number) {
  let d = 1e3; for (const l of s.lumps) { const e = away(l, x, y, z), k = l.soft ?? 0.03; if (l.dent) { const h = clamp(0.5 - 0.5 * (d + e) / k, 0, 1); d = d + (-e - d) * h + k * h * (1 - h); continue; } if (e > d + k) continue; const h = clamp(0.5 + 0.5 * (e - d) / k, 0, 1); d = e + (d - e) * h - k * h * (1 - h); }
  return s.curl && Math.abs(d) < 0.05 ? d - s.curl([x, y, z]) : d;
}

/** Where a bead really sits. */
function seat(s: Sculpture, b: Bead): V3 {
  if (!b.from) return b.at; const d = b.at.map((v, i) => v - b.from![i]), l = Math.hypot(...d) || 1; let t = 0; for (let k = 0; k < 400 && field(s, b.from[0] + d[0] / l * t, b.from[1] + d[1] / l * t, b.from[2] + d[2] / l * t) < 0; k++) t += 0.001; t -= b.deep ?? 0; return [b.from[0] + d[0] / l * t, b.from[1] + d[1] / l * t, b.from[2] + d[2] / l * t];
}
/** Surface nets: one corner of the skin in every cell the surface passes through, joined to a mesh of even, round facets. */
export function skin(s: Sculpture, cell: number): Skin {
  const lo: V3 = [1e3, 1e3, 1e3], hi: V3 = [-1e3, -1e3, -1e3]; for (const l of s.lumps) if (!l.dent) for (const [p, r] of [[l.a, l.ra], [l.b, l.rb]] as const) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - r - 0.03); hi[i] = Math.max(hi[i], p[i] + r + 0.03); }
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 2), [nx, ny, nz] = n, at = (i: number, j: number, k: number) => i + nx * (j + ny * k), values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) values[at(i, j, k)] = field(s, lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const corner = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], index: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; const v: number[] = []; for (let c = 0; c < 8; c++) { const q = values[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; v.push(q); if (q < 0) mask |= 1 << c; } if (mask === 0 || mask === 255) continue; let x = 0, y = 0, z = 0, m = 0;
    for (let a = 0; a < 8; a++) for (const axis of [1, 2, 4]) { const b = a | axis; if (a & axis || (v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); x += (a & 1) + (axis === 1 ? t : 0); y += (a >> 1 & 1) + (axis === 2 ? t : 0); z += (a >> 2) + (axis === 4 ? t : 0); m++; }
    corner[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = values[at(i, j, k)]; for (const [di, dj, dk, u, w] of [[1, 0, 0, nx, nx * ny], [0, 1, 0, nx * ny, 1], [0, 0, 1, 1, nx]] as const) { const o = values[at(i + di, j + dj, k + dk)]; if ((v < 0) === (o < 0)) continue; const h = at(i, j, k), q = [corner[h - u - w], corner[h - w], corner[h], corner[h - u]]; if (q.some(c => c < 0)) continue; if (v < 0) index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else index.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  }
  const count = P.length / 3, N: number[] = [], C: number[] = [], S: number[] = [], B: number[] = [], W: number[] = [], e = cell * 0.5;
  for (let c = 0; c < count; c++) {
    let x = P[c * 3], y = P[c * 3 + 1], z = P[c * 3 + 2], gx = 0, gy = 0, gz = 0;
    // Twice to the surface itself, so that a coarse net still lies on the round shape.
    for (let turn = 0; turn < 2; turn++) { const d = field(s, x, y, z); gx = field(s, x + e, y, z) - field(s, x - e, y, z); gy = field(s, x, y + e, z) - field(s, x, y - e, z); gz = field(s, x, y, z + e) - field(s, x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; const by = clamp(d, -cell * 0.5, cell * 0.5); x -= gx * by; y -= gy * by; z -= gz * by; }
    P[c * 3] = x; P[c * 3 + 1] = y; P[c * 3 + 2] = z; N.push(gx, gy, gz); const share = new Map<number, number>(); let sum = 0, r = 0, g = 0, b = 0; const near = s.lumps.filter(l => !l.dent).map(l => ({ l, d: away(l, x, y, z) })), least = Math.min(...near.map(q => q.d));
    for (const { l, d } of near) { const w = Math.exp(-(d - least) / 0.014); if (w < 0.004) continue; sum += w; r += l.color[0] * w; g += l.color[1] * w; b += l.color[2] * w; share.set(l.bone, (share.get(l.bone) ?? 0) + Math.exp(-(d - least) / 0.03)); }
    const color = s.coat ? s.coat([x, y, z], [r / sum, g / sum, b / sum], [gx, gy, gz]) : [r / sum, g / sum, b / sum] as Rgb; C.push(...color); S.push(0); const top = [...share].sort((p, q) => q[1] - p[1]).slice(0, 4), all = top.reduce((t, q) => t + q[1], 0); for (let i = 0; i < 4; i++) { B.push(top[i]?.[0] ?? 0); W.push((top[i]?.[1] ?? 0) / all); }
  }
  for (const bead of s.beads) {
    const d = { ...bead, at: seat(s, bead) }, from = P.length / 3, rows = cell < 0.02 ? 8 : 5, around = cell < 0.02 ? 12 : 7, cos = Math.cos(d.turn ?? 0), sin = Math.sin(d.turn ?? 0);
    for (let j = 0; j <= rows; j++) for (let i = 0; i < around; i++) { const a = j / rows * Math.PI, u = i / around * Math.PI * 2, x = Math.sin(a) * Math.cos(u), y = Math.cos(a), z = Math.sin(a) * Math.sin(u), px = x * d.r[0], pz = z * d.r[2], qx = x / d.r[0], qy = y / d.r[1], qz = z / d.r[2], l = Math.hypot(qx, qy, qz) || 1; P.push(d.at[0] + px * cos + pz * sin, d.at[1] + y * d.r[1], d.at[2] - px * sin + pz * cos); N.push((qx * cos + qz * sin) / l, qy / l, (-qx * sin + qz * cos) / l); C.push(...d.color); S.push(d.shine); B.push(d.bone, 0, 0, 0); W.push(1, 0, 0, 0); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { const a = from + j * around + i, b = from + j * around + (i + 1) % around, c = a + around, e2 = b + around; index.push(a, b, c, b, e2, c); }
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), color: new Float32Array(C), shine: new Float32Array(S), bone: new Uint8Array(B), weight: new Float32Array(W), index: new Uint32Array(index) };
}
