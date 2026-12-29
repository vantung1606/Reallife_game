import { Frame } from './builder';
import { body, EAVES, PORCH, type Cottage } from './cottage';
import { eye, nook, turret } from './cottages';
import { edges, flatRoof, planter, rectangle, shrub, WHITE } from './facade';
import { SURFACE } from './material';
import { archFrame, ball, chimney, COCOA, gable, hatRoof, HONEY, PETALS, saddleRoof } from './story';
import { mix, rgb, type Rgb } from './types';

/** Models of small houses an owner can choose, besides the ones houses are handed over as. Same size, same rooms, same place of the door. */
const TEAK = rgb(0x9a5f3c), LOG = rgb(0xd49a62), STONE = rgb(0xcfc3b2), IRON = rgb(0x4a4f57);
type Line = readonly (readonly [number, number])[];
/** Both side walls under a saddle roof, along the line of the roof. */
function ends(h: Cottage, top: number, front: Line, rear: Line, surface: typeof SURFACE.painted | typeof SURFACE.oak, color: Rgb) {
  const { b, x, z } = h, sides = edges(rectangle(-x, -z, x, z)), line = [...front, ...rear.slice(0, -1).reverse()].filter(p => Math.abs(p[0]) < z).concat([[z, top], [-z, top]]).sort((p, q) => q[0] - p[0]);
  for (const k of [1, 3]) gable(b, sides[k].frame, top, line.map(([d, y]) => [k === 1 ? z - d : d + z, y + 0.1] as const), surface, color);
}

/** The old country house of three bays: a deep tiled roof that sweeps up at its corners, teak columns and slatted doors. */
export function threeBays(h: Cottage) {
  const { b, x, z, near, tiles, random } = h, out = z + PORCH - 0.22, peak = EAVES + 3.1, front: Line = [[z + PORCH + 0.55, EAVES - 0.5], [z + PORCH * 0.4, EAVES + 0.08], [z * 0.5, EAVES + 1.25], [0, peak]], rear: Line = [[-z - 0.75, EAVES - 0.2], [-z * 0.5, EAVES + 1.25], [0, peak]];
  body({ ...h, skin: { front: { shutters: TEAK, trim: TEAK, flowers: 0, width: 1.6 } } }); saddleRoof(b, -x - 0.75, x + 0.75, front, rear, tiles, mix(tiles, COCOA, 0.35), near, 0.2, 0.3); ends(h, EAVES, front, rear, SURFACE.painted, h.color);
  for (const u of [-x + 0.15, -1.55, 1.55, x - 0.15]) { b.lathe(u, out, [[0.26, 0.12], [0.28, 0.24], [0.17, 0.34], [0.15, 1.3], [0.13, EAVES - 0.62]], near ? 12 : 6, SURFACE.plain, TEAK); if (near) b.box(u - 0.07, u + 0.07, EAVES - 0.75, EAVES - 0.58, z, out + 0.3, SURFACE.oak, TEAK, 'ftblrk'); }
  b.box(-x - 0.1, x + 0.1, EAVES - 0.66, EAVES - 0.44, out - 0.09, out + 0.09, SURFACE.oak, TEAK, 'ftblrk'); if (!near) return;
  // The ends of the ridge and of the eaves curl up like waves.
  for (const s of [-1, 1]) { const rx = s * (x + 0.75); b.tube([[rx - s * 0.5, peak + 0.32, 0], [rx, peak + 0.5, 0], [rx + s * 0.3, peak + 0.85, 0], [rx + s * 0.22, peak + 1.12, 0], [rx + s * 0.02, peak + 1.05, 0]], [0.15, 0.14, 0.11, 0.08, 0.05], 8, SURFACE.plain, mix(tiles, COCOA, 0.35)); for (const e of [front[0], rear[0]]) { const way = Math.sign(e[0]); b.tube([[rx - s * 0.25, e[1] + 0.22, e[0] - way * 0.1], [rx + s * 0.06, e[1] + 0.36, e[0] + way * 0.06], [rx + s * 0.22, e[1] + 0.66, e[0] + way * 0.16]], [0.12, 0.1, 0.04], 8, SURFACE.plain, mix(tiles, COCOA, 0.35)); } }
  ball(b, 0, peak + 0.5, 0, 0.2, rgb(0xf0c257), SURFACE.metal);
  // Slats between the columns, and a pair of lanterns.
  for (const s of [-1, 1]) for (let u = 1.85; u < x - 0.35; u += 0.24) b.box(s * u - 0.03, s * u + 0.03, EAVES - 1.12, EAVES - 0.66, out - 0.03, out + 0.03, SURFACE.oak, TEAK, 'flrk'); for (const s of [-1, 1]) b.box(s > 0 ? 1.7 : -x + 0.3, s > 0 ? x - 0.3 : -1.7, EAVES - 1.18, EAVES - 1.1, out - 0.05, out + 0.05, SURFACE.oak, TEAK, 'ftblrk');
  for (const s of [-1, 1]) { const u = s * 1.05; b.tube([[u, EAVES - 0.7, out], [u, EAVES - 0.95, out]], [0.012, 0.012], 4, SURFACE.plain, TEAK); b.lathe(u, out, [[0.06, EAVES - 1.42], [0.19, EAVES - 1.3], [0.21, EAVES - 1.16], [0.17, EAVES - 1.02], [0.06, EAVES - 0.94]], 12, SURFACE.lamp, rgb(0xff9a76)); }
  for (const u of [-3.4, -2.4, 2.4, 3.4]) planter(b, u, z + 0.55, 0.12, 0.24, random);
}

