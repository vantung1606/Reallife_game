export type V3 = readonly [number, number, number];
/** How a piece looks: linear colour, roughness, metalness and the lamp it belongs to. */
export interface Look { id: number; color: V3; rough: number; metal: number; lamp: number }
/** Lamps that the material can switch on. */
export const LAMP = { none: 0, head: 1, tail: 2, left: 3, right: 4, reverse: 5, dash: 6, sign: 7 } as const;
const linear = (hex: number): V3 => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => Math.pow(v / 255, 2.2)) as unknown as V3;
/** All looks by number; vertices only store the number. */
export const LOOKS: Look[] = [];
const look = (hex: number, rough: number, metal = 0, lamp = 0): Look => { const l = { id: LOOKS.length, color: linear(hex), rough, metal, lamp }; LOOKS.push(l); return l; };
export const LOOK = {
  paint: look(0xffffff, 0.35), cream: look(0xfff1d8, 0.4), cocoa: look(0x5b463b, 0.6), tyre: look(0x4c423e, 0.85), under: look(0x3b312d, 0.95), honey: look(0xf5bd4f, 0.4), pink: look(0xf59db0, 0.5), leaf: look(0x8fc07a, 0.6), sky: look(0x9fd4ea, 0.12),
  head: look(0xe4f3f7, 0.12, 0, LAMP.head), tail: look(0xe8493c, 0.25, 0, LAMP.tail), left: look(0xff9d3a, 0.25, 0, LAMP.left), right: look(0xff9d3a, 0.25, 0, LAMP.right), reverse: look(0xfffdf6, 0.25, 0, LAMP.reverse), sign: look(0xffc558, 0.4, 0, LAMP.sign),
  cloth: look(0xc98f66, 0.95), blue: look(0x6fa9d6, 0.95), lining: look(0xf3dfc0, 0.9), panel: look(0xa9795a, 0.75), floor: look(0x86604a, 0.95), screen: look(0x5fb0bf, 0.25, 0, LAMP.dash), glass: look(0xffffff, 0.04), mirror: look(0xcfe8f1, 0.05, 0.4),
  // racing cars
  carbon: look(0x23262b, 0.32, 0.25), gloss: look(0x0c0e11, 0.12, 0.1), rubber: look(0x1c1d1f, 0.9), alloy: look(0x8f979f, 0.26, 0.95), graphite: look(0x3a3e44, 0.3, 0.9), gold: look(0xc79a4a, 0.26, 0.95), steel: look(0x8d9196, 0.34, 0.9), caliper: look(0xd8262c, 0.3, 0.1), chrome: look(0xe2e6ea, 0.08, 1), number: look(0xf4f4f0, 0.35), led: look(0xeef7ff, 0.1, 0, LAMP.head), glow: look(0xff2418, 0.2, 0, LAMP.tail), leather: look(0x2b2523, 0.8), red: look(0xb3202a, 0.7)
} as const;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export interface Mesh { position: Float32Array; normal: Int8Array; look: Uint8Array; index: Uint32Array }
/** Triangles of one material. */
export class Part {
  private p: number[] = []; private n: number[] = []; private s: number[] = []; private i: number[] = [];
  get triangles() { return this.i.length / 3; }
  private vertex(p: V3, n: V3, k: Look) { this.p.push(...p); this.n.push(...n); this.s.push(k.id); return this.p.length / 3 - 1; }
  /** A convex polygon, counter-clockwise from outside. Corners that fall together are left out. */
  face(points: readonly V3[], k: Look, normals?: readonly V3[]) {
    const keep = points.map((_, j) => j).filter(j => { const q = points[(j + 1) % points.length]; return Math.hypot(...sub(points[j], q)) > 1e-5; }); if (keep.length < 3) return;
    const pts = keep.map(j => points[j]), flat = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), first = pts.map((q, j) => this.vertex(q, normals?.[keep[j]] ?? flat, k))[0];
    for (let j = 1; j + 1 < pts.length; j++) this.i.push(first, first + j, first + j + 1);
  }
  /** The same face on both sides of the car. */
  pair(points: readonly V3[], k: Look | ((s: number) => Look), normals?: readonly V3[]) { const at = typeof k === 'function' ? k : () => k, flip = (v: V3): V3 => [-v[0], v[1], v[2]]; this.face(points, at(1), normals); this.face([...points].reverse().map(flip), at(-1), normals && [...normals].reverse().map(flip)); }
  /** A box with softened edges, turned by pitch around x. */
  box(c: V3, size: V3, k: Look, round = 0.02, pitch = 0) {
    const [hx, hy, hz] = size.map(v => v / 2), r = Math.min(round, hx, hy, hz), cp = Math.cos(pitch), sp = Math.sin(pitch), put = (v: V3): V3 => [c[0] + v[0], c[1] + v[1] * cp - v[2] * sp, c[2] + v[1] * sp + v[2] * cp], turn = (v: V3): V3 => [v[0], v[1] * cp - v[2] * sp, v[1] * sp + v[2] * cp];
    // Six faces pulled in by the radius, joined by bevels with smooth normals.
    const corner = (x: number, y: number, z: number, axis: number): V3 => put([x * (axis === 0 ? hx : hx - r), y * (axis === 1 ? hy : hy - r), z * (axis === 2 ? hz : hz - r)]), axisNormal = (a: number, s: number): V3 => turn([a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0]);
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, d = (a + 2) % 3, q = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => { const e = [0, 0, 0]; e[a] = s; e[b] = u; e[d] = v; return corner(e[0], e[1], e[2], a); }); this.face(s > 0 ? q : q.reverse(), k, q.map(() => axisNormal(a, s))); }
    if (r > 0) for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, d = (a + 2) % 3; for (const u of [-1, 1]) for (const v of [-1, 1]) { const at = (w: number, axis: number) => { const e = [0, 0, 0]; e[a] = w; e[b] = u; e[d] = v; return corner(e[0], e[1], e[2], axis); }, q = [at(-1, b), at(1, b), at(1, d), at(-1, d)], n = [axisNormal(b, u), axisNormal(b, u), axisNormal(d, v), axisNormal(d, v)]; if (u * v > 0) this.face([...q].reverse(), k, [...n].reverse()); else this.face(q, k, n); } }
    if (r > 0) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const q = [corner(x, y, z, 0), corner(x, y, z, 1), corner(x, y, z, 2)], n = [axisNormal(0, x), axisNormal(1, y), axisNormal(2, z)]; if (x * y * z > 0) this.face(q, k, n); else this.face(q.reverse(), k, n.reverse()); }
  }
  /** A soft, stuffed or moulded block: a box rounded all over. */
  cushion(c: V3, size: V3, k: Look, pitch = 0, square = 0.42, n = 12) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e), turn = (v: V3): V3 => [v[0], v[1] * cp - v[2] * sp, v[1] * sp + v[2] * cp];
    const at = (i: number, j: number) => { const a = i / n * Math.PI * 2, b = (j / (n / 2) - 0.5) * Math.PI, x = pw(Math.cos(b), square) * pw(Math.cos(a), square), y = pw(Math.sin(b), square), z = pw(Math.cos(b), square) * pw(Math.sin(a), square), nn = unit(turn([pw(Math.cos(b), 2 - square) * pw(Math.cos(a), 2 - square) / size[0], pw(Math.sin(b), 2 - square) / size[1], pw(Math.cos(b), 2 - square) * pw(Math.sin(a), 2 - square) / size[2]])), q = turn([x * size[0] / 2, y * size[1] / 2, z * size[2] / 2]); return { n: nn, p: [c[0] + q[0], c[1] + q[1], c[2] + q[2]] as V3 }; };
    for (let j = 0; j < n / 2; j++) for (let i = 0; i < n; i++) { const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]; this.face(q.map(v => v.p), k, q.map(v => v.n)); }
  }
  /** A tube through points; closed joins the ends into a ring. */
  tube(path: readonly V3[], radius: number | readonly number[], sides: number, k: Look, closed = false) {
    const m = path.length, r = (j: number) => typeof radius === 'number' ? radius : radius[j]; let up: V3 = [0, 1, 0]; const rows: { p: V3; n: V3 }[][] = path.map((c, j) => {
      const a = closed ? path[(j + m - 1) % m] : path[Math.max(0, j - 1)], b = closed ? path[(j + 1) % m] : path[Math.min(m - 1, j + 1)], w = unit(sub(b, a)); if (Math.abs(w[0] * up[0] + w[1] * up[1] + w[2] * up[2]) > 0.95) up = Math.abs(w[0]) > 0.7 ? [0, 0, 1] : [1, 0, 0]; const s = unit(cross(up, w)), t = cross(w, s); up = t;
      return Array.from({ length: sides + 1 }, (_, q) => { const g = q / sides * Math.PI * 2, n: V3 = [0, 1, 2].map(e => Math.cos(g) * s[e] + Math.sin(g) * t[e]) as unknown as V3; return { n, p: [c[0] + n[0] * r(j), c[1] + n[1] * r(j), c[2] + n[2] * r(j)] as V3 }; });
    });
    for (let j = 0; j < (closed ? m : m - 1); j++) for (let q = 0; q < sides; q++) { const e = [rows[j][q], rows[j][q + 1], rows[(j + 1) % m][q + 1], rows[(j + 1) % m][q]]; this.face(e.map(v => v.p), k, e.map(v => v.n)); }
    if (!closed) { this.face(rows[0].slice(0, -1).map(v => v.p).reverse(), k); this.face(rows[m - 1].slice(0, -1).map(v => v.p), k); }
  }
  /** Turned around the x axis; profile = [x, radius], outside to the left when walking along it. */
  turn(profile: readonly (readonly [number, number])[], sides: number, k: Look | ((j: number) => Look), smooth = true) {
    const at = (j: number, q: number): V3 => { const g = q / sides * Math.PI * 2; return [profile[j][0], Math.cos(g) * profile[j][1], Math.sin(g) * profile[j][1]]; }, slope = (a: number, b: number) => { const dx = profile[b][0] - profile[a][0], dr = profile[b][1] - profile[a][1], l = Math.hypot(dx, dr) || 1; return [-dr / l, dx / l]; };
    for (let j = 0; j + 1 < profile.length; j++) for (let q = 0; q < sides; q++) { const n = (e: number, g0: number): V3 => { const s = smooth ? slope(Math.max(0, e - 1), Math.min(profile.length - 1, e + 1)) : slope(j, j + 1), g = g0 / sides * Math.PI * 2; return [s[0], s[1] * Math.cos(g), s[1] * Math.sin(g)]; }; this.face([at(j, q), at(j, q + 1), at(j + 1, q + 1), at(j + 1, q)], typeof k === 'function' ? k(j) : k, [n(j, q), n(j, q + 1), n(j + 1, q + 1), n(j + 1, q)]); }
  }
  /** A flat bar with rounded back through points that say which way is sideways and how wide it is there; x is its front. */
  tubeFlat(path: readonly { p: V3; s: V3; w: number }[], thick: number, k: Look) {
    const N = 6, rows = path.map(({ p, s, w }) => Array.from({ length: N + 1 }, (_, j) => { const g = j / N * Math.PI, c = Math.cos(g), h = Math.sin(g); return { p: [p[0] + h * thick, p[1] + s[1] * w * c, p[2] + s[2] * w * c] as V3, n: unit([h / thick, s[1] * c / w, s[2] * c / w]) }; }));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < N; j++) { const q = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]], f = cross(sub(q[1].p, q[0].p), sub(q[2].p, q[0].p)); if (f[0] * q[0].n[0] + f[1] * q[0].n[1] + f[2] * q[0].n[2] + f[0] * q[2].n[0] + f[1] * q[2].n[1] + f[2] * q[2].n[2] < 0) q.reverse(); this.face(q.map(v => v.p), k, q.map(v => v.n)); }
    const end = rows[rows.length - 1].map(v => v.p); this.face(end, k); this.face([...end].reverse(), k);
  }
  append(o: Part, move?: (p: V3) => V3, turn?: (n: V3) => V3) { const first = this.p.length / 3, put = (to: number[], from: number[], f?: (v: V3) => V3) => { if (f) for (let j = 0; j < from.length; j += 3) to.push(...f([from[j], from[j + 1], from[j + 2]])); else for (const v of from) to.push(v); }; put(this.p, o.p, move); put(this.n, o.n, turn); put(this.s, o.s); for (const j of o.i) this.i.push(first + j); }
  /** The triangles with equal corners joined. */
  weld(): Mesh {
    const known = new Map<string, number>(), position: number[] = [], normal: number[] = [], looks: number[] = [], index: number[] = [], small = (v: number) => Math.round(v * 127);
    const map = this.s.map((s, i) => { const p = this.p.slice(i * 3, i * 3 + 3), n = this.n.slice(i * 3, i * 3 + 3).map(small), key = [...p.map(v => Math.round(v * 1e4)), ...n.map(v => v >> 1), s].join(); let k = known.get(key); if (k === undefined) { known.set(key, k = looks.length); position.push(...p); normal.push(...n); looks.push(s); } return k; });
    for (let i = 0; i < this.i.length; i += 3) { const [x, y, z] = [0, 1, 2].map(k => map[this.i[i + k]]); if (x !== y && y !== z && z !== x) index.push(x, y, z); }
    return { position: new Float32Array(position), normal: new Int8Array(normal), look: new Uint8Array(looks), index: new Uint32Array(index) };
  }
}

