import type { Builder, V3 } from './builder';
import { DARK } from './facade';
import { SURFACE } from './material';
import { mix, randomFrom, rgb, type Lot, type Rect } from './types';

/** What grows on a field this season: seedlings in water, green rice, ripe rice, or ploughed ground under water. */
export type Crop = 'young' | 'green' | 'ripe' | 'bare';
const CROPS: Crop[] = ['green', 'green', 'ripe', 'young', 'green', 'ripe', 'bare'];
/** The same field always has the same crop. */
export const cropOf = (l: Lot): Crop => CROPS[numberOf(l.code) % CROPS.length];
const numberOf = (code: string) => { let h = 7; for (const c of code) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h >>> 3; };
const BUND = 0.55, STRAW = rgb(0xf2cd74);
/** Height of the painted canopy above the ground, and its colour, for a field seen from afar. */
const CANOPY: Record<Crop, { y: number; color: ReturnType<typeof rgb> }> = { young: { y: 0.1, color: rgb(0xb9ecdf) }, green: { y: 0.3, color: rgb(0xb8dc6c) }, ripe: { y: 0.34, color: rgb(0xffdc7a) }, bare: { y: 0.1, color: rgb(0xa9e3ea) } };
/** The part of a field where rice stands, inside its earth walls. */
export const paddy = (r: Rect): Rect => ({ x0: r.x0 + BUND * 2, x1: r.x1 - BUND * 2, z0: r.z0 + BUND * 2, z1: r.z1 - BUND * 2 });

/** A field: earth walls all round, water or rice inside, and straw left over from the harvest. */
export function field(b: Builder, l: Lot, ground: number) {
  const r = l.bounds, p = paddy(r), crop = cropOf(l), { y, color } = CANOPY[crop], wet = crop === 'young' || crop === 'bare', random = randomFrom(numberOf(l.code)), top = ground + 0.26, green = rgb(0xc4d6a0), at = ground + y;
  const side = (a: readonly [number, number], c: readonly [number, number], ai: readonly [number, number], ci: readonly [number, number], am: readonly [number, number], cm: readonly [number, number]) => { const v = (q: readonly [number, number], h: number): V3 => [q[0], h, q[1]]; b.face([v(a, ground + 0.02), v(c, ground + 0.02), v(cm, top), v(am, top)], SURFACE.grass, green); b.face([v(am, top), v(cm, top), v(ci, ground), v(ai, ground)], SURFACE.grass, green); };
  const ring = (d: number): [number, number][] => [[r.x0 + d, r.z1 - d], [r.x1 - d, r.z1 - d], [r.x1 - d, r.z0 + d], [r.x0 + d, r.z0 + d]], outer = ring(0), crest = ring(BUND), inner = ring(BUND * 2); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; side(outer[k], outer[j], inner[k], inner[j], crest[k], crest[j]); }
  const flat = (q: Rect, h: number, s: Parameters<Builder['face']>[1], c: ReturnType<typeof rgb>) => b.face([[q.x0, h, q.z1], [q.x1, h, q.z1], [q.x1, h, q.z0], [q.x0, h, q.z0]], s, c);
  flat(p, at, wet ? SURFACE.carGlass : SURFACE.grass, color);
  // Seedlings in rows, standing in the water.
  if (crop === 'young') for (let z = p.z0 + 1.2; z < p.z1 - 0.9; z += 2.2) flat({ x0: p.x0 + 0.8, x1: p.x1 - 0.8, z0: z, z1: z + 0.75 }, at + 0.07, SURFACE.grass, rgb(0xe6f7c4));
  if (!wet) { const v = (q: [number, number], h: number): V3 => [q[0], h, q[1]]; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; b.face([v(inner[k], ground), v(inner[j], ground), v(inner[j], at), v(inner[k], at)], SURFACE.grass, mix(color, DARK, 0.2)); } }
  if (crop === 'ripe' && random() < 0.7) straw(b, r.x0 + 4 + random() * (r.x1 - r.x0 - 8), r.z0 + 3.2, ground, 1.5 + random() * 0.5); if (crop !== 'bare' && random() < 0.3) scarecrow(b, (p.x0 + p.x1) / 2 + random() * 8, (p.z0 + p.z1) / 2, ground);
}
/** A stack of rice straw around a pole. */
export function straw(b: Builder, x: number, z: number, y: number, r: number) { b.lathe(x, z, [[r * 0.86, y], [r, y + r * 0.5], [r * 0.98, y + r * 1.1], [r * 0.72, y + r * 1.6], [r * 0.3, y + r * 1.98], [0.06, y + r * 2.1]], 18, SURFACE.grass, STRAW); b.tube([[x, y + r * 2, z], [x, y + r * 2.5, z]], [0.05, 0.04], 6, SURFACE.wood, rgb(0x8a6a48)); }
function scarecrow(b: Builder, x: number, z: number, y: number) {
  const wood = rgb(0x8a6a48); b.tube([[x, y, z], [x, y + 1.75, z]], [0.035, 0.03], 6, SURFACE.wood, wood); b.tube([[x - 0.75, y + 1.3, z], [x + 0.75, y + 1.34, z]], [0.028, 0.028], 6, SURFACE.wood, wood);
  b.tube([[x, y + 0.75, z], [x, y + 1.05, z], [x, y + 1.42, z]], [0.24, 0.19, 0.12], 10, SURFACE.plain, rgb(0x8d4a3c)); for (const s of [-1, 1]) b.tube([[x + s * 0.1, y + 1.34, z], [x + s * 0.66, y + 1.3, z]], [0.1, 0.12], 8, SURFACE.plain, rgb(0x8d4a3c)); b.lathe(x, z, [[0.02, y + 1.46], [0.13, y + 1.56], [0.12, y + 1.72], [0.02, y + 1.8]], 10, SURFACE.plain, STRAW); b.lathe(x, z, [[0.34, y + 1.7], [0.18, y + 1.82], [0.02, y + 1.95]], 14, SURFACE.plain, rgb(0xe3cf95));
}
