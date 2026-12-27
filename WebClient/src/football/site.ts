import { Builder, FLAT, Frame, type V3 } from '../world/builder';
import { SURFACE, type Surface } from '../world/material';
import { ball, blossoms, bush, COCOA, CREAM, HONEY } from '../world/story';
import { mix, randomFrom, rgb, type Rect, type Rgb } from '../world/types';
import { LIFT, PITCH, type Sports } from './field';
import type { Sheet } from './goal';

/** Everything of the football ground that stands still, apart from the hall. Heights count from its paving. */
export const TEAL = rgb(0x2f9c95), CORAL = rgb(0xff7f6e), SUN = rgb(0xffc24d), LEAF = rgb(0x6fb053), STEEL = rgb(0x3f6b5c), STONE = rgb(0xe9ddc8), SLATE = rgb(0x8aa0a6);
const { FenceX: FX, FenceZ: FZ, Roof } = PITCH;
export const flat = (b: Builder, r: Rect, y: number, s: Surface, c: Rgb) => { for (let x = r.x0; x < r.x1 - 1e-6; x += 24) for (let z = r.z0; z < r.z1 - 1e-6; z += 24) { const e = Math.min(r.x1, x + 24), f = Math.min(r.z1, z + 24); b.face([[x, y, f], [e, y, f], [e, y, z], [x, y, z]], s, c); } };
const area = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });
export const pipe = (b: Builder, path: readonly V3[], r: number, s: Surface, c: Rgb, sides = 7, cap = true) => b.tube(path, path.map(() => r), sides, s, c, cap);
/** A round, plump post with a cap. */
export const pillar = (b: Builder, x: number, z: number, h: number, r: number, c: Rgb, cap: Rgb) => { b.lathe(x, z, [[r * 1.35, 0], [r * 1.35, 0.16], [r * 1.02, 0.3], [r, h * 0.5], [r * 0.92, h - 0.14]], 12, SURFACE.plain, c); b.lathe(x, z, [[r * 1.05, h - 0.16], [r * 1.38, h - 0.08], [r * 1.32, h + 0.05], [r * 0.8, h + 0.15], [0.02, h + 0.18]], 12, SURFACE.plain, cap); };

