import { BED_STEP, BEDS, bedRow, bedsOf } from './beds';
import { Builder, FLAT, Frame, type V3 } from './builder';
import { PORCH } from './cottage';
import { bedFrame, CROPS, plants, scarecrow, wateringCan, wetSoil, type Pen } from './crops';
import { FRAME, shrub, WHITE, type Random } from './facade';
import { SURFACE } from './material';
import { blossoms, COCOA, hatRoof, HONEY } from './story';
import { mix, rgb, type Lot, type Rect, type Rgb } from './types';

/** Half the opening for the car, half the opening for people, and where the fence stands: its inner side, measured from the edge of the plot. */
const OPEN = 1.55, GATE = 0.95, EDGE = 0.35, THICK = 0.16, STONE = rgb(0xf0d9ba), PAVING = rgb(0xd9bd98), GOLD = rgb(0xf0bf4c);
/** How high the name of the owner hangs over the gate, and how large it is. */
export const NAME_BOARD = { y: 2.17, wide: 2.24, high: 0.6, out: 0.17 };

/** Where a car drives onto a small plot: the middle of the free strip beside the house. */
export function driveway(lot: Lot) { const f = lot.building!.footprint, left = f.x0 - lot.bounds.x0, right = lot.bounds.x1 - f.x1; return right > left ? f.x1 + right / 2 : f.x0 - left / 2; }
/** The fence along the street, with openings for the gate and the drive. */
function streetSide(lot: Lot): Rect[] {
  const f = lot.building!.footprint, b = lot.bounds, gate = (f.x0 + f.x1) / 2, drive = driveway(lot), z0 = lot.building!.facing > 0 ? b.z1 - EDGE - THICK : b.z0 + EDGE;
  return [[b.x0 + EDGE, gate - GATE], [gate + GATE, b.x1 - EDGE]].flatMap(([a, c]) => drive > a && drive < c ? [[a, drive - OPEN], [drive + OPEN, c]] : [[a, c]]).filter(([a, c]) => c - a > 0.12).map(([x0, x1]) => ({ x0, x1, z0, z1: z0 + THICK }));
}
/** The fence round the whole plot of a cottage: the street, both sides and the back; last the row of vegetable beds. The same rule as WorldMap.Fence on the server. */
export function fences(lot: Lot): Rect[] {
  const b = lot.bounds, up = lot.building!.facing > 0, out = EDGE - THICK, back = up ? b.z0 + out : b.z1 - EDGE, z0 = up ? back : b.z0 + EDGE, z1 = up ? b.z1 - EDGE : back + THICK;
  return [...streetSide(lot), { x0: b.x0 + out, x1: b.x0 + EDGE, z0, z1 }, { x0: b.x1 - EDGE, x1: b.x1 - out, z0, z1 }, { x0: b.x0 + out, x1: b.x1 - out, z0: back, z1: back + THICK }, bedRow(lot)];
}

