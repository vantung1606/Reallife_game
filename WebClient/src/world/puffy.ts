import { Builder, Frame, type V3 } from './builder';
import { edges, pane, pick, rounded, STOREY, type Point, type Random } from './facade';
import { SURFACE, type Surface } from './material';
import { arch, archFrame, ball, bush, COCOA, flower, PETALS } from './story';
import { mix, rgb, type Rgb } from './types';

/** Houses like sweets: every storey a pillow, no hard edge anywhere. A block of flats is a pile of marshmallows under a sleeping cloud, a hotel an iced cake with a star on top.
 *  Everything stays inside the footprint the server knows, apart from balconies and the awning over the door. */
export interface Site { b: Builder; w: number; d: number; floors: number; random: Random; near: boolean; /** Whether a name hangs over the door. */ named: boolean }
export const GROUND = 4.2, MILK = rgb(0xfffaf3), BLUSH = rgb(0xffb0b8), LEAVES = [0x9ad48b, 0x86c87f, 0xb2df97].map(rgb), CURTAINS = [0xffc1c8, 0xffdca6, 0xc9ead0, 0xdccbf5, 0xbfe0f7].map(rgb);
/** Storeys of the flats from below, and the colour of door and awning that goes with them. */
export const MARSHMALLOW = [
  { floors: [0xffccc6, 0xffdfc4, 0xffd3da, 0xfff0cb], accent: 0xf58f86 },
  { floors: [0xcdeedd, 0xfff2cf, 0xd8f0f5, 0xffe2cf], accent: 0x5bbd9f },
  { floors: [0xe2d6f8, 0xffdbe6, 0xd3e9fb, 0xfff0d2], accent: 0xa68be0 },
  { floors: [0xcfe8fb, 0xffe0d2, 0xdff3d8, 0xffd9e3], accent: 0x6fb1e8 }
].map(p => ({ floors: p.floors.map(rgb), accent: rgb(p.accent) }));
/** Tiers of the cake from below, its icing-covered hats, and door and awning. */
export const CAKE = [
  { tiers: [0xcdf3e6, 0xe5dcff, 0xd2ebff], hat: 0xff9fb8, second: 0xffcb74, accent: 0x57b89c },
  { tiers: [0xffd9e2, 0xfff0cd, 0xdcf3e4], hat: 0x9d8be6, second: 0xff9fb8, accent: 0xef7f9d },
  { tiers: [0xd6ebff, 0xffe0ea, 0xfff1d0], hat: 0x74c5b2, second: 0xffc071, accent: 0x5f9fe0 }
].map(p => ({ tiers: p.tiers.map(rgb), hat: rgb(p.hat), second: rgb(p.second), accent: rgb(p.accent) }));

