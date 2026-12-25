import { Builder, FLAT, Frame } from './builder';
import { DARK, edges, FRAME, planter, RAIL, rectangle, shrub, STONE, wall, WHITE, type Random } from './facade';
import { SURFACE } from './material';
import { mix, rgb, type BuildingInfo, type Lot, type Rect, type Rgb } from './types';

/** The paints a house can have; the server stores the number. */
export const WALL_HEX = [0xf3e7cc, 0xe8c98f, 0xcfe0d2, 0xf1f0ea, 0xbfd3dc, 0xe9bfa5, 0xd9cfe0, 0xc7d3a8], ROOF_HEX = [0xa8512f, 0x7d3f33, 0x4d5a63, 0x3f6158], DOOR_HEX = [0x7a4a2e, 0xe9e4d8, 0x35564f, 0x2c4a68, 0x2b2f33, 0x9c3527];
export const HOME_WALLS = WALL_HEX.map(rgb), HOME_ROOFS = ROOF_HEX.map(rgb);
const EAVES = 3.05, PORCH = 1.75;
export const HOME_DOORS = DOOR_HEX.map(rgb);

/** A gable roof whose front slope runs on, less steep, over the veranda. */
function roof(b: Builder, x: number, z: number, color: Rgb, near: boolean) {
  const w = x + 0.5, ridge = EAVES + 1.95, line: [number, number][] = [[-z - 0.55, EAVES - 0.27], [0, ridge], [z + 0.1, EAVES + 0.02], [z + PORCH + 0.2, EAVES - 0.5]], T = 0.12;
  for (let k = 0; k < 3; k++) {
    const [z0, y0] = line[k], [z1, y1] = line[k + 1];
    b.face([[-w, y1 + T, z1], [w, y1 + T, z1], [w, y0 + T, z0], [-w, y0 + T, z0]], SURFACE.roofTile, color); b.face([[-w, y0, z0], [w, y0, z0], [w, y1, z1], [-w, y1, z1]], SURFACE.plain, rgb(0xd9c3a0));
    b.face([[w, y1, z1], [w, y0, z0], [w, y0 + T, z0], [w, y1 + T, z1]], SURFACE.plain, WHITE); b.face([[-w, y0, z0], [-w, y1, z1], [-w, y1 + T, z1], [-w, y0 + T, z0]], SURFACE.plain, WHITE);
  }
  const [bz, by] = line[0], [fz, fy] = line[3]; b.face([[-w, fy, fz], [w, fy, fz], [w, fy + T, fz], [-w, fy + T, fz]], SURFACE.plain, WHITE); b.face([[w, by, bz], [-w, by, bz], [-w, by + T, bz], [w, by + T, bz]], SURFACE.plain, WHITE);
  if (!near) return;
  b.tube([[-w - 0.03, ridge + T + 0.02, 0], [w + 0.03, ridge + T + 0.02, 0]], [0.11, 0.11], 8, SURFACE.plain, mix(color, DARK, 0.25), true);
  // Rows of tiles give the slopes a relief that catches the light.
  for (let k = 0; k < 3; k++) { const [z0, y0] = line[k], [z1, y1] = line[k + 1], run = Math.hypot(z1 - z0, y1 - y0), rows = Math.round(run / 0.42); for (let r = 0; r < rows; r++) { const t = r / rows, u = t + 0.04 / run, p = (v: number, up: number) => [y0 + (y1 - y0) * v + T + up, z0 + (z1 - z0) * v] as const, [ya, za] = p(t, 0.028), [yb, zb] = p(u, 0.028), [yc, zc] = p(k ? u : t, 0); b.face([[-w, yb, zb], [w, yb, zb], [w, ya, za], [-w, ya, za]], SURFACE.plain, mix(color, WHITE, 0.08)); if (k) b.face([[-w, yc, zc], [w, yc, zc], [w, yb, zb], [-w, yb, zb]], SURFACE.plain, mix(color, DARK, 0.45)); else b.face([[w, yc, zc], [-w, yc, zc], [-w, ya, za], [w, ya, za]], SURFACE.plain, mix(color, DARK, 0.45)); } }
  b.tube([[-w, fy + 0.03, fz + 0.05], [w, fy - 0.01, fz + 0.05]], [0.05, 0.05], 8, SURFACE.metal, rgb(0xd7dadb), true); b.tube([[w - 0.12, fy, fz + 0.05], [w - 0.12, fy - 0.25, fz - 0.05], [w - 0.12, 0.25, z + PORCH - 0.1]], [0.035, 0.035, 0.035], 8, SURFACE.metal, rgb(0xd7dadb));
}