/** A cabin of logs whose ends cross at the corners, with a stone chimney and firewood by the door. */
export function cabin(h: Cottage) {
  const { b, x, z, near, tiles, random, color } = h, wood = mix(LOG, color, 0.22), end = mix(wood, WHITE, 0.4), peak = EAVES + 3.4, front: Line = [[z + PORCH + 0.35, EAVES - 0.48], [z * 0.9, EAVES + 0.2], [0, peak]], rear: Line = [[-z - 0.7, EAVES - 0.2], [-z * 0.9, EAVES + 0.2], [0, peak]];
  body({ ...h, color: wood, stone: STONE, skin: { surface: SURFACE.oak, front: { shutters: h.door, flowers: 1 } }, skipRightChimney: true }); saddleRoof(b, -x - 0.7, x + 0.7, front, rear, tiles, wood, near, 0.24, 0.1); ends(h, EAVES, front, rear, SURFACE.oak, wood);
  // The chimney climbs the outer wall.
  b.box(x + 0.02, x + 0.62, 0, EAVES + 1.3, -1.25, 0.15, SURFACE.sidewalk, STONE); b.box(x + 0.08, x + 0.56, EAVES + 1.3, peak + 1.1, -0.95, -0.15, SURFACE.sidewalk, STONE); b.box(x, x + 0.66, peak + 1.1, peak + 1.26, -1.05, -0.05, SURFACE.plain, mix(STONE, COCOA, 0.2), 'ftblrk');
  for (const s of [-1, 1]) for (const u of [x - 0.2, 1.5]) b.lathe(s * u, z + PORCH - 0.25, [[0.17, 0.12], [0.15, 0.3], [0.14, EAVES - 0.45]], near ? 10 : 5, SURFACE.oak, wood); if (!near) return;
  for (const [cx, sx] of [[-x, -1], [x, 1]] as const) for (const [cz, sz] of [[z, 1], [-z, -1]] as const) for (let k = 0; k < 8; k++) { const y = 0.78 + k * 0.3; if (k % 2) b.tube([[cx - sx * 0.05, y, cz], [cx + sx * 0.36, y, cz]], [0.15, 0.15], 10, SURFACE.plain, k % 4 === 1 ? end : wood, true); else b.tube([[cx, y, cz - sz * 0.05], [cx, y, cz + sz * 0.36]], [0.15, 0.15], 10, SURFACE.plain, k % 4 ? wood : end, true); }
  for (const k of [1, 3]) eye(b, edges(rectangle(-x, -z, x, z))[k].frame, z, EAVES + 1.4, 0.42);
  b.box(-x + 0.3, -1.6, 0.86, 0.96, z + PORCH - 0.32, z + PORCH - 0.18, SURFACE.oak, wood, 'ftblrk'); for (let u = -x + 0.5; u < -1.7; u += 0.42) b.tube([[u, 0.12, z + PORCH - 0.25], [u, 0.88, z + PORCH - 0.25]], [0.05, 0.05], 6, SURFACE.oak, wood);
  // Firewood under the eaves, a bench of half a trunk, and a pair of antlers over the door.
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6 - (r > 2 ? 2 : 0); k++) b.tube([[2.05 + k * 0.23 + (r % 2) * 0.11, 0.24 + r * 0.2, z + 0.1], [2.05 + k * 0.23 + (r % 2) * 0.11, 0.24 + r * 0.2, z + 0.62]], [0.11, 0.11], 8, SURFACE.plain, r + k & 1 ? end : wood, true);
  for (const s of [-1, 1]) b.tube([[s * 0.08, 2.78, z + 0.14], [s * 0.36, 2.9, z + 0.24], [s * 0.5, 3.14, z + 0.22], [s * 0.42, 3.3, z + 0.2]], [0.05, 0.045, 0.035, 0.02], 6, SURFACE.plain, rgb(0xf4e6cf)); shrub(b, -x - 0.5, z - 0.4, 0, 0.5, random, 7); shrub(b, x + 0.5, z + 0.6, 0, 0.42, random, 7);
}

