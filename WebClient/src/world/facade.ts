import { Builder, Frame } from './builder';
import { SURFACE, type Surface } from './material';
import { archCorners, archFrame, blossoms, bush, COCOA, CREAM, flowerBox, hatRoof, HONEY } from './story';
import { mix, rgb, type Rgb } from './types';

export type Random = () => number;
export type Point = readonly [number, number];
export const STOREY = 3.4, WHITE = CREAM, DARK = COCOA, FRAME = rgb(0x7a5a43), RAIL = rgb(0xfff1d8), STONE = rgb(0xeadcc2);
export const pick = <T,>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)];
const GLASS = rgb(0x9fd3e2);
export const pane = (random: Random): Rgb => { const r = random(); return r > 0.82 ? mix(GLASS, rgb(0xffe2a8), 0.35 + random() * 0.4) : r > 0.72 ? mix(GLASS, rgb(0xf6c6b8), 0.5) : mix(GLASS, rgb(0x7fb7d6), random() * 0.8); };

export interface WallStyle { surface: Surface; color: Rgb; bay: number; width: number; sill: number; head: number; trim: Rgb; balcony?: number; ac?: number; shutters?: Rgb; /** Share of windows with a box of flowers. */ flowers?: number }

/** Storeys of arched windows: openings with depth, plump frames, flower boxes or sills, and optional shutters, balconies and air conditioners. */
export function wall(b: Builder, f: Frame, length: number, y0: number, floors: number, s: WallStyle, random: Random, storey = STOREY) {
  const bays = Math.floor(length / s.bay);
  if (bays < 1) { b.panel(f, 0, length, y0, y0 + floors * storey, 0, s.surface, s.color); return; }
  const bay = length / bays, half = Math.min(s.width, bay - 0.7) / 2, depth = 0.16, rise = Math.min(half, 0.5), frame = 0.13, box = mix(s.shutters ?? HONEY, WHITE, 0.1), columns = Array.from({ length: bays }, () => random());
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * storey, top = y + s.head; b.panel(f, 0, length, top, y + storey, 0, s.surface, s.color);
    for (let i = 0; i < bays; i++) {
      const c = (i + 0.5) * bay, l = c - half, r = c + half, balcony = columns[i] < (s.balcony ?? 0), low = y + (balcony ? 0.12 : s.sill);
      b.panel(f, i * bay, l, y, top, 0, s.surface, s.color); b.panel(f, r, (i + 1) * bay, y, top, 0, s.surface, s.color); b.panel(f, l, r, y, low, 0, s.surface, s.color);
      archCorners(b, f, l, r, top, rise, 0, s.surface, s.color, k < 4 ? 6 : 4); b.panel(f, l, r, low, top, -depth, SURFACE.glass, pane(random)); archFrame(b, f, l, r, low, top, rise, frame, 0.09, -depth, s.trim, k < 4 ? 6 : 4);
      b.block(f, c - 0.03, c + 0.03, low, top, -depth, -0.09, SURFACE.plain, s.trim, 'flr'); const bar = low + (top - low) * 0.56; b.block(f, l, r, bar - 0.03, bar + 0.03, -depth, -0.09, SURFACE.plain, s.trim, 'ftb');
      if (s.shutters && !balcony) for (const [a, z] of [[l - frame - half * 0.72, l - frame - 0.02], [r + frame + 0.02, r + frame + half * 0.72]]) if (a > i * bay - 0.05 && z < (i + 1) * bay + 0.05) shutter(b, f, a, z, low, top - rise * 0.35, s.shutters);
      if (balcony) balconyAt(b, f, c, half + 0.4, y, random, s.shutters ?? s.trim);
      else if (random() < (s.flowers ?? 0.3)) flowerBox(b, f, l - 0.1, r + 0.1, low, box, random, k < 4); else b.block(f, l - 0.2, r + 0.2, low - 0.13, low, 0, 0.17, SURFACE.plain, s.trim); b.block(f, l, r, low - 0.01, low, -depth, 0, SURFACE.plain, s.trim, 't');
      if (!balcony && random() < (s.ac ?? 0) * 0.5 && r + 1.1 < (i + 1) * bay + 0.4) airConditioner(b, f, r + 0.22, y + 0.35);
    }
  }
}
/** A shutter of two boards with a crosspiece above and below. */
function shutter(b: Builder, f: Frame, a: number, z: number, low: number, top: number, color: Rgb) { b.block(f, a, z, low, top, 0, 0.06, SURFACE.plain, color, 'ftlr'); const dark = mix(color, DARK, 0.3); b.panel(f, (a + z) / 2 - 0.012, (a + z) / 2 + 0.012, low, top, 0.064, SURFACE.plain, dark); for (const y of [low + (top - low) * 0.16, low + (top - low) * 0.76]) b.block(f, a, z, y, y + 0.1, 0.06, 0.085, SURFACE.plain, mix(color, WHITE, 0.25), 'ftb'); }