const around = (plan: readonly Point[]) => { let at = 0; return [...plan, plan[0]].map((p, k, all) => { if (k) at += Math.hypot(p[0] - all[k - 1][0], p[1] - all[k - 1][1]); return at; }); };
/** The outline drawn in by so much, along the direction each point looks. */
export function drawn(plan: readonly Point[], by: number): Point[] { const n = plan.length; return plan.map((p, k) => { const a = plan[(k + n - 1) % n], c = plan[(k + 1) % n], x = c[1] - a[1], z = a[0] - c[0], l = Math.hypot(x, z) || 1; return [p[0] + x / l * by, p[1] + z / l * by] as const; }); }
/** One storey blown up like a pillow: full in the middle, drawn in above and below. */
export function pillow(b: Builder, plan: readonly Point[], y0: number, y1: number, puff: number, color: Rgb, surface: Surface, rows: number) {
  const run = around(plan), list = Array.from({ length: rows + 1 }, (_, i) => { const t = i / rows, k = Math.abs(t * 2 - 1); return [t, puff * (1 - Math.sqrt(Math.max(0, 1 - k ** 3.4)))] as const; });
  b.patch(list.map(([t, by]) => { const p = drawn(plan, by); return [...p, p[0]].map(q => [q[0], y0 + (y1 - y0) * t, q[1]] as V3); }), surface, color, (i, j) => [run[j], surface === SURFACE.farPunched ? y0 + (y1 - y0) * list[i][0] : (y1 - y0) * list[i][0]]);
}
/** A soft cord laid around the house. */
export const cord = (b: Builder, plan: readonly Point[], y: number, r: number, color: Rgb, sides: number) => { const path = [...plan, plan[0]].map(p => [p[0], y, p[1]] as V3); b.tube(path, path.map(() => r), sides, SURFACE.plain, color); };
/** A lid that is a little round on top. */
export function lid(b: Builder, plan: readonly Point[], y: number, rise: number, color: Rgb) { const c = plan.reduce((s, p) => [s[0] + p[0] / plan.length, s[1] + p[1] / plan.length], [0, 0]); b.patch([[1, 0], [0.9, 0.55], [0.6, 0.9], [0.02, 1]].map(([k, h]) => [...plan, plan[0]].map(p => [c[0] + (p[0] - c[0]) * k, y + h * rise, c[1] + (p[1] - c[1]) * k] as V3)), SURFACE.plain, color); }
/** A smooth dollop, wider than high when flat is below 1. */
export function dollop(b: Builder, x: number, y: number, z: number, r: number, flat: number, color: Rgb, fine: boolean) { const n = fine ? 18 : 8, m = fine ? 9 : 4; b.patch(Array.from({ length: m + 1 }, (_, i) => { const e = -1.25 + i / m * 2.8; return Array.from({ length: n + 1 }, (_, j) => { const q = j / n * 6.2832; return [x + Math.sin(q) * Math.cos(e) * r, y + Math.sin(e) * r * flat, z + Math.cos(q) * Math.cos(e) * r] as V3; }); }), SURFACE.plain, (i) => mix(mix(color, rgb(0xf3c9d6), 0.35), color, Math.min(1, i / m * 1.8))); }