/** A white house of today: tall panes, two flat roofs that slide past each other, timber slats and thin posts. */
export function glassHouse(h: Cottage) {
  const { b, x, z, near, random, tiles, door } = h, top = EAVES + 0.2, slab = mix(WHITE, rgb(0xe9ecec), 0.5), timber = mix(HONEY, COCOA, 0.35), out = z + PORCH + 0.15;
  body({ ...h, skin: { front: { width: 2.7, sill: 0.32, head: 2.62, flowers: 0, shutters: undefined, trim: slab } } }, top, 0); flatRoof(b, rectangle(-x, -z, x, z), top, SURFACE.painted, h.color, 0.25);
  b.box(-x - 0.55, 1.6, top + 0.02, top + 0.32, z - 2.2, out, SURFACE.plain, slab, 'ftblrk'); b.box(-0.9, x + 0.55, top + 0.32, top + 0.6, -z - 0.45, z + 0.7, SURFACE.plain, mix(tiles, slab, 0.35), 'ftblrk'); for (const u of [-x - 0.35, 1.35]) b.box(u - 0.05, u + 0.05, 0.12, top + 0.02, out - 0.28, out - 0.18, SURFACE.plain, IRON);
  // An upper light well with panes all round.
  const c = 2.1, d = -1.2; b.box(c - 1.5, c + 1.5, top + 0.6, top + 1.9, d - 1.3, d + 1.3, SURFACE.plain, slab); b.box(c - 1.75, c + 1.75, top + 1.9, top + 2.08, d - 1.55, d + 1.6, SURFACE.plain, slab, 'ftblrk'); for (const { frame, length } of edges(rectangle(c - 1.5, d - 1.3, c + 1.5, d + 1.3))) { b.panel(frame, 0.18, length - 0.18, top + 0.78, top + 1.74, 0.02, SURFACE.glass, rgb(0x9fd3e2)); if (near) for (let u = 0.18; u < length; u += (length - 0.36) / 3) b.block(frame, u - 0.03, u + 0.03, top + 0.76, top + 1.76, 0.02, 0.06, SURFACE.plain, IRON, 'flr'); }
  if (!near) return; const f = new Frame(-x, z, 1, 0);
  // Slats beside the door, a long step light, and planting in a trough.
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const u = x + s * 1.02 + s * k * 0.13; if (s < 0 || k < 2) b.block(f, u - 0.035, u + 0.035, 0.12, top - 0.04, 0.02, 0.14, SURFACE.oak, timber, 'flr'); } b.box(-1.15, 1.15, 0.03, 0.055, z + PORCH + 0.4, z + PORCH + 0.42, SURFACE.lamp, WHITE, 'ftb');
  b.box(-x - 0.05, -1.75, 0.12, 0.46, out - 0.5, out - 0.08, SURFACE.concrete, slab); for (let u = -x + 0.2; u < -1.9; u += 0.42) shrub(b, u, out - 0.29, 0.36, 0.3, random, 6); b.box(2.05, 3.5, 0.42, 0.52, z + 0.45, z + 0.95, SURFACE.oak, timber, 'ftblrk'); for (const u of [2.2, 3.35]) b.box(u - 0.04, u + 0.04, 0.12, 0.42, z + 0.5, z + 0.9, SURFACE.plain, IRON); b.box(2.15, 2.6, 0.52, 0.66, z + 0.5, z + 0.9, SURFACE.plain, door, 'ftblr'); for (let k = 0; k < 5; k++) shrub(b, -x + 0.8 + k * 0.9, -z + 1, top + 0.25, 0.42, random, 6);
}

