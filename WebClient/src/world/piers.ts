import { Group, type Material, Mesh, type MeshStandardMaterial } from 'three';
import { Builder, type V3 } from './builder';
import { sandHeight } from './coast';
import { SURFACE } from './material';
import { WATER } from './river';
import { nameBoard } from './signs';
import { ball, COCOA, CREAM, hatRoof, HONEY } from './story';
import { mix, randomFrom, rgb, type Pier, type Rect, type WorldMap } from './types';

type Ground = Pick<WorldMap, 'piers' | 'sea' | 'waters' | 'town' | 'limits'>;
const WOOD = rgb(0xd9a673), PALE = rgb(0xf0cf9f), DARK = rgb(0xa8764d), ROPE = rgb(0xf7e6c4), CORAL = rgb(0xff7f6e), TEAL = rgb(0x58b7b4), HONEYED = rgb(0xffc24d);
/** Runs through points [place, height]. */
const slope = (line: readonly (readonly [number, number])[], v: number) => { if (v <= line[0][0]) return line[0][1]; for (let i = 1; i < line.length; i++) if (v <= line[i][0]) { const [a, p] = line[i - 1], [b, q] = line[i]; return p + (q - p) * (v - a) / (b - a); } return line[line.length - 1][1]; };
/** Height of the river deck: up over the coping of the quay, then down to the water. */
const RIVER = [[0, 0.16], [1.25, 0.37], [2.3, 0.37], [11, -0.65]] as const, BOAT = -0.95;

/** Height of one piece of a deck. */
function deckHeight(map: Ground, p: Pier, piece: number, x: number, z: number): number {
  const d = p.decks[piece], z0 = p.decks[0].z0;
  switch (p.kind) {
    case 'stream': return 0.17 + 0.75 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - d.x0) / (d.x1 - d.x0))));
    case 'river': return slope(RIVER, z - z0);
    case 'sea': return p.boat && piece === p.decks.length - 1 ? BOAT : slope([[0, sandHeight(map, x, z0) + 0.05], [3, -0.5]], z - z0);
    default: return slope([[0, 0.225], [2.2, 0.56]], z - z0);
  }
}
/** Height of the planks at a place, or null beside them. */
export function deckAt(map: Ground, x: number, z: number): number | null {
  for (const p of map.piers ?? []) for (let i = p.decks.length - 1; i >= 0; i--) { const d = p.decks[i]; if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) return deckHeight(map, p, i, x, z); }
  return null;
}
/** Where lanterns hang over the planks. */
export function pierLanterns(map: Ground): { x: number; z: number }[] {
  return (map.piers ?? []).flatMap(({ kind, decks: [first, wide] }) => wide ? [{ x: wide.x0 + 0.22, z: wide.z0 + 0.22 }, { x: wide.x1 - 0.22, z: wide.z0 + 0.22 }] : kind === 'stream' ? [{ x: first.x0 + 0.2, z: first.z0 - 0.12 }, { x: first.x1 - 0.2, z: first.z1 + 0.12 }] : [{ x: first.x1 - 0.18, z: first.z1 - 0.2 }]);
}
/** The ground a fishing place needs for itself: its decks, the stall and the way between them. */
export function pierGround(map: Ground): Rect[] {
  return (map.piers ?? []).flatMap(p => { const [d] = p.decks, turned = Math.abs(Math.sin(p.yaw)) > 0.7, w = turned ? 0.8 : 1.5, h = turned ? 1.5 : 0.8, ex = turned ? [d.x1 - 1, d.x1 + 1] : [d.x0, d.x1], ez = turned ? [d.z0, d.z1] : [d.z0, d.z0 + 1.5]; return [...p.decks.map(q => ({ x0: q.x0 - 1.6, z0: q.z0 - 2, x1: q.x1 + 1.6, z1: q.z1 + 1 })), { x0: Math.min(p.x - w, ex[0]) - 1.7, z0: Math.min(p.z - h, ez[0]) - 2.2, x1: Math.max(p.x + w, ex[1]) + 1.7, z1: Math.max(p.z + h, ez[1]) + 0.6 }]; });
}