/** A window with a round top in a thick white frame, curtains at both sides. */
export function pane3(b: Builder, f: Frame, c: number, y: number, w: number, h: number, curtain: Rgb, random: Random, fine: boolean, d = 0) {
  const l = c - w / 2, r = c + w / 2, rise = w * 0.46, n = fine ? 8 : 4, top = y + h; b.face([f.at(l, y, d + 0.03), f.at(r, y, d + 0.03), ...arch(l, r, top - rise, rise, n).map(p => f.at(p[0], p[1], d + 0.03))], SURFACE.glass, mix(pane(random), rgb(0xfff0c0), 0.3));
  const g = d ? new Frame(f.x - f.uz * d, f.z + f.ux * d, f.ux, f.uz) : f; archFrame(b, g, l, r, y, top, rise, 0.17, 0.15, -0.1, MILK, n); b.block(g, l - 0.2, r + 0.2, y - 0.17, y, -0.1, 0.2, SURFACE.plain, MILK, 'ftblr');
  for (const s of [-1, 1]) { const edge = s < 0 ? l : r, inner = edge - s * w * 0.2; b.panel(g, Math.min(edge, inner), Math.max(edge, inner), y, top - rise * 0.75, 0.05, SURFACE.plain, curtain); } b.block(g, c - 0.035, c + 0.035, y, top, 0.04, 0.08, SURFACE.plain, MILK, fine ? 'flr' : 'f'); b.panel(g, l, r, top - rise - 0.04, top - rise + 0.04, 0.085, SURFACE.plain, MILK);
}
/** A rounded box of flowers under a window. */
export function box(b: Builder, f: Frame, c: number, y: number, w: number, color: Rgb, tone: Rgb, random: Random, fine: boolean) {
  const n = fine ? 6 : 3, ring = (h: number, k: number) => Array.from({ length: n + 1 }, (_, i) => { const q = Math.PI * i / n; return f.at(c - Math.cos(q) * w / 2 * k, h, 0.04 + Math.sin(q) ** 0.6 * 0.42 * k); }); b.patch([ring(y - 0.34, 0.72), ring(y - 0.24, 0.94), ring(y, 1)], SURFACE.plain, color); b.face(ring(y - 0.02, 0.98), SURFACE.plain, LEAVES[1]);
  const m = fine ? 4 : 3; for (let k = 0; k < m; k++) { const u = c + ((k + 0.5) / m - 0.5) * w * 0.88, p = f.at(u, y, 0.25), r = w / m * 0.62; if (fine) { bush(b, p[0], p[2], y - 0.06, r, random, 0.85, false); for (const [e, h] of [[-0.1, 0.24], [0.13, 0.15]]) { const q = f.at(u + e, y + h, 0.25 + r * 0.8); flower(b, q[0], q[1], q[2], 0.1, k % 2 ? tone : MILK); } } else { ball(b, p[0], y + 0.04, p[2], r, LEAVES[k % 3], SURFACE.plain, 5); const q = f.at(u, y + 0.12, 0.25 + r * 0.95); b.face(Array.from({ length: 5 }, (_, i) => { const a = i / 5 * 6.283; return [q[0] + f.ux * Math.cos(a) * 0.1, q[1] + Math.sin(a) * 0.1, q[2] + f.uz * Math.cos(a) * 0.1] as V3; }), SURFACE.plain, k % 2 ? tone : MILK); } }
}
/** A half-round balcony with plump white rails and flowers along them. */
export function terrace(b: Builder, f: Frame, c: number, y: number, half: number, color: Rgb, tone: Rgb, fine: boolean) {
  const n = fine ? 10 : 6, deep = 0.95, arc = (h: number, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const q = Math.PI * i / n; return f.at(c - Math.cos(q) * half * k, h, -0.05 + Math.sin(q) ** 0.75 * deep * k); });
  b.patch([arc(y - 0.42, 0.7), arc(y - 0.3, 0.95), arc(y - 0.12, 1.04), arc(y, 1)], SURFACE.plain, color); b.face(arc(y), SURFACE.plain, mix(color, MILK, 0.5)); const rail = arc(y + 0.86, 0.97), foot = arc(y, 0.95); b.tube(rail, rail.map(() => 0.09), fine ? 7 : 4, SURFACE.plain, MILK);
  for (let i = 0; i <= n; i++) b.tube([foot[i], rail[i]], [0.055, 0.055], fine ? 5 : 3, SURFACE.plain, MILK); for (let i = 1; i < n; i += fine ? 2 : 2) { const p = rail[i]; ball(b, p[0], p[1] + 0.03, p[2], 0.19, LEAVES[i % 3], SURFACE.plain, 6); if (fine) flower(b, p[0] + (p[0] - f.at(c, 0, 0)[0]) * 0.03, p[1] + 0.2, p[2] + (p[2] - f.at(c, 0, 0)[2]) * 0.03, 0.12, i % 4 === 1 ? tone : MILK); }
}
/** Two leaves under a round arch, with steps, a striped awning and round bushes: the way in, always in the middle of the front. */
export function entrance(b: Builder, z: number, accent: Rgb, random: Random, near: boolean) {
  const f = new Frame(0, z, 1, 0), half = 1.45, top = 3.05, rise = 1.25, pale = mix(accent, MILK, 0.35); archFrame(b, f, -half, half, 0, top, rise, 0.36, 0.3, -0.15, MILK, near ? 12 : 6); b.face([f.at(-half, 0, 0.06), f.at(half, 0, 0.06), ...arch(-half, half, top - rise, rise, near ? 12 : 6).map(p => f.at(p[0], p[1], 0.06))], SURFACE.plain, accent);
  if (near) { b.block(f, -0.03, 0.03, 0, top, 0.05, 0.1, SURFACE.plain, mix(accent, COCOA, 0.25), 'flr'); for (const s of [-1, 1]) { b.face(Array.from({ length: 16 }, (_, k) => { const q = k / 16 * 6.283; return f.at(s * 0.74 + Math.cos(q) * 0.38, 1.75 + Math.sin(q) * 0.52, 0.09); }), SURFACE.glass, rgb(0xffe6a4)); b.tube(Array.from({ length: 17 }, (_, k) => { const q = k / 16 * 6.283; return f.at(s * 0.74 + Math.cos(q) * 0.4, 1.75 + Math.sin(q) * 0.54, 0.09); }), Array(17).fill(0.05), 6, SURFACE.plain, pale); const p = f.at(s * 0.2, 1.05, 0.16); ball(b, p[0], p[1], p[2], 0.09, rgb(0xffcf5c), SURFACE.metal, 10); } }
  // The awning: round stripes with a scalloped edge.
  const n = 9, wide = 5.6, step = wide / n, line = near ? [[0, 0.62], [0.55, 0.52], [1.15, 0.24], [1.6, -0.18], [1.72, -0.42]] : [[0, 0.62], [1.15, 0.24], [1.72, -0.42]], y = 3.72;
  for (let k = 0; k < n; k++) { const l = -wide / 2 + k * step, r = l + step, color = k % 2 ? MILK : accent; b.patch(line.map(([d, h]) => [f.at(l, y + h, d), f.at(r, y + h, d)]), SURFACE.plain, color); b.patch([...line].reverse().map(([d, h]) => [f.at(l, y + h - 0.05, d - 0.03), f.at(r, y + h - 0.05, d - 0.03)]), SURFACE.plain, mix(color, COCOA, 0.12)); const tongue = Array.from({ length: near ? 9 : 5 }, (_, i) => { const q = Math.PI * i / (near ? 8 : 4); return f.at((l + r) / 2 - Math.cos(q) * step / 2, y - 0.4 - Math.sin(q) * step * 0.5, 1.72); }); b.face(tongue, SURFACE.plain, color); b.face([...tongue].reverse().map(p => [p[0], p[1], p[2] - 0.05] as V3), SURFACE.plain, color); }
  if (near) { b.tube([f.at(-wide / 2, y + 0.6, 0.04), f.at(wide / 2, y + 0.6, 0.04)], [0.13, 0.13], 8, SURFACE.plain, MILK); for (const s of [-1, 1]) for (const [u, r] of [[2.45, 0.62], [3.3, 0.48]]) { const p = f.at(s * u, 0, 0.75); bush(b, p[0], p[2], 0.05, r, random); for (let k = 0; k < 4; k++) flower(b, p[0] + (k - 1.5) * r * 0.42, 0.05 + r * (1.0 + (k % 2) * 0.24), p[2] + r * 0.62, 0.12, PETALS[k % PETALS.length]); } }
}
export const plate = (b: Builder, z: number, y: number, wide: number, color: Rgb, near: boolean) => { const f = new Frame(0, z, 1, 0), n = near ? 20 : 10, line = (k: number) => Array.from({ length: n }, (_, i) => { const q = i / n * 6.283, c = Math.cos(q), s = Math.sin(q); return [Math.sign(c) * Math.abs(c) ** 0.45 * wide / 2 * k, Math.sign(s) * Math.abs(s) ** 0.6 * 0.82 * k] as const; }); const at = (k: number, d: number) => { const p = line(k).map(q => f.at(q[0], y + q[1], d)); return [...p, p[0]]; }; b.patch([at(1, -0.35), at(1.02, 0.05), at(0.94, 0.2)], SURFACE.plain, color); b.face(line(0.94).map(q => f.at(q[0], y + q[1], 0.2)), SURFACE.plain, color); };
/** Where the name of the house hangs: its height, and how far before the front. */
/** Houses with that board. */ export const PUFFY_STYLES: ReadonlySet<string> = new Set(['hotel', 'apartment', 'tower', 'hospital', 'school', 'mall', 'casino']);
export const PUFFY_SIGN = { y: 5.55, out: 0.62 };

