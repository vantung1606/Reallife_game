// Hair is made of locks: each is combed over the head from its root, falls from there, and is swept into a leaf-shaped strand with a pointed end.
import { boneIndex, BONES } from './body.mjs';
import { clamp, Grid, mix, smooth, V } from './field.mjs';
import { KIND, Part, shade } from './part.mjs';

export const MIDDLE = [0, 1.215, -0.015];
const AZ = 96, EL = 48, rad = Math.PI / 180;
/** az: 0 looks forward, 90 to the left of the person (+x), 180 back; el: 90 is the top. In degrees. */
export const heading = (az, el) => [Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), Math.cos(az * rad) * Math.cos(el * rad)];

/** The head without ears: how far the skin is from the middle in every direction. */
export class Skull {
  constructor(grid) {
    this.body = grid; const R = this.R = new Float32Array(AZ * (EL + 1)); for (let e = 0; e <= EL; e++) for (let a = 0; a < AZ; a++) { const d = heading(a / AZ * 360, e / EL * 180 - 90); let r = 0.05; for (let i = 0; i < 80 && r < 0.4; i++) { const v = grid.at(V.add(MIDDLE, V.mul(d, r))); if (v > -2e-4) break; r += Math.max(-v * 0.8, 4e-4); } R[a + AZ * e] = Math.min(r, 0.245); }
    // Where an ear grows, the skin is taken from in front of it and behind it; below the head there is no skin to speak of.
    for (let e = 0; e <= EL; e++) { const el = e / EL * 180 - 90; if (el > 4 || el < -52) continue; for (const [from, to] of [[58, 128], [232, 302]]) { const at = z => R[Math.round(z / 360 * AZ) % AZ + AZ * e], p = at(from), q = at(to); for (let a = Math.round(from / 360 * AZ); a <= Math.round(to / 360 * AZ); a++) { const t = (a / AZ * 360 - from) / (to - from); R[a % AZ + AZ * e] = Math.min(R[a % AZ + AZ * e], mix(p, q, t) + 0.004 * Math.sin(Math.PI * t)); } } }
    for (let e = 0; e <= EL; e++) for (let a = 0; a < AZ; a++) if (e / EL * 180 - 90 < -50) R[a + AZ * e] = Math.min(R[a + AZ * e], 0.2); for (let k = 0; k < 3; k++) { const o = R.slice(); for (let e = 1; e < EL; e++) for (let a = 0; a < AZ; a++) R[a + AZ * e] = (2 * o[a + AZ * e] + o[(a + 1) % AZ + AZ * e] + o[(a + AZ - 1) % AZ + AZ * e] + o[a + AZ * (e + 1)] + o[a + AZ * (e - 1)]) / 6; }
  }
  radius(d) { const l = V.len(d) || 1, el = Math.asin(clamp(d[1] / l, -1, 1)) / rad, az = (Math.atan2(d[0], d[2]) / rad + 360) % 360, x = az / 360 * AZ, y = (el + 90) / 180 * EL, i = Math.floor(x) % AZ, j = Math.min(EL - 1, Math.floor(y)), u = x - Math.floor(x), v = y - j, R = this.R; return mix(mix(R[i + AZ * j], R[(i + 1) % AZ + AZ * j], u), mix(R[i + AZ * (j + 1)], R[(i + 1) % AZ + AZ * (j + 1)], u), v); }
  at(az, el, off = 0) { const d = heading(az, el); return V.add(MIDDLE, V.mul(d, this.radius(d) + off)); }
  /** Distance to the head without ears, and further down to the rest of the body. */
  distance(p) { const d = V.sub(p, MIDDLE); return (V.len(d) - this.radius(d)) * 0.97; }
  out(p, e = 0.006) { return V.unit([0, 1, 2].map(c => { const a = p.slice(), b = p.slice(); a[c] += e; b[c] -= e; return this.distance(a) - this.distance(b); })); }
}

