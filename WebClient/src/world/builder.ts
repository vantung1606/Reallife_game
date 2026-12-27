import { BufferAttribute, BufferGeometry } from 'three';
import { SURFACE, type Surface } from './material';
import type { Rgb } from './types';

export type V3 = readonly [number, number, number];
const WHITE: Rgb = [1, 1, 1];
const srgb = (v: number) => Math.round(Math.pow(Math.min(1, Math.max(0, v)), 2.2) * 255);   // vertex colours are stored linear

/** A wall's own coordinates: u along it, y up, d outward. */
export class Frame {
  constructor(readonly x: number, readonly z: number, readonly ux: number, readonly uz: number) {}
  static edge(a: readonly [number, number], b: readonly [number, number]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return new Frame(a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l); }
  at(u: number, y: number, d: number): V3 { return [this.x + this.ux * u - this.uz * d, y, this.z + this.uz * u + this.ux * d]; }
}
export const FLAT = new Frame(0, 0, 1, 0);

/** Room for lettering over a shop; name is a number the sign painter turns into words. */
export interface Board { at: V3; ux: number; uz: number; width: number; height: number; name: number }
/** Collects triangles for one mesh. Texture coordinates are real metres, so every surface keeps a true scale. */
export class Builder {
  private p: number[] = []; private n: number[] = []; private m: number[] = []; private c: number[] = []; private s: number[] = []; private i: number[] = [];
  readonly boards: Board[] = [];
  get triangles() { return this.i.length / 3; }