/** A place for a window: the middle of its frame, whether it looks to the street, and whether the way in or the name is there. */
export interface Spot { f: Frame; front: boolean; x: number; z: number }
/** Places along the straight walls of a house. */
export const straight = (plan: readonly Point[], gap: number): { spots: Spot[]; bay: number }[] => edges(plan).filter(e => e.length > 3).map(({ frame, length }) => { const n = Math.max(1, Math.round(length / gap)), bay = length / n; return { bay, spots: Array.from({ length: n }, (_, k) => { const p = frame.at((k + 0.5) * bay, 0, 0); return { f: new Frame(p[0], p[2], frame.ux, frame.uz), front: Math.abs(frame.uz) < 0.01 && frame.ux > 0, x: p[0], z: p[2] }; }) }; });
/** Places all around a round house, from the middle of its front. */
export function circling(plan: readonly Point[], gap: number, free: (x: number, z: number) => boolean): { spots: Spot[]; bay: number }[] {
  const run = around(plan), whole = run[run.length - 1], n = Math.max(4, Math.round(whole / gap / 2) * 2), z = Math.max(...plan.map(p => p[1])), k0 = plan.reduce((best, p, k) => p[1] > z - 0.01 && p[0] < plan[best][0] ? k : best, plan.findIndex(p => p[1] > z - 0.01)), start = run[k0] - plan[k0][0], spots: Spot[] = [];
  for (let k = 0; k < n; k++) { const at = ((start + (k + 0.5) * whole / n) % whole + whole) % whole; let i = 0; while (i < plan.length - 1 && run[i + 1] < at) i++; const a = plan[i], c = plan[(i + 1) % plan.length], l = run[i + 1] - run[i], t = (at - run[i]) / l, x = a[0] + (c[0] - a[0]) * t, zz = a[1] + (c[1] - a[1]) * t; if (free(x, zz)) spots.push({ f: new Frame(x, zz, (c[0] - a[0]) / l, (c[1] - a[1]) / l), front: (c[0] - a[0]) / l > 0.5, x, z: zz }); }
  return [{ spots, bay: whole / n }];
}
/** The windows of a storey. open: half of the stretch over the door that is left to the name. */
function storey(s: Site, walls: { spots: Spot[]; bay: number }[], y: number, floor: number, pots: Rgb, balcony: Rgb, open: number) {
  const { b, random } = s, fine = floor < 5; for (const { spots, bay } of walls) spots.forEach(({ f, front, x }, k) => {
    const tone = PETALS[(floor + k) % PETALS.length], curtain = CURTAINS[(floor * 2 + k) % CURTAINS.length], big = (k + floor) % 2 === 0; if (front && Math.abs(x) < open) return; const w = Math.min(bay - 1, big ? 1.9 : 1.6), h = big ? 2.2 : 1.85, low = y + 0.66;
    pane3(b, f, 0, low, w, h, curtain, random, fine); if (big && front) terrace(b, f, 0, low - 0.12, Math.min(bay / 2 - 0.12, 1.5), balcony, tone, fine); else if (front || floor % 2 === k % 2) box(b, f, 0, low - 0.1, w + 0.45, pots, tone, random, fine);
  });
}
/** Large round windows beside the door. */
export function groundFloor(s: Site, walls: { spots: Spot[]; bay: number }[], accent: Rgb) { for (const { spots, bay } of walls) spots.forEach(({ f, front, x }, i) => { if (front && Math.abs(x) < 4.2) return; const w = Math.min(2.1, bay - 1); pane3(s.b, f, 0, 0.95, w, 2.35, CURTAINS[i % 5], s.random, true); if (front) box(s.b, f, 0, 0.86, w + 0.5, accent, PETALS[i % PETALS.length], s.random, true); }); }
/** Eyes closed, red cheeks and a small smile. */
export function asleep(b: Builder, y: number, z: number, k: number) { const f = new Frame(0, z, 1, 0), ink = rgb(0x7a5148), bow = (u: number, h: number, r: number, t: number, d: number) => b.tube(Array.from({ length: 9 }, (_, i) => { const q = Math.PI * (1 + i / 8); return f.at(u + Math.cos(q) * r, h + Math.sin(q) * r, d); }), Array(9).fill(t), 6, SURFACE.plain, ink); for (const s of [-1, 1]) { bow(s * 0.72 * k, y, 0.27 * k, 0.06 * k, 0); b.face(Array.from({ length: 14 }, (_, i) => { const q = i / 14 * 6.283; return f.at(s * 1.3 * k + Math.cos(q) * 0.27 * k, y - 0.36 * k + Math.sin(q) * 0.15 * k, -0.02 * k); }), SURFACE.plain, BLUSH); } bow(0, y - 0.3 * k, 0.16 * k, 0.05 * k, 0.05); }
/** A heart that floats over a chimney. */
export function heart(b: Builder, x: number, y: number, z: number, r: number, color: Rgb) { const line = Array.from({ length: 18 }, (_, k) => { const t = k / 18 * 6.283; return [Math.sin(t) ** 3 * r, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 * r] as const; }), ring = (k: number, d: number) => { const p = line.map(q => [x + q[0] * k, y + q[1] * k, z + d] as V3); return [...p, p[0]].reverse(); }; b.patch([ring(0.05, -r * 0.32), ring(0.75, -r * 0.26), ring(1, 0), ring(0.75, r * 0.26), ring(0.05, r * 0.32)], SURFACE.plain, color); }
/** A plump star that can be seen from all sides. */
export function star(b: Builder, x: number, y: number, z: number, r: number) { const line = Array.from({ length: 10 }, (_, k) => { const q = Math.PI / 2 - k * Math.PI / 5, e = k % 2 ? r * 0.58 : r; return [Math.cos(q) * e, Math.sin(q) * e] as const; }), gold = rgb(0xffd35c), light = rgb(0xffe48f); for (let k = 0; k < 10; k++) { const p = line[k], q = line[(k + 1) % 10]; for (const s of [1, -1]) { const t = [[x, y, z + s * r * 0.36], [x + q[0], y + q[1], z], [x + p[0], y + p[1], z]] as V3[]; b.face(s > 0 ? t : [t[0], t[2], t[1]], SURFACE.lamp, k % 2 ? gold : light); } } }

