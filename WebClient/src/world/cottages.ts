import { Builder, Frame } from './builder';
import { body, EAVES, entrance, HOME_DOORS, HOME_ROOFS, HOME_WALLS, PORCH, veranda, type Cottage, DOORWAY, passage } from './cottage';
import { barn, cabin, glassHouse, keep, threeBays } from './house-models';
import { edges, flatRoof, pane, planter, rectangle, shrub, wall, WHITE, type Random } from './facade';
import { SURFACE } from './material';
import { arch, archFrame, ball, bellGable, blossoms, chimney, COCOA, dome, dormer, flowerBox, gableRoof, hatRoof, HONEY, PETALS, saddleRoof } from './story';
import { mix, rgb, type BuildingInfo, type Rgb } from './types';

/** A small arched window set on a wall: middle, half width, from, to. */
export function nook(b: Builder, f: Frame, c: number, half: number, low: number, top: number, random: Random, box: Rgb | null = null) {
  const rise = Math.min(half, 0.5), glass = arch(c - half, c + half, top - rise, rise, 8);
  b.face([f.at(c - half, low, 0.02), f.at(c + half, low, 0.02), ...glass.map(p => f.at(p[0], p[1], 0.02))], SURFACE.glass, pane(random)); archFrame(b, f, c - half, c + half, low, top, rise, 0.13, 0.12, 0, WHITE, 8);
  b.block(f, c - 0.03, c + 0.03, low, top, 0.02, 0.07, SURFACE.plain, WHITE, 'flr'); const bar = low + (top - low) * 0.56; b.block(f, c - half, c + half, bar - 0.03, bar + 0.03, 0.02, 0.07, SURFACE.plain, WHITE, 'ftb');
  if (box) flowerBox(b, f, c - half - 0.1, c + half + 0.1, low, box, random); else b.block(f, c - half - 0.2, c + half + 0.2, low - 0.13, low, 0, 0.18, SURFACE.plain, WHITE);
}
/** A round window with a cross. */
export function eye(b: Builder, f: Frame, c: number, y: number, r: number, d = 0.03) {
  const ring = (k: number, out: number) => Array.from({ length: 16 }, (_, j) => { const q = j / 16 * 6.283; return f.at(c + Math.cos(q) * k, y + Math.sin(q) * k, out); });
  b.face(ring(r, d), SURFACE.glass, rgb(0x9fd3e2)); b.tube([...ring(r, d + 0.02), ring(r, d + 0.02)[0]], Array(17).fill(0.09), 6, SURFACE.plain, WHITE); b.block(f, c - 0.03, c + 0.03, y - r, y + r, d, d + 0.05, SURFACE.plain, WHITE, 'flr'); b.block(f, c - r, c + r, y - 0.03, y + 0.03, d, d + 0.05, SURFACE.plain, WHITE, 'ftb');
}
/** A round tower against a corner, with windows on the street side and a dome. foot: height it starts at. */
export function turret(b: Builder, x: number, z: number, r: number, foot: number, high: number, paint: Rgb, tiles: Rgb, random: Random, near: boolean, rows: readonly number[], tall = 1.25) {
  const n = near ? 24 : 12; b.lathe(x, z, [[r, foot], [r, high]], n, SURFACE.painted, paint); b.lathe(x, z, [[r, high - 0.3], [r + 0.16, high - 0.22], [r + 0.18, high], [r * 0.9, high + 0.02]], n, SURFACE.plain, WHITE); dome(b, x, z, high, r * 1.1, tiles, tall, near);
  if (foot < 0.1) b.lathe(x, z, [[r + 0.1, 0], [r + 0.1, 0.5], [r + 0.13, 0.52], [r + 0.13, 0.6], [r, 0.61]], n, SURFACE.plain, mix(paint, WHITE, 0.6)); if (!near) return;
  for (const y of rows) for (const q of [-0.95, 0, 0.95]) { const nx = Math.sin(q), nz = Math.cos(q), half = 0.36; nook(b, new Frame(x + nx * r - nz * half, z + nz * r + nx * half, nz, -nx), half, half, y, y + 1.35, random, q ? null : tiles); }
}
/** A little roof on two plump posts over the front door. */
function porch(h: Cottage, pointed = false, half = 1.45) {
  const { b, z, near, tiles, color, timber } = h, out = z + PORCH - 0.3;
  for (const s of [-1, 1]) { b.lathe(s * (half - 0.16), out, [[0.2, 0.12], [0.22, 0.28], [0.13, 0.46], [0.11, 2.2], [0.2, 2.58]], near ? 10 : 5, SURFACE.plain, WHITE); b.box(s * (half - 0.16) - 0.09, s * (half - 0.16) + 0.09, 2.56, 2.76, z, out, SURFACE.plain, timber, 'lrk'); }
  b.box(-half, half, 2.56, 2.76, out - 0.11, out + 0.11, SURFACE.plain, timber, 'ftblrk');
  if (pointed) gableRoof(b, -half, half, z - 0.7, out + 0.12, 2.76, 1.25, tiles, SURFACE.painted, color, near, 0.32); else hatRoof(b, -half - 0.28, half + 0.28, z - 0.6, out + 0.42, 2.76, 0.95, tiles, WHITE, near);
}
const pots = (h: Cottage, at: readonly number[]) => { if (h.near) at.forEach((x, k) => planter(h.b, x, h.z + 0.5, 0.12, k % 2 ? 0.16 : 0.22, h.random)); };