/** What is paved, and with what; lawns stay free of blades of grass there. */
export function paths(s: Sports): { r: Rect; surface: Surface; color: Rgb }[] {
  const plaza = SURFACE.plaza, warm = rgb(0xf6e7cd), [sx, sz] = s.statue, [w0, w1] = s.west, [g0, g1] = s.south, mid = (g0 + g1) / 2;
  return [
    { r: area(-12, 4, w0, w1), surface: SURFACE.asphalt, color: rgb(0xfff0e0) }, { r: s.parking, surface: SURFACE.asphalt, color: rgb(0xfff0e0) },
    { r: area(1, 101, -44.95, -36), surface: SURFACE.sidewalk, color: rgb(0xf5ead9) }, { r: area(g0, g1, -36, 25), surface: plaza, color: warm }, { r: area(mid - 2.1, mid + 2.1, 25, 100.5), surface: plaza, color: warm },
    { r: area(9, 45.4, -20, -9.4), surface: plaza, color: rgb(0xfaeeda) }, { r: area(53.6, 94, -20, -9.4), surface: plaza, color: rgb(0xfaeeda) }, { r: area(38, g0, w0, w1), surface: plaza, color: warm }, { r: area(g1, sx - 5, sz - 2, sz + 2), surface: plaza, color: warm }, { r: area(sx - 2, sx + 2, -9.4, sz - 5), surface: plaza, color: warm },
    { r: area(1, 9, -36, -9.4), surface: SURFACE.sidewalk, color: rgb(0xf5ead9) }, { r: area(94, 101, -36, -9.4), surface: SURFACE.sidewalk, color: rgb(0xf5ead9) }, { r: area(9, 13, -36, -20), surface: SURFACE.sidewalk, color: rgb(0xf5ead9) }, { r: area(89, 94, -36, -20), surface: SURFACE.sidewalk, color: rgb(0xf5ead9) }
  ];
}
export function ground(b: Builder, s: Sports) {
  const { x0, x1, z0, z1 } = s.bounds, h = -LIFT; flat(b, area(x0, x1, z0, z1), -0.004, SURFACE.grass, rgb(0xeef5e2));
  for (const [p, q] of [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]] as const) b.face([[p[0], h, p[1]], [q[0], h, q[1]], [q[0], 0, q[1]], [p[0], 0, p[1]]], SURFACE.concrete, STONE);
  for (const [k, { r, surface, color }] of paths(s).entries()) { const inside = r.x0 >= x0 && r.z1 <= z1; flat(b, r, inside ? 0.004 + k * 0.0004 : 0.034 - LIFT, surface, color); if (r.x0 < x0) flat(b, { ...r, x0 }, 0.006, surface, color); }
  // A round place about the statue, laid in rings.
  const [sx, sz] = s.statue; for (const [r, y, c] of [[6.2, 0.008, STONE], [5.9, 0.011, rgb(0xf9e3bf)], [4.1, 0.014, CORAL], [3.85, 0.017, rgb(0xfff3dd)], [2.6, 0.02, TEAL], [2.35, 0.023, rgb(0xf9e3bf)]] as const) b.face(Array.from({ length: 48 }, (_, k) => { const q = k / 48 * 6.283; return [sx + Math.sin(q) * r, y, sz + Math.cos(q) * r] as V3; }), SURFACE.plaza, c);
  // Bays of the car park with a stop for the wheels.
  const p = s.parking, white = rgb(0xf4f2ea), line = (r: Rect) => flat(b, r, 0.018, SURFACE.plain, white); for (const [near, far, way] of [[p.z0 + 0.6, p.z0 + 5.6, 1], [p.z1 - 5.6, p.z1 - 0.6, -1]] as const) for (let x = p.x0 + 1.4, k = 0; x <= p.x1 - 1; x += 2.8, k++) { line(area(x - 0.05, x + 0.05, near, far)); if (x + 2.8 <= p.x1 - 1) { const z = way > 0 ? near + 0.35 : far - 0.35, r = 0.09; b.tube([[x + 0.5, 0.09, z], [x + 2.3, 0.09, z]], [r, r], 8, SURFACE.plain, k % 2 ? SUN : CREAM, true); } }
  for (const [x, turn] of [[12, 1], [28, -1]]) { const z = (s.west[0] + s.west[1]) / 2 - turn * 1.6, a = (u: number, v: number): V3 => [x + u * turn, 0.019, z + v]; const quad = (q: V3[]) => b.face(turn > 0 ? q : q, SURFACE.plain, white); quad([a(-1.4, 0.09), a(0.5, 0.09), a(0.5, -0.09), a(-1.4, -0.09)]); b.face(turn > 0 ? [a(0.5, 0.36), a(1.3, 0), a(0.5, -0.36)] : [a(0.5, -0.36), a(1.3, 0), a(0.5, 0.36)].reverse(), SURFACE.plain, white); }
}

