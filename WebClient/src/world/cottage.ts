import { Builder, FLAT, Frame } from './builder';
import { DARK, edges, FRAME, planter, rectangle, shrub, wall, WHITE, type Random } from './facade';
import { SURFACE } from './material';
import { archDoor, blossoms, chimney, COCOA, gable, HONEY, PETALS, saddleRoof } from './story';
import { mix, rgb, type Lot, type Rect, type Rgb } from './types';

/** The paints a house can have; the server stores the number. */
export const WALL_HEX = [0xfff0cc, 0xffdc94, 0xcfecd6, 0xfffaf0, 0xc3e2f0, 0xffcfb4, 0xe4d5f3, 0xd9e9ab], ROOF_HEX = [0xd9643f, 0xa84f47, 0x5f89a6, 0x4f9a84], DOOR_HEX = [0xa5683f, 0xfff0d6, 0x4a9384, 0x4f7fb8, 0x5f4c48, 0xdc5a48];
export const HOME_WALLS = WALL_HEX.map(rgb), HOME_ROOFS = ROOF_HEX.map(rgb);
export const EAVES = 3.05, PORCH = 1.75;
export const HOME_DOORS = DOOR_HEX.map(rgb);

/** The cross-section of the roof from the front eave over the ridge to the rear one: steep like a hat, running on gently over the veranda. */
const PEAK = 2.75, frontLine = (z: number): [number, number][] => [[z + PORCH + 0.42, EAVES - 0.62], [z + PORCH * 0.55, EAVES - 0.42], [z + 0.15, EAVES - 0.02], [z * 0.62, EAVES + 0.62], [z * 0.3, EAVES + 1.62], [0, EAVES + PEAK]], rearLine = (z: number): [number, number][] => [[-z - 0.62, EAVES - 0.24], [-z * 0.94, EAVES + 0.14], [-z * 0.62, EAVES + 0.62], [-z * 0.3, EAVES + 1.62], [0, EAVES + PEAK]];
/** A round-topped front door with a lamp, a mat, and shoes left outside. */
export function entrance(b: Builder, f: Frame, c: number, random: Random, DOOR: Rgb) {
  const half = 0.68; archDoor(b, f, c, 0.12, half, 2.5, DOOR, WHITE);
  const l = f.at(c + half + 0.42, 0, 0.2); b.block(f, c + half + 0.37, c + half + 0.47, 2.02, 2.1, 0, 0.2, SURFACE.plain, DARK); b.lathe(l[0], l[2], [[0.05, 1.72], [0.12, 1.8], [0.12, 1.96], [0.06, 2.03]], 10, SURFACE.lamp, WHITE); b.lathe(l[0], l[2], [[0.15, 2.0], [0.02, 2.14]], 10, SURFACE.plain, DARK);
  b.block(f, c - 0.5, c + 0.5, 0.12, 0.145, 0.16, 0.72, SURFACE.plain, rgb(0xd9a066)); b.block(f, c - 0.4, c + 0.4, 0.145, 0.15, 0.24, 0.64, SURFACE.plain, rgb(0xefc48a), 't'); for (const u of [0.66, 0.8]) b.block(f, c + u, c + u + 0.11, 0.12, 0.2, 0.14, 0.38 + random() * 0.03, SURFACE.plain, rgb(0x5f9fc4));
}

/** One small house: half its width and depth, and its colours. */
export interface Cottage { b: Builder; x: number; z: number; near: boolean; random: Random; color: Rgb; tiles: Rgb; door: Rgb; timber: Rgb; stone: Rgb }

