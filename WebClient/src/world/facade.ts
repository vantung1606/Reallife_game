import { Builder, Frame } from './builder';
import { SURFACE, type Surface } from './material';
import { mix, rgb, type Rgb } from './types';

export type Random = () => number;
export type Point = readonly [number, number];
export const STOREY = 3.4, WHITE = rgb(0xf2f0ea), DARK = rgb(0x2b2f33), FRAME = rgb(0x3b4046), RAIL = rgb(0x4a4f55), STONE = rgb(0xd8d2c6);
export const pick = <T,>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)];
const GLASS = rgb(0x4b626e), CURTAIN = rgb(0xa9a695), WARM = rgb(0x6d5f4a);
export const pane = (random: Random): Rgb => { const r = random(); return r > 0.82 ? mix(GLASS, CURTAIN, 0.35 + random() * 0.4) : r > 0.72 ? mix(GLASS, WARM, 0.6) : mix(GLASS, rgb(0x2a3a45), random() * 0.8); };

export interface WallStyle { surface: Surface; color: Rgb; bay: number; width: number; sill: number; head: number; trim: Rgb; balcony?: number; ac?: number; shutters?: Rgb }

/** Storeys of real windows: openings with depth, frames, sills, and optional balconies and air conditioners. */
export function wall(b: Builder, f: Frame, length: number, y0: number, floors: number, s: WallStyle, random: Random, storey = STOREY) {
  const bays = Math.floor(length / s.bay);
  if (bays < 1) { b.panel(f, 0, length, y0, y0 + floors * storey, 0, s.surface, s.color); return; }
  const bay = length / bays, half = Math.min(s.width, bay - 0.5) / 2, depth = 0.2;
  const columns = Array.from({ length: bays }, () => random());
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * storey;
    b.panel(f, 0, length, y + s.head, y + storey, 0, s.surface, s.color);
    for (let i = 0; i < bays; i++) {
      const c = (i + 0.5) * bay, l = c - half, r = c + half, balcony = columns[i] < (s.balcony ?? 0), sill = balcony ? 0.12 : s.sill, top = y + s.head, low = y + sill;
      b.panel(f, i * bay, l, y, top, 0, s.surface, s.color); b.panel(f, r, (i + 1) * bay, y, top, 0, s.surface, s.color); b.panel(f, l, r, y, low, 0, s.surface, s.color);
      // Reveal around the opening.
      b.face([f.at(l, low, 0), f.at(l, low, -depth), f.at(l, top, -depth), f.at(l, top, 0)], s.surface, s.color); b.face([f.at(r, low, -depth), f.at(r, low, 0), f.at(r, top, 0), f.at(r, top, -depth)], s.surface, s.color);
      b.face([f.at(l, top, -depth), f.at(r, top, -depth), f.at(r, top, 0), f.at(l, top, 0)], s.surface, s.color);
      const glass = pane(random), t = 0.06;
      b.panel(f, l, r, low, top, -depth, SURFACE.glass, glass);
      b.block(f, l, l + t, low, top, -depth, -depth + 0.05, SURFACE.plain, s.trim, 'fr'); b.block(f, r - t, r, low, top, -depth, -depth + 0.05, SURFACE.plain, s.trim, 'fl');
      b.block(f, l + t, r - t, top - t, top, -depth, -depth + 0.05, SURFACE.plain, s.trim, 'fb'); b.block(f, l + t, r - t, low, low + t, -depth, -depth + 0.05, SURFACE.plain, s.trim, 'ft');
      b.block(f, c - t / 2, c + t / 2, low + t, top - t, -depth, -depth + 0.045, SURFACE.plain, s.trim, 'flr');
      if (s.shutters && !balcony) for (const [a, z] of [[l - half * 0.92, l - 0.03], [r + 0.03, r + half * 0.92]]) if (a > i * bay && z < (i + 1) * bay) { b.block(f, a, z, low, top, 0, 0.05, SURFACE.oak, s.shutters); }
      if (balcony) balconyAt(b, f, c, half + 0.35, y, random);
      else b.block(f, l - 0.08, r + 0.08, low - 0.07, low, 0, 0.1, SURFACE.concrete, STONE);
      if (!balcony && random() < (s.ac ?? 0) && r + 0.95 < (i + 1) * bay + 0.4) airConditioner(b, f, r + 0.12, y + 0.35);
    }
  }
}