type Look = 'pickets' | 'rails' | 'hedge';
/** A trimmed hedge with a wavy top, as one soft sheet. */
function hedge(b: Builder, f: Frame, length: number, random: Random) {
  const n = Math.max(2, Math.round(length / 0.7)), dark = rgb(0x4f8447), green = rgb(0x7db463), light = rgb(0xb9d873), bulge = Array.from({ length: n + 1 }, () => 0.85 + random() * 0.3);
  const line: [number, number][] = [[0.17, 0.02], [0.27, 0.4], [0.24, 0.78], [0.1, 0.98], [-0.1, 0.98], [-0.24, 0.78], [-0.27, 0.4], [-0.17, 0.02]];
  b.patch(line.map(([d, y], i) => Array.from({ length: n + 1 }, (_, j) => f.at(j / n * length, y * (i > 1 && i < 6 ? 0.92 + 0.16 * (bulge[j] - 0.85) / 0.3 : 1), d * bulge[(j + i) % (n + 1)]) as V3)), SURFACE.plain, i => i === 0 || i === 7 ? dark : i === 3 || i === 4 ? light : i === 1 || i === 6 ? mix(dark, green, 0.6) : green);
}
/** One straight piece of fence. fine: the side towards the street, which everybody passes; the other sides are a little plainer. */
function piece(b: Builder, f: Frame, length: number, look: Look, paint: Rgb, random: Random, fine: boolean) {
  const low = fine ? 0.3 : 0.16; b.block(f, 0, length, 0, low, -0.08, 0.08, SURFACE.sidewalk, STONE, fine ? 'ftlrk' : 'ftk'); if (fine) b.block(f, -0.02, length + 0.02, low, low + 0.07, -0.12, 0.12, SURFACE.plain, WHITE, 'ftlrk');
  if (look === 'hedge') { if (!fine) hedge(b, f, length, random); else for (let u = 0.2; u < length - 0.1; u += 0.36) { const p = f.at(u, 0, 0); shrub(b, p[0], p[2], 0.32, 0.31 + random() * 0.05, random, 3); } return; }
  const wood = look === 'pickets', rail = wood ? mix(paint, HONEY, 0.18) : paint;
  if (fine) {
    // Pickets with round tops, or slim rails with little balls.
    const step = wood ? 0.23 : 0.2; for (let u = 0.1; u < length - 0.06; u += step) {
      const w = wood ? 0.075 : 0.022, top = 0.9 + (wood ? 0.05 * Math.sin(u * 5) : 0); b.block(f, u - w, u + w, 0.37, top, -0.025, 0.025, SURFACE.plain, paint, 'flrk');
      if (!wood) { const p = f.at(u, 0, 0); b.lathe(p[0], p[2], [[0.02, top], [0.045, top + 0.04], [0.01, top + 0.08]], 6, SURFACE.plain, GOLD); continue; }
      for (const d of [0.025, -0.025]) { const cap = Array.from({ length: 5 }, (_, k) => { const q = k / 4 * Math.PI; return f.at(u + Math.cos(q) * w, top + Math.sin(q) * w, d); }); b.face(d > 0 ? cap : cap.reverse(), SURFACE.plain, paint); }
    }
    for (const y of [0.48, 0.74]) b.block(f, 0, length, y, y + 0.07, -0.05, -0.02, SURFACE.plain, rail, 'ftbk'); return;
  }
  // Broad boards or three rails between posts with caps.
  const n = Math.max(1, Math.round(length / 2.6)); for (let k = 0; k <= n; k++) { const u = k / n * length, p = f.at(u, 0, 0); b.block(f, u - 0.075, u + 0.075, 0, 1.02, -0.075, 0.075, SURFACE.plain, paint, 'flrk'); b.lathe(p[0], p[2], [[0.13, 1.02], [0.13, 1.07], [0.015, 1.17]], 4, SURFACE.plain, wood ? WHITE : GOLD); }
  if (wood) { const step = length / Math.round(length / 0.37); for (let u = step / 2; u < length; u += step) { const w = 0.105, top = 0.84 + 0.04 * Math.sin(u * 3), board = [[-w, 0.2], [w, 0.2], [w, top], [w * 0.5, top + 0.075], [-w * 0.5, top + 0.075], [-w, top]]; b.face(board.map(([du, y]) => f.at(u + du, y, 0.05)), SURFACE.plain, paint); b.face(board.map(([du, y]) => f.at(u - du, y, 0.03)), SURFACE.plain, paint); } }
  for (const y of wood ? [0.36, 0.68] : [0.32, 0.58, 0.84]) b.block(f, 0, length, y, y + (wood ? 0.09 : 0.07), wood ? -0.03 : -0.03, 0.03, SURFACE.plain, rail, 'ftbk');
}
/** A wing of a gate that stands open: boards on two rails, from its hinge into the yard. */
function wing(b: Builder, x: number, z: number, length: number, paint: Rgb) {
  const f = new Frame(x, z, 0, -1), n = Math.round(length / 0.19); for (let k = 0; k < n; k++) { const u = (k + 0.5) * length / n, top = 0.84 + 0.12 * Math.sin((k + 0.5) / n * Math.PI); b.block(f, u - 0.07, u + 0.07, 0.12, top, -0.02, 0.02, SURFACE.plain, paint, 'ftlrk'); } for (const y of [0.26, 0.62]) b.block(f, 0, length, y, y + 0.08, -0.045, 0.045, SURFACE.plain, mix(paint, HONEY, 0.25), 'ftblrk');
}