/** The fence round everything, with a hedge towards the town, and its two gates. */
export function perimeter(b: Builder, s: Sports, wire: Sheet) {
  const { x0, x1, z0, z1 } = s.bounds, random = randomFrom(77), high = 1.75;
  const run = (ax: number, az: number, bx: number, bz: number, hedge: number) => {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 3)), ux = (bx - ax) / l, uz = (bz - az) / l, at = (d: number, y: number, o = 0): V3 => [ax + ux * d - uz * o, y, az + uz * d + ux * o];
    for (let k = 0; k <= n; k++) { const [x, , z] = at(l * k / n, 0); b.lathe(x, z, [[0.08, 0], [0.06, 0.12], [0.055, high]], 8, SURFACE.plain, TEAL); ball(b, x, high + 0.06, z, 0.095, CREAM, SURFACE.plain, 7); }
    const f = new Frame(ax, az, ux, uz); b.block(f, 0, l, 0, 0.24, -0.09, 0.09, SURFACE.painted, STONE, 'ftk'); for (const y of [0.34, high - 0.1]) pipe(b, [at(0, y), at(l, y)], 0.03, SURFACE.plain, TEAL, 6); wire.flat(at(0, 0), at(l, 0), 0.3, high - 0.08);
    if (hedge) for (let d = 0.9; d < l - 0.6; d += 1.15) { const [x, , z] = at(d, 0, hedge * 0.62), r = 0.6 + random() * 0.14; bush(b, x, z, 0, r, random, 0.92, false); if (random() < 0.42) blossoms(b, x, z, 0, r, 4, random, 0.06); }
  };
  const [w0, w1] = s.west, [g0, g1] = s.south, e = 0.12; run(x0 + e, z0 + e, x1 - e, z0 + e, 0); run(x1 - e, z0 + e, x1 - e, z1 - e, 0); run(x0 + e, w0, x0 + e, z0 + e, 0); run(x0 + e, z1 - e, x0 + e, w1, 1); run(g0, z1 - e, x0 + e, z1 - e, 1); run(x1 - e, z1 - e, g1, z1 - e, 1);
  // The big gate: two plump pillars that carry a bow, with a ball on each.
  const z = z1 - e, m = (g0 + g1) / 2; for (const x of [g0, g1]) { pillar(b, x, z, 3.7, 0.42, CREAM, CORAL); for (const y of [0.9, 2.7]) b.lathe(x, z, [[0.425, y], [0.46, y + 0.04], [0.46, y + 0.18], [0.42, y + 0.22]], 14, SURFACE.plain, TEAL); }
  const bow = (r0: number, y: number): V3[] => Array.from({ length: 19 }, (_, k) => { const q = Math.PI * k / 18; return [m - Math.cos(q) * r0, y + Math.sin(q) * 1.55, z] as V3; }), half = (g1 - g0) / 2; pipe(b, bow(half, 3.72), 0.2, SURFACE.plain, TEAL, 10); pipe(b, bow(half - 0.32, 3.62), 0.1, SURFACE.plain, SUN, 8); pipe(b, [[g0, 3.72, z], [g1, 3.72, z]], 0.13, SURFACE.plain, CREAM, 8);
  for (let k = 1; k < 9; k++) { const x = g0 + (g1 - g0) * k / 9, u = (x - m) / half; pipe(b, [[x, 3.72, z], [x, 3.72 + Math.sqrt(1 - u * u) * 1.5, z]], 0.045, SURFACE.plain, CREAM, 6, false); }
  // Where cars drive in: smaller pillars, a box for the guard's bar and the bar itself, raised.
  for (const q of [w0 - 0.25, w1 + 0.25]) pillar(b, x0 + e, q, 2.3, 0.3, CREAM, CORAL); const bx = x0 + 1.1; b.lathe(bx, w0 - 0.5, [[0.24, 0], [0.24, 0.85], [0.2, 1], [0.03, 1.05]], 12, SURFACE.plain, CORAL); const arm = (t: number): V3 => [bx, 0.8 + t * 5.2, w0 - 0.5 + t * 1.6]; for (let k = 0; k < 8; k++) pipe(b, [arm(k / 8), arm((k + 1) / 8)], 0.055, SURFACE.plain, k % 2 ? CREAM : CORAL, 8);
}