/** Boards laid across the way, each a little different, over a beam on either side. */
function planks(b: Builder, d: Rect, alongX: boolean, y: (v: number) => number, seed: number) {
  const random = randomFrom(seed), from = alongX ? d.x0 : d.z0, to = alongX ? d.x1 : d.z1, n = Math.max(2, Math.round((to - from) / 0.31)), w = (to - from) / n, a = alongX ? d.z0 : d.x0, c = alongX ? d.z1 : d.x1, at = (u: number, v: number, h: number): V3 => (alongX ? [u, h, v] : [v, h, u]);
  for (let k = 0; k < n; k++) {
    const u0 = from + k * w + 0.014, u1 = u0 + w - 0.028, h0 = y(u0), h1 = y(u1), l = a - 0.05 - random() * 0.05, r = c + 0.05 + random() * 0.05, tone = mix(WOOD, random() < 0.5 ? PALE : DARK, random() * 0.42), side = mix(tone, COCOA, 0.22), t = 0.075;
    const face = (p: V3, q: V3, s: V3, e: V3, color = side) => b.face(alongX ? [e, s, q, p] : [p, q, s, e], SURFACE.plain, color);
    face(at(u1, l, h1), at(u1, r, h1), at(u0, r, h0), at(u0, l, h0), tone); face(at(u1, l, h1 - t), at(u1, r, h1 - t), at(u1, r, h1), at(u1, l, h1)); face(at(u0, r, h0 - t), at(u0, l, h0 - t), at(u0, l, h0), at(u0, r, h0));
    face(at(u1, r, h1 - t), at(u0, r, h0 - t), at(u0, r, h0), at(u1, r, h1)); face(at(u0, l, h0 - t), at(u1, l, h1 - t), at(u1, l, h1), at(u0, l, h0));
  }
  for (const v of [a + 0.16, c - 0.16]) { const steps = 8, path = Array.from({ length: steps + 1 }, (_, i) => { const u = from + 0.05 + (to - from - 0.1) * i / steps; return at(u, v, y(u) - 0.17); }); b.tube(path, path.map(() => 0.1), 6, SURFACE.plain, DARK, true); }
}
/** A round post with a cap like a mushroom. */
const post = (b: Builder, x: number, z: number, y0: number, y1: number, r = 0.1, cap = CREAM) => { b.lathe(x, z, [[r * 1.15, y0], [r, y0 + 0.4], [r * 0.95, y1 - 0.05]], 9, SURFACE.plain, WOOD); b.lathe(x, z, [[r * 1.02, y1 - 0.06], [r * 1.35, y1 - 0.02], [r * 1.2, y1 + 0.07], [r * 0.6, y1 + 0.13], [0.01, y1 + 0.14]], 9, SURFACE.plain, cap); };
/** Rope that sags between two places. */
const rope = (b: Builder, p: V3, q: V3, sag = 0.12) => { const path = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t] as V3; }); b.tube(path, path.map(() => 0.028), 5, SURFACE.plain, ROPE); };
/** Posts with rope along both sides of a way. low: how deep the posts go. */
function fence(b: Builder, d: Rect, alongX: boolean, y: (v: number) => number, from: number, to: number, low: number, high = 0.72) {
  const n = Math.max(1, Math.round((to - from) / 2.3)); for (const v of alongX ? [d.z0 - 0.06, d.z1 + 0.06] : [d.x0 - 0.06, d.x1 + 0.06]) { let last: V3 | null = null; for (let k = 0; k <= n; k++) { const u = from + (to - from) * k / n, h = y(u) + high, x = alongX ? u : v, z = alongX ? v : u; post(b, x, z, low, h, 0.085); const now: V3 = [x, h - 0.1, z]; if (last) rope(b, last, now); last = now; } }
}
/** A post with a curled arm and a lantern that hangs from it. */
function lantern(b: Builder, x: number, z: number, y0: number, floor: number, inwardX: number, inwardZ: number) {
  const top = floor + 2.15, l = Math.hypot(inwardX, inwardZ) || 1, ux = inwardX / l, uz = inwardZ / l, arm: V3[] = [[x, top - 0.25, z], [x + ux * 0.1, top, z + uz * 0.1], [x + ux * 0.32, top + 0.08, z + uz * 0.32], [x + ux * 0.46, top - 0.06, z + uz * 0.46]]; post(b, x, z, y0, top, 0.075, TEAL); b.tube(arm, [0.045, 0.045, 0.04, 0.03], 7, SURFACE.plain, TEAL, true);
  const [lx, , lz] = arm[3]; b.lathe(lx, lz, [[0.05, top - 0.5], [0.13, top - 0.45], [0.15, top - 0.32], [0.12, top - 0.2]], 10, SURFACE.lamp, rgb(0xfff0c4)); b.lathe(lx, lz, [[0.19, top - 0.2], [0.17, top - 0.16], [0.05, top - 0.06], [0.02, top - 0.03]], 10, SURFACE.plain, CORAL); b.lathe(lx, lz, [[0.02, top - 0.57], [0.08, top - 0.54], [0.09, top - 0.49]], 8, SURFACE.plain, TEAL);
}
/** A bucket of water, with a fish tail that looks out when there is something in it. */
export function bucket(b: Builder, x: number, y: number, z: number, color = TEAL, full = true) {
  b.lathe(x, z, [[0.13, y], [0.15, y + 0.03], [0.185, y + 0.27], [0.2, y + 0.29], [0.18, y + 0.3]], 14, SURFACE.plain, color); b.lathe(x, z, [[0.162, y + 0.12], [0.176, y + 0.17]], 14, SURFACE.plain, CREAM); b.face(Array.from({ length: 12 }, (_, k) => { const q = k / 12 * 6.283; return [x + Math.sin(q) * 0.175, y + 0.255, z + Math.cos(q) * 0.175] as V3; }), SURFACE.carGlass, rgb(0x8fdde0));
  b.tube(Array.from({ length: 9 }, (_, k) => { const q = k / 8 * Math.PI; return [x + Math.cos(q) * 0.19, y + 0.28 + Math.sin(q) * 0.13, z - 0.05 * Math.sin(q)] as V3; }), Array(9).fill(0.012), 5, SURFACE.plain, ROPE); if (!full) return;
  for (const s of [1, -1]) { const tail: V3[] = [[x, y + 0.22, z + 0.006 * s], [x + 0.03, y + 0.36, z + 0.006 * s], [x + 0.11, y + 0.45, z + 0.006 * s], [x, y + 0.41, z + 0.006 * s], [x - 0.11, y + 0.45, z + 0.006 * s], [x - 0.03, y + 0.36, z + 0.006 * s]]; for (const [i, j, k] of [[0, 1, 5], [1, 2, 3], [5, 3, 4], [1, 3, 5]]) b.face(s > 0 ? [tail[i], tail[j], tail[k]] : [tail[k], tail[j], tail[i]], SURFACE.plain, rgb(0xff9d5c)); }
}
/** A creel woven from reed. */
function basket(b: Builder, x: number, y: number, z: number) {
  for (let k = 0; k < 6; k++) { const h = y + k * 0.045, r = 0.15 + 0.03 * Math.sin((k + 0.5) / 6 * Math.PI); b.lathe(x, z, [[r - 0.012, h], [r, h + 0.022], [r - 0.012, h + 0.045]], 14, SURFACE.plain, k % 2 ? HONEY : mix(HONEY, CREAM, 0.35)); } b.lathe(x, z, [[0.17, y + 0.27], [0.18, y + 0.29], [0.1, y + 0.34], [0.02, y + 0.35]], 14, SURFACE.plain, mix(HONEY, CREAM, 0.2)); ball(b, x, y + 0.365, z, 0.025, CORAL);
}
/** A folding chair with striped cloth, that looks towards +z when turn is 0. */
function chair(b: Builder, x: number, y: number, z: number, turn: number) {
  const s = Math.sin(turn), c = Math.cos(turn), at = (u: number, h: number, v: number): V3 => [x + u * c + v * s, y + h, z - u * s + v * c], leg = (p: V3, q: V3) => b.tube([p, q], [0.022, 0.022], 6, SURFACE.plain, PALE, true); for (const u of [-0.24, 0.24]) { leg(at(u, 0, 0.22), at(u, 0.82, -0.26)); leg(at(u, 0, -0.24), at(u, 0.38, 0.22)); }
  const line = [[0.38, 0.24], [0.33, 0.1], [0.32, -0.04], [0.42, -0.12], [0.6, -0.2], [0.8, -0.27]]; for (let k = 0; k < 4; k++) { const u0 = -0.23 + k * 0.115, rows = line.map(([h, v]) => [at(u0, h, v), at(u0 + 0.115, h, v)]); b.patch(rows, SURFACE.plain, k % 2 ? CREAM : CORAL); b.patch([...rows].reverse(), SURFACE.plain, mix(k % 2 ? CREAM : CORAL, COCOA, 0.2)); }
}
/** A stand with two rods that wait for somebody. */
function rodStand(b: Builder, x: number, y: number, z: number, outX: number, outZ: number) {
  const side: V3 = [outZ, 0, -outX]; for (const s of [-0.22, 0.22]) { const px = x + side[0] * s, pz = z + side[2] * s; b.tube([[px, y, pz], [px, y + 0.42, pz]], [0.03, 0.025], 6, SURFACE.plain, DARK, true); b.tube([[px - outX * 0.42, y + 0.2, pz - outZ * 0.42], [px, y + 0.44, pz], [px + outX * 1.5, y + 1.35, pz + outZ * 1.5]], [0.026, 0.018, 0.006], 6, SURFACE.plain, s > 0 ? HONEYED : TEAL); b.lathe(px - outX * 0.12, pz - outZ * 0.12, [[0.01, y + 0.27], [0.05, y + 0.3], [0.05, y + 0.36], [0.01, y + 0.39]], 8, SURFACE.metal, rgb(0xe9e3d2)); }
}
/** A plump wooden boat with a striped side and an eye at the bow, which looks towards +x. */
function boat(b: Builder, d: Rect) {
  const cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2, L = (d.x1 - d.x0) / 2 + 0.75, W = (d.z1 - d.z0) / 2 + 0.42, n = 36, rim = BOAT + 0.62;
  const loop = (k: number, y: number, lift = 0) => Array.from({ length: n + 1 }, (_, j): V3 => { const q = j / n * 6.283, s = Math.sin(q), c = Math.cos(q), px = Math.sign(s) * Math.pow(Math.abs(s), 0.82), pz = Math.sign(c) * Math.pow(Math.abs(c), 0.62), end = Math.max(0, Math.abs(s) - 0.7) / 0.3; return [cx + px * L * (k + (1 - k) * 0.35) + (s > 0 ? 0.35 * end * end * k : 0), y + lift * end * end * (s > 0 ? 1 : 0.6), cz + pz * W * k]; });
  const hull: [number, number, number][] = [[0.45, -2.2, 0], [0.78, -1.75, 0.03], [0.93, -1.35, 0.1], [0.965, -1.12, 0.16], [0.985, -0.92, 0.22], [1, rim - 0.16, 0.3], [1.02, rim, 0.36]], tones = [COCOA, TEAL, TEAL, CREAM, CORAL, CREAM, CREAM]; for (let i = 0; i + 1 < hull.length; i++) b.patch([loop(...hull[i]), loop(...hull[i + 1])], SURFACE.plain, tones[i + 1]);
  b.patch([loop(0.96, rim, 0.36), loop(0.93, rim - 0.2, 0.28), loop(0.88, BOAT - 0.02, 0.02)], SURFACE.plain, PALE); const edge = loop(0.99, rim + 0.02, 0.36); b.tube(edge, edge.map(() => 0.075), 7, SURFACE.plain, WOOD); planks(b, { x0: d.x0 - 0.4, x1: d.x1 + 0.3, z0: d.z0 + 0.02, z1: d.z1 - 0.02 }, true, () => BOAT, 9);
  for (const x of [d.x0 + 0.12, d.x1 - 0.1]) b.box(x - 0.17, x + 0.17, BOAT + 0.32, BOAT + 0.4, cz - W * 0.72, cz + W * 0.72, SURFACE.plain, HONEY, 'ftblrk');
  for (const s of [-1, 1]) { const x = d.x1 + 0.12, z = cz + s * W * 0.74; for (const [r, o, tone] of [[0.19, 0, CREAM], [0.12, 0.045, COCOA], [0.045, 0.09, CREAM]] as const) ball(b, x + (r < 0.1 ? 0.04 : 0), -0.98 + (r < 0.1 ? 0.05 : 0), z + s * (0.02 + o), r, tone, SURFACE.plain, 10); }
  const mast = d.x1 + 0.35; b.tube([[mast, BOAT, cz], [mast, BOAT + 2.6, cz]], [0.06, 0.04], 8, SURFACE.plain, WOOD, true); for (let k = 0; k < 6; k++) { const q = k / 6, x = mast - 0.2 - q * 5.2, y = BOAT + 2.5 - 0.5 * Math.sin(q * 2.6), tone = [CORAL, HONEYED, TEAL][k % 3]; for (const s of [1, -1]) { const flag: V3[] = [[x + 0.16, y, cz + 0.004 * s], [x - 0.16, y, cz + 0.004 * s], [x, y - 0.27, cz + 0.004 * s]]; b.face(s > 0 ? [flag[1], flag[2], flag[0]] : flag.reverse().map((_, i, a) => a[(i + 1) % 3]), SURFACE.plain, tone); } }
  rope(b, [mast, BOAT + 2.55, cz], [d.x0 - 0.4, BOAT + 2.1, cz], 0.25); b.tube([[d.x0 - 0.4, BOAT, cz], [d.x0 - 0.4, BOAT + 2.15, cz]], [0.05, 0.035], 8, SURFACE.plain, WOOD, true);
}
/** The stall that sells tackle and buys fish; its counter looks towards +z. */
function stall(): Builder {
  const b = new Builder(), random = randomFrom(31); for (let k = 0; k < 8; k++) { const x = -1.42 + k * 0.355; b.box(x + 0.01, x + 0.345, 0, 0.9, 0.12, 0.62, SURFACE.plain, k % 2 ? CREAM : TEAL, 'flr'); } b.box(-1.42, 1.42, 0, 0.9, -0.1, 0.12, SURFACE.plain, WOOD, 'klr'); b.box(-1.52, 1.52, 0.9, 1.0, -0.02, 0.74, SURFACE.plain, PALE, 'ftblrk'); b.tube([[-1.52, 0.95, 0.74], [1.52, 0.95, 0.74]], [0.055, 0.055], 8, SURFACE.plain, HONEY, true);
  for (const x of [-1.42, 1.42]) for (const z of [-0.7, 0.6]) b.lathe(x, z, [[0.09, 0], [0.075, 0.2], [0.065, 2.3], [0.1, 2.42]], 9, SURFACE.plain, CREAM); hatRoof(b, -1.82, 1.82, -1.02, 0.9, 2.4, 0.8, rgb(0x5f9fa8), CREAM);
  // An awning of scalloped stripes hangs out over the counter.
  const stripes = 9, w = 3.4 / stripes; for (let k = 0; k < stripes; k++) { const x = -1.7 + k * w, tone = k % 2 ? CREAM : CORAL, rows = [0, 1, 2, 3, 4].map(i => [0, 1, 2, 3, 4].map(j => { const t = i / 4, u = j / 4; return (i ? [x + u * w, 1.98 + 0.46 * t * (1.3 - 0.3 * t), 1.55 - 0.7 * t] : [x + u * w, 1.98 - 0.05 - 0.15 * Math.sin(u * Math.PI), 1.57]) as V3; })); b.patch(rows, SURFACE.plain, tone); b.patch([...rows].reverse(), SURFACE.plain, mix(tone, COCOA, 0.18)); }
  // On the counter: a crate of ice, jars of bait and a bell.
  b.box(-1.25, -0.35, 1, 1.16, 0.08, 0.62, SURFACE.plain, HONEY, 'ftlrk'); for (let k = 0; k < 14; k++) ball(b, -1.18 + random() * 0.76, 1.15 + random() * 0.03, 0.15 + random() * 0.4, 0.05 + random() * 0.03, rgb(0xe6fbff), SURFACE.plain, 6); [[0.05, 0xd97b6c], [0.32, 0xffc24d], [0.58, 0x8fbf55]].forEach(([x, tone]) => { b.lathe(x, 0.3, [[0.085, 1], [0.1, 1.03], [0.1, 1.2], [0.07, 1.23]], 12, SURFACE.plain, mix(rgb(tone), CREAM, 0.35)); b.lathe(x, 0.3, [[0.085, 1.22], [0.09, 1.28], [0.02, 1.3]], 12, SURFACE.plain, rgb(tone)); });
  b.lathe(1.1, 0.35, [[0.16, 1], [0.15, 1.03], [0.03, 1.05]], 12, SURFACE.plain, WOOD); b.lathe(1.1, 0.35, [[0.11, 1.05], [0.1, 1.12], [0.05, 1.18], [0.01, 1.2]], 12, SURFACE.metal, rgb(0xf4c04e)); ball(b, 1.1, 1.215, 0.35, 0.02, rgb(0xf4c04e));
  // Rods and a net stand in a barrel beside it.
  b.lathe(1.15, -0.35, [[0.2, 0], [0.26, 0.25], [0.2, 0.52], [0.17, 0.5]], 12, SURFACE.plain, HONEY); for (const y of [0.1, 0.42]) b.lathe(1.15, -0.35, [[0.24, y], [0.245, y + 0.04]], 12, SURFACE.plain, COCOA); [[-0.09, 0.05, CORAL], [0.06, -0.06, TEAL], [0.02, 0.1, HONEYED]].forEach(([dx, dz, tone]) => b.tube([[1.15 + (dx as number), 0.2, -0.35 + (dz as number)], [1.15 + (dx as number) * 3.2, 2.15, -0.35 + (dz as number) * 2]], [0.022, 0.009], 6, SURFACE.plain, tone as typeof CORAL));
  return b;
}