  private vertex(p: V3, n: V3, u: number, v: number, surface: Surface, color: Rgb) {
    this.p.push(p[0], p[1], p[2]); this.n.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), 0); this.m.push(u, v); this.s.push(surface);
    this.c.push(srgb(color[0]), srgb(color[1]), srgb(color[2]), 255); return this.p.length / 3 - 1;
  }
  /** A convex polygon, counter-clockwise seen from outside. */
  face(points: readonly V3[], surface: Surface, color: Rgb = WHITE, normals?: readonly V3[]) {
    const [a, b] = points, c = points[points.length - 1];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const flat = Math.hypot(nx, nz), tx = flat < 0.02 ? 1 : nz / flat, tz = flat < 0.02 ? 0 : -nx / flat, bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx;
    const first = points.map((p, k) => this.vertex(p, normals?.[k] ?? [nx, ny, nz], p[0] * tx + p[2] * tz, p[0] * bx + p[1] * by + p[2] * bz, surface, color))[0];
    for (let k = 1; k < points.length - 1; k++) this.i.push(first, first + k, first + k + 1);
  }
  /** Rectangle on a wall. */
  panel(f: Frame, u0: number, u1: number, y0: number, y1: number, d: number, surface: Surface, color: Rgb = WHITE) { if (u1 - u0 > 0.002 && y1 - y0 > 0.002) this.face([f.at(u0, y0, d), f.at(u1, y0, d), f.at(u1, y1, d), f.at(u0, y1, d)], surface, color); }
  /** Box between depths d0 and d1 (d1 is the outer side). sides: which faces to draw, from "ftblr" + "k" for back. */
  block(f: Frame, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, surface: Surface, color: Rgb = WHITE, sides = 'ftblr') {
    if (sides.includes('f')) this.panel(f, u0, u1, y0, y1, d1, surface, color);
    if (sides.includes('t')) this.face([f.at(u0, y1, d1), f.at(u1, y1, d1), f.at(u1, y1, d0), f.at(u0, y1, d0)], surface, color);
    if (sides.includes('b')) this.face([f.at(u0, y0, d0), f.at(u1, y0, d0), f.at(u1, y0, d1), f.at(u0, y0, d1)], surface, color);
    if (sides.includes('l')) this.face([f.at(u0, y0, d0), f.at(u0, y0, d1), f.at(u0, y1, d1), f.at(u0, y1, d0)], surface, color);
    if (sides.includes('r')) this.face([f.at(u1, y0, d1), f.at(u1, y0, d0), f.at(u1, y1, d0), f.at(u1, y1, d1)], surface, color);
    if (sides.includes('k')) this.face([f.at(u1, y0, d0), f.at(u0, y0, d0), f.at(u0, y1, d0), f.at(u1, y1, d0)], surface, color);
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, surface: Surface, color: Rgb = WHITE, sides = 'ftlrk') { this.block(FLAT, x0, x1, y0, y1, z0, z1, surface, color, sides); }
  /** A tube through points, with smooth shading. */
  tube(path: readonly V3[], radii: readonly number[], segments: number, surface: Surface, color: Rgb = WHITE, cap = false) {
    let along = 0, heading = [0, 1, 0]; const base = this.p.length / 3;
    path.forEach((p, k) => {
      const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), w = l > 1e-9 ? d.map(v => v / l) : heading; heading = w;
      const h = Math.abs(w[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]; let s = [h[1] * w[2] - h[2] * w[1], h[2] * w[0] - h[0] * w[2], h[0] * w[1] - h[1] * w[0]]; const sl = Math.hypot(...s); s = s.map(v => v / sl);
      const t = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]];
      // Where the tube widens or narrows, its sides face a little down or up.
      const run = Math.max(1e-3, Math.hypot(...d)), slope = Math.max(-3, Math.min(3, (radii[Math.min(path.length - 1, k + 1)] - radii[Math.max(0, k - 1)]) / run)), tilt = Math.hypot(1, slope);
      if (k) along += Math.hypot(p[0] - path[k - 1][0], p[1] - path[k - 1][1], p[2] - path[k - 1][2]);
      for (let j = 0; j <= segments; j++) { const q = j / segments * Math.PI * 2, n: V3 = [0, 1, 2].map(i => Math.cos(q) * s[i] + Math.sin(q) * t[i]) as unknown as V3; this.vertex([p[0] + n[0] * radii[k], p[1] + n[1] * radii[k], p[2] + n[2] * radii[k]], [0, 1, 2].map(i => (n[i] - w[i] * slope) / tilt) as unknown as V3, j / segments * radii[0] * 6.283, along, surface, color); }
    });
    for (let k = 0; k < path.length - 1; k++) for (let j = 0; j < segments; j++) { const a = base + k * (segments + 1) + j, b = a + segments + 1; this.i.push(a, a + 1, b, a + 1, b + 1, b); }
    if (cap) { const k = path.length - 1, at = base + k * (segments + 1), points: V3[] = []; for (let j = 0; j < segments; j++) points.push([this.p[(at + j) * 3], this.p[(at + j) * 3 + 1], this.p[(at + j) * 3 + 2]]); this.face(points, surface, color); }
  }
  /** A curved sheet with smooth shading: rows run up and points run to the right as seen from outside. metres gives the place in the pattern. */
  patch(rows: readonly (readonly V3[])[], surface: Surface, color: Rgb | ((i: number, j: number) => Rgb) = WHITE, metres: (i: number, j: number) => readonly [number, number] = (i, j) => [j * 0.3, i * 0.3]) {
    const n = rows.length, m = rows[0].length, base = this.p.length / 3, paint = typeof color === 'function' ? color : () => color;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = rows[i][Math.max(0, j - 1)], b = rows[i][Math.min(m - 1, j + 1)], c = rows[Math.max(0, i - 1)][j], d = rows[Math.min(n - 1, i + 1)][j], r = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], u = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      const x = r[1] * u[2] - r[2] * u[1], y = r[2] * u[0] - r[0] * u[2], z = r[0] * u[1] - r[1] * u[0], l = Math.hypot(x, y, z) || 1, [s, t] = metres(i, j); this.vertex(rows[i][j], l === 1 && !x && !y && !z ? [0, 1, 0] : [x / l, y / l, z / l], s, t, surface, paint(i, j));
    }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < m; j++) { const a = base + i * m + j, d = a + m; this.i.push(a, a + 1, d + 1, a, d + 1, d); }
  }
  column(x: number, z: number, y0: number, y1: number, r: number, surface: Surface, color: Rgb = WHITE, segments = 16) { this.tube([[x, y0, z], [x, y0 + (y1 - y0) * 0.35, z], [x, y1, z]], [r, r, r * 0.86], segments, surface, color, true); }
  /** A solid of revolution; profile = [radius, height] from bottom to top. */
  lathe(x: number, z: number, profile: readonly (readonly [number, number])[], segments: number, surface: Surface, color: Rgb = WHITE) { this.tube(profile.map(q => [x, q[1], z] as V3), profile.map(q => q[0]), segments, surface, color, true); }

  /** Adds everything another builder holds, moved along z and x and turned a quarter to the left when wanted. */
  append(o: Builder, dz = 0, dx = 0, turned = false) {
    const first = this.p.length / 3; for (let k = 0; k < o.p.length; k += 3) { const x = o.p[k], z = o.p[k + 2]; this.p.push((turned ? z : x) + dx, o.p[k + 1], (turned ? -x : z) + dz); } for (let k = 0; k < o.n.length; k += 4) { const x = o.n[k], z = o.n[k + 2]; this.n.push(turned ? z : x, o.n[k + 1], turned ? -x : z, 0); }
    for (const [to, from] of [[this.m, o.m], [this.c, o.c], [this.s, o.s]]) for (const v of from) to.push(v); for (const i of o.i) this.i.push(first + i);
  }

  /** The same triangles as {@link build}, cut into squares of so many metres, so that what is out of sight need not be drawn. Takes only triangles the filter wants, given their longest side. */
  tiles(size: number, wants?: (side: number) => boolean): BufferGeometry[] {
    const cells = new Map<string, { b: Builder; own: Map<number, number> }>();
    for (let t = 0; t < this.i.length; t += 3) {
      if (wants && !wants(Math.max(this.gap(t, 0), this.gap(t, 1), this.gap(t, 2)))) continue; const a = this.i[t] * 3, key = `${Math.floor(this.p[a] / size)}:${Math.floor(this.p[a + 2] / size)}`; let cell = cells.get(key); if (!cell) cells.set(key, cell = { b: new Builder(), own: new Map() });
      const { b, own } = cell; for (let k = 0; k < 3; k++) { const v = this.i[t + k]; let at = own.get(v); if (at === undefined) { own.set(v, at = b.s.length); b.copy(this, v); } b.i.push(at); }
    }
    return [...cells.values()].map(c => c.b.build());
  }
  private gap(t: number, k: number) { const a = this.i[t + k] * 3, b = this.i[t + (k + 1) % 3] * 3; return Math.hypot(this.p[a] - this.p[b], this.p[a + 1] - this.p[b + 1], this.p[a + 2] - this.p[b + 2]); }
  private copy(from: Builder, v: number) { for (const [mine, its, n] of [[this.p, from.p, 3], [this.n, from.n, 4], [this.m, from.m, 2], [this.c, from.c, 4], [this.s, from.s, 1]] as const) for (let k = 0; k < n; k++) mine.push(its[v * n + k]); }
  build(): BufferGeometry {
    const g = new BufferGeometry(), count = this.p.length / 3;
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(this.n), 4, true));
    g.setAttribute('metres', new BufferAttribute(new Float32Array(this.m), 2)); g.setAttribute('color', new BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('surface', new BufferAttribute(new Uint8Array(this.s), 1));
    g.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
export { SURFACE };