/** Four walls with arched windows, field stones at the foot, white corners, the front door in the middle and the paving before it. top: height of the walls. */
export function body(h: Cottage, top = EAVES + 0.1, boxes = 1) {
  const { b, x, z, near, random, color, tiles, stone, door: DOOR } = h, sides = edges(rectangle(-x, -z, x, z));
  b.box(-x - 0.12, x + 0.12, 0, 0.12, z, z + PORCH, SURFACE.plaza, WHITE); b.box(-1.15, 1.15, 0, 0.06, z + PORCH, z + PORCH + 0.4, SURFACE.plaza, WHITE);
  if (!near) { sides.forEach(({ frame, length }) => b.panel(frame, 0, length, 0, top, 0, SURFACE.farPunched, color)); return; }
  const shutter = mix(DOOR, WHITE, DOOR[0] > 0.9 ? 0 : 0.15), style = { surface: SURFACE.painted, color, bay: 3.4, width: 1.3, sill: 1.0, head: 2.4, trim: WHITE, flowers: 0.35 }, wide = { ...style, width: 1.45, sill: 0.95, head: 2.45, flowers: boxes, shutters: DOOR[0] > 0.9 ? tiles : shutter }, face = sides[0].frame, door = x, gap = 0.9, side = x - gap;
  wall(b, face, side, 0, 1, wide, random, top); wall(b, new Frame(gap, z, 1, 0), side, 0, 1, wide, random, top); b.panel(face, door - gap, door + gap, 0, top, -0.13, SURFACE.painted, color); b.panel(face, door - gap, door - 0.84, 0, top, 0, SURFACE.painted, color); b.panel(face, door + 0.84, door + gap, 0, top, 0, SURFACE.painted, color); b.panel(face, door - 0.84, door + 0.84, 2.45, top, 0, SURFACE.painted, color);
  for (const k of [1, 2, 3]) wall(b, sides[k].frame, sides[k].length, 0, 1, style, random, top);
  // Round field stones at the foot of the walls.
  sides.forEach(({ frame, length }, k) => { for (const [a, c] of k ? [[-0.06, length + 0.06]] : [[-0.06, door - gap], [door + gap, length + 0.06]]) { b.block(frame, a, c, 0, 0.5, 0, 0.08, SURFACE.sidewalk, mix(stone, WHITE, 0.6), 'ftlr'); b.block(frame, a - 0.02, c + 0.02, 0.5, 0.6, 0, 0.11, SURFACE.plain, WHITE, 'ftblr'); } });
  for (const [px, pz] of [[-x, z], [x, z], [-x, -z], [x, -z]]) b.box(px - 0.13, px + 0.13, 0.5, top - 0.05, pz - 0.13, pz + 0.13, SURFACE.plain, WHITE);
  entrance(b, face, door, random, DOOR);
}

/** A one-storey house with a hat of tiles and a veranda along the whole front. */
export function veranda(h: Cottage) {
  const { b, x, z, near, random, color, tiles, stone, timber } = h, sides = edges(rectangle(-x, -z, x, z)), front = frontLine(z), rear = rearLine(z);
  saddleRoof(b, -x - 0.55, x + 0.55, front, rear, tiles, WHITE, near, 0.22); chimney(b, x * 0.55, -z * 0.45, EAVES + 0.6, EAVES + 3.1, mix(stone, WHITE, 0.2), near);
  for (const k of [1, 3]) gable(b, sides[k].frame, EAVES, [...front.slice(2), ...rear.slice(0, -1).reverse()].filter(p => Math.abs(p[0]) <= z).concat([[z, EAVES], [-z, EAVES]]).sort((p, q) => q[0] - p[0]).map(([d, y]) => [k === 1 ? z - d : d + z, y + 0.12] as const), SURFACE.painted, color);
  body(h);
  if (!near) { for (const p of [-x + 0.2, x - 0.2]) b.box(p - 0.13, p + 0.13, 0.12, EAVES - 0.4, z + PORCH - 0.35, z + PORCH - 0.09, SURFACE.painted, WHITE); return; }
  // Beams and a round window in the gables.
  for (const k of [1, 3]) { const g = sides[k].frame, R = 0.42, y = EAVES + 1.15, disc = (r: number, d: number) => Array.from({ length: 16 }, (_, j) => { const q = j / 16 * 6.283; return g.at(z + Math.cos(q) * r, y + Math.sin(q) * r, d); }); b.block(g, 0.05, z * 2 - 0.05, EAVES + 0.02, EAVES + 0.2, 0, 0.09, SURFACE.plain, timber); b.tube([...disc(R, 0.05), disc(R, 0.05)[0]], Array(17).fill(0.09), 6, SURFACE.plain, WHITE); b.face(disc(R, 0.03), SURFACE.glass, rgb(0x9fd3e2)); b.block(g, z - 0.03, z + 0.03, y - R, y + R, 0.03, 0.08, SURFACE.plain, WHITE, 'flr'); b.block(g, z - R, z + R, y - 0.03, y + 0.03, 0.03, 0.08, SURFACE.plain, WHITE, 'ftb'); }
  // Veranda: plump posts on stone feet, a low rail and a bench.
  for (const p of [-x + 0.2, -1.5, 1.5, x - 0.2]) { const q = z + PORCH - 0.25; b.lathe(p, q, [[0.24, 0.12], [0.26, 0.3], [0.22, 0.5], [0.13, 0.56], [0.12, EAVES - 1], [0.2, EAVES - 0.72], [0.2, EAVES - 0.5]], 10, SURFACE.plain, WHITE); for (const s of [-1, 1]) if (Math.abs(p + s) < x) b.tube([[p, EAVES - 1.15, q], [p + s * 0.3, EAVES - 0.88, q], [p + s * 0.62, EAVES - 0.72, q]], [0.07, 0.07, 0.07], 6, SURFACE.plain, timber); }
  b.box(-x, x, EAVES - 0.72, EAVES - 0.5, z + PORCH - 0.36, z + PORCH - 0.14, SURFACE.plain, timber, 'ftblrk');
  for (const [a, c] of [[-x + 0.4, -1.7], [1.7, x - 0.4]]) { b.box(a, c, 0.8, 0.9, z + PORCH - 0.33, z + PORCH - 0.17, SURFACE.plain, WHITE, 'ftbk'); for (let u = a + 0.12; u < c - 0.08; u += 0.27) b.box(u, u + 0.1, 0.12, 0.8, z + PORCH - 0.29, z + PORCH - 0.21, SURFACE.plain, WHITE, 'flrk'); }
  const bench = random() < 0.5 ? -1 : 1, bx = bench * 2.75; b.box(bx - 0.68, bx + 0.68, 0.46, 0.56, z + 0.2, z + 0.62, SURFACE.plain, timber, 'ftblrk'); for (const u of [-0.52, 0.52]) b.box(bx + u - 0.08, bx + u + 0.08, 0.12, 0.46, z + 0.24, z + 0.58, SURFACE.plain, mix(timber, COCOA, 0.3)); b.box(bx - 0.3, bx + 0.12, 0.56, 0.7, z + 0.22, z + 0.56, SURFACE.plain, PETALS[Math.floor(random() * 5)], 'ftblr');
  planter(b, -bench * 3.9, z + 0.45, 0.12, 0.21, random); planter(b, -bench * 3.3, z + 0.38, 0.12, 0.15, random); planter(b, bench * 1.28, z + 0.4, 0.12, 0.17, random);
}