/** The cage of one pitch, seen from its middle: padded boards below, wire above. gate: the side of the way in. */
export function cage(b: Builder, wire: Sheet, roof: Sheet, gate: number, /** Posts and rails of the sides at +z, -z, +x and -x, each apart: whoever looks from there does not want them in the way. */ rails: readonly Builder[]) {
  let frame = b;
  const pads = [TEAL, CREAM, CORAL, CREAM], gx = gate * 19.4, post = (x: number, z: number) => { frame.lathe(x, z, [[0.13, 0], [0.13, 0.05], [0.07, 0.12], [0.062, Roof]], 9, SURFACE.plain, STEEL); ball(frame, x, Roof + 0.05, z, 0.1, SUN, SURFACE.plain, 7); };
  const side = (ax: number, az: number, bx: number, bz: number, n: number, open: boolean) => {
    const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, f = new Frame(ax, az, ux, uz), at = (d: number, y: number): V3 => [ax + ux * d, y, az + uz * d], cuts: [number, number][] = []; for (let k = 0; k < n; k++) { cuts.push([l * k / n, l * (k + 1) / n]); post(...([at(l * k / n, 0)[0], at(l * k / n, 0)[2]] as const)); }
    for (const y of [3, Roof]) pipe(frame, [at(0, y), at(l, y)], 0.045, SURFACE.plain, STEEL, 7);
    cuts.forEach(([a, c], k) => {
      const parts: [number, number][] = [[a, c]]; if (open) { const g = Math.abs(gx - ax), l0 = g - 0.85, r0 = g + 0.85; if (a < r0 && c > l0) { parts.length = 0; if (l0 > a) parts.push([a, l0]); if (r0 < c) parts.push([r0, c]); } }
      for (const [p, q] of parts) { if (q - p < 0.15) continue; const tone = pads[k % 4], lo = p + 0.03, hi = q - 0.03; for (const way of [1, -1]) { const rows = [[0.04, 0.02], [0.08, 0.1], [0.5, 0.12], [0.92, 0.1], [0.98, 0.03]].map(([y, d]) => [f.at(way > 0 ? lo : hi, y, d * way), f.at(way > 0 ? hi : lo, y, d * way)]); b.patch(rows, SURFACE.plain, way > 0 ? mix(tone, COCOA, 0.12) : tone); } pipe(b, [at(lo, 0.98), at(hi, 0.98)], 0.05, SURFACE.plain, mix(tone, CREAM, 0.4), 7); }
    });
    wire.flat(at(0, 0), at(l, 0), open ? 2.5 : 1, Roof); if (open) { const g = Math.abs(gx - ax); wire.flat(at(0, 0), at(g - 0.85, 0), 1, 2.5); wire.flat(at(g + 0.85, 0), at(l, 0), 1, 2.5); }
  };
  frame = rails[0]; side(-FX, FZ, FX, FZ, 15, true); frame = rails[1]; side(FX, -FZ, -FX, -FZ, 15, false); frame = rails[2]; side(FX, FZ, FX, -FZ, 8, false); frame = rails[3]; side(-FX, -FZ, -FX, FZ, 8, false); roof.add([[[-FX, Roof, FZ], [FX, Roof, FZ]], [[-FX, Roof, -FZ], [FX, Roof, -FZ]]], (i, j) => [j * FX * 2, i * FZ * 2]);
  // The way in: a round frame, and a door of wire with a handle.
  for (const x of [gx - 0.88, gx + 0.88]) b.lathe(x, FZ, [[0.15, 0], [0.15, 0.08], [0.11, 0.2], [0.11, 2.36], [0.15, 2.44]], 12, SURFACE.plain, CORAL); pipe(b, Array.from({ length: 11 }, (_, k): V3 => { const q = k / 10 * Math.PI; return [gx - Math.cos(q) * 0.88, 2.36 + Math.sin(q) * 0.42, FZ]; }), 0.11, SURFACE.plain, CORAL, 9); pipe(b, [[gx - 0.72, 0.12, FZ], [gx - 0.72, 2.3, FZ], [gx + 0.72, 2.3, FZ], [gx + 0.72, 0.12, FZ], [gx - 0.72, 0.12, FZ]], 0.045, SURFACE.plain, SUN, 7); pipe(b, [[gx - 0.72, 1.15, FZ], [gx + 0.72, 1.15, FZ]], 0.035, SURFACE.plain, SUN, 7); pipe(b, [[gx + 0.6, 0.95, FZ + 0.1], [gx + 0.6, 1.35, FZ + 0.1]], 0.03, SURFACE.metal, rgb(0xf4c04e), 7); wire.flat([gx - 0.7, 0, FZ], [gx + 0.7, 0, FZ], 0.14, 2.28);
}