export function balconyAt(b: Builder, f: Frame, c: number, half: number, y: number, random: Random) {
  const out = 1.15, l = c - half, r = c + half;
  b.block(f, l, r, y - 0.14, y + 0.06, 0, out, SURFACE.concrete, STONE);
  if (random() < 0.5) { b.block(f, l, r, y + 0.1, y + 1.0, out - 0.04, out - 0.02, SURFACE.glass, rgb(0x6f8a92), 'fk'); }
  else for (let u = l + 0.05; u < r; u += 0.16) b.block(f, u, u + 0.022, y + 0.06, y + 1.02, out - 0.05, out - 0.028, SURFACE.metal, RAIL, 'flr');
  b.block(f, l, r, y + 1.02, y + 1.07, out - 0.07, out, SURFACE.metal, RAIL); b.block(f, l, l + 0.04, y + 1.02, y + 1.07, 0, out, SURFACE.metal, RAIL); b.block(f, r - 0.04, r, y + 1.02, y + 1.07, 0, out, SURFACE.metal, RAIL);
  for (const u of [l, r - 0.02]) for (let d = 0.12; d < out; d += 0.2) b.block(f, u, u + 0.02, y + 0.06, y + 1.02, d, d + 0.02, SURFACE.metal, RAIL, 'flr');
  if (random() < 0.45) { const x = f.at(l + 0.35 + random() * (half - 0.4), y, out - 0.32); planter(b, x[0], x[2], y + 0.06, 0.17, random); }
}

export function planter(b: Builder, x: number, z: number, y: number, r: number, random: Random) {
  b.lathe(x, z, [[r * 0.7, y], [r, y + r * 1.6], [r * 1.08, y + r * 1.7], [r * 0.9, y + r * 1.72]], 10, SURFACE.plaster, pick([rgb(0xa8593a), rgb(0xd9d3c7), rgb(0x59636a)], random));
  shrub(b, x, z, y + r * 1.6, r * 1.8, random);
}
/** Leafy ball: many small tilted leaves rather than a smooth sphere. */
export function shrub(b: Builder, x: number, z: number, y: number, r: number, random: Random, leaves = 46) {
  const green = mix(rgb(0x3f6b2c), rgb(0x6f8f3a), random());
  for (let k = 0; k < leaves; k++) {
    const q = random() * 6.283, h = random(), e = Math.sqrt(1 - h * h * 0.8), px = x + Math.cos(q) * r * e * 0.8, pz = z + Math.sin(q) * r * e * 0.8, py = y + h * r * 1.2, s = r * (0.28 + random() * 0.2), a = q + (random() - 0.5);
    const ox = Math.cos(a), oz = Math.sin(a), up = 0.5 + random() * 0.6, tip: [number, number, number] = [px + ox * s, py + s * up, pz + oz * s], n: [number, number, number] = [ox * 0.6, 0.7, oz * 0.6];
    b.face([[px, py, pz], [px + ox * s * 0.5 - oz * s * 0.3, py + s * up * 0.6, pz + oz * s * 0.5 + ox * s * 0.3], tip, [px + ox * s * 0.5 + oz * s * 0.3, py + s * up * 0.6, pz + oz * s * 0.5 - ox * s * 0.3]].reverse() as never, SURFACE.plain, mix(green, rgb(0x223d17), random() * 0.6), [n, n, n, n]);
  }
}
export function airConditioner(b: Builder, f: Frame, u: number, y: number) {
  const c = rgb(0xdcdcd6);
  b.block(f, u, u + 0.78, y, y + 0.55, 0.12, 0.42, SURFACE.plain, c);
  const m = f.at(u + 0.3, y + 0.275, 0.425), ring = Array.from({ length: 14 }, (_, k) => { const q = k / 14 * 6.283; return [m[0] + f.ux * Math.cos(q) * 0.2, m[1] + Math.sin(q) * 0.2, m[2] + f.uz * Math.cos(q) * 0.2] as const; });
  b.face(ring, SURFACE.plain, rgb(0x44494c));
  for (const k of [0.1, 0.62]) b.block(f, u + k, u + k + 0.04, y - 0.05, y, 0, 0.42, SURFACE.metal, RAIL);
}