/** Same numbers every time, so that a style looks the same whenever it is made. */
export const dice = seed => () => { seed = Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ (seed >>> 7), 61 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * The way of a lock. root: place on the skin as [az, el]; go: heading over the skin at the start as [along az, along el]; lift: how far above the skin it lies;
 * end: height at which it ends, or length; weight: how strongly it falls; hug: how it follows the head; out: pushes the end away from the head, or towards it below zero.
 */
export function comb(skull, { root, go = [0, -1], lift = 0.012, rise = 0, end = null, length = 1, weight = 0.1, hug = 1, out = 0, push = [0, 0, 0], step = 0.01, over = 0.02, cling = end === null || end > 0.965 }) {
  let p = Array.isArray(root) && root.length === 3 ? root.slice() : skull.at(root[0], root[1], lift * 0.35); const n0 = skull.out(p), east = V.unit(V.cross([0, 1, 0], n0)), north = V.cross(n0, east); let v = V.unit(V.add(V.mul(east, go[0]), V.mul(north, go[1]))); if (V.len(V.cross([0, 1, 0], n0)) < 0.05) v = V.unit([go[0], 0, -go[1]]); if (go.length === 3) v = V.unit(go); const front = p[2] > 0.045, long = !cling && end !== null;
  const path = [p.slice()]; let gone = 0; while (gone < length && path.length < 160 && !(end !== null && p[1] < end)) {
    const n = skull.out(p), d = skull.distance(p), want = lift + rise * gone, free = smooth(0.0, 0.05, d - want), tail = end === null ? clamp(gone / length) : clamp(1 - (p[1] - end) / 0.16);
    v = V.add(v, [push[0] * step * 6, -weight * (0.35 + free) + push[1] * step * 6, push[2] * step * 6]); v = V.add(v, V.mul(n, out * smooth(0.35, 1, tail) * 0.16)); if (d < want + 0.03) { const k = V.dot(v, n); if (cling || k < 0 || p[1] > 1.2) v = V.sub(v, V.mul(n, k * hug * (1 - free))); } v = V.unit(v); p = V.add(p, V.mul(v, step));
    const D = skull.distance(p); if (D < want) p = V.add(p, V.mul(skull.out(p), (want - D) * 0.8)); else if (hug > 0 && D < want + 0.035 && p[1] > 1.16) p = V.add(p, V.mul(skull.out(p), -(D - want) * 0.35 * hug));
    // Long hair falls before or behind the shoulders, not through the arms.
    if (long && p[1] < 1.14) { const t = smooth(1.14, 0.92, p[1]), x = Math.sign(p[0]) * Math.min(Math.abs(p[0]), front ? 0.135 : 0.165), z = front ? Math.max(p[2], 0.1) : Math.min(p[2], -0.115); p = [p[0] + (x - p[0]) * 0.09 * t, p[1], p[2] + (z - p[2]) * 0.13 * t]; }
    const B = skull.body.at(p); if (B < over && p[1] < 1.3) { const s = skull.body.slope(p, 0.008); p = V.add(p, V.mul(s, (over - B) * 0.8)); } gone += step; path.push(p.slice());
  }
  // Evenly soft.
  for (let k = 0; k < 4; k++) for (let i = 1; i < path.length - 1; i++) path[i] = V.mix(path[i], V.mix(path[i - 1], path[i + 1], 0.5), 0.5); return path;
}
/** Points of a way at equal distances. */
export function even(path, n) { const at = [0]; for (let i = 1; i < path.length; i++) at.push(at[i - 1] + V.len(V.sub(path[i], path[i - 1]))); const all = at.at(-1), out = []; for (let k = 0, i = 0; k < n; k++) { const s = all * k / (n - 1); while (i < path.length - 2 && at[i + 1] < s) i++; out.push(V.mix(path[i], path[i + 1], clamp((s - at[i]) / Math.max(1e-9, at[i + 1] - at[i])))); } return { points: out, length: all }; }

/** Collects the locks of one style and turns them into a mesh. */
export class Groom {
  constructor(skull, seed = 1) { this.skull = skull; this.random = dice(seed * 7919 + 17); this.meshes = []; this.extra = []; }
  r(a, b) { return a + (b - a) * this.random(); }
  /**
   * A leaf-shaped strand along a way. width and thick: half sizes in metres; root, tip: share of the width at both ends; full: where it is widest;
   * wave: { size, long, from, turn } makes waves or, with turn, ringlets; twist turns it around itself.
   */
  strand(path, { width = 0.022, thick = 0.009, root = 0.55, tip = 0, full = 0.38, sides = 9, rings = 0, wave = null, twist = 0, up = null, slot = 0, sharp = 1.5, ridge = 0.1, tint = 0 } = {}) {
    const raw = even(path, 40), n = rings || Math.round(clamp(raw.length / 0.017, 8, wave ? 44 : 22)); let { points } = even(path, n + 1); const id = this.random() * 40, phase = this.random() * 6.28;
    const frame = (pts, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = V.unit(V.sub(b, a)); let o = up ? up(pts[i], i / n) : this.skull.out(pts[i]); o = V.unit(V.sub(o, V.mul(t, V.dot(o, t)))); return [t, o, V.cross(t, o)]; };
    if (wave) { const base = points; points = base.map((p, i) => { const [, o, s] = frame(base, i), t = i / n, k = wave.size * smooth(wave.from ?? 0.2, (wave.from ?? 0.2) + 0.25, t) * (1 - 0.25 * t), a = t * raw.length / wave.long * 6.2832 + phase; return V.add(p, V.add(V.mul(s, Math.sin(a) * k), V.mul(o, (wave.turn ? Math.cos(a) * wave.turn : 0.25 * Math.sin(a * 0.5)) * k + (wave.turn ? k * 0.6 : 0)))); }); }
    const pos = [], uv = [], idx = [], last = []; let before = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n; let [, o, s] = frame(points, i); if (before && V.dot(o, before) < 0) { o = V.mul(o, -1); s = V.mul(s, -1); } before = o; if (twist) { const a = twist * t, c = Math.cos(a), q = Math.sin(a); [o, s] = [V.add(V.mul(o, c), V.mul(s, q)), V.sub(V.mul(s, c), V.mul(o, q))]; }
      const w = t < full ? mix(root, 1, smooth(0, full, t)) : mix(tip, 1, (1 - ((t - full) / (1 - full)) ** sharp)), h = Math.pow(w, 0.75) * mix(0.3, 1, smooth(0, 0.14, t)); if (i === n && tip === 0) { last.push(pos.length / 3); pos.push(...points[i]); uv.push(id, 1); break; }
      for (let k = 0; k < sides; k++) { const a = k / sides * 6.2832, c = Math.cos(a), q = Math.sin(a), bump = 1 + ridge * Math.cos(a * 3 + id), top = q > 0 ? 1 : 0.55; pos.push(...V.add(points[i], V.add(V.mul(s, c * width * w), V.mul(o, q * thick * h * top * bump)))); uv.push(id + c * width * 28 + tint, t); }
    }
    const rows = tip === 0 ? n : n + 1; for (let i = 0; i < rows - 1; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + (k + 1) % sides, c = a + sides, d = b + sides; idx.push(a, d, b, a, c, d); }
    if (tip === 0) for (let k = 0; k < sides; k++) idx.push((rows - 1) * sides + (k + 1) % sides, (rows - 1) * sides + k, last[0]); else for (let k = 1; k < sides - 1; k++) idx.push((rows - 1) * sides, (rows - 1) * sides + k + 1, (rows - 1) * sides + k); for (let k = 1; k < sides - 1; k++) idx.push(0, k, k + 1);
    this.meshes.push({ position: pos, uv, index: idx, slot }); return points;
  }
  /** Combed and swept at once. */
  lock(way, look = {}) { return this.strand(comb(this.skull, way), look); }
  /** Close hair on the skin, so that nothing shines through between the locks. edge: height of the hairline by direction, in degrees; lift in metres. */
  cap(edge, lift = 0.008, { slot = 0, top = 90, dim = 0.62 } = {}) {
    const pos = [], uv = [], idx = [], A = 72, E = 16; for (let e = 0; e <= E; e++) for (let a = 0; a < A; a++) { const az = a / A * 360, low = edge(az > 180 ? az - 360 : az), t = e / E, el = mix(top, low, Math.pow(t, 0.85)), l = (typeof lift === 'function' ? lift(az > 180 ? az - 360 : az, el) : lift) * smooth(1.02, 0.8, t) * (top < 90 ? smooth(-0.02, 0.25, t) : 1) - 0.002; pos.push(...this.skull.at(az, el, l)); uv.push(az * 0.11, 0.12 + 0.1 * t); }
    for (let e = 0; e < E; e++) for (let a = 0; a < A; a++) { const i = e * A + a, j = e * A + (a + 1) % A, c = i + A, d = j + A; idx.push(i, d, j, i, c, d); } this.meshes.push({ position: pos, uv, index: idx, slot, dim });
  }
  /** Something that is not hair, such as a ribbon. */
  thing(mesh, options) { this.extra.push({ mesh, options }); }
  /** The finished piece. sway(p): how far the hair at a place swings with the two bones behind the head. */
  part(name, { sway = p => smooth(1.06, 0.86, p[1]), targets = [9000, 2300, 620], distance }) {
    const p = new Part(name), slots = [...new Set(this.meshes.map(m => m.slot))], all = { position: [], index: [] }; for (const m of this.meshes) { const at = all.position.length / 3; for (const v of m.position) all.position.push(v); for (const i of m.index) all.index.push(i + at); }
    const own = Grid.from(Float32Array.from(all.position), Uint32Array.from(all.index), 0.009, 3, 0.04), near = q => Math.min(distance(q), own.at(q)), total = all.index.length / 3, head = boneIndex('head'), tail = boneIndex('tail'), tail2 = boneIndex('tail2');
    for (const slot of slots) {
      const m = { position: [], uv: [], index: [] }, dim = []; for (const q of this.meshes.filter(k => k.slot === slot)) { const at = m.position.length / 3; for (let i = 0; i < q.position.length / 3; i++) dim.push(q.dim ?? 1); for (const v of q.position) m.position.push(v); for (const v of q.uv) m.uv.push(v); for (const i of q.index) m.index.push(i + at); }
      const mesh = { position: Float32Array.from(m.position), index: Uint32Array.from(m.index) }; mesh.normal = normals(mesh); const n = mesh.position.length / 3, w = new Float32Array(n * BONES.length); for (let i = 0; i < n; i++) { const s = clamp(sway([mesh.position[i * 3], mesh.position[i * 3 + 1], mesh.position[i * 3 + 2]])); w[i * BONES.length + head] = 1 - s; w[i * BONES.length + tail] = s * (1 - s * 0.6); w[i * BONES.length + tail2] = s * s * 0.6; }
      p.add(mesh, { kind: KIND.hair, slot, uv: Float32Array.from(m.uv), w, light: shade(mesh, near, { reach: 0.05, power: 0.95 }).map((v, i) => v * dim[i]), targets: targets.map(t => t * mesh.index.length / 3 / total), error: 0.004 });
    }
    for (const { mesh, options } of this.extra) p.add(mesh, { ...options, light: options.light ?? shade(mesh, near, { reach: 0.04, power: 0.8 }) }); return p;
  }
}
export function normals({ position, index }) {
  const n = new Float32Array(position.length); for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], u = [0, 1, 2].map(k => position[b + k] - position[a + k]), v = [0, 1, 2].map(k => position[c + k] - position[a + k]), f = V.cross(u, v); for (const q of [a, b, c]) for (let k = 0; k < 3; k++) n[q + k] += f[k]; } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l; } return n;
}
/** Everything that moves with the head. */
export const onHead = n => { const w = new Float32Array(n * BONES.length); for (let i = 0; i < n; i++) w[i * BONES.length + boneIndex('head')] = 1; return w; };