/** One terrace: three steps, a rail at the back and a striped awning. Seats are drawn apart from it. */
export function terrace(b: Builder, r: Rect, high: number, deep: number) {
  for (let k = 0; k < 3; k++) { const z = r.z0 + k * deep, y = (k + 1) * high; b.box(r.x0, r.x1, 0, y - 0.05, z, z + deep, SURFACE.concrete, rgb(0xf2e6d2), 'klr'); b.box(r.x0 - 0.03, r.x1 + 0.03, y - 0.05, y, z - 0.04, r.z1, SURFACE.painted, mix(CREAM, STONE, 0.4), 'ktlr'); pipe(b, [[r.x0, y - 0.03, z - 0.02], [r.x1, y - 0.03, z - 0.02]], 0.045, SURFACE.plain, k === 0 ? CORAL : SUN, 7); }
  b.box(r.x0, r.x1, 0, high * 3 - 0.05, r.z0, r.z1, SURFACE.concrete, rgb(0xf2e6d2), 'f'); const m = (r.x0 + r.x1) / 2;
  // Steps to walk up in the middle.
  for (let k = 0; k < 3; k++) b.box(m - 0.8, m + 0.8, k * high, (k + 0.5) * high, r.z0 + k * deep - 0.42, r.z0 + k * deep, SURFACE.plain, HONEY, 'ktlr');
  const n = 5, back = r.z1 - 0.16, top = 4.35, low = 3.65, front = r.z0 - 0.25; for (let k = 0; k <= n; k++) { const x = r.x0 + 0.3 + (r.x1 - r.x0 - 0.6) * k / n; b.lathe(x, back, [[0.13, high * 3], [0.09, high * 3 + 0.2], [0.075, top + 0.05]], 10, SURFACE.plain, CREAM); pipe(b, [[x, top - 0.9, back], [x, top - 0.28, back - 0.7], [x, top - 0.02 - (top - low) * 0.55, back - 1.9]], 0.05, SURFACE.plain, TEAL, 7); }
  for (const y of [high * 3 + 0.55, high * 3 + 0.95]) pipe(b, [[r.x0 + 0.1, y, back], [r.x1 - 0.1, y, back]], 0.035, SURFACE.plain, TEAL, 7);
  const stripes = Math.round((r.x1 - r.x0) / 0.8), w = (r.x1 - r.x0) / stripes; for (let k = 0; k < stripes; k++) { const x = r.x0 + k * w, tone = k % 2 ? CREAM : CORAL, rows = [0, 1, 2, 3, 4, 5].map(i => [0, 1, 2, 3].map(j => { const u = x + w * j / 3; if (!i) return [u, low - 0.05 - 0.17 * Math.sin(j / 3 * Math.PI), front - 0.03] as V3; const t = (i - 1) / 4; return [u, low + (top - low) * t + Math.sin(t * Math.PI) * 0.16 - Math.sin(j / 3 * Math.PI) * 0.025, front + (back + 0.35 - front) * t] as V3; })); b.patch(rows.map(q => [...q].reverse()), SURFACE.plain, tone); b.patch(rows, SURFACE.plain, mix(tone, COCOA, 0.14)); }
}
/** A seat of moulded plastic that looks towards +z. */
export function seatShape(): Builder {
  const b = new Builder(), line = [[0.445, 0.24], [0.455, 0.2], [0.43, 0.05], [0.43, -0.1], [0.5, -0.2], [0.68, -0.25], [0.84, -0.28], [0.87, -0.3]], white: Rgb = [1, 1, 1], half = [0.17, 0.2, 0.21, 0.21, 0.21, 0.205, 0.17, 0.11], rows = line.map(([y, z], i) => [-1, -0.75, -0.35, 0, 0.35, 0.75, 1].map(u => { const curl = u * u * (i < 4 ? 0.045 : 0.03); return [u * half[i], y + (i < 4 ? curl : 0), z + (i < 4 ? 0 : curl)] as V3; }));
  b.patch(rows, SURFACE.plain, white); b.patch(rows.map(r => r.map(([x, y, z]) => [x, y - 0.03, z - 0.03] as V3).reverse()), SURFACE.plain, rgb(0xd8d2c8)); b.lathe(0, -0.05, [[0.13, 0], [0.12, 0.03], [0.045, 0.06], [0.045, 0.4], [0.1, 0.43]], 8, SURFACE.metal, rgb(0xb9c0c2)); return b;
}
/** A mast without its lamps. (dx, dz): the way it leans its head. */
export function mast(b: Builder, x: number, z: number, dx: number, dz: number) {
  b.lathe(x, z, [[0.26, 0], [0.26, 0.35], [0.15, 0.55], [0.12, 4], [0.09, MAST]], 12, SURFACE.plain, CREAM); for (const y of [1.1, 1.7]) b.lathe(x, z, [[0.143, y], [0.165, y + 0.03], [0.16, y + 0.3], [0.138, y + 0.33]], 12, SURFACE.plain, CORAL);
  const px = dz, pz = -dx; for (const [y, w] of [[MAST - 0.15, 1.05], [MAST - 0.85, 1.05]]) pipe(b, [[x - px * w, y, z - pz * w], [x + px * w, y, z + pz * w]], 0.055, SURFACE.plain, TEAL, 8); ball(b, x, MAST + 0.08, z, 0.15, SUN);
}
export const MAST = 9.2;
/** The six lamps of a mast: housings in the first shape, the lit glass in the second. */
export function mastLamps(body: Builder, glass: Builder, x: number, z: number, dx: number, dz: number) {
  const px = dz, pz = -dx, tilt = 0.75, c = Math.cos(tilt), s = Math.sin(tilt); for (const y of [MAST - 0.15, MAST - 0.85]) for (const u of [-0.8, 0, 0.8]) {
    const at = (a: number, h: number, d: number): V3 => { const out = d * c - h * s, up = h * c - d * s; return [x + px * (u + a) + dx * (0.12 + out), y + up, z + pz * (u + a) + dz * (0.12 + out)]; };
    const ring = (k: number, d: number) => Array.from({ length: 17 }, (_, i) => { const q = -i / 16 * 6.283, r = 1 / Math.pow(Math.pow(Math.abs(Math.cos(q)), 5) + Math.pow(Math.abs(Math.sin(q)), 5), 0.2); return at(Math.cos(q) * r * 0.33 * k, Math.sin(q) * r * 0.24 * k, d); });
    body.patch([ring(0.55, -0.14), ring(0.95, -0.08), ring(1, 0), ring(0.99, 0.04), ring(0.9, 0.04)].map(r => [...r].reverse()), SURFACE.plain, rgb(0x4a5a5e)); glass.face(ring(0.9, 0.035).slice(0, 16).reverse(), SURFACE.plain, rgb(0xffffff));
  }
}