/** Glass storeys with spandrels, floor lines and vertical fins. */
export function curtain(b: Builder, f: Frame, length: number, y0: number, floors: number, spandrel: Rgb, fin: Rgb, finDepth: number, random: Random, tint: Rgb) {
  const bays = Math.max(1, Math.round(length / 1.6)), bay = length / bays;
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * STOREY;
    b.panel(f, 0, length, y, y + 0.8, 0, SURFACE.metal, spandrel); b.block(f, 0, length, y + 0.76, y + 0.84, 0, 0.07, SURFACE.metal, fin, 'ftb');
    for (let i = 0; i < bays; i++) b.panel(f, i * bay, (i + 1) * bay, y + 0.84, y + STOREY, 0, SURFACE.glass, mix(tint, pane(random), 0.55));
  }
  if (length > 1.5) for (let i = 0; i <= bays; i++) b.block(f, i * bay - 0.035, i * bay + 0.035, y0, y0 + floors * STOREY, 0, i % 3 ? finDepth * 0.4 : finDepth, SURFACE.metal, fin, 'flr');
}

/** Ground floor of a shop: display glass, a glazed door, a sign band and an awning. */
export function shopfront(b: Builder, f: Frame, u0: number, u1: number, height: number, color: Rgb, random: Random, awning = true) {
  const w = u1 - u0, door = u0 + w * (0.25 + random() * 0.5), sign = height - 0.85;
  b.panel(f, u0, u0 + 0.18, 0, height, 0, SURFACE.painted, WHITE); b.panel(f, u1 - 0.18, u1, 0, height, 0, SURFACE.painted, WHITE);
  b.block(f, u0 + 0.05, u1 - 0.05, sign, height - 0.1, 0, 0.16, SURFACE.plain, color); b.boards.push({ at: f.at((u0 + u1) / 2, (sign + height - 0.1) / 2, 0.168), ux: f.ux, uz: f.uz, width: w - 0.5, height: height - 0.1 - sign, name: Math.floor(random() * 9973) }); b.panel(f, u0, u1, height - 0.1, height, 0, SURFACE.painted, WHITE);
  b.panel(f, u0 + 0.18, u1 - 0.18, 0, 0.35, -0.12, SURFACE.tile, DARK); b.panel(f, u0 + 0.18, u1 - 0.18, 0.35, sign, -0.12, SURFACE.display, pane(random));
  b.block(f, door - 0.55, door + 0.55, 0.02, 2.35, -0.12, -0.05, SURFACE.metal, FRAME); b.panel(f, door - 0.46, door + 0.46, 0.12, 2.26, -0.045, SURFACE.display, rgb(0x26333b)); b.block(f, door + 0.3, door + 0.34, 0.9, 1.5, -0.045, 0.02, SURFACE.metal, rgb(0xc8ccd0));
  for (let u = u0 + 0.18; u < u1 - 0.2; u += Math.max(1.1, (w - 0.4) / 4)) b.block(f, u, u + 0.06, 0.35, sign, -0.12, -0.05, SURFACE.metal, FRAME, 'flr');
  if (!awning) return;
  const stripes = Math.max(4, Math.round(w / 0.45)), step = (w - 0.2) / stripes, y = sign - 0.02, out = 1.25;
  for (let k = 0; k < stripes; k++) { const a = u0 + 0.1 + k * step, c = k % 2 ? WHITE : color; b.face([f.at(a, y - 0.5, out), f.at(a + step, y - 0.5, out), f.at(a + step, y, 0.05), f.at(a, y, 0.05)], SURFACE.plain, c); b.face([f.at(a, y, 0.05), f.at(a + step, y, 0.05), f.at(a + step, y - 0.5, out), f.at(a, y - 0.5, out)], SURFACE.plain, mix(c, DARK, 0.4)); b.panel(f, a, a + step, y - 0.7, y - 0.5, out, SURFACE.plain, c); }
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

/** Roof edge: a parapet with a coping, a gravel roof, and plant equipment. */
export function flatRoof(b: Builder, plan: readonly Point[], y: number, surface: Surface, color: Rgb, height = 0.9) {
  slab(b, plan, y + 0.05, SURFACE.concrete, rgb(0x9a9a94));
  for (const { frame, length } of edges(plan)) { b.block(frame, -0.02, length + 0.02, y, y + height, -0.22, 0.04, surface, color, 'fk'); b.block(frame, -0.08, length + 0.08, y + height, y + height + 0.1, -0.3, 0.12, SURFACE.concrete, STONE, 'ftbk'); }
}
export function roofPlant(b: Builder, x0: number, z0: number, x1: number, z1: number, y: number, random: Random) {
  const w = x1 - x0, d = z1 - z0; if (w < 4 || d < 4) return;
  const cx = x0 + w * (0.35 + random() * 0.3), cz = z0 + d * (0.35 + random() * 0.3), hw = Math.min(3, w * 0.2), hd = Math.min(2.4, d * 0.2);
  b.box(cx - hw, cx + hw, y, y + 2.7, cz - hd, cz + hd, SURFACE.painted, WHITE); b.box(cx - hw - 0.15, cx + hw + 0.15, y + 2.7, y + 2.85, cz - hd - 0.15, cz + hd + 0.15, SURFACE.concrete, STONE);
  // Stainless water tank, as on most roofs in Vietnamese cities.
  const tx = x0 + w * 0.2, tz = z0 + d * 0.25; b.tube([[tx - 0.9, y + 1.5, tz], [tx - 0.78, y + 1.5, tz], [tx + 0.78, y + 1.5, tz], [tx + 0.9, y + 1.5, tz]], [0.35, 0.62, 0.62, 0.35], 14, SURFACE.metal, rgb(0xd5dadd), true);
  for (const s of [-0.55, 0.55]) b.box(tx + s - 0.04, tx + s + 0.04, y, y + 1.1, tz - 0.5, tz + 0.5, SURFACE.metal, RAIL);
  for (let k = 0; k < Math.min(5, Math.floor(w / 6)); k++) { const ax = x0 + w * 0.55 + k * 1.5; if (ax + 1 < x1 - 0.5) { b.box(ax, ax + 1, y + 0.15, y + 1.2, z0 + d * 0.72, z0 + d * 0.72 + 0.9, SURFACE.plain, rgb(0xc9ccca)); b.lathe(ax + 0.5, z0 + d * 0.72 + 0.45, [[0.38, y + 1.2], [0.38, y + 1.28], [0.3, y + 1.28]], 12, SURFACE.metal, DARK); } }
}
export function hipRoof(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, color: Rgb) {
  const wide = x1 - x0 > z1 - z0, inset = Math.min(x1 - x0, z1 - z0) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r0 = wide ? [x0 + inset, cz] : [cx, z0 + inset], r1 = wide ? [x1 - inset, cz] : [cx, z1 - inset], top = y + rise;
  const a = [x0, y, z1] as const, c = [x1, y, z1] as const, e = [x1, y, z0] as const, g = [x0, y, z0] as const, p = [r0[0], top, r0[1]] as const, q = [r1[0], top, r1[1]] as const, S = SURFACE.roofTile;
  if (wide) { b.face([a, c, q, p], S, color); b.face([c, e, q], S, color); b.face([e, g, p, q], S, color); b.face([g, a, p], S, color); }
  else { b.face([a, c, q], S, color); b.face([c, e, p, q], S, color); b.face([e, g, p], S, color); b.face([g, a, q, p], S, color); }
  b.face([g, e, c, a], SURFACE.wood, WHITE);   // underside of the eaves
  for (const { frame, length } of edges(rectangle(x0, z0, x1, z1))) b.block(frame, 0, length, y - 0.14, y + 0.03, -0.02, 0.1, SURFACE.plain, WHITE);
  b.tube([p, q], [0.12, 0.12], 6, SURFACE.plain, mix(color, DARK, 0.2)); for (const [m, n] of (wide ? [[a, p], [g, p], [c, q], [e, q]] : [[g, p], [e, p], [a, q], [c, q]])) b.tube([m, n], [0.09, 0.09], 6, SURFACE.plain, mix(color, DARK, 0.2));
}