export function balconyAt(b: Builder, f: Frame, c: number, half: number, y: number, random: Random, color: Rgb = WHITE) {
  const out = 1.05, l = c - half, r = c + half, rail = mix(color, WHITE, 0.35); b.block(f, l - 0.05, r + 0.05, y - 0.16, y + 0.06, 0, out + 0.05, SURFACE.plain, WHITE);
  for (const k of [-1, 1]) b.block(f, c + k * half * 0.7 - 0.07, c + k * half * 0.7 + 0.07, y - 0.5, y - 0.16, 0, 0.35, SURFACE.plain, rail, 'fblr');
  for (let u = l + 0.12; u < r - 0.08; u += 0.24) b.block(f, u, u + 0.08, y + 0.06, y + 0.86, out - 0.09, out - 0.03, SURFACE.plain, rail, 'flr');
  b.block(f, l, r, y + 0.86, y + 0.97, out - 0.13, out + 0.02, SURFACE.plain, WHITE); for (const [a, z] of [[l, l + 0.12], [r - 0.12, r]]) { b.block(f, a, z, y + 0.86, y + 0.97, 0, out - 0.13, SURFACE.plain, WHITE); for (let d = 0.16; d < out - 0.1; d += 0.24) b.block(f, a + 0.03, z - 0.03, y + 0.06, y + 0.86, d, d + 0.08, SURFACE.plain, rail, 'flr'); }
  if (random() < 0.45) { const p = f.at(l + 0.4 + random() * (half - 0.4), y, out - 0.36); planter(b, p[0], p[2], y + 0.06, 0.17, random); }
}

/** A round clay pot with a cushion of leaves and a few flowers. */
export function planter(b: Builder, x: number, z: number, y: number, r: number, random: Random) {
  const clay = pick([rgb(0xd97f58), rgb(0xf3e2c6), rgb(0x7fb5bd), rgb(0xe9b25c)], random); b.lathe(x, z, [[r * 0.72, y], [r * 1.02, y + r * 0.9], [r * 1.0, y + r * 1.4], [r * 1.18, y + r * 1.45], [r * 1.18, y + r * 1.75], [r * 0.9, y + r * 1.76]], 10, SURFACE.plain, clay);
  const s = r * 1.55; bush(b, x, z, y + r * 1.5, s, random, 0.95); if (random() < 0.7) blossoms(b, x, z, y + r * 1.5, s, 6, random, 0.05 + r * 0.05);
}
/** A round garden bush; flowers: how many blossoms sit on it. */
export function shrub(b: Builder, x: number, z: number, y: number, r: number, random: Random, flowers = 0) { bush(b, x, z, y, r * 1.12, random, 0.9); if (flowers) blossoms(b, x, z, y, r * 1.12, flowers, random, 0.045 + r * 0.05); }
export function airConditioner(b: Builder, f: Frame, u: number, y: number) {
  const c = rgb(0xf6f1e4); b.block(f, u, u + 0.74, y, y + 0.56, 0.1, 0.42, SURFACE.plain, c); const m = f.at(u + 0.3, y + 0.28, 0.425), ring = (r: number, d: number) => Array.from({ length: 12 }, (_, k) => { const q = k / 12 * 6.283; return [m[0] + f.ux * Math.cos(q) * r - f.uz * d, m[1] + Math.sin(q) * r, m[2] + f.uz * Math.cos(q) * r + f.ux * d] as const; });
  b.face(ring(0.22, 0), SURFACE.plain, rgb(0x9fc3c8)); b.face(ring(0.08, 0.01), SURFACE.plain, c); for (const k of [0.1, 0.58]) b.block(f, u + k, u + k + 0.06, y - 0.07, y, 0, 0.42, SURFACE.plain, HONEY);
}