/** A pile of marshmallows, each storey in another colour, with a cloud asleep on the roof. */
export function cottonHouse(s: Site) {
  const { b, w, d, floors, random, near, named } = s, look = pick(MARSHMALLOW, random), first = Math.floor(random() * 4), x = w / 2, z = d / 2, plan = rounded(-x, -z, x, z, Math.min(3.2, x * 0.4, z * 0.4), near ? 6 : 2), top = GROUND + (floors - 1) * STOREY;
  // Tall houses are piled up from pillows of two storeys, so that they stay plump.
  const walls = near ? straight(plan, 3.9) : [], thick = floors > 7 ? 2 : 1, level = (k: number) => k ? GROUND + (k - 1) * STOREY : 0; let n0 = 0;
  for (let k = 0; k < floors; n0++) { const m = !k || k + thick >= floors + thick - 1 ? 1 : thick, to = Math.min(floors, k + m), y0 = level(k), y1 = level(to), color = look.floors[(first + n0) % 4], fat = m > 1 ? 1.15 : 0.85; pillow(b, plan, y0, y1, near ? fat : fat * 0.8, color, near ? SURFACE.plain : k ? SURFACE.farPunched : SURFACE.farStrip, near ? (k < 6 ? 12 : 8) : m > 1 ? 5 : 3); if (near) { cord(b, drawn(plan, fat * 0.62), y1, 0.36, MILK, k < 6 ? 8 : 5); for (let q = k; q < to; q++) if (q) storey(s, walls, level(q), q, mix(look.accent, MILK, 0.25), mix(look.floors[(first + n0 + 1) % 4], MILK, 0.2), named && q === 1 ? 4.7 : 0); else groundFloor(s, walls, look.accent); } k = to; }
  entrance(b, z, look.accent, random, near); if (named) plate(b, z + 0.3, PUFFY_SIGN.y, 8.4, look.accent, near); lid(b, drawn(plan, 0.55), top - 0.05, 0.7, MILK);
  // The cloud: as wide as the house, in heaps that differ, the largest in the middle.
  const r = Math.min(4.6 + floors * 0.13, z * 0.66, x * 0.46), n = Math.max(1, Math.round((x - r * 0.9) / (r * 1.05))); for (let k = -n; k <= n; k++) { const e = Math.abs(k) / (n + 0.35), q = r * (1 - 0.42 * e ** 1.6) * (k ? 0.9 + random() * 0.16 : 1.04); dollop(b, k * (x - r * 0.75) / n, top + q * 0.62, (random() - 0.5) * z * 0.2, q, 0.92, MILK, near); if (k) dollop(b, (k - Math.sign(k) * 0.5) * (x - r * 0.75) / n, top + q * 0.4, (k % 2 ? 1 : -1) * z * 0.36, q * 0.72, 0.9, MILK, near); }
  if (near) asleep(b, top + r * 0.78, r * 1.02 + Math.max(0, z * 0.1), Math.min(1.7, r * 0.42)); const cx = x * 0.62, cz = -z * 0.25, cy = top + r * 1.05; b.lathe(cx, cz, [[0.72, top], [0.72, cy + 0.9], [0.98, cy + 1], [0.98, cy + 1.35], [0.62, cy + 1.45]], near ? 16 : 7, SURFACE.plain, mix(look.accent, MILK, 0.35)); heart(b, cx + 0.2, cy + 2.9, cz, 0.85, rgb(0xff93a6)); if (near) heart(b, cx + 1.1, cy + 4.4, cz, 0.55, rgb(0xffbdc8));
}