/** A smooth curve through [x, y] knots, x rising (monotone cubic, so it never overshoots). */
export function curve(knots: readonly (readonly [number, number])[]): (x: number) => number {
  const n = knots.length, d = knots.slice(1).map((k, i) => (k[1] - knots[i][1]) / (k[0] - knots[i][0])), m = knots.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= knots[0][0]) return knots[0][1]; if (x >= knots[n - 1][0]) return knots[n - 1][1]; let i = 0; while (knots[i + 1][0] < x) i++; const h = knots[i + 1][0] - knots[i][0], t = (x - knots[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * knots[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * knots[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
export const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Half of a rounded rectangle seen from above, from the middle of the front (u = 0) along +x to the middle of the back (u = 1). rf and rb are the radii of the corners; bow lets every side swell a little. */
export class Ring {
  private readonly pts: [number, number][] = []; private readonly at: number[] = [0];
  constructor(readonly half: number, readonly front: number, readonly back: number, rf: number, rb: number, bow = 0.06) {
    const put = (x: number, z: number) => { const e = Math.abs(z / (z > 0 ? front : back)), k = x / half; this.pts.push([x * (1 - bow * 0.5 * e * e), z * (1 - bow / (z > 0 ? front : -back) * k * k)]); }, turn = (z0: number, r: number, from: number) => { for (let i = 0; i <= 40; i++) { const g = (from + i / 40) * Math.PI / 2; put(half - r + Math.sin(g) * r, z0 + Math.cos(g) * r); } };
    for (let i = 0; i < 20; i++) put((half - rf) * i / 20, front); turn(front - rf, rf, 0); for (let i = 1; i < 60; i++) put(half, front - rf + (back + rb - front + rf) * i / 60); turn(back + rb, rb, 1); for (let i = 1; i <= 20; i++) put((half - rb) * (1 - i / 20), back);
    for (let i = 1; i < this.pts.length; i++) this.at.push(this.at[i - 1] + Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1]));
  }
  get length() { return this.at[this.at.length - 1]; }
  point(u: number): [number, number] { const s = Math.min(1, Math.max(0, u)) * this.length; let a = 0, b = this.at.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (this.at[c] <= s) a = c; else b = c; } const t = (s - this.at[a]) / (this.at[b] - this.at[a] || 1), p = this.pts[a], q = this.pts[b]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
  /** Outward direction. */
  out(u: number): [number, number] { const a = this.point(u - 0.004), b = this.point(u + 0.004), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; if (u < 0.004) return [0, 1]; if (u > 0.996) return [0, -1]; return [-dz / l, dx / l]; }
  /** Where the outline has this z; on the way from front to back z only falls. */
  whereZ(z: number) { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (this.point(c)[1] > z) a = c; else b = c; } return (a + b) / 2; }
  whereX(x: number, front: boolean) { let a = front ? 0 : 1, b = 0.5; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (this.point(c)[0] < x) a = c; else b = c; } return (a + b) / 2; }
}