/** The pointed gable looks at the street, with beams on it. */
function gabled(h: Cottage) {
  const { b, x, z, near, tiles, color, timber, stone, random } = h; body(h, EAVES); gableRoof(b, -x, x, -z, z, EAVES, 3.5, tiles, SURFACE.painted, mix(color, WHITE, 0.35), near, 0.6); chimney(b, x * 0.55, -z * 0.4, EAVES + 0.9, EAVES + 3.5, mix(stone, WHITE, 0.2), near); porch(h, true);
  if (!near) return; const f = new Frame(-x, z, 1, 0);
  b.block(f, 0.1, 2 * x - 0.1, EAVES - 0.06, EAVES + 0.16, 0, 0.1, SURFACE.plain, timber); for (const s of [-1, 1]) { b.tube([[s * 2.9, EAVES + 0.2, z + 0.05], [s * 1.45, EAVES + 1.0, z + 0.05]], [0.09, 0.09], 4, SURFACE.plain, timber); b.box(s * 1.35 - 0.09, s * 1.35 + 0.09, EAVES + 0.1, EAVES + 1.25, z, z + 0.09, SURFACE.plain, timber, 'flr'); }
  eye(b, f, x, EAVES + 1.75, 0.4); pots(h, [-3.6, -2.9, 3.3]); void random;
}
/** Four slopes that meet in a point, and dormers looking out of them. */
function hatted(h: Cottage) {
  const { b, x, z, near, tiles, color, stone, random } = h, two = random() < 0.5; body(h, EAVES); hatRoof(b, -x - 0.62, x + 0.62, -z - 0.6, z + 0.62, EAVES - 0.06, 3.3, tiles, WHITE, near); chimney(b, -x * 0.5, -z * 0.35, EAVES + 0.8, EAVES + 3.3, mix(stone, WHITE, 0.2), near);
  for (const u of two ? [-2.2, 2.2] : [0]) dormer(b, new Frame(-x, z - 0.35, 1, 0), x + u, EAVES + 0.42, 2.2, color, tiles, near); porch(h, two); pots(h, [2.4, 3.1, -3.4]);
}
/** A round tower with a dome stands at one corner. */
function towered(h: Cottage) {
  const { b, x, z, near, tiles, color, stone, random } = h, s = random() < 0.5 ? -1 : 1, r = 1.55; body(h, EAVES);
  saddleRoof(b, -x - 0.5, x + 0.5, [[z + 0.62, EAVES - 0.16], [0, EAVES + 2.5]], [[-z - 0.55, EAVES - 0.16], [0, EAVES + 2.5]], tiles, WHITE, near, 0.2); const rise = (d: number) => { const t = 1 - Math.abs(d) / (z + 0.6); return EAVES - 0.12 + (t * 0.5 + t * t * 0.5) * 2.62; };
  for (const [f, k] of [[new Frame(x, z, 0, -1), 1], [new Frame(-x, -z, 0, 1), -1]] as const) { const line = Array.from({ length: 9 }, (_, j) => { const d = -z + j * z / 4; return [k > 0 ? z - d : d + z, Math.max(EAVES, rise(d) + 0.1)] as const; }); if (k > 0) line.reverse(); const foot = f.at(z, EAVES - 0.05, 0), pts = line.map(([u, y]) => f.at(u, y, 0)).reverse(); for (let j = 0; j + 1 < pts.length; j++) b.face([foot, pts[j], pts[j + 1]], SURFACE.painted, color); if (near) eye(b, f, z, EAVES + 1, 0.36); }
  turret(b, s * (x - 1.2), z - 0.95, r, 0, EAVES + 2.1, mix(color, WHITE, 0.45), tiles, random, near, [0.95, 3.2]); chimney(b, -s * x * 0.55, -z * 0.4, EAVES + 0.6, EAVES + 3, mix(stone, WHITE, 0.2), near); porch(h); pots(h, [-s * 3.5, -s * 2.8]);
}
/** A mushroom: the roof is one big soft cap with spots. */
function mushroom(h: Cottage) {
  const { b, x, z, near, tiles, timber, random } = h; body(h, EAVES); const rx = x + 1.05, rz = z + 1.05, n = near ? 36 : 16, y = EAVES - 0.12;
  const cap: [number, number][] = [[0.7, 0.16], [0.93, -0.06], [1, 0], [1.02, 0.3], [0.98, 0.85], [0.87, 1.6], [0.68, 2.4], [0.44, 3], [0.2, 3.3], [0.001, 3.38]], at = (k: number, up: number, q: number): [number, number, number] => { const p = 2 + 2.6 * Math.min(1, k), s = Math.sin(q), c = Math.cos(q), m = (Math.abs(s) ** p + Math.abs(c) ** p) ** (-1 / p); return [s * m * rx * k, y + up, c * m * rz * k]; };
  b.patch(cap.map(([k, up]) => Array.from({ length: n + 1 }, (_, j) => at(k, up, j / n * 6.283))), SURFACE.plain, i => i < 1 ? mix(WHITE, HONEY, 0.3) : tiles);
  // Cream spots sit half inside the cap.
  const spots: [number, number, number][] = [[0.985, 0.7, 0.2], [0.97, 0.9, 1.25], [0.985, 0.75, 2.3], [0.97, 0.9, 3.5], [0.985, 0.7, 4.5], [0.97, 0.9, 5.45], [0.79, 2, 0.75], [0.8, 1.95, 1.95], [0.78, 2.05, 3.1], [0.79, 2, 4.05], [0.8, 1.95, 5.1], [0.44, 2.98, 0.3], [0.42, 3.03, 2.5], [0.43, 3, 4.6]]; spots.forEach(([k, up, q], j) => { const p = at(k * 0.95, up - 0.12, q); ball(b, p[0], p[1], p[2], 0.42 + (j % 3) * 0.12, WHITE, SURFACE.plain, near ? 12 : 6); });
  b.tube([[-x * 0.5, y + 2.1, -z * 0.3], [-x * 0.5 - 0.1, y + 3.3, -z * 0.3], [-x * 0.5 - 0.28, y + 3.9, -z * 0.3]], [0.3, 0.26, 0.24], near ? 10 : 6, SURFACE.plain, timber); b.lathe(-x * 0.5 - 0.3, -z * 0.3, [[0.3, y + 3.84], [0.52, y + 3.9], [0.36, y + 4.2], [0.02, y + 4.34]], near ? 14 : 7, SURFACE.plain, tiles);
  // A small cap over the door on two stalks.
  for (const s of [-1, 1]) b.lathe(s * 1.25, z + 1.3, [[0.24, 0.12], [0.17, 0.5], [0.14, 2.2], [0.22, 2.62]], near ? 10 : 5, SURFACE.plain, WHITE); b.lathe(0, z + 0.62, [[1.1, 2.7], [1.68, 2.58], [1.74, 2.7], [1.5, 3.05], [0.9, 3.42], [0.02, 3.55]], near ? 24 : 10, SURFACE.plain, tiles); if (near) for (const [u, v, w] of [[-0.8, 3.24, 1.1], [0.55, 3.38, 1.0], [1.15, 3.1, 0.95]]) ball(b, u, v, z + w, 0.17, WHITE); pots(h, [2.7, 3.5, -3.1]); void random;
}
/** A flat roof with a garden, a parasol and a pergola before the door. */
function terraced(h: Cottage) {
  const { b, x, z, near, tiles, color, timber, random } = h, top = EAVES + 0.25; body(h, top); flatRoof(b, rectangle(-x - 0.1, -z - 0.1, x + 0.1, z + 0.1), top, SURFACE.painted, mix(color, WHITE, 0.4), 0.7);
  b.box(-x + 0.5, -x + 3.1, top, top + 2.25, -z + 0.5, -z + 2.9, SURFACE.painted, color); hatRoof(b, -x + 0.15, -x + 3.45, -z + 0.15, -z + 3.25, top + 2.25, 1.5, tiles, WHITE, near); b.tube([[2, top, -0.2], [2, top + 2.3, -0.2]], [0.05, 0.05], 6, SURFACE.plain, WHITE); b.lathe(2, -0.2, [[1.5, top + 1.75], [1.52, top + 1.8], [0.9, top + 2.2], [0.05, top + 2.5]], near ? 16 : 8, SURFACE.plain, tiles);
  for (const s of [-1, 1]) for (const d of [0.1, PORCH - 0.25]) b.box(s * 1.75 - 0.09, s * 1.75 + 0.09, 0.12, 2.7, z + d - 0.09, z + d + 0.09, SURFACE.plain, timber, 'flrk'); for (const s of [-1, 1]) b.box(s * 1.75 - 0.08, s * 1.75 + 0.08, 2.7, 2.86, z, z + PORCH + 0.1, SURFACE.plain, timber, 'ftblrk');
  for (let d = 0.12; d < PORCH; d += near ? 0.36 : 0.72) b.box(-2.05, 2.05, 2.86, 2.96, z + d, z + d + 0.1, SURFACE.plain, timber, 'ftblrk'); if (!near) { for (let u = -x + 1; u < x; u += 2.1) ball(b, u, top + 0.75, z - 0.45, 0.62, rgb(0x86b956), SURFACE.plain, 6); return; }
  for (let u = -x + 0.8; u < x; u += 1.05) shrub(b, u, z - 0.5, top + 0.3, 0.5, random, 6); for (const [u, v] of [[-1.6, 2.94], [1.1, 2.94], [0, 2.94]]) { b.lathe(u, z + 1.2, [[0.05, v - 0.35], [0.24, v - 0.1], [0.3, v + 0.12], [0.05, v + 0.25]], 8, SURFACE.plain, rgb(0x86b956)); blossoms(b, u, z + 1.2, v - 0.05, 0.3, 8, random, 0.06); }
  b.lathe(2, -0.2, [[0.5, top + 0.66], [0.52, top + 0.7], [0.1, top + 0.72]], 12, SURFACE.plain, WHITE); b.lathe(2, -0.2, [[0.3, top + 0.05], [0.06, top + 0.15], [0.06, top + 0.68]], 8, SURFACE.plain, WHITE); for (const s of [-1, 1]) b.lathe(2 + s * 0.95, -0.2, [[0.26, top + 0.05], [0.26, top + 0.42], [0.02, top + 0.44]], 10, SURFACE.plain, PETALS[Math.floor(random() * PETALS.length)]);
  eye(b, new Frame(-x + 0.5, -z + 2.9, 1, 0), 1.3, top + 1.35, 0.38); pots(h, [-3.6, -2.9, 2.6, 3.4]);
}
/** A roof that comes down almost to the grass. */
function tent(h: Cottage) {
  const { b, x, z, near, tiles, color, timber, door, stone, random } = h, low = 0.9, wood = mix(HONEY, color, 0.45), f = new Frame(-x, z, 1, 0), g = new Frame(-x, z + 0.14, 1, 0);
  b.box(-x - 0.12, x + 0.12, 0, 0.12, z, z + PORCH, SURFACE.plaza, WHITE); b.box(-1.15, 1.15, 0, 0.06, z + PORCH, z + PORCH + 0.4, SURFACE.plaza, WHITE); b.box(-x, x, 0, low + 0.06, -z, z, SURFACE.oak, wood, h.open ? 'lrk' : 'flrk'); if (h.open) { for (const [a, e] of [[0, x - DOORWAY.half], [x + DOORWAY.half, x * 2]]) b.panel(f, a, e, 0, low + 0.06, 0, SURFACE.oak, wood); passage(b, g, x, -0.12, -0.14 - DOORWAY.wall); } gableRoof(b, -x, x, -z, z, low, 6.2, tiles, SURFACE.oak, wood, near, 0.5, h.open ? [DOORWAY.half, DOORWAY.top] : undefined); chimney(b, x * 0.5, -z * 0.35, 2.6, 5.7, mix(stone, WHITE, 0.2), near);
  hatRoof(b, -1.35, 1.35, z - 0.2, z + 1.25, 2.72, 0.75, tiles, WHITE, near); for (const s of [-1, 1]) b.lathe(s * 1.12, z + 1, [[0.17, 0.12], [0.12, 0.4], [0.1, 2.3], [0.17, 2.7]], near ? 10 : 5, SURFACE.plain, WHITE); if (!near) { b.panel(f, x - 0.7, x + 0.7, 0.12, 2.4, 0.03, SURFACE.plain, door); for (const s of [-1, 1]) b.panel(f, x + s * 2.05 - 0.45, x + s * 2.05 + 0.45, 0.95, 2.15, 0.03, SURFACE.glass, rgb(0x9fd3e2)); b.panel(f, x - 0.5, x + 0.5, 3.75, 4.9, 0.03, SURFACE.glass, rgb(0x9fd3e2)); return; }
  entrance(b, g, x, random, door, h.open); for (const s of [-1, 1]) nook(b, f, x + s * 2.15, 0.48, 0.95, 2.25, random, tiles); nook(b, f, x, 0.52, 3.75, 5.05, random, tiles); b.block(f, 0.9, 2 * x - 0.9, 2.62, 2.8, 0, 0.1, SURFACE.plain, timber); for (const [a, e] of h.open ? [[-0.06, x - 0.84], [x + 0.84, 2 * x + 0.06]] : [[-0.06, 2 * x + 0.06]]) b.block(f, a, e, 0, 0.5, 0, 0.1, SURFACE.sidewalk, mix(stone, WHITE, 0.6)); pots(h, [-3.5, 3.4]);
  const back = new Frame(x, -z, -1, 0); nook(b, back, x, 0.52, 3.75, 5.05, random);
}
/** Two bays with their own gables on both sides of the door. */
function twins(h: Cottage) {
  const { b, x, z, near, tiles, color, stone, timber, random, door } = h, half = 1.35, out = z + 0.75, pale = mix(color, WHITE, 0.4); body(h, EAVES); hatRoof(b, -x - 0.6, x + 0.6, -z - 0.6, z + 0.5, EAVES - 0.04, 2.9, tiles, WHITE, near); chimney(b, 0, -z * 0.45, EAVES + 1, EAVES + 3.5, mix(stone, WHITE, 0.2), near);
  for (const s of [-1, 1]) {
    const c = s * (x - half - 0.12), sides = edges(rectangle(c - half, z - 0.4, c + half, out)); sides.forEach(({ frame, length }, k) => { if (k === 2) return; if (near && !k) wall(b, frame, length, 0, 1, { surface: SURFACE.painted, color: pale, bay: 2.6, width: 1.5, sill: 0.9, head: 2.4, trim: WHITE, flowers: 1, shutters: undefined }, random, EAVES); else b.panel(frame, 0, length, 0, EAVES, 0, near ? SURFACE.painted : SURFACE.farPunched, pale); if (near) { b.block(frame, -0.08, length + 0.08, 0, 0.5, 0, 0.1, SURFACE.sidewalk, mix(stone, WHITE, 0.6)); b.block(frame, -0.1, length + 0.1, 0.5, 0.6, 0, 0.13, SURFACE.plain, WHITE); } });
    gableRoof(b, c - half, c + half, z - 2.4, out, EAVES, 1.75, tiles, SURFACE.painted, pale, near, 0.34); if (near) { const f = new Frame(c - half, out, 1, 0); eye(b, f, half, EAVES + 0.62, 0.27); b.block(f, 0, half * 2, EAVES - 0.08, EAVES + 0.1, 0, 0.09, SURFACE.plain, timber); }
  }
  porch(h, false, 1.3); pots(h, [-1.05, 1.05]); void door;
}
/** A tall front whose top swings up like a bell. */
function belled(h: Cottage) {
  const { b, x, z, near, tiles, color, stone, random } = h, top = EAVES + 0.35, f = new Frame(-x, z + 0.02, 1, 0); body(h, top); saddleRoof(b, -x - 0.35, x + 0.35, [[z - 0.05, top], [0, top + 2]], [[-z - 0.5, top - 0.18], [0, top + 2]], tiles, WHITE, near, 0.2); bellGable(b, f, x * 2, top, 2.75, SURFACE.painted, color, near);
  for (const s of [-1, 1]) { const g = s > 0 ? new Frame(x, z, 0, -1) : new Frame(-x, -z, 0, 1); b.face(s > 0 ? [g.at(0, top, 0), g.at(z * 2, top, 0), g.at(z, top + 1.95, 0)] : [g.at(0, top, 0), g.at(z * 2, top, 0), g.at(z, top + 1.95, 0)], SURFACE.painted, color); }
  chimney(b, -x * 0.5, -z * 0.3, top + 0.8, top + 2.9, mix(stone, WHITE, 0.2), near); porch(h); if (!near) return; for (const s of [-1, 1]) nook(b, f, x + s * 2.1, 0.36, top + 0.32, top + 1.2, random, null); b.block(f, -0.08, x * 2 + 0.08, top - 0.1, top + 0.1, 0, 0.14, SURFACE.plain, WHITE); pots(h, [-3.5, 3.5, 2.8]);
}