/** Everything at the five places to fish. */
export class Piers {
  readonly object = new Group(); private readonly boards: Mesh[] = [];
  constructor(map: WorldMap, city: Material, ground: (x: number, z: number) => number) {
    const shop = stall().build(), lamps = pierLanterns(map);
    for (const [i, p] of (map.piers ?? []).entries()) {
      const b = new Builder(), low = p.kind === 'pond' || p.kind === 'lake' ? -0.1 : p.kind === 'stream' ? WATER - 1 : -4, y = (piece: number) => (v: number) => (p.kind === 'stream' ? deckHeight(map, p, piece, v, 0) : deckHeight(map, p, piece, p.decks[0].x0, v)), [first, wide] = p.decks, turned = p.kind === 'stream';
      if (p.boat) boat(b, p.decks[p.decks.length - 1]); for (const [k, d] of p.decks.entries()) if (!(p.boat && k === p.decks.length - 1)) planks(b, d, turned, y(k), i * 7 + k);
      const start = turned ? first.x0 + 0.25 : first.z0 + 0.3, end = turned ? first.x1 - 0.25 : p.kind === 'pond' ? first.z0 + 3.2 : first.z1 - 0.1; fence(b, first, turned, y(0), start, end, low);
      const last = wide ?? first, stage = y(wide ? 1 : 0); if (!turned) for (const [x, z] of [[last.x0 + 0.02, last.z1 - 0.05], [last.x1 - 0.02, last.z1 - 0.05], ...(wide ? [[last.x0 + 0.02, (last.z0 + last.z1) / 2], [last.x1 - 0.02, (last.z0 + last.z1) / 2], [first.x0, last.z1 - 0.05], [first.x1, last.z1 - 0.05]] : [])]) post(b, x, z, low, stage(z) + 0.32, 0.115, CORAL);
      for (const l of lamps.filter(q => q.x > first.x0 - 12 && q.x < first.x1 + 12 && q.z > first.z0 - 1 && q.z < last.z1 + 1)) { const cx = (last.x0 + last.x1) / 2, cz = (last.z0 + last.z1) / 2, floor = turned ? 0.17 : stage(l.z); lantern(b, l.x, l.z, low, floor, turned ? 0 : cx - l.x, turned ? cz - l.z : (cz - l.z) * 0.6); }
      if (wide) { const h = stage(wide.z0 + 0.5); bucket(b, wide.x0 + 0.7, h, wide.z0 + 0.24); basket(b, wide.x1 - 0.72, h, wide.z0 + 0.25); chair(b, wide.x0 + 0.42, h, wide.z1 - 1.15, -0.9); rodStand(b, wide.x1 - 0.16, h, wide.z1 - 1.1, 1, 0); }
      else if (p.kind === 'pond') { const h = stage(first.z1); bucket(b, first.x0 + 0.24, h, first.z1 - 0.9, CORAL); basket(b, first.x1 - 0.2, h, first.z1 - 1.5); }
      const m = new Mesh(b.build(), city); m.castShadow = m.receiveShadow = true; this.object.add(m);
      const s = new Mesh(shop, city); s.position.set(p.x, ground(p.x, p.z), p.z); s.rotation.y = p.yaw; s.castShadow = s.receiveShadow = true; const board = nameBoard(p.name, 0.46); board.position.set(0, 2.78, 0.98); s.add(board); this.boards.push(board); this.object.add(s);
    }
  }
  tick(night: number) { for (const b of this.boards) (b.material as MeshStandardMaterial).emissiveIntensity = night * 0.85; }
}