export function entrance(b: Builder, f: Frame, c: number, random: Random, DOOR: Rgb) {
  const half = 0.72, top = 2.42;
  b.block(f, c - half - 0.1, c - half, 0.12, top + 0.1, -0.12, 0.05, SURFACE.plain, WHITE); b.block(f, c + half, c + half + 0.1, 0.12, top + 0.1, -0.12, 0.05, SURFACE.plain, WHITE); b.block(f, c - half, c + half, top, top + 0.1, -0.12, 0.05, SURFACE.plain, WHITE);
  for (const s of [-1, 1]) { const a = s < 0 ? c - half : c + 0.012, e = s < 0 ? c - 0.012 : c + half; b.panel(f, a, e, 0.12, top, -0.1, SURFACE.oak, DOOR); for (const [y0, y1] of [[0.25, 0.95], [2.02, 2.32]]) b.block(f, a + 0.12, e - 0.12, y0, y1, -0.1, -0.07, SURFACE.oak, mix(DOOR, WHITE, 0.12)); b.panel(f, a + 0.12, e - 0.12, 1.08, 1.92, -0.092, SURFACE.glass, rgb(0x5d6f73)); for (const y of [1.06, 1.49, 1.92]) b.block(f, a + 0.1, e - 0.1, y, y + 0.03, -0.1, -0.07, SURFACE.oak, mix(DOOR, WHITE, 0.12)); const h = f.at(s < 0 ? e - 0.07 : a + 0.07, 1.0, -0.03); b.tube([[h[0], 0.9, h[2]], [h[0], 1.14, h[2]]], [0.014, 0.014], 8, SURFACE.metal, rgb(0xcaa85a), true); }
  b.block(f, c - 0.035, c + 0.035, 0.12, top, -0.12, -0.062, SURFACE.oak, mix(DOOR, WHITE, 0.08), 'flr');
  // Lamp by the door, a mat, and shoes left outside.
  const l = f.at(c + half + 0.36, 0, 0.12); b.block(f, c + half + 0.31, c + half + 0.41, 2.0, 2.08, 0, 0.12, SURFACE.metal, DARK); b.lathe(l[0], l[2], [[0.03, 1.8], [0.065, 1.84], [0.075, 1.98], [0.04, 2.02]], 10, SURFACE.lamp, WHITE);
  b.block(f, c - 0.45, c + 0.45, 0.12, 0.135, 0.12, 0.66, SURFACE.ground, rgb(0xb98d5c)); for (const u of [0.62, 0.74]) b.block(f, c + u, c + u + 0.09, 0.12, 0.17, 0.12, 0.36 + random() * 0.03, SURFACE.plain, rgb(0x2f5f7c));
}