/** Icing over the edge of a tier: a thick white cord with drops running down. */
export function icing(b: Builder, plan: readonly Point[], y: number, near: boolean) { cord(b, drawn(plan, 0.12), y, 0.36, MILK, near ? 9 : 4); if (!near) return; let k = 0; for (const { frame, length } of edges(plan)) { const n = Math.max(1, Math.round(length / 0.95)); for (let i = 0; i < n; i++, k++) { const long = [0.55, 1.05, 0.4, 0.8][k % 4], p = frame.at((i + 0.5) / n * length, 0, 0); b.tube([[p[0], y, p[2]], [p[0], y - long, p[2]], [p[0], y - long - 0.18, p[2]], [p[0], y - long - 0.27, p[2]]], [0.26, 0.25, 0.18, 0.03], 7, SURFACE.plain, MILK); } } }
/** A hat like whipped cream, with sprinkles. */
export function hat(b: Builder, x: number, z: number, y: number, r: number, tall: number, color: Rgb, near: boolean, sprinkles: number) { const n = near ? 24 : 9, m = near ? 9 : 4, at = (e: number, q: number, k = 1) => [x + Math.sin(q) * Math.cos(e) ** 0.62 * r * k, y + Math.sin(e) ** 0.9 * tall * k, z + Math.cos(q) * Math.cos(e) ** 0.62 * r * k] as V3; b.patch(Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => at(Math.min(1.5706, i / m * 1.5708), j / n * 6.2832))), SURFACE.plain, color); if (near) for (let k = 0; k < sprinkles; k++) { const p = at(0.3 + (k * 0.37) % 1.05, k * 2.4, 1.01); ball(b, p[0], p[1], p[2], 0.17, [MILK, rgb(0xffe08a), rgb(0xbfe3ff), rgb(0xffc3d2)][k % 4], SURFACE.plain, 6); } }
/** An iced cake of up to three tiers between two round towers. */
export function cakeHotel(s: Site) {
  const { b, w, d, floors, random, near, named } = s, look = pick(CAKE, random), x = w / 2, z = d / 2, r = Math.min(3, x * 0.2, z * 0.34), steps = near ? 9 : 3, tiers = Math.min(3, floors), low = floors - (tiers > 1 ? Math.max(1, Math.round(floors * 0.33)) : 0) - (tiers > 2 ? Math.max(1, Math.round(floors * 0.24)) : 0), counts = tiers > 2 ? [low, Math.max(1, Math.round(floors * 0.33)), Math.max(1, Math.round(floors * 0.24))] : tiers > 1 ? [low, floors - low] : [floors];
  let y = 0, floor = 0, plan: Point[] = []; counts.forEach((count, t) => {
    const by = t * Math.min(2.6, z * 0.2), wide = x - (t ? r * 0.9 : r * 0.35) - by; plan = rounded(-wide, -z + by, wide, z - by, (z - by) * 0.72, steps); const color = look.tiers[t], walls = near ? circling(plan, 3.7, (px, pz) => t > 1 || Math.hypot(Math.abs(px) - (x - r - 0.1), pz - (z - r - 0.35)) > r + 0.9) : [];
    for (let k = 0; k < count; k++, floor++) { const h = floor ? STOREY : GROUND; pillow(b, plan, y, y + h, near ? 0.32 : 0.3, color, near ? SURFACE.plain : floor ? SURFACE.farPunched : SURFACE.farStrip, near ? 6 : 2); if (near) { if (floor) storey(s, walls, y, floor, mix(look.accent, MILK, 0.2), mix(color, MILK, 0.45), floor === 1 && !t && named ? 4.7 : 0); else groundFloor(s, walls, look.accent); if (k < count - 1) cord(b, drawn(plan, 0.2), y + h, 0.2, mix(color, MILK, 0.65), 6); } y += h; }
    lid(b, drawn(plan, 0.2), y, 0.35, MILK); icing(b, plan, y, near);
  });
  // Two round towers at the corners of the front, as high as the first tier and a half.
  const high = GROUND + Math.max(1, Math.min(floors - 1, counts[0] + (tiers > 2 ? 1 : 0)) - 0) * STOREY - (floors > 1 ? 0 : 1), ring = Array.from({ length: near ? 24 : 9 }, (_, k, all = near ? 24 : 9) => { const q = k / all * 6.2832; return [Math.sin(q) * r, Math.cos(q) * r] as const; });
  for (const side of [-1, 1]) { const cx = side * (x - r - 0.1), cz = z - r - 0.35, tower = ring.map(p => [p[0] + cx, p[1] + cz] as const), color = mix(side < 0 ? look.hat : look.second, MILK, 0.62), roof = side < 0 ? look.hat : look.second; for (let k = 0; k * STOREY < high - 1; k++) pillow(b, tower, k * STOREY, Math.min(high, (k + 1) * STOREY), 0.14, color, SURFACE.plain, near ? 4 : 1); icing(b, tower, high, near); hat(b, cx, cz, high, r * 1.02, r * 1.55, roof, near, 0); ball(b, cx, high + r * 1.55 + 0.24, cz, 0.34, MILK, SURFACE.plain, near ? 12 : 5); if (near) for (let k = 0; k * STOREY < high - 2.4; k++) for (const a of [-0.15, side * 1.15]) { const nx = Math.sin(a), nz = Math.cos(a), f = new Frame(cx + nx * r * 0.985, cz + nz * r * 0.985, nz, -nx); pane3(b, f, 0, k * STOREY + 1.1, Math.min(1.1, r * 0.5), 1.6, CURTAINS[(k + (side > 0 ? 1 : 3)) % 5], random, k < 4, 0.02); } }
  entrance(b, z, look.accent, random, near); if (named) plate(b, z + 0.3, PUFFY_SIGN.y, 8.4, look.accent, near); const by = (tiers - 1) * Math.min(2.6, z * 0.2), R = Math.min(z - by, x - r - by) * 0.78, tall = Math.min(5, R * 0.95); hat(b, 0, 0, y + 0.2, R, tall, look.hat, near, 34); b.lathe(0, 0, [[0.16, y + tall], [0.13, y + tall + 1.5]], 8, SURFACE.plain, MILK); star(b, 0, y + tall + 2.55, 0, 1.35);
}