/** Covers both sides of the car with the surface at(u, v); whole is the same surface before anything was cut out of it, for the shading. dress chooses the part for every cell; null leaves a hole. inside turns the skin over, for a lining. */
export function skin(us: readonly number[], vs: readonly number[], at: (u: number, v: number) => V3, dress: (u: number, v: number) => readonly [Part, Look | ((side: number) => Look)] | null, offset = 0, whole = at, inside = false) {
  const e = 0.0015, normal = (u: number, v: number): V3 => { const n = cross(sub(whole(Math.min(1, u + e), v), whole(Math.max(0, u - e), v)), sub(whole(u, Math.min(2, v + e)), whole(u, Math.max(0, v - e)))); return Math.hypot(...n) < 1e-9 ? [0, 1, 0] : unit(n); };
  const grid = us.map(u => vs.map(v => { const n = normal(u, v), p = at(u, v); return { n, p: [p[0] + n[0] * offset, p[1] + n[1] * offset, p[2] + n[2] * offset] as V3 }; }));
  for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) { const d = dress((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2); if (!d) continue; const q = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]; if (inside) q.reverse(); d[0].pair(q.map(c => c.p), d[1], q.map(c => inside ? [-c.n[0], -c.n[1], -c.n[2]] as V3 : c.n)); }
}
/** Sorted values without near doubles. */
export const grid = (...values: number[]) => values.sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 1e-5);
