import type { Builder, V3 } from '../world/builder';
import type { Surface } from '../world/material';
import { ball } from '../world/story';
import { mix, rgb, type Rgb } from '../world/types';

/** What the fish material makes of a face: bare skin, scales, light of its own, jelly, or the wet surface of an eye. */
export const SKIN = { bare: 0, scales: 1, glow: 2, jelly: 3, eye: 4 } as const satisfies Record<string, Surface>;
export type Tone = number | Rgb;
export const tone = (c: Tone): Rgb => (typeof c === 'number' ? rgb(c) : c);
export const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const INK = rgb(0x3b2a2a), WHITE = rgb(0xffffff);

/** Heights above and below the middle line and half the width of a body, at t from the nose (0) to the root of the tail (1). */
export type Ring = readonly [t: number, up: number, down: number, wide: number];
/** A place on the skin: how far from the nose, and round the body: 0 on the back, a quarter turn on the left side, half a turn at the belly. */
export type Place = (t: number, q: number, out?: number) => { at: V3; n: V3 };
/** t from the nose to the tail, up from -1 at the belly to 1 on the back, q as in Place. */
export type Paint = (t: number, up: number, q: number) => Rgb;
export interface Sweep { /** The middle line, in the plane that divides left from right. */ path: (t: number) => readonly [y: number, z: number]; rings: readonly Ring[]; paint: Paint; skin?: Surface; /** Scales around the body. */ scales?: number; n?: number; m?: number }