/** A little castle: battlements along the roof, two round towers with pointed hats, and pennants. */
export function keep(h: Cottage) {
  const { b, x, z, near, tiles, color, random } = h, top = EAVES + 0.35, stone = mix(color, STONE, 0.45), r = 1.12;
  body({ ...h, color: stone, skin: { front: { bay: 3.2, width: 1.1, flowers: 0.6 } } }, top, 1); flatRoof(b, rectangle(-x, -z, x, z), top, SURFACE.painted, stone, 0.3);
  for (const { frame, length } of edges(rectangle(-x - 0.1, -z - 0.1, x + 0.1, z + 0.1))) { b.block(frame, 0, length, top - 0.16, top + 0.42, -0.24, 0.06, SURFACE.plain, stone, 'ftblrk'); const n = Math.round(length / 0.95); for (let k = 0; k < n; k++) if (near || k % 2 === 0) { const u = (k + 0.5) * length / n; b.block(frame, u - 0.24, u + 0.24, top + 0.42, top + 0.86, -0.24, 0.06, SURFACE.plain, stone, 'ftlrk'); } }
  for (const s of [-1, 1]) {
    const cx = s * (x - 0.12), cz = z - 0.12, high = top + 2.2; turret(b, cx, cz, r, 0, high, stone, tiles, random, false, []); b.lathe(cx, cz, [[r + 0.34, high - 0.06], [r + 0.22, high + 0.3], [r * 0.66, high + 1.3], [r * 0.28, high + 2.3], [0.03, high + 3.3]], near ? 22 : 9, SURFACE.roofTile, tiles); if (!near) continue;
    for (const y of [1.25, top + 0.45]) for (const q of [s * 0.15, s * 1.25]) { const nx = Math.sin(q), nz = Math.cos(q), half = 0.3; nook(b, new Frame(cx + nx * r - nz * half, cz + nz * r + nx * half, nz, -nx), half, half, y, y + 1.15, random); }
    b.tube([[cx, high + 3.2, cz], [cx, high + 4.1, cz]], [0.03, 0.03], 6, SURFACE.plain, HONEY); for (const back of [false, true]) { const flag: [number, number, number][] = [[cx, high + 4.05, cz + 0.01], [cx, high + 3.6, cz + 0.01], [cx + 0.85, high + 3.86, cz + 0.12]]; b.face(back ? flag.reverse() : flag, SURFACE.plain, PETALS[s > 0 ? 0 : 2]); }
  }
  // A small gate with its own battlements over the door.
  b.box(-1.6, 1.6, 2.72, 3.1, z, z + 0.95, SURFACE.plain, stone, 'ftblrk'); for (const u of [-1.35, -0.45, 0.45, 1.35]) b.box(u - 0.22, u + 0.22, 3.1, 3.44, z + 0.68, z + 0.95, SURFACE.plain, stone, 'ftlrk'); for (const s of [-1, 1]) b.lathe(s * 1.36, z + 0.72, [[0.25, 0.12], [0.26, 0.3], [0.19, 0.4], [0.18, 2.5], [0.26, 2.72]], near ? 12 : 6, SURFACE.plain, stone); if (!near) return;
  for (const u of [-1.9, 1.9]) planter(b, u, z + 1.2, 0.12, 0.26, random); const f = new Frame(-x, z + 0.95, 1, 0), shield = Array.from({ length: 13 }, (_, k) => { const t = k / 12 * 2 - 1; return [x + t * 0.26, 2.98 - 0.42 * (1 - t * t)] as const; }); b.face([...shield.map(([u, y]) => f.at(u, y + 0.28, 0.03)), f.at(x + 0.26, 3.36, 0.03), f.at(x - 0.26, 3.36, 0.03)], SURFACE.plain, h.door);
}

