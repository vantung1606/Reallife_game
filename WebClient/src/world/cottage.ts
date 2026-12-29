import { COTTAGE_EAVES, COTTAGE_PORCH } from './blueprint';
import { Builder, Frame } from './builder';
import { DARK, edges, planter, rectangle, wall, WHITE, type Random, type WallStyle } from './facade';
import { SURFACE, type Surface } from './material';
import { archCorners, archDoor, archFrame, chimney, COCOA, gable, PETALS, saddleRoof } from './story';
import { mix, rgb, type Rgb } from './types';

/** The paints a house can have; the server stores the number. */
export const WALL_HEX = [0xfff0cc, 0xffdc94, 0xcfecd6, 0xfffaf0, 0xc3e2f0, 0xffcfb4, 0xe4d5f3, 0xd9e9ab], ROOF_HEX = [0xd9643f, 0xa84f47, 0x5f89a6, 0x4f9a84], DOOR_HEX = [0xa5683f, 0xfff0d6, 0x4a9384, 0x4f7fb8, 0x5f4c48, 0xdc5a48];
export const HOME_WALLS = WALL_HEX.map(rgb), HOME_ROOFS = ROOF_HEX.map(rgb);
export const EAVES = COTTAGE_EAVES, PORCH = COTTAGE_PORCH;
export const HOME_DOORS = DOOR_HEX.map(rgb);

/** The cross-section of the roof from the front eave over the ridge to the rear one: steep like a hat, running on gently over the veranda. */
const PEAK = 2.75, frontLine = (z: number): [number, number][] => [[z + PORCH + 0.42, EAVES - 0.62], [z + PORCH * 0.55, EAVES - 0.42], [z + 0.15, EAVES - 0.02], [z * 0.62, EAVES + 0.62], [z * 0.3, EAVES + 1.62], [0, EAVES + PEAK]], rearLine = (z: number): [number, number][] => [[-z - 0.62, EAVES - 0.24], [-z * 0.94, EAVES + 0.14], [-z * 0.62, EAVES + 0.62], [-z * 0.3, EAVES + 1.62], [0, EAVES + PEAK]];
/** The opening of a front door, and how thick the wall of a house is there. */
export const DOORWAY = { half: 0.68, low: 0.12, top: 2.5, wall: 0.3 };
/** The bit of wall a front door is set in. With the door open there is a hole, and the thickness of the wall round it. */
export function setBack(b: Builder, f: Frame, c: number, gap: number, y1: number, surface: Surface, color: Rgb, open = false) {
  const { half, top, wall: T } = DOORWAY, d = -0.13; if (!open) { b.panel(f, c - gap, c + gap, 0, y1, d, surface, color); return; }
  b.panel(f, c - gap, c - half, 0, y1, d, surface, color); b.panel(f, c + half, c + gap, 0, y1, d, surface, color); b.panel(f, c - half, c + half, top, y1, d, surface, color); archCorners(b, f, c - half, c + half, top, half * 0.92, d, surface, color, 8); passage(b, f, c, d, -T);
}
/** Sides, head and sill of the way through the wall. */
export function passage(b: Builder, f: Frame, c: number, from: number, to: number, base = 0) {
  const { half } = DOORWAY, low = base + DOORWAY.low, top = base + DOORWAY.top, l = c - half, r = c + half; b.face([f.at(l, low, from), f.at(l, low, to), f.at(l, top, to), f.at(l, top, from)].reverse(), SURFACE.plain, WHITE); b.face([f.at(r, low, to), f.at(r, low, from), f.at(r, top, from), f.at(r, top, to)].reverse(), SURFACE.plain, WHITE); b.face([f.at(l, top, from), f.at(r, top, from), f.at(r, top, to), f.at(l, top, to)].reverse(), SURFACE.plain, WHITE); b.face([f.at(l, low, from + 0.13), f.at(r, low, from + 0.13), f.at(r, low, to), f.at(l, low, to)], SURFACE.oak, rgb(0xc99468));
}
/** A round-topped front door with a lamp, a mat, and shoes left outside. */
export function entrance(b: Builder, f: Frame, c: number, random: Random, DOOR: Rgb, open = false) {
  const half = DOORWAY.half; if (open) archFrame(b, f, c - half, c + half, DOORWAY.low, DOORWAY.top, half * 0.92, 0.16, 0.1, -0.12, WHITE, 8); else archDoor(b, f, c, DOORWAY.low, half, DOORWAY.top, DOOR, WHITE);
  const l = f.at(c + half + 0.42, 0, 0.2); b.block(f, c + half + 0.37, c + half + 0.47, 2.02, 2.1, 0, 0.2, SURFACE.plain, DARK); b.lathe(l[0], l[2], [[0.05, 1.72], [0.12, 1.8], [0.12, 1.96], [0.06, 2.03]], 10, SURFACE.lamp, WHITE); b.lathe(l[0], l[2], [[0.15, 2.0], [0.02, 2.14]], 10, SURFACE.plain, DARK);
  b.block(f, c - 0.5, c + 0.5, 0.12, 0.145, 0.16, 0.72, SURFACE.plain, rgb(0xd9a066)); b.block(f, c - 0.4, c + 0.4, 0.145, 0.15, 0.24, 0.64, SURFACE.plain, rgb(0xefc48a), 't'); for (const u of [0.66, 0.8]) b.block(f, c + u, c + u + 0.11, 0.12, 0.2, 0.14, 0.38 + random() * 0.03, SURFACE.plain, rgb(0x5f9fc4));
}