/** Where a car drives onto a small plot: the middle of the free strip beside the house. */
export function driveway(lot: Lot) { const f = lot.building!.footprint, left = f.x0 - lot.bounds.x0, right = lot.bounds.x1 - f.x1; return right > left ? f.x1 + right / 2 : f.x0 - left / 2; }
const OPEN = 1.55;
/** The fence along the street side of a plot, with openings for the gate and the drive. The same rule as WorldMap.Fence on the server. */
export function fences(lot: Lot): Rect[] {
  const f = lot.building!.footprint, b = lot.bounds, gate = (f.x0 + f.x1) / 2, drive = driveway(lot), z0 = lot.building!.facing > 0 ? b.z1 - 0.51 : b.z0 + 0.35;
  return [[b.x0 + 0.35, gate - 0.95], [gate + 0.95, b.x1 - 0.35]].flatMap(([a, c]) => drive > a && drive < c ? [[a, drive - OPEN], [drive + OPEN, c]] : [[a, c]]).filter(([a, c]) => c - a > 0.12).map(([x0, x1]) => ({ x0, x1, z0, z1: z0 + 0.16 }));
}
/** Low fence, path and garden. left and right are the plot's edges as seen from the house; street is the plot's front. */
export function cottageYard(b: Builder, lot: Lot, random: Random) {
  const i = lot.building!, f = i.footprint, cx = (f.x0 + f.x1) / 2, up = i.facing > 0, left = (up ? lot.bounds.x0 - cx : cx - lot.bounds.x1) + 0.35, right = (up ? lot.bounds.x1 - cx : cx - lot.bounds.x0) - 0.35, z = (f.z1 - f.z0) / 2, street = z + (up ? lot.bounds.z1 - f.z1 : f.z0 - lot.bounds.z0) - 0.35, x = (f.x1 - f.x0) / 2, by = random() < 0.5, wood = i.fence ? i.fence === 1 : by, hedge = i.fence === 3, paint = wood ? WHITE : FRAME, stone = rgb(0xf0d9ba);
  // The wider side of the plot is the drive: an opening in the fence and two strips of paving, where Garage.Yard on the server parks the car.
  const drive = driveway(lot), at = up ? drive - cx : cx - drive, open = OPEN, runs = fences(lot).map(r => up ? [r.x0 - cx, r.x1 - cx] : [cx - r.x1, cx - r.x0]);
  for (const s of [-1, 1]) for (let p = street + 0.2; p > street - 7.6; p -= 0.86) b.block(FLAT, at + s * 0.72 - 0.27, at + s * 0.72 + 0.27, 0.05, 0.066, p - 0.8, p, SURFACE.plain, mix(stone, rgb(0xd9bd98), random() * 0.6));
  const post = (u: number, h: number, w: number) => { b.box(u - w, u + w, 0, h, street - 0.08 - w, street - 0.08 + w, SURFACE.sidewalk, stone); b.box(u - w - 0.05, u + w + 0.05, h, h + 0.09, street - 0.13 - w, street - 0.03 + w, SURFACE.plain, WHITE); b.lathe(u, street - 0.08, [[w * 0.5, h + 0.09], [w * 0.85, h + 0.2], [w * 0.5, h + 0.32], [0.01, h + 0.36]], 8, SURFACE.plain, WHITE); };
  for (const s of [-1, 1]) { const u = at + s * (open + 0.1); if (u > left - 0.1 && u < right + 0.1) post(u, 0.95, 0.13); }
  for (const [a, c] of runs) {
    b.box(a, c, 0, 0.3, street - 0.16, street, SURFACE.sidewalk, stone); b.box(a - 0.02, c + 0.02, 0.3, 0.37, street - 0.2, street + 0.04, SURFACE.plain, WHITE);
    if (hedge) { for (let u = a + 0.2; u < c - 0.1; u += 0.36) shrub(b, u, street - 0.08, 0.32, 0.31 + random() * 0.05, random, 3); continue; }
    // Pickets with round tops, or slim rails with little balls.
    const step = wood ? 0.23 : 0.2; for (let u = a + 0.1; u < c - 0.06; u += step) { const w = wood ? 0.075 : 0.022, top = 0.9 + (wood ? 0.05 * Math.sin((u - a) * 5) : 0); b.box(u - w, u + w, 0.37, top, street - 0.105, street - 0.055, SURFACE.plain, paint, 'flrk'); if (wood) for (const d of [street - 0.055, street - 0.105]) { const cap = Array.from({ length: 5 }, (_, k) => { const q = k / 4 * Math.PI; return [u + Math.cos(q) * w, top + Math.sin(q) * w, d] as const; }); b.face(d > street - 0.08 ? cap : [...cap].reverse(), SURFACE.plain, paint); } else b.lathe(u, street - 0.08, [[0.02, top], [0.045, top + 0.04], [0.01, top + 0.08]], 6, SURFACE.plain, rgb(0xf0bf4c)); }
    for (const y of [0.48, 0.74]) b.box(a, c, y, y + 0.07, street - 0.13, street - 0.1, SURFACE.plain, wood ? mix(paint, HONEY, 0.18) : paint, 'ftbk');
  }
  for (const u of [-0.95, 0.95]) post(u, 1.12, 0.15);
  // A letterbox like a little house.
  b.box(0.8, 1.1, 0.78, 1.0, street + 0.07, street + 0.27, SURFACE.plain, rgb(0xe2604a), 'ftblr'); b.lathe(0.95, street + 0.17, [[0.2, 1.0], [0.02, 1.14]], 4, SURFACE.plain, WHITE);
  for (let p = z + PORCH + 0.6; p < street - 0.4; p += 0.62) { const w = 0.5 - random() * 0.08, o = (random() - 0.5) * 0.1; b.face(Array.from({ length: 12 }, (_, k) => { const q = -k / 12 * 6.283; return [o + Math.cos(q) * w, 0.068, p + Math.sin(q) * 0.25] as const; }), SURFACE.plain, mix(stone, rgb(0xd9bd98), random() * 0.6)); }
  for (const [a, c] of [[left + 0.4, -1.45], [1.45, right - 0.4]]) for (let u = a; u < c; u += 0.62) if (Math.abs(u - at) > open + 0.4) shrub(b, u, street - 0.68 + random() * 0.12, 0.03, 0.3 + random() * 0.1, random, random() < 0.6 ? 6 : 0);
  // Flower bed along the veranda and a round water jar at the corner.
  for (const s of [-1, 1]) for (let u = 1.6; u < x; u += 0.55) { const px = s * u, pz = z + PORCH + 0.42, r = 0.24 + random() * 0.05; shrub(b, px, pz, 0.02, r, random); blossoms(b, px, pz, 0.03, r, 6, random, 0.062); }
  const jar = right - left > x * 2 + 3 && Math.abs(right) > Math.abs(left) ? x + 0.75 : -x - 0.75; b.lathe(jar, z - 1, [[0.24, 0], [0.42, 0.22], [0.46, 0.46], [0.34, 0.74], [0.38, 0.82], [0.3, 0.83]], 14, SURFACE.plain, rgb(0xc97a52)); b.lathe(jar, z - 1, [[0.38, 0.84], [0.33, 0.92], [0.06, 0.96], [0.08, 1.03], [0.01, 1.06]], 14, SURFACE.plain, HONEY);
}