/** Glass storeys with spandrels, floor lines and vertical fins. */
export function curtain(b: Builder, f: Frame, length: number, y0: number, floors: number, spandrel: Rgb, fin: Rgb, finDepth: number, random: Random, tint: Rgb) {
  const bays = Math.max(1, Math.round(length / 1.6)), bay = length / bays;
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * STOREY;
    b.panel(f, 0, length, y, y + 0.8, 0, SURFACE.painted, spandrel); b.block(f, 0, length, y + 0.74, y + 0.88, 0, 0.1, SURFACE.plain, fin, 'ftb');
    for (let i = 0; i < bays; i++) b.panel(f, i * bay, (i + 1) * bay, y + 0.84, y + STOREY, 0, SURFACE.glass, mix(tint, pane(random), 0.55));
  }
  if (length > 1.5) for (let i = 0; i <= bays; i++) b.block(f, i * bay - 0.06, i * bay + 0.06, y0, y0 + floors * STOREY, 0, i % 3 ? finDepth * 0.5 : finDepth, SURFACE.plain, fin, 'flr');
}

/** Ground floor of a shop: an arched display window, a round-topped door, a sign board and a scalloped awning. */
export function shopfront(b: Builder, f: Frame, u0: number, u1: number, height: number, color: Rgb, random: Random, awning = true) {
  const w = u1 - u0, right = random() < 0.5, dw = 1.15, sign = height - 0.95, top = sign - 0.35, a = u0 + 0.42 + (right ? 0 : dw + 0.5), e = u1 - 0.42 - (right ? dw + 0.5 : 0), d0 = right ? u1 - 0.42 - dw : u0 + 0.42, d1 = d0 + dw, body = mix(color, WHITE, 0.72), rise = 0.3, holes = [[Math.min(a, d0), Math.min(e, d1)], [Math.max(a, d0), Math.max(e, d1)]];
  b.panel(f, u0, u1, top, height, 0, SURFACE.painted, body); let from = u0; for (const [l, r] of holes) { b.panel(f, from, l, 0, top, 0, SURFACE.painted, body); from = r; archCorners(b, f, l, r, top, rise, 0, SURFACE.painted, body); } b.panel(f, from, u1, 0, top, 0, SURFACE.painted, body);
  b.panel(f, a, e, 0, 0.55, 0, SURFACE.painted, body); b.panel(f, a, e, 0.55, top, -0.16, SURFACE.display, pane(random)); archFrame(b, f, a, e, 0.55, top, rise, 0.13, 0.1, -0.16, WHITE); b.block(f, a - 0.2, e + 0.2, 0.42, 0.55, 0, 0.2, SURFACE.plain, WHITE); const parts = Math.max(1, Math.round((e - a) / 1.3)); for (let k = 1; k < parts; k++) { const u = a + (e - a) * k / parts; b.block(f, u - 0.03, u + 0.03, 0.55, top - 0.02, -0.16, -0.08, SURFACE.plain, WHITE, 'flr'); }
  b.panel(f, d0, d1, 0, top, -0.16, SURFACE.oak, color); b.panel(f, d0 + 0.2, d1 - 0.2, 0.95, top - 0.45, -0.15, SURFACE.display, rgb(0xffdf9e)); archFrame(b, f, d0, d1, 0, top, rise, 0.13, 0.1, -0.16, WHITE); const knob = f.at(right ? d0 + 0.12 : d1 - 0.12, 0, -0.08); b.lathe(knob[0], knob[2], [[0.02, 1], [0.05, 1.04], [0.05, 1.09], [0.02, 1.13]], 8, SURFACE.metal, rgb(0xf0bf4c));
  b.block(f, u0 + 0.2, u1 - 0.2, sign, height - 0.12, 0, 0.18, SURFACE.plain, color); b.block(f, u0 + 0.14, u1 - 0.14, height - 0.14, height - 0.04, 0, 0.24, SURFACE.plain, WHITE); b.block(f, u0 + 0.14, u1 - 0.14, sign - 0.08, sign, 0, 0.24, SURFACE.plain, WHITE); b.boards.push({ at: f.at((u0 + u1) / 2, (sign + height - 0.12) / 2, 0.188), ux: f.ux, uz: f.uz, width: w - 0.7, height: height - 0.2 - sign, name: Math.floor(random() * 9973) });
  if (!awning) return;
  // Every second stripe is cream, and every stripe ends in a half circle.
  const stripes = Math.max(5, Math.round(w / 0.5)), step = (w - 0.3) / stripes, y = sign - 0.06, out = 1.2;
  for (let k = 0; k < stripes; k++) {
    const l = u0 + 0.15 + k * step, c = k % 2 ? WHITE : color, line = [[0.05, 0], [0.45, -0.05], [0.85, -0.18], [out, -0.42]] as const; b.patch([...line].reverse().map(([d, h]) => [f.at(l, y + h, d), f.at(l + step, y + h, d)]), SURFACE.plain, c); b.patch([...line].reverse().map(([d, h]) => [f.at(l + step, y + h, d), f.at(l, y + h, d)]), SURFACE.plain, mix(c, DARK, 0.25));
    const drop = Array.from({ length: 7 }, (_, i) => { const q = i / 6 * Math.PI; return [l + step / 2 - Math.cos(q) * step / 2, y - 0.52 - Math.sin(q) * step * 0.42] as const; }), face = [...drop.map(p => f.at(p[0], p[1], out)), f.at(l + step, y - 0.42, out), f.at(l, y - 0.42, out)]; b.face(face, SURFACE.plain, c); b.face([...face].reverse(), SURFACE.plain, mix(c, DARK, 0.25));
  }
}