/** A red barn: a roof with a knee, white boards crossed on the gable, a hay door and a weathercock. */
export function barn(h: Cottage) {
  const { b, x, z, near, tiles, random } = h, red = mix(rgb(0xd9614f), h.color, 0.12), knee = z * 0.62, kneeUp = EAVES + 2.35, peak = EAVES + 3.5, front: Line = [[z + 0.6, EAVES - 0.32], [z, EAVES + 0.3], [knee, kneeUp], [0, peak]], rear: Line = front.map(([d, y]) => [-d, y] as const);
  body({ ...h, color: red, skin: { surface: SURFACE.oak, front: { shutters: WHITE } } }); saddleRoof(b, -x - 0.5, x + 0.5, front, rear, tiles, WHITE, near, 0.2, 0.06); ends(h, EAVES, front, rear, SURFACE.oak, red);
  // A porch across the middle, and a dormer with the hay door above it.
  hatRoof(b, -1.85, 1.85, z - 0.2, z + PORCH, 2.74, 0.7, tiles, WHITE, near); for (const s of [-1, 1]) b.box(s * 1.55 - 0.08, s * 1.55 + 0.08, 0.12, 2.74, z + PORCH - 0.35, z + PORCH - 0.19, SURFACE.plain, WHITE); chimney(b, -x * 0.6, 0.6, peak - 0.6, peak + 0.9, STONE, near);
  const dz = z - 0.35, w = 1.15; b.box(-w, w, EAVES + 0.2, EAVES + 1.75, dz - 1.4, dz, SURFACE.oak, red, 'flr'); { const f = new Frame(-w, dz, 1, 0); gable(b, f, EAVES + 1.75, [[0, EAVES + 1.75], [w, EAVES + 2.62], [w * 2, EAVES + 1.75]], SURFACE.oak, red); for (const s of [-1, 1]) { const q: [number, number, number][] = [[s * (w + 0.3), EAVES + 1.58, dz + 0.28], [s * (w + 0.3), EAVES + 1.58, dz - 2], [0, EAVES + 2.76, dz - 2], [0, EAVES + 2.76, dz + 0.28]]; b.face(s > 0 ? q : q.reverse(), SURFACE.roofTile, tiles); b.tube([[s * (w + 0.3), EAVES + 1.56, dz + 0.26], [0, EAVES + 2.74, dz + 0.26]], [0.08, 0.08], 6, SURFACE.plain, WHITE); }
    b.panel(f, w - 0.62, w + 0.62, EAVES + 0.45, EAVES + 1.72, 0.03, SURFACE.oak, mix(red, COCOA, 0.18)); if (near) { archFrame(b, f, w - 0.62, w + 0.62, EAVES + 0.45, EAVES + 1.74, 0.02, 0.1, 0.08, 0.03, WHITE, 2); for (const [a, c] of [[-0.62, 0.62], [0.62, -0.62]]) b.tube([f.at(w + a, EAVES + 0.48, 0.07), f.at(w + c, EAVES + 1.7, 0.07)], [0.05, 0.05], 4, SURFACE.plain, WHITE); } }
  if (!near) return;
  for (const k of [1, 3]) { const f = edges(rectangle(-x, -z, x, z))[k].frame; b.block(f, 0.1, z * 2 - 0.1, EAVES - 0.02, EAVES + 0.14, 0, 0.08, SURFACE.plain, WHITE); eye(b, f, z, EAVES + 1.5, 0.48); for (const s of [-1, 1]) b.tube([f.at(z + s * 0.75, EAVES + 0.2, 0.05), f.at(z + s * 1.9, EAVES + 1.5, 0.05)], [0.07, 0.07], 4, SURFACE.plain, WHITE); }
  // The weathercock, and bales of hay.
  b.tube([[1.6, peak + 0.2, 0], [1.6, peak + 1.25, 0]], [0.03, 0.03], 6, SURFACE.plain, IRON); b.tube([[1.2, peak + 0.75, 0], [2.05, peak + 0.75, 0]], [0.025, 0.025], 6, SURFACE.plain, IRON, true); ball(b, 1.6, peak + 1.35, 0, 0.17, rgb(0xf0c257), SURFACE.metal); b.tube([[1.45, peak + 1.4, 0], [1.2, peak + 1.62, 0]], [0.09, 0.02], 6, SURFACE.metal, rgb(0xf0c257));
  for (const [u, d, y] of [[3.3, 0.9, 0.12], [2.45, 1.0, 0.12], [2.9, 0.92, 0.66]] as const) { b.tube([[u - 0.34, y + 0.3, z + d], [u + 0.34, y + 0.3, z + d]], [0.3, 0.3], 14, SURFACE.plain, rgb(0xedcf74), true); for (const e of [-0.2, 0.2]) b.tube(Array.from({ length: 13 }, (_, k) => { const q = k / 12 * 6.283; return [u + e, y + 0.3 + Math.cos(q) * 0.305, z + d + Math.sin(q) * 0.305] as [number, number, number]; }), Array(13).fill(0.014), 4, SURFACE.plain, COCOA); } planter(b, -2.4, z + 0.7, 0.12, 0.26, random); planter(b, -3.3, z + 0.7, 0.12, 0.2, random);
}