/** One small house: half its width and depth, and its colours. */
export interface Cottage { b: Builder; x: number; z: number; near: boolean; random: Random; color: Rgb; tiles: Rgb; door: Rgb; timber: Rgb; stone: Rgb; /** The front door is a mesh of its own just now. */ open?: boolean; /** Another covering of the walls, and other windows in front. */ skin?: { surface?: Surface; front?: Partial<WallStyle> }; /** Skip a side window hidden behind an exterior chimney (`sides[1]` right wall). */ skipRightChimney?: boolean }

/** Four walls with arched windows, field stones at the foot, white corners, the front door in the middle and the paving before it. top: height of the walls. */
export function body(h: Cottage, top = EAVES + 0.1, boxes = 1) {
  const skin = h.skin?.surface ?? SURFACE.painted;
  const { b, x, z, near, random, color, tiles, stone, door: DOOR } = h, sides = edges(rectangle(-x, -z, x, z));
  b.box(-x - 0.12, x + 0.12, 0, 0.12, z, z + PORCH, SURFACE.plaza, WHITE); b.box(-1.15, 1.15, 0, 0.06, z + PORCH, z + PORCH + 0.4, SURFACE.plaza, WHITE);
  if (!near) { sides.forEach(({ frame, length }) => b.panel(frame, 0, length, 0, top, 0, SURFACE.farPunched, color)); return; }
  const shutter = mix(DOOR, WHITE, DOOR[0] > 0.9 ? 0 : 0.15), style = { surface: skin, color, bay: 3.4, width: 1.3, sill: 1.0, head: 2.4, trim: WHITE, flowers: 0.35 }, wide = { ...style, width: 1.45, sill: 0.95, head: 2.45, flowers: boxes, shutters: DOOR[0] > 0.9 ? tiles : shutter, ...h.skin?.front }, face = sides[0].frame, door = x, gap = 0.9, side = x - gap;
  wall(b, face, side, 0, 1, wide, random, top); wall(b, new Frame(gap, z, 1, 0), side, 0, 1, wide, random, top); setBack(b, face, door, gap, top, skin, color, h.open); b.panel(face, door - gap, door - 0.84, 0, top, 0, skin, color); b.panel(face, door + 0.84, door + gap, 0, top, 0, skin, color); b.panel(face, door - 0.84, door + 0.84, 2.45, top, 0, skin, color);
  for (const k of [1, 2, 3]) {
    if (k === 1 && h.skipRightChimney) {
      // Split around the exterior stone chimney (`z ∈ [-1.25, 0.15]`, measured from `z` toward `-z`).
      const c0 = z - 0.15, c1 = z + 1.25, f = sides[k].frame, l = sides[k].length;
      if (c0 > 1.8) wall(b, f, c0, 0, 1, style, random, top); else b.panel(f, 0, c0, 0, top, 0, skin, color);
      b.panel(f, c0, c1, 0, top, 0, skin, color);
      if (l - c1 > 1.8) wall(b, new Frame(x, -z + (l - c1), 0, -1), l - c1, 0, 1, style, random, top); else b.panel(f, c1, l, 0, top, 0, skin, color);
    } else wall(b, sides[k].frame, sides[k].length, 0, 1, style, random, top);
  }
  // Round field stones at the foot of the walls.
  sides.forEach(({ frame, length }, k) => { for (const [a, c] of k ? [[-0.06, length + 0.06]] : [[-0.06, door - gap], [door + gap, length + 0.06]]) { b.block(frame, a, c, 0, 0.5, 0, 0.08, SURFACE.sidewalk, mix(stone, WHITE, 0.6), 'ftlr'); b.block(frame, a - 0.02, c + 0.02, 0.5, 0.6, 0, 0.11, SURFACE.plain, WHITE, 'ftblr'); } });
  for (const [px, pz] of [[-x, z], [x, z], [-x, -z], [x, -z]]) b.box(px - 0.13, px + 0.13, 0.5, top - 0.05, pz - 0.13, pz + 0.13, SURFACE.plain, WHITE);
  entrance(b, face, door, random, DOOR, h.open);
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