export const rectangle = (x0: number, z0: number, x1: number, z1: number): Point[] => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
/** Rectangle whose corners are rounded (r) in the given number of steps; 1 step gives a chamfer. */
export function rounded(x0: number, z0: number, x1: number, z1: number, r: number, steps: number): Point[] {
  r = Math.max(0.1, Math.min(r, (x1 - x0) * 0.49, (z1 - z0) * 0.49));
  const out: Point[] = [], corner = (cx: number, cz: number, from: number) => { for (let k = 0; k <= steps; k++) { const q = from + k / steps * Math.PI / 2; out.push([cx + Math.sin(q) * r, cz + Math.cos(q) * r]); } };
  corner(x1 - r, z1 - r, 0); corner(x1 - r, z0 + r, Math.PI / 2); corner(x0 + r, z0 + r, Math.PI); corner(x0 + r, z1 - r, Math.PI * 1.5);
  return out;
}
export const edges = (plan: readonly Point[]) => plan.map((p, i) => { const q = plan[(i + 1) % plan.length]; return { frame: Frame.edge(p, q), length: Math.hypot(q[0] - p[0], q[1] - p[1]) }; }).filter(e => e.length > 0.01);
export const slab = (b: Builder, plan: readonly Point[], y: number, surface: Surface, color: Rgb) => b.face(plan.map(p => [p[0], y, p[1]] as const), surface, color);

/** A flat roof: a terrace behind a plump parapet. */
export function flatRoof(b: Builder, plan: readonly Point[], y: number, surface: Surface, color: Rgb, height = 0.9) {
  slab(b, plan, y + 0.05, SURFACE.concrete, rgb(0xe6d3b4)); for (const { frame, length } of edges(plan)) { b.block(frame, -0.02, length + 0.02, y, y + height, -0.22, 0.04, surface, color, 'fbk'); b.block(frame, -0.1, length + 0.1, y + height, y + height + 0.16, -0.34, 0.16, SURFACE.plain, WHITE, 'ftbk'); }
}
/** What people keep on a flat roof: a room for the stairs under its own little roof, a water tank and pots with flowers. */
export function roofPlant(b: Builder, x0: number, z0: number, x1: number, z1: number, y: number, random: Random, tiles = rgb(0xd9694a)) {
  const w = x1 - x0, d = z1 - z0; if (w < 4 || d < 4) return; const cx = x0 + w * (0.35 + random() * 0.3), cz = z0 + d * (0.35 + random() * 0.3), hw = Math.min(2.2, w * 0.2), hd = Math.min(1.9, d * 0.2);
  b.box(cx - hw, cx + hw, y, y + 2.3, cz - hd, cz + hd, SURFACE.painted, WHITE); hatRoof(b, cx - hw - 0.4, cx + hw + 0.4, cz - hd - 0.4, cz + hd + 0.4, y + 2.3, 1.3, tiles, WHITE, false);
  // A round water tank, as on most roofs in Vietnamese cities.
  const tx = x0 + w * 0.2, tz = z0 + d * 0.25; b.lathe(tx, tz, [[0.7, y + 0.5], [0.78, y + 0.7], [0.78, y + 1.6], [0.66, y + 1.85], [0.1, y + 2.0]], 14, SURFACE.plain, rgb(0x8fc6d2)); for (const s of [-0.45, 0.45]) b.box(tx + s - 0.07, tx + s + 0.07, y, y + 0.55, tz - 0.5, tz + 0.5, SURFACE.plain, HONEY);
}
export const hipRoof = (b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, color: Rgb, fine = true) => hatRoof(b, x0, x1, z0, z1, y, rise * 1.25, color, WHITE, fine);