/** A one-storey house with a tiled roof and a veranda: the first home of every newcomer. */
export function cottage(b: Builder, i: BuildingInfo, near: boolean, random: Random) {
  const f = i.footprint, x = (f.x1 - f.x0) / 2, z = (f.z1 - f.z0) / 2, any = [random(), random()], color = HOME_WALLS[i.wall ?? Math.floor(any[0] * 8)], tiles = HOME_ROOFS[i.roof ?? Math.floor(any[1] * 4)], plan = rectangle(-x, -z, x, z), sides = edges(plan), dado = mix(color, rgb(0x6b4a38), 0.45), DOOR = HOME_DOORS[i.door ?? 0];
  roof(b, x, z, tiles, near);
  for (const k of [1, 3]) { const g = sides[k]; b.face([g.frame.at(0, EAVES, 0), g.frame.at(z * 2, EAVES, 0), g.frame.at(z, EAVES + 1.93, 0)], SURFACE.painted, color); }
  b.box(-x - 0.1, x + 0.1, 0, 0.12, z, z + PORCH, SURFACE.concrete, rgb(0xd49a78)); b.box(-1.1, 1.1, 0, 0.06, z + PORCH, z + PORCH + 0.35, SURFACE.concrete, STONE);
  if (!near) { sides.forEach(({ frame, length }) => { b.panel(frame, 0, length, 0, EAVES, 0, SURFACE.farPunched, color); }); for (const p of [-x + 0.15, x - 0.15]) b.box(p - 0.1, p + 0.1, 0.12, EAVES - 0.4, z + PORCH - 0.3, z + PORCH - 0.1, SURFACE.painted, WHITE); return; }
  const style = { surface: SURFACE.painted, color, bay: 3.4, width: 1.25, sill: 1.0, head: 2.3, trim: WHITE, shutters: undefined as Rgb | undefined }, front = sides[0].frame, door = x, gap = 0.82, side = x - gap, shutter = mix(mix(DOOR, tiles, 0.45), WHITE, 0.3);
  wall(b, front, side, 0, 1, { ...style, width: 1.5, sill: 0.95, shutters: shutter }, random, EAVES); wall(b, new Frame(gap, z, 1, 0), side, 0, 1, { ...style, width: 1.5, sill: 0.95, shutters: shutter }, random, EAVES); b.panel(front, door - gap, door + gap, 2.52, EAVES, 0, SURFACE.painted, color);
  for (const k of [1, 2, 3]) wall(b, sides[k].frame, sides[k].length, 0, 1, style, random, EAVES);
  // A darker painted base keeps the splashes of rain off the wall.
  sides.forEach(({ frame, length }, k) => { for (const [a, c] of k ? [[-0.03, length + 0.03]] : [[-0.03, door - gap], [door + gap, length + 0.03]]) { b.block(frame, a, c, 0, 0.62, 0, 0.03, SURFACE.painted, dado, 'ftlr'); b.block(frame, a, c, 0.62, 0.67, 0, 0.045, SURFACE.plain, WHITE, 'ftblr'); } });
  for (const [px, pz] of [[-x, z], [x, z], [-x, -z], [x, -z]]) b.box(px - 0.09, px + 0.09, 0, EAVES, pz - 0.09, pz + 0.09, SURFACE.painted, WHITE);
  entrance(b, front, door, random, DOOR);
  // Gable vents.
  for (const k of [1, 3]) for (let n = 0; n < 5; n++) b.block(sides[k].frame, z - 0.34, z + 0.34, EAVES + 0.55 + n * 0.11, EAVES + 0.61 + n * 0.11, 0, 0.05, SURFACE.plain, shutter);
  // Veranda posts on brick feet, a rail and a bench.
  for (const p of [-x + 0.15, -1.45, 1.45, x - 0.15]) { b.box(p - 0.17, p + 0.17, 0.12, 0.72, z + PORCH - 0.42, z + PORCH - 0.08, SURFACE.brick, rgb(0xc98566)); b.box(p - 0.21, p + 0.21, 0.72, 0.78, z + PORCH - 0.46, z + PORCH - 0.04, SURFACE.concrete, STONE); b.box(p - 0.085, p + 0.085, 0.78, EAVES - 0.42, z + PORCH - 0.335, z + PORCH - 0.165, SURFACE.plain, WHITE); for (const s of [-1, 1]) if (Math.abs(p + s) < x) b.tube([[p, EAVES - 0.95, z + PORCH - 0.25], [p + s * 0.42, EAVES - 0.47, z + PORCH - 0.25]], [0.035, 0.035], 6, SURFACE.plain, WHITE); }
  b.box(-x, x, EAVES - 0.52, EAVES - 0.4, z + PORCH - 0.33, z + PORCH - 0.17, SURFACE.plain, WHITE, 'ftblrk');
  for (const [a, c] of [[-x + 0.3, -1.6], [1.6, x - 0.3]]) { b.box(a, c, 0.86, 0.92, z + PORCH - 0.3, z + PORCH - 0.2, SURFACE.plain, WHITE, 'ftbk'); for (let u = a + 0.12; u < c; u += 0.2) b.box(u, u + 0.045, 0.18, 0.86, z + PORCH - 0.27, z + PORCH - 0.23, SURFACE.plain, WHITE, 'flrk'); }
  const bench = random() < 0.5 ? -1 : 1, bx = bench * 2.75; for (let k = 0; k < 4; k++) b.box(bx - 0.65, bx + 0.65, 0.5, 0.53, z + 0.2 + k * 0.1, z + 0.28 + k * 0.1, SURFACE.oak, rgb(0xa9764a), 'ftblrk'); for (const u of [-0.55, 0.55]) b.box(bx + u - 0.03, bx + u + 0.03, 0.12, 0.5, z + 0.22, z + 0.56, SURFACE.metal, RAIL);
  planter(b, -bench * 3.9, z + 0.42, 0.12, 0.2, random); planter(b, -bench * 3.35, z + 0.36, 0.12, 0.14, random); planter(b, bench * 1.25, z + 0.35, 0.12, 0.17, random);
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
  const i = lot.building!, f = i.footprint, cx = (f.x0 + f.x1) / 2, up = i.facing > 0, left = (up ? lot.bounds.x0 - cx : cx - lot.bounds.x1) + 0.35, right = (up ? lot.bounds.x1 - cx : cx - lot.bounds.x0) - 0.35, z = (f.z1 - f.z0) / 2, street = z + (up ? lot.bounds.z1 - f.z1 : f.z0 - lot.bounds.z0) - 0.35, x = (f.x1 - f.x0) / 2, by = random() < 0.5, wood = i.fence ? i.fence === 1 : by, hedge = i.fence === 3, paint = wood ? WHITE : FRAME;
  // The wider side of the plot is the drive: an opening in the fence and two strips of paving, where Garage.Yard on the server parks the car.
  const drive = driveway(lot), at = up ? drive - cx : cx - drive, open = OPEN, runs = fences(lot).map(r => up ? [r.x0 - cx, r.x1 - cx] : [cx - r.x1, cx - r.x0]);
  for (const s of [-1, 1]) for (let p = street + 0.2; p > street - 7.6; p -= 0.86) b.block(FLAT, at + s * 0.72 - 0.27, at + s * 0.72 + 0.27, 0.035, 0.075, p - 0.8, p, SURFACE.concrete, rgb(0xcfcac0));
  for (const s of [-1, 1]) { const u = at + s * (open + 0.1); if (u > left - 0.1 && u < right + 0.1) { b.box(u - 0.13, u + 0.13, 0, 1.12, street - 0.21, street + 0.05, SURFACE.brick, rgb(0xc98a68)); b.box(u - 0.17, u + 0.17, 1.12, 1.19, street - 0.25, street + 0.09, SURFACE.concrete, STONE); } }
  for (const [a, c] of runs) {
    b.box(a, c, 0, 0.32, street - 0.16, street, SURFACE.brick, rgb(0xc98a68)); b.box(a - 0.02, c + 0.02, 0.32, 0.37, street - 0.19, street + 0.03, SURFACE.concrete, STONE);
    if (hedge) { for (let u = a + 0.2; u < c - 0.1; u += 0.3) shrub(b, u, street - 0.08, 0.34, 0.33 + random() * 0.05, random, 40); continue; }
    for (let u = a + 0.08; u < c - 0.05; u += wood ? 0.17 : 0.13) { const w = wood ? 0.09 : 0.022; b.box(u, u + w, 0.37, 0.98, street - 0.095, street - 0.065, wood ? SURFACE.plain : SURFACE.metal, paint, 'ftlrk'); } b.box(a, c, 0.8, 0.85, street - 0.12, street - 0.095, wood ? SURFACE.plain : SURFACE.metal, paint, 'ftbk');
  }
  for (const u of [-0.95, 0.95]) { b.box(u - 0.15, u + 0.15, 0, 1.25, street - 0.23, street + 0.07, SURFACE.brick, rgb(0xc98a68)); b.box(u - 0.2, u + 0.2, 1.25, 1.33, street - 0.28, street + 0.12, SURFACE.concrete, STONE); }
  b.box(0.82, 1.08, 1.0, 1.17, street + 0.07, street + 0.15, SURFACE.metal, rgb(0xb8432a), 'ftblr');   // letterbox
  for (let p = z + PORCH + 0.6; p < street - 0.4; p += 0.62) b.block(FLAT, -0.5 + random() * 0.08, 0.5 - random() * 0.08, 0.04, 0.09, p - 0.24, p + 0.24, SURFACE.sidewalk, rgb(0xe9e2d2));
  for (const [a, c] of [[left + 0.3, -1.4], [1.4, right - 0.3]]) for (let u = a; u < c; u += 0.42) if (Math.abs(u - at) > open + 0.35) shrub(b, u, street - 0.6 + random() * 0.1, 0.04, 0.33 + random() * 0.09, random, 58);
  // Flower bed along the veranda and a water jar at the corner.
  for (const s of [-1, 1]) for (let u = 1.5; u < x; u += 0.42) { const px = s * u, pz = z + PORCH + 0.35; shrub(b, px, pz, 0.04, 0.27, random, 44); for (let k = 0; k < 3; k++) { const q = random() * 6.28, h = 0.26 + random() * 0.1, fx = px + Math.cos(q) * 0.13, fz = pz + Math.sin(q) * 0.13, c = rgb([0xd8443c, 0xf0b83a, 0xe88fb0, 0xffffff][Math.floor(random() * 4)]); b.lathe(fx, fz, [[0.01, h - 0.03], [0.05, h], [0.035, h + 0.03]], 6, SURFACE.plain, c); } }
  const jar = right - left > x * 2 + 3 && Math.abs(right) > Math.abs(left) ? x + 0.7 : -x - 0.7; b.lathe(jar, z - 1, [[0.2, 0], [0.38, 0.25], [0.42, 0.5], [0.3, 0.78], [0.33, 0.84], [0.28, 0.84]], 16, SURFACE.plaster, rgb(0x8a5238)); b.lathe(jar, z - 1, [[0.33, 0.85], [0.3, 0.9], [0.05, 0.92]], 16, SURFACE.wood, rgb(0xb98d5c));
}