/** The strokes of the figures 0 to 9 in a box as wide as 0.62 and as high as 1. */
const bow = (x: number, y: number, rx: number, ry: number, from: number, to: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, k) => { const q = (from + (to - from) * k / n) * Math.PI / 180; return [x + Math.cos(q) * rx, y + Math.sin(q) * ry]; });
const FIGURES: readonly (readonly [number, number][])[][] = [
  [bow(0.31, 0.5, 0.25, 0.43, 90, 450, 14)], [[[0.14, 0.76], [0.36, 0.93], [0.36, 0.07]]], [[...bow(0.31, 0.68, 0.23, 0.25, 165, -30, 7), [0.09, 0.07], [0.55, 0.07]]], [[...bow(0.29, 0.71, 0.21, 0.22, 150, -90, 7), ...bow(0.29, 0.29, 0.25, 0.22, 90, -150, 7)]], [[[0.46, 0.07], [0.46, 0.93], [0.07, 0.3], [0.58, 0.3]]],
  [[[0.53, 0.93], [0.15, 0.93], [0.11, 0.55], ...bow(0.3, 0.34, 0.25, 0.27, 115, -145, 8)]], [[[0.47, 0.93], [0.2, 0.6], ...bow(0.31, 0.31, 0.23, 0.24, 160, -200, 11)]], [[[0.08, 0.93], [0.55, 0.93], [0.24, 0.07]]], [bow(0.31, 0.72, 0.19, 0.2, 90, 450, 10), bow(0.31, 0.29, 0.24, 0.22, 90, 450, 10)], [[...bow(0.31, 0.69, 0.23, 0.24, 340, -20, 11), [0.42, 0.4], [0.15, 0.07]]],
];
/** Figures painted on a wall. c: their middle, y: their foot. */
function figures(b: Builder, f: Frame, text: string, c: number, y: number, high: number, d: number, color: Rgb) {
  const t = 0.075, wide = 0.7, start = c - (text.length * wide - 0.08) / 2 * high, at = (k: number, p: readonly [number, number]) => f.at(start + (k * wide + p[0]) * high, y + p[1] * high, d);
  [...text].forEach((digit, k) => { for (const line of FIGURES[+digit] ?? []) for (let i = 0; i + 1 < line.length; i++) { const [p, q] = [line[i], line[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l * t, (q[1] - p[1]) / l * t]; b.face([[p[0] - u[0] * 0.6 + u[1], p[1] - u[1] * 0.6 - u[0]], [q[0] + u[0] * 0.6 + u[1], q[1] + u[1] * 0.6 - u[0]], [q[0] + u[0] * 0.6 - u[1], q[1] + u[1] * 0.6 + u[0]], [p[0] - u[0] * 0.6 - u[1], p[1] - u[1] * 0.6 + u[0]]].map(r => at(k, r as [number, number])), SURFACE.plain, color); } });
}
/** The blue plate with the number of the house. */
function plate(b: Builder, f: Frame, text: string, y: number) {
  const w = 0.17 + text.length * 0.085, round = (w1: number, h1: number, d: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([sx, sy], k) => [0, 1, 2].map(j => { const q = (k * 90 - 180 + j * 45) * Math.PI / 180, r = 0.06; return f.at(sx * (w1 - r) + Math.cos(q) * r, y + sy * (h1 - r) + Math.sin(q) * r, d); }));
  b.block(f, -w, w, y - 0.17, y + 0.17, 0, 0.025, SURFACE.plain, WHITE, 'tblr'); b.face(round(w + 0.025, 0.195, 0.026), SURFACE.plain, WHITE); b.face(round(w, 0.17, 0.03), SURFACE.plain, rgb(0x2f6fb5)); figures(b, f, text, 0, y - 0.125, 0.25, 0.034, WHITE);
}
/** The way in for people: posts with the number of the house and a letterbox. Over the gate of a player hangs a little roof, where City puts the board with their name. */
function gate(b: Builder, lot: Lot, z: number, tiles: Rgb, paint: Rgb) {
  const own = !!lot.building!.owner, timber = mix(HONEY, COCOA, 0.15), face = z + (own ? 0.17 : 0.15);
  for (const s of [-1, 1]) {
    const u = s * GATE; if (!own) { post(b, u, z, 1.22, 0.15); continue; }
    b.box(u - 0.17, u + 0.17, 0, 0.62, z - 0.17, z + 0.17, SURFACE.sidewalk, STONE); b.box(u - 0.21, u + 0.21, 0.62, 0.7, z - 0.21, z + 0.21, SURFACE.plain, WHITE); b.lathe(u, z, [[0.13, 0.7], [0.1, 0.84], [0.095, 2.2], [0.15, 2.36], [0.15, 2.48]], 10, SURFACE.plain, WHITE); b.tube([[u, 1.72, z], [u - s * 0.2, 2.1, z], [u - s * 0.5, 2.42, z]], [0.05, 0.05, 0.05], 6, SURFACE.plain, timber);
  }
  if (own) {
    b.box(-1.36, 1.36, 2.42, 2.56, z - 0.09, z + 0.09, SURFACE.plain, timber, 'ftblrk'); hatRoof(b, -1.72, 1.72, z - 0.62, z + 0.62, 2.56, 0.62, tiles, WHITE); const { y, wide, high, out } = NAME_BOARD;
    b.box(-wide / 2 + 0.04, wide / 2 - 0.04, y - high / 2 + 0.03, y + high / 2 - 0.03, z + 0.1, z + out - 0.01, SURFACE.plain, timber, 'tblrk'); for (const u of [-0.8, 0.8]) b.box(u - 0.02, u + 0.02, y + high / 2 - 0.05, 2.5, z + 0.1, z + 0.13, SURFACE.plain, GOLD, 'flr');
  }
  plate(b, new Frame(GATE, face, 1, 0), lot.number, own ? 1.18 : 0.9); wing(b, -GATE + (own ? 0.1 : 0.15) + 0.03, z - 0.1, 0.86, paint);
  // A letterbox like a little house.
  b.box(-1.1, -0.8, own ? 1.0 : 0.78, own ? 1.22 : 1.0, z + 0.12, z + 0.35, SURFACE.plain, rgb(0xe2604a), 'ftblr'); b.lathe(-0.95, z + 0.235, [[0.2, own ? 1.22 : 1.0], [0.02, own ? 1.36 : 1.14]], 4, SURFACE.plain, WHITE); b.box(-1.03, -0.87, own ? 1.13 : 0.91, own ? 1.15 : 0.93, z + 0.35, z + 0.355, SURFACE.plain, COCOA, 'f');
}
/** A stone post with a cap and a ball. */
function post(b: Builder, u: number, z: number, h: number, w: number) { b.box(u - w, u + w, 0, h, z - w, z + w, SURFACE.sidewalk, STONE); b.box(u - w - 0.05, u + w + 0.05, h, h + 0.09, z - w - 0.05, z + w + 0.05, SURFACE.plain, WHITE); b.lathe(u, z, [[w * 0.5, h + 0.09], [w * 0.85, h + 0.2], [w * 0.5, h + 0.32], [0.01, h + 0.36]], 8, SURFACE.plain, WHITE); }

/** The ground of a plot as seen from the house, whose middle is 0,0 and which looks along +z: the inner sides of the fence. */
export function yardOf(lot: Lot) {
  const i = lot.building!, f = i.footprint, b = lot.bounds, up = i.facing > 0, cx = (f.x0 + f.x1) / 2, half = (f.z1 - f.z0) / 2;
  return { left: (up ? b.x0 - cx : cx - b.x1) + EDGE, right: (up ? b.x1 - cx : cx - b.x0) - EDGE, front: half + (up ? b.z1 - f.z1 : f.z0 - b.z0) - EDGE, back: -half - (up ? f.z0 - b.z0 : b.z1 - f.z1) + EDGE, half };
}
const SHIRTS = [0x6fa8d8, 0xe87f6b, 0x8fbf6a, 0xe8b24a].map(rgb);
/** The vegetable beds along the back fence. What grows at the houses of players is drawn by Gardens; neighbours always have something in theirs. */
function kitchenGarden(b: Builder, lot: Lot, random: Random) {
  const f = lot.building!.footprint, up = lot.building!.facing > 0, cx = (f.x0 + f.x1) / 2, row = bedsOf(lot), middle = up ? row.middle - cx : cx - row.middle, z = yardOf(lot).back + 0.9, own = !!lot.starter, pen: Pen = { b, random, s: 1, fine: own };
  for (let k = 0; k < BEDS; k++) { const x = middle + (k - 2.5) * BED_STEP; bedFrame(pen, x, z); if (own || random() < 0.2) continue; if (random() < 0.6) wetSoil(pen, x, z); plants(pen, CROPS[Math.floor(random() * CROPS.length)], 1 + Math.floor(random() * 3), x, z); }
  if (own || random() < 0.4) scarecrow(pen, middle, z, SHIRTS[Math.floor(random() * SHIRTS.length)]); wateringCan(b, middle + (random() < 0.5 ? -1 : 1) * BED_STEP * 2, 0.02, z + 0.3);
}
/** Fence, gate, path and front garden of a cottage. */
export function cottageYard(b: Builder, lot: Lot, tiles: Rgb, random: Random) {
  const i = lot.building!, f = i.footprint, cx = (f.x0 + f.x1) / 2, up = i.facing > 0, { left, right, front: street, back, half: z } = yardOf(lot), x = (f.x1 - f.x0) / 2, by = random() < 0.5, look: Look = i.fence === 3 ? 'hedge' : (i.fence ? i.fence === 1 : by) ? 'pickets' : 'rails', paint = look === 'rails' ? FRAME : WHITE, line = street - THICK / 2;
  // The wider side of the plot is the drive: an opening in the fence and two strips of paving, where Garage.Yard on the server parks the car.
  const drive = driveway(lot), at = up ? drive - cx : cx - drive, open = OPEN, runs = streetSide(lot).map(r => up ? [r.x0 - cx, r.x1 - cx] : [cx - r.x1, cx - r.x0]);
  for (const s of [-1, 1]) for (let p = street + 0.2; p > street - 7.6; p -= 0.86) b.block(FLAT, at + s * 0.72 - 0.27, at + s * 0.72 + 0.27, 0.05, 0.066, p - 0.8, p, SURFACE.plain, mix(STONE, PAVING, random() * 0.6));
  for (const s of [-1, 1]) { const u = at + s * (open + 0.1); if (u > left - 0.1 && u < right + 0.1) { post(b, u, line, 0.95, 0.13); wing(b, u - s * 0.16, line - 0.1, 1.42, look === 'rails' ? mix(HONEY, COCOA, 0.2) : paint); } }
  for (const [a, c] of runs) piece(b, new Frame(a, line, 1, 0), c - a, look, paint, random, true);
  const t = THICK / 2, long = street - back; piece(b, new Frame(left - t, back, 0, 1), long, look, paint, random, false); piece(b, new Frame(right + t, street, 0, -1), long, look, paint, random, false); piece(b, new Frame(right, back - t, -1, 0), right - left, look, paint, random, false);
  for (const u of [left - t, right + t]) for (const v of [line, back - t]) post(b, u, v, 1.02, 0.12);
  gate(b, lot, line, tiles, look === 'rails' ? mix(HONEY, COCOA, 0.2) : paint); kitchenGarden(b, lot, random);
  for (let p = z + PORCH + 0.6; p < street - 0.4; p += 0.62) { const w = 0.5 - random() * 0.08, o = (random() - 0.5) * 0.1; b.face(Array.from({ length: 12 }, (_, k) => { const q = -k / 12 * 6.283; return [o + Math.cos(q) * w, 0.068, p + Math.sin(q) * 0.25] as const; }), SURFACE.plain, mix(STONE, PAVING, random() * 0.6)); }
  for (const [a, c] of [[left + 0.4, -1.45], [1.45, right - 0.4]]) for (let u = a; u < c; u += 0.62) if (Math.abs(u - at) > open + 0.4) shrub(b, u, street - 0.68 + random() * 0.12, 0.03, 0.3 + random() * 0.1, random, random() < 0.6 ? 6 : 0);
  // Flower bed along the veranda and a round water jar at the corner.
  for (const s of [-1, 1]) for (let u = 1.6; u < x; u += 0.55) { const px = s * u, pz = z + PORCH + 0.42, r = 0.24 + random() * 0.05; shrub(b, px, pz, 0.02, r, random); blossoms(b, px, pz, 0.03, r, 6, random, 0.062); }
  const jar = right - left > x * 2 + 3 && Math.abs(right) > Math.abs(left) ? x + 0.75 : -x - 0.75; b.lathe(jar, z - 1, [[0.24, 0], [0.42, 0.22], [0.46, 0.46], [0.34, 0.74], [0.38, 0.82], [0.3, 0.83]], 14, SURFACE.plain, rgb(0xc97a52)); b.lathe(jar, z - 1, [[0.38, 0.84], [0.33, 0.92], [0.06, 0.96], [0.08, 1.03], [0.01, 1.06]], 14, SURFACE.plain, HONEY);
}