/** Every shape a small house can have. Which one a plot gets is decided by its number, so that all players see the same street. */
const SHAPES = [veranda, gabled, hatted, towered, mushroom, terraced, tent, twins, belled, threeBays, cabin, glassHouse, keep, barn] as const;
/** What an owner can choose from, in the order of SHAPES; choice 0 is the house as it was handed over. */
export const HOUSE_MODELS = ['Như ban đầu', 'Hiên dài', 'Đầu hồi nhọn', 'Mái nón', 'Tháp tròn', 'Cây nấm', 'Vườn trên mái', 'Mái lều', 'Hai chái', 'Chuông', 'Ba gian', 'Nhà gỗ', 'Nhà kính', 'Lâu đài nhỏ', 'Nhà kho đỏ'] as const;
const GIVEN = 9;
/** The one whose front door stands a little before its wall. */ export const TENT = SHAPES.indexOf(tent);
export const COTTAGE_SHAPES = GIVEN;
export const shapeOf = (seed: number) => (Math.imul(seed ^ (seed >>> 13), 0x5bd1e995) >>> 16) % GIVEN;
export const modelOf = (i: { seed: number; house?: number }) => i.house ? i.house - 1 : shapeOf(i.seed);
/** The first home of every newcomer: one storey, a front door in the middle, paint chosen by the owner. */
export function cottage(b: Builder, i: BuildingInfo, near: boolean, random: Random) {
  const f = i.footprint, any = [random(), random()], color = HOME_WALLS[i.wall ?? Math.floor(any[0] * 8)];
  SHAPES[modelOf(i)]({ b, x: (f.x1 - f.x0) / 2, z: (f.z1 - f.z0) / 2, near, random, open: i.open, color, tiles: HOME_ROOFS[i.roof ?? Math.floor(any[1] * 4)], door: HOME_DOORS[i.door ?? 0], timber: mix(HONEY, COCOA, 0.25), stone: mix(color, rgb(0xb98a68), 0.6) });
}