/** The big ball's foot, tables under parasols, and the board with the times. */
export function square(b: Builder, s: Sports) {
  const random = randomFrom(5), [sx, sz] = s.statue; b.lathe(sx, sz, [[1.66, 0], [1.66, 0.22], [1.5, 0.3], [1.5, 0.38]], 32, SURFACE.painted, STONE); b.lathe(sx, sz, [[1.12, 0.36], [1.12, 0.62], [1, 0.7], [0.62, 0.78], [0.5, 0.98], [0.72, 1.12]], 28, SURFACE.plain, TEAL); b.lathe(sx, sz, [[1.14, 0.42], [1.17, 0.45], [1.17, 0.54], [1.13, 0.57]], 28, SURFACE.plain, SUN); for (let k = 0; k < 18; k++) { const q = k / 18 * 6.283, x = sx + Math.sin(q) * 1.32, z = sz + Math.cos(q) * 1.32; bush(b, x, z, 0.36, 0.17, random, 0.8, false); blossoms(b, x, z, 0.36, 0.17, 2, random, 0.05); }
  for (const [k, [x, z]] of s.tables.entries()) {
    b.lathe(x, z, [[0.24, 0], [0.22, 0.05], [0.07, 0.12], [0.07, 0.66], [0.3, 0.7]], 14, SURFACE.plain, HONEY); b.lathe(x, z, [[0.47, 0.7], [0.5, 0.73], [0.48, 0.77], [0.02, 0.775]], 22, SURFACE.plain, CREAM); b.lathe(x, z, [[0.03, 0.77], [0.028, 2.75], [0.07, 2.8], [0.01, 2.88]], 8, SURFACE.plain, CREAM);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; b.lathe(x + Math.sin(a) * 0.95, z + Math.cos(a) * 0.95, [[0.15, 0], [0.13, 0.05], [0.08, 0.2], [0.13, 0.38], [0.2, 0.42], [0.2, 0.46], [0.16, 0.48], [0.01, 0.485]], 14, SURFACE.plain, (i + k) % 2 ? TEAL : CORAL); }
    const n = 8, R = 1.5, tone = [CORAL, TEAL, SUN, LEAF][k % 4], rib = (q: number, t: number): V3 => [x + Math.sin(q) * R * t, 2.72 - 0.42 * Math.pow(t, 1.6), z + Math.cos(q) * R * t]; for (let i = 0; i < n; i++) { const q0 = i / n * 6.283, rows = [1, 0.97, 0.7, 0.35, 0.02].map((t, j) => [0, 1, 2, 3].map(h => { const p = rib(q0 + h / 3 * 6.283 / n, t); return (j ? p : [p[0], p[1] - 0.12 - Math.sin(h / 3 * Math.PI) * 0.06, p[2]]) as V3; })), c = i % 2 ? CREAM : tone; b.patch(rows, SURFACE.plain, c); b.patch(rows.map(r => [...r].reverse()), SURFACE.plain, mix(c, COCOA, 0.16)); }
  }
  for (const x of [49.35, 52.65]) { b.lathe(x, -37.7, [[0.14, 0], [0.09, 0.15], [0.08, 2.75]], 10, SURFACE.plain, HONEY); ball(b, x, 2.82, -37.7, 0.12, CORAL); } b.block(new Frame(0, -37.7, 1, 0), 49.3, 52.7, 0.85, 2.6, -0.07, 0.07, SURFACE.plain, HONEY, 'ftblrk'); pipe(b, [[49.3, 0.85, -37.7], [52.7, 0.85, -37.7]], 0.09, SURFACE.plain, HONEY, 9); pipe(b, [[49.3, 2.6, -37.7], [52.7, 2.6, -37.7]], 0.09, SURFACE.plain, HONEY, 9);
  // Bins by the ways, and stands for bicycles beside the car park.
  for (const [x, z] of [[44.3, 3], [54.9, -9.2], [90.2, -36.6], [29.8, -36.6]]) { b.lathe(x, z, [[0.2, 0], [0.24, 0.05], [0.27, 0.62], [0.29, 0.66], [0.25, 0.7]], 14, SURFACE.plain, LEAF); b.lathe(x, z, [[0.262, 0.3], [0.272, 0.42]], 14, SURFACE.plain, CREAM); b.lathe(x, z, [[0.27, 0.72], [0.22, 0.84], [0.05, 0.9]], 14, SURFACE.plain, CREAM); }
  for (let k = 0; k < 5; k++) { const x = 39.4 + k * 0.85; pipe(b, Array.from({ length: 9 }, (_, i): V3 => { const q = i / 8 * Math.PI; return [x, 0.38 + Math.sin(q) * 0.34, 20.9 - Math.cos(q) * 0.32]; }), 0.035, SURFACE.metal, SLATE, 7); for (const q of [-0.32, 0.32]) pipe(b, [[x, 0, 20.9 + q], [x, 0.38, 20.9 + q]], 0.035, SURFACE.metal, SLATE, 7); }
}
/** A closed box with rounded upright edges; used for machines and lockers. */
export function rounded(b: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r: number, c: Rgb) {
  const at = (y: number, k: number): V3[] => { const out: V3[] = []; for (const [cx, cz, from] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 3], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 1]] as const) for (let i = 0; i <= 3; i++) { const q = (from + 1 - i / 3) * Math.PI / 2; out.push([cx + Math.sin(q) * (r - k), y, cz + Math.cos(q) * (r - k)]); } out.push(out[0]); return out.reverse(); };
  b.patch([at(y0, 0), at(y1 - r * 0.5, 0), at(y1 - r * 0.12, r * 0.3), at(y1, r * 0.7)], SURFACE.plain, c); b.face([[x0 + r * 0.7, y1, z1 - r * 0.7], [x1 - r * 0.7, y1, z1 - r * 0.7], [x1 - r * 0.7, y1, z0 + r * 0.7], [x0 + r * 0.7, y1, z0 + r * 0.7]], SURFACE.plain, c);
}
export { FLAT };
