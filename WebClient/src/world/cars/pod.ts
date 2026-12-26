import { grid, LOOK, Part, Ring, skin, smooth, type Look, type V3 } from './shell';

export const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
type Line = (t: number) => number;
/** A plump shell: its outline from above, and how far it draws in on the side, at the front and at the back on the way up (0 at the bottom, 1 at the upper edge). */
export interface PodShape { ring: Ring; z: number; sill: number; top: Line; crown: number; side: Line; front: Line; back: Line; /** Draws in by shrinking the whole outline, which keeps the corners round where the walls lean a lot. */ taper?: boolean; arches?: readonly number[]; radius?: number }
/** A window: from u0 to u1 along the outline and v0 to v1 up the wall, with corners of r metres. The one at the front or back goes across the middle. */
export interface Pane { u0: number; u1: number; v0: number; v1: number; r: number }

export class Pod {
  readonly ring: Ring; readonly R: number;
  constructor(readonly o: PodShape) { this.ring = o.ring; this.R = (o.radius ?? 0) + 0.055; }
  /** The upper edge of the wheel's opening at z, or 0. */
  arch(z: number) { let y = 0; for (const a of this.o.arches ?? []) { const d = Math.abs(z - a); if (d < this.R) y = this.o.radius! + Math.sqrt(this.R * this.R - d * d); } return y; }
  /** Height of the upper edge at u. */
  private edge(u: number) { const [, z] = this.ring.point(u), [, nz] = this.ring.out(u), f = smooth(0.25, 0.95, nz), b = smooth(0.25, 0.95, -nz); return this.o.top(z - nz * (this.o.side(1) * (1 - f - b) + this.o.front(1) * f + this.o.back(1) * b) + this.o.z); }
  private surface(u: number, v: number, cut: boolean): V3 {
    const { ring, sill, z: z0 } = this.o, [x, z] = ring.point(u), [nx, nz] = ring.out(u), f = smooth(0.25, 0.95, nz), b = smooth(0.25, 0.95, -nz), top = this.edge(u); let y = sill + (top - sill) * Math.min(1, v); if (cut && Math.abs(nz) < 0.6) y = Math.max(y, Math.min(this.arch(z + z0), top - 0.05));
    const w = (y - sill) / (top - sill), inset = this.o.side(w) * (1 - f - b) + this.o.front(w) * f + this.o.back(w) * b, shrink = z > 0 ? 1 - this.o.front(w) / ring.front : 1 + this.o.back(w) / ring.back, px = this.o.taper ? x * (1 - this.o.side(w) / ring.half) : Math.max(0, x - nx * inset), pz = this.o.taper ? z * shrink : z - nz * inset; if (v <= 1) return [px, y, pz + z0];
    // The lid is a pillow: from its edge it rises to a spine along the middle.
    const t = v - 1, room = ring.half * 0.85, front = Math.max(0, ring.front - this.o.front(1) - room), back = Math.min(0, ring.back + this.o.back(1) + room), lz = pz + (Math.min(front, Math.max(back, pz)) - pz) * t + z0; return [px * (1 - t), this.o.top(lz) + this.o.crown * (1 - (1 - t) ** 2.2), lz];
  }
  at = (u: number, v: number) => this.surface(u, v, true);
  whole = (u: number, v: number) => this.surface(u, v, false);
  /** The inner side of the wall. */
  private inner = (u: number, v: number): V3 => { const p = this.at(u, v), mid = this.o.z + (this.ring.front + this.ring.back) / 2; return [p[0] * 0.955, this.o.sill + (p[1] - this.o.sill) * 0.965, mid + (p[2] - mid) * (1 - 0.07 / (this.ring.front - this.ring.back))]; };
  /** u of the side at this z. */
  uz(z: number) { return this.ring.whereZ(z - this.o.z); }
  /** v of a height, where the upper edge is level. */
  vy(y: number, u = 0.5) { return (y - this.o.sill) / (this.edge(u) - this.o.sill); }
  /** The point at x and height y of the front or back wall. */
  end(x: number, y: number, front: boolean): V3 { const u = this.ring.whereX(Math.abs(x), front), p = this.whole(u, this.vy(y, u)); return [x < 0 ? -p[0] : p[0], p[1], p[2]]; }
  flank(z: number, y: number): V3 { const u = this.uz(z); return this.whole(u, this.vy(y, u)); }
  /** Covers the shell; dress gives the part and look of a cell by its middle, null leaves it open. Windows are cut out with round corners and framed. */
  cover(us: readonly number[], vs: readonly number[], glass: Part, panes: readonly Pane[], dress: (p: V3, v: number) => readonly [Part, Look] | null, frame?: { part: Part; look: Look; lining: Part }) {
    const all = grid(...us, ...panes.flatMap(p => [p.u0, p.u1])), ups = grid(...vs, ...panes.flatMap(p => [p.v0, p.v1])), pane = (u: number, v: number) => panes.some(p => u > p.u0 && u < p.u1 && v > p.v0 && v < p.v1), look = (u: number, v: number) => dress(this.whole(u, v), v);
    skin(all, ups, this.at, (u, v) => pane(u, v) ? null : look(u, v), 0, this.whole); if (!frame) return;
    skin(all, ups, this.at, (u, v) => pane(u, v) ? [glass, LOOK.glass] : null, -0.004, this.whole); skin(all, ups, this.inner, (u, v) => pane(u, v) || !look(u, v) ? null : [frame.lining, LOOK.lining], 0, this.inner, true);
    for (const p of panes) this.trim(p, dress, frame);
  }
  private trim(p: Pane, dress: (p: V3, v: number) => readonly [Part, Look] | null, frame: { part: Part; look: Look; lining: Part }) {
    const du = p.r / this.ring.length, dv = p.r / (this.o.top(0) - this.o.sill), n = 5, middle = p.u0 <= 0 ? 'front' : p.u1 >= 1 ? 'back' : null, normal = (u: number, v: number): V3 => { const e = 0.002, a = this.whole(Math.max(0, u - e), v), b = this.whole(Math.min(1, u + e), v), c = this.whole(u, v - e), d = this.whole(u, v + e), x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], q = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l]; };
    // The four corners in the order of the outline, anticlockwise from the lower left; those on the middle line stay square.
    const corners = ([[p.u1, p.v0, -1, 1, -0.5, 'back'], [p.u1, p.v1, -1, -1, 0, 'back'], [p.u0, p.v1, 1, -1, 0.5, 'front'], [p.u0, p.v0, 1, 1, 1, 'front']] as const).map(([u, v, su, sv, from, end]) => ({ u, v, arc: middle === end ? null : span(from, from + 0.5, n).map(g => [u + su * du + Math.cos(g * Math.PI) * du, v + sv * dv + Math.sin(g * Math.PI) * dv] as const) }));
    for (const c of corners) if (c.arc) { const k = dress(this.whole(c.u, c.v), c.v); if (!k) continue; for (let i = 0; i < n; i++) { const q = [[c.u, c.v] as const, c.arc[i + 1], c.arc[i]], no = q.map(([u, v]) => normal(u, v)), on = q.map(([u, v], j) => { const w = this.at(u, v); return [w[0] + no[j][0] * 0.001, w[1] + no[j][1] * 0.001, w[2] + no[j][2] * 0.001] as V3; }); k[0].pair(on, k[1], no); frame.lining.pair(q.map(([u, v]) => this.inner(u, v)).reverse(), LOOK.lining, [...no].reverse().map(v => [-v[0], -v[1], -v[2]] as V3)); } }
    const from = middle === 'back' ? 1 : middle === 'front' ? 3 : 0, line: V3[] = [], edge = (a: readonly [number, number], b: readonly [number, number]) => { for (const t of [0.25, 0.5, 0.75]) line.push(this.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); };
    const ends = corners.map(c => c.arc ?? [[c.u, c.v] as const]), steps = middle ? 3 : 4;
    for (let k = 0; k < steps + (middle ? 1 : 0); k++) { const c = ends[(from + k) % 4], next = ends[(from + k + 1) % 4]; for (const [u, v] of c) line.push(this.at(u, v)); if (k < steps) edge(c[c.length - 1], next[0]); }
    const flip = (v: V3): V3 => [-v[0], v[1], v[2]]; if (middle) frame.part.tube([...line, ...line.slice(1, -1).reverse().map(flip)], 0.02, 6, frame.look, true); else { frame.part.tube(line, 0.02, 6, frame.look, true); frame.part.tube(line.map(flip).reverse(), 0.02, 6, frame.look, true); }
  }
  /** A thick, soft bar around the front or back, reach metres down both sides. */
  bumper(b: Part, y: number, front: boolean, reach: number, r: number, k: Look) { const last = this.uz(this.o.z + (front ? this.ring.front - reach : this.ring.back + reach)), half = span(front ? 0 : 1, last, 7).map(u => { const p = this.whole(u, this.vy(y, u)), n = this.ring.out(u); return [p[0] + n[0] * r * 0.45, y, p[2] + n[1] * r * 0.45] as V3; }), path = [...half.slice(1).reverse().map(p => [-p[0], p[1], p[2]] as V3), ...half]; b.tube(path, r, 10, k); for (const e of [path[0], path[path.length - 1]]) ball(b, e, r, k, 10); }
  /** Plump mudguards around the wheels and the dark hollows behind them. */
  guards(paint: Part, trim: Part, r: number) {
    for (const a of this.o.arches ?? []) {
      const R = this.R + 0.015, y0 = this.o.radius!, low = this.o.sill + r, g0 = Math.asin(Math.max(-1, (low - y0) / R)), arc = span(g0, Math.PI - g0, 14).map(g => { const z = a + Math.cos(g) * R, y = Math.max(low, y0 + Math.sin(g) * R); return [this.flank(z, y)[0] + 0.004, y, z] as V3; });
      for (const s of [-1, 1]) { const path = arc.map(p => [p[0] * s, p[1], p[2]] as V3); paint.tube(path, r, 7, LOOK.paint); for (const e of [path[0], path[path.length - 1]]) ball(paint, e, r, LOOK.paint, 10); }
      for (let k = 0; k < 14; k++) { const at = (g: number): V3 => { const z = a + Math.cos(g) * this.R; return [this.flank(z, y0 + 0.1)[0], y0 + Math.sin(g) * this.R, z]; }, p = at(k / 14 * Math.PI), q = at((k + 1) / 14 * Math.PI), i = this.ring.half - 0.42; trim.pair([p, [i, p[1], p[2]], [i, q[1], q[2]], q], LOOK.under); trim.pair([[i, y0, a], [i, q[1], q[2]], [i, p[1], p[2]]], LOOK.under); }
    }
  }
}
export const ball = (b: Part, c: V3, r: number, k: Look, n = 8) => b.cushion(c, [r * 2, r * 2, r * 2], k, 0, 1, n);
/** A round lamp like an eye: a domed lens in a thick rim, facing the front (dir 1) or the back (-1), turned outwards by yaw. */
export function eye(b: Part, c: V3, r: number, dir: number, lens: Look | ((s: number) => Look), rim: Look | null = LOOK.cream, yaw = 0.3, socket: Part | null = null) {
  for (const s of [-1, 1]) { const x = s * c[0], k = typeof lens === 'function' ? lens(s) : lens, g = yaw * s; b.cushion([x, c[1], c[2]], [r * 2, r * 2, r * 0.9], k, 0, 1, 14); if (socket) socket.cushion([x - s * r * 0.12, c[1], c[2] - dir * r * 0.75], [r * 2.5, r * 2.5, r * 2.3], LOOK.paint, 0, 1, 16); if (rim) b.tube(span(0, 15 / 16, 15).map(t => { const a = t * Math.PI * 2, w = Math.cos(a) * r * 1.02; return [x + w * Math.cos(g), c[1] + Math.sin(a) * r * 1.02, c[2] - dir * w * Math.sin(g)] as V3; }), r * 0.19, 7, rim, true); }
}
/** A grinning grille: a dark mouth on the front wall with a pale lip and bars. */
export function smile(pod: Pod, b: Part, y: number, half: number, tall: number) {
  const low = (x: number) => y - tall * Math.sqrt(Math.max(0, 1 - (x / half) ** 2)), high = (x: number) => y + tall * 0.18 * (x / half) ** 2, on = (x: number, h: number, d: number): V3 => { const p = pod.end(x, h, true); return [x, h, p[2] + d]; }, xs = span(-1, 1, 14).map(t => Math.sin(t * Math.PI / 2) * half);
  for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) { const q = (x: number, t: number) => on(x, low(x) + (high(x) - low(x)) * t, 0.008); b.face([q(xs[i], j / 2), q(xs[i + 1], j / 2), q(xs[i + 1], (j + 1) / 2), q(xs[i], (j + 1) / 2)], LOOK.cocoa); }
  b.tube([...xs.map(x => on(x, low(x), 0.01)), ...xs.slice(1, -1).reverse().map(x => on(x, high(x), 0.01))], 0.02, 6, LOOK.cream, true); for (const t of [0.36, 0.7]) { const h = y - tall * t, w = half * Math.sqrt(1 - t * t) * 0.93; b.tube(span(-w, w, 6).map(x => on(x, h, 0.012)), 0.011, 5, LOOK.cream); }
}
/** A five-petalled flower standing on a wall, facing along x. */
export function daisy(b: Part, x: number, y: number, z: number, r: number, petal: Look, heart: Look) { const s = Math.sign(x), disc = (h: number, w: number, R: number, d: number, k: Look) => b.tube([[x - s * 0.02, h, w], [x + s * d, h, w], [x + s * (d + 0.012), h, w]], [R, R, R * 0.82], 12, k); for (let i = 0; i < 5; i++) { const g = i / 5 * Math.PI * 2 + Math.PI / 2; disc(y + Math.sin(g) * r, z + Math.cos(g) * r, r * 0.68, 0.014, petal); } disc(y, z, r * 0.55, 0.03, heart); }