/** Values between given ones, without corners. */
function between(rings: readonly Ring[], t: number): [number, number, number] {
  let i = 0; while (i < rings.length - 2 && t > rings[i + 1][0]) i++; const a = rings[Math.max(0, i - 1)], b = rings[i], c = rings[i + 1], d = rings[Math.min(rings.length - 1, i + 2)], w = c[0] - b[0] || 1, u = Math.min(1, Math.max(0, (t - b[0]) / w)), u2 = u * u, u3 = u2 * u;
  return [1, 2, 3].map(k => { const m0 = (c[k] - a[k]) / (c[0] - a[0] || 1) * w, m1 = (d[k] - b[k]) / (d[0] - b[0] || 1) * w; return Math.max(0.0015, (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * c[k] + (u3 - u2) * m1); }) as [number, number, number];
}
/** Draws a body along its middle line, and tells where places on its skin are. */
export function sweep(b: Builder, { path, rings, paint, skin = SKIN.bare, scales = 16, n = 24, m = 20 }: Sweep): Place {
  const place: Place = (t, q, out = 0) => {
    const e = 0.004, [y, z] = path(t), [y0, z0] = path(Math.max(0, t - e)), [y1, z1] = path(Math.min(1, t + e)), l = Math.hypot(y1 - y0, z1 - z0) || 1, uy = -(z1 - z0) / l, uz = (y1 - y0) / l, [up, down, wide] = between(rings, t), s = Math.sin(q), c = Math.cos(q), h = c > 0 ? up : down;
    const nx = s / Math.max(wide, 0.004), nh = c / Math.max(h, 0.004), k = Math.hypot(nx, nh) || 1, n0: V3 = [nx / k, nh / k * uy, nh / k * uz]; return { at: [s * wide + n0[0] * out, y + uy * c * h + n0[1] * out, z + uz * c * h + n0[2] * out], n: n0 };
  };
  // The seam runs along the belly.
  const q = (j: number) => (j / m * 2 - 1) * Math.PI, at = (i: number) => { const u = i / (n - 1); return u < 0.5 ? 2 * u * u * 0.35 + u * 0.65 : 1 - (2 * (1 - u) * (1 - u) * 0.1 + (1 - u) * 0.9); }, ts = Array.from({ length: n }, (_, i) => Math.min(1, at(i)));
  b.patch(ts.map(t => Array.from({ length: m + 1 }, (_, j) => place(t, q(j)).at)), skin, (i, j) => paint(ts[i], Math.cos(q(j)), q(j)), (i, j) => [j / m * scales, ts[i] * scales * 1.25]); return place;
}
/** A thin skin that can be seen from both sides. Rows run away from the body. */
export function sheet(b: Builder, rows: readonly (readonly V3[])[], paint: (i: number, j: number) => Rgb, skin: Surface = SKIN.bare) { b.patch(rows, skin, paint); b.patch([...rows].reverse(), skin, (i, j) => paint(rows.length - 1 - i, j)); }

export interface FinLook { tone: Tone; edge?: Tone; /** Dark lines from the root to the edge. */ rays?: number; skin?: Surface }
const finPaint = ({ tone: c, edge = c, rays = 5 }: FinLook, rows: number, columns: number) => { const a = tone(c), e = tone(edge), dark = mix(a, INK, 0.2); return (i: number, j: number) => { const t = i / (rows - 1), r = 0.5 + 0.5 * Math.cos(j / (columns - 1) * Math.PI * 2 * rays); return mix(mix(a, dark, r * 0.5 * (1 - t)), e, step(0.55, 1, t)); }; };
/** A fin along the back or, with q at half a turn, along the belly. high: how high it stands at s from its beginning (0) to its end (1). */
export function crest(b: Builder, place: Place, q: number, from: number, to: number, high: (s: number) => number, lean: number, look: FinLook, n = 15) {
  const rows = 5; sheet(b, Array.from({ length: rows }, (_, i) => Array.from({ length: n }, (_, j) => { const s = j / (n - 1), p = place(from + (to - from) * s, q, -0.012), h = high(s) * (i / (rows - 1)); return [0, p.at[1] + p.n[1] * h, p.at[2] + p.n[2] * h - lean * h] as V3; })), finPaint(look, rows, n), look.skin);
}
export interface TailLook extends FinLook { long: number; /** How far its tips are apart, from the middle. */ up: number; down?: number; /** 0 a fan, 1 a deep fork. */ fork?: number; /** Two sheets that spread sideways, as goldfish have. */ splay?: number; /** Hangs down like cloth. */ drape?: number; root?: number }
/** The tail fin, behind the end of the body. */
export function tail(b: Builder, place: Place, l: TailLook, n = 17) {
  const rows = 7, end = place(0.985, 0).at, low = place(0.985, Math.PI).at, y = (end[1] + low[1]) / 2, half = l.root ?? (end[1] - low[1]) / 2, z = (end[2] + low[2]) / 2 + 0.01, fork = l.fork ?? 0.4, down = l.down ?? l.up;
  for (const s of l.splay ? [-1, 1] : [0]) sheet(b, Array.from({ length: rows }, (_, i) => Array.from({ length: n }, (_, j) => { const k = j / (n - 1) * 2 - 1, t = i / (rows - 1), reach = l.long * (1 - fork * (1 - Math.abs(k) ** 1.4)) * (1 - 0.12 * Math.abs(k) ** 6), wide = t ** 0.8, h = half * (1 - wide) * k + (k > 0 ? l.up : down) * k * wide; return [s * (l.splay ?? 0) * wide * (0.35 + 0.65 * Math.abs(k)) + (s ? 0 : 0.012 * Math.sin(k * 7) * t), y + h - (l.drape ?? 0) * t * t, z - reach * t] as V3; })), finPaint({ rays: 6, ...l }, rows, n), l.skin);
}
export interface PairLook extends FinLook { long: number; wide: number; /** How much it points outwards, down and to the rear. */ out?: number; down?: number; back?: number }
/** A fin on both sides, rooted at a place on the skin. */
export function pair(b: Builder, place: Place, t: number, q: number, l: PairLook, n = 9) {
  const rows = 5; for (const s of [-1, 1]) {
    const c = place(t, q * s, -0.01).at, d = [(l.out ?? 0.7) * s, -(l.down ?? 0.4), -(l.back ?? 0.8)], len = Math.hypot(...d), u = d.map(v => v / len), a = [0, l.back ?? 0.8, -(l.down ?? 0.4)], al = Math.hypot(...a);
    const rowsOf = Array.from({ length: rows }, (_, i) => Array.from({ length: n }, (_, j) => { const k = (j / (n - 1) * 2 - 1) * s, r = i / (rows - 1), reach = l.long * r * (1 - 0.35 * Math.abs(k) ** 2.4), w = k * l.wide * (0.3 + 0.7 * r ** 0.8); return [0, 1, 2].map(x => c[x] + u[x] * reach + a[x] / al * w) as unknown as V3; })); sheet(b, rowsOf, finPaint({ rays: 3, ...l }, rows, n), l.skin);
  }
}
/** A big round eye with a light in it. n: where it looks. */
export function eye(b: Builder, at: V3, n: V3, r: number, iris: Tone = 0x5a3a2c, white: Tone = WHITE) {
  const go = (k: number, up = 0, ahead = 0): V3 => [at[0] + n[0] * r * k, at[1] + n[1] * r * k + up * r, at[2] + n[2] * r * k + ahead * r], put = (p: V3, k: number, c: Tone, sides: number) => ball(b, p[0], p[1], p[2], r * k, tone(c), SKIN.eye, sides); put(go(0.1), 1, white, 14); put(go(0.42), 0.76, iris, 12); put(go(0.66), 0.58, 0x1d1418, 12); put(go(1.1, 0.24, 0.16), 0.22, WHITE, 8); put(go(1.08, -0.22, -0.14), 0.11, WHITE, 6);
}
/** Two eyes on the sides of the head, turned a little to the front. */
export function eyes(b: Builder, place: Place, t: number, q: number, r: number, iris?: Tone, ahead = 0.4, white?: Tone) { for (const s of [-1, 1]) { const { at, n } = place(t, q * s, -r * 0.25), d = [n[0], n[1] + 0.05, n[2] + ahead], l = Math.hypot(...d); eye(b, at, d.map(v => v / l) as unknown as V3, r, iris, white); } }
/** Rosy cheeks. */
export function blush(b: Builder, place: Place, t: number, q: number, r: number, c: Tone = 0xff9d94) { for (const s of [-1, 1]) { const { at, n } = place(t, q * s, 0.003), side: V3 = [n[2], 0, -n[0]], l = Math.hypot(...side) || 1, u = side.map(v => v / l), w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; b.face(Array.from({ length: 12 }, (_, k) => { const a = k / 12 * 6.283; return [0, 1, 2].map(x => at[x] + (u[x] * Math.cos(a) * 1.25 + w[x] * Math.sin(a) * 0.8) * r) as unknown as V3; }).reverse(), SKIN.bare, tone(c)); } }
/** A smile across the snout; the corners go up and back. */
export function smile(b: Builder, place: Place, t: number, wide: number, thick = 0.007, c: Tone = 0x7d3b3b, rise = 0.05) { const path = Array.from({ length: 11 }, (_, k) => { const s = k / 5 - 1; return place(t + rise * s * s, Math.PI - s * wide, 0.002).at; }); b.tube(path, path.map((_, k) => thick * (k % 10 ? 1 : 1.5)), 6, SKIN.bare, tone(c), true); }
/** Feelers: thin threads that begin on the skin and swing along the given way. */
export function whisker(b: Builder, place: Place, t: number, q: number, way: readonly V3[], thick: number, c: Tone) { for (const s of [-1, 1]) { const { at } = place(t, q * s, -0.004), path = [at, ...way.map(d => [at[0] + d[0] * s, at[1] + d[1], at[2] + d[2]] as V3)], round: V3[] = []; for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k < 4; k++) { const u = k / 4, p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(path.length - 1, i + 2)]; round.push([0, 1, 2].map(x => 0.5 * (2 * p1[x] + (p2[x] - p0[x]) * u + (2 * p0[x] - 5 * p1[x] + 4 * p2[x] - p3[x]) * u * u + (3 * p1[x] - p0[x] - 3 * p2[x] + p3[x]) * u ** 3)) as unknown as V3); } round.push(path[path.length - 1]); b.tube(round, round.map((_, k) => thick * (1 - 0.75 * k / round.length)), 6, SKIN.bare, tone(c), true); } }
/** A soft limb through points, with its colour changing from the root to the tip. */
export function limb(b: Builder, path: readonly V3[], radii: readonly number[], c: Tone, tip: Tone = c, sides = 8, skin: Surface = SKIN.bare) {
  const n = (path.length - 1) * 4 + 1, at = (u: number): { p: V3; r: number } => { const x = u * (path.length - 1), i = Math.min(path.length - 2, Math.floor(x)), f = x - i, p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(path.length - 1, i + 2)]; return { p: [0, 1, 2].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f ** 3)) as unknown as V3, r: radii[i] + (radii[i + 1] - radii[i]) * f }; };
  const list = Array.from({ length: n }, (_, i) => at(i / (n - 1))), a = tone(c), e = tone(tip); let side = [1, 0, 0];
  const rows = list.map(({ p, r }, i) => { const q = list[Math.min(n - 1, i + 1)].p, o = list[Math.max(0, i - 1)].p, d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = Math.hypot(...d) || 1, w = d.map(v => v / l), dot = side[0] * w[0] + side[1] * w[1] + side[2] * w[2]; let s = side.map((v, k) => v - w[k] * dot), sl = Math.hypot(...s); if (sl < 0.05) { s = Math.abs(w[1]) < 0.9 ? [w[2], 0, -w[0]] : [1, 0, 0]; sl = Math.hypot(...s); } side = s.map(v => v / sl); const t = [w[1] * side[2] - w[2] * side[1], w[2] * side[0] - w[0] * side[2], w[0] * side[1] - w[1] * side[0]]; return Array.from({ length: sides + 1 }, (_, j) => { const g = j / sides * 6.283; return [0, 1, 2].map(k => p[k] + (side[k] * Math.cos(g) + t[k] * Math.sin(g)) * r) as unknown as V3; }); });
  b.patch(rows, skin, i => mix(a, e, i / (n - 1))); const last = list[n - 1]; ball(b, ...last.p, last.r * 1.02, e, skin, sides);
}
/** Small dots on the skin. */
export function dots(b: Builder, place: Place, spots: readonly (readonly [t: number, q: number, r: number])[], c: Tone, skin: Surface = SKIN.bare) { for (const [t, q, r] of spots) { const { at, n } = place(t, q, 0.0025), up: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], u = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]], l = Math.hypot(...u) || 1, w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; b.face(Array.from({ length: 9 }, (_, k) => { const a = k / 9 * 6.283; return [0, 1, 2].map(x => at[x] + (u[x] * Math.cos(a) + w[x] * Math.sin(a)) / l * r) as unknown as V3; }), skin, tone(c)); } }
