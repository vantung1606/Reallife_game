import type { Builder, V3 } from './builder';
import type { Random } from './facade';
import { SURFACE } from './material';
import { ball } from './story';
import { mix, rgb, type Rgb } from './types';

// The plants of the gardens, plump and bright like everything in the storybook town. A stage is 0 for sprouts, 1 for young plants, 2 for grown ones and 3 for ripe ones.
const P = SURFACE.plain, LEAF = rgb(0x6fb04a), DEEP = rgb(0x4a8a3c), FRESH = rgb(0x9ccf5a), PALE = rgb(0xd7ecA0), STEM = rgb(0x86b554), STICK = rgb(0xc98d55), EARTH = rgb(0x8a5f43), WET = rgb(0x5d3d2c), TIMBER = rgb(0xd9a56b), CREAM = rgb(0xfff1d8);
type Paint = Rgb;
/** Everything a drawing of a plant is made with. s: 1 or -1, the side from which people look at the bed; fine: seen from close by. */
export interface Pen { b: Builder; random: Random; s: number; fine: boolean }

/** A pointed leaf that bends over, seen from both sides. turn: where it points; lift: how steep it starts; droop: how far it sinks. */
export function leaf({ b, fine }: Pen, x: number, y: number, z: number, turn: number, long: number, wide: number, lift: number, droop: number, color: Paint, tip: Paint = mix(color, FRESH, 0.45)) {
  const c = Math.cos(turn), s = Math.sin(turn), n = fine ? 3 : 2, at = (t: number, side: number, up: number): V3 => { const out = long * t * Math.cos(lift) + 0, high = long * t * Math.sin(lift) - droop * t * t; return [x + c * out - s * side, y + high + up, z + s * out + c * side]; };
  const w = (t: number) => wide * Math.sin(Math.PI * Math.min(0.999, 0.16 + t * 0.84)) ** 0.8, rows = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = i === n ? 0.012 : w(t); return [at(t, -k, k * 0.35), at(t, 0, 0), at(t, k, k * 0.35)]; }), paint = (i: number) => mix(color, tip, i / n);
  b.patch(rows.map(r => [...r].reverse()), P, paint); b.patch(rows.map(r => r.map(p => [p[0], p[1] - 0.004, p[2]] as V3)), P, i => mix(paint(i), DEEP, 0.25));
}
export const crown = (pen: Pen, x: number, y: number, z: number, count: number, long: number, wide: number, lift: number, droop: number, color: Paint, tip?: Paint) => { const start = pen.random() * 6.283; for (let k = 0; k < count; k++) leaf(pen, x, y, z, start + k / count * 6.283 + (pen.random() - 0.5) * 0.3, long * (0.88 + pen.random() * 0.24), wide, lift * (0.9 + pen.random() * 0.2), droop, color, tip); };
export const stalk = ({ b, fine }: Pen, path: V3[], r: number, color: Paint) => b.tube(path, path.map((_, i) => r * (1 - 0.35 * i / (path.length - 1))), fine ? 6 : 4, P, color, true);
/** A round body whose half profile is given from the bottom up; ribs: how deep the furrows are; paint: by angle and height. */
export function body({ b }: Pen, x: number, y: number, z: number, profile: readonly (readonly [number, number])[], sides: number, paint: Paint | ((turn: number, up: number) => Paint), rib: (turn: number) => number = () => 1) {
  b.patch(profile.map(([r, h]) => Array.from({ length: sides + 1 }, (_, j) => { const q = -j / sides * 6.28318, k = r * rib(q); return [x + Math.cos(q) * k, y + h, z + Math.sin(q) * k] as V3; })), P, typeof paint === 'function' ? (i, j) => paint(j / sides * 6.28318, i / (profile.length - 1)) : paint);
}
export const round = (r: number, h: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const q = (i / n - 0.5) * Math.PI; return [Math.max(0.004, Math.cos(q) * r), (Math.sin(q) + 1) * h / 2]; });

// --- what is picked
export function carrot(pen: Pen, x: number, y: number, z: number, k: number, whole: boolean) {
  const r = 0.075 * k; if (whole) body(pen, x, y - 0.36 * k, z, [[0.004, 0], [r * 0.42, 0.1 * k], [r * 0.8, 0.24 * k], [r, 0.33 * k], [r * 0.7, 0.375 * k], [0.01, 0.385 * k]], 10, (_, u) => mix(rgb(0xf0802e), rgb(0xffa24a), u)); else body(pen, x, y - 0.03, z, [[r, 0], [r, 0.05 * k], [r * 0.68, 0.085 * k], [0.01, 0.095 * k]], pen.fine ? 9 : 6, rgb(0xf58a35));
  crown(pen, x, y + (whole ? 0.01 : 0.05 * k), z, pen.fine ? 7 : 4, 0.3 * k, 0.035 * k, 1.15, 0.08 * k, LEAF, FRESH);
}
function cabbage(pen: Pen, x: number, y: number, z: number, k: number, ripe: boolean) {
  crown(pen, x, y, z, pen.fine ? 7 : 5, 0.36 * k, 0.17 * k, 0.55, 0.06 * k, mix(DEEP, LEAF, 0.55), rgb(0xa9d67a)); if (!ripe) { crown(pen, x, y + 0.03, z, 5, 0.23 * k, 0.12 * k, 1.1, 0.02, LEAF, PALE); return; }
  body(pen, x, y + 0.02, z, round(0.205 * k, 0.36 * k, pen.fine ? 7 : 5), pen.fine ? 14 : 9, (q, u) => mix(rgb(0xa9d67a), rgb(0xe6f4bb), 0.35 + 0.35 * u + 0.3 * Math.max(0, Math.cos(q * 3))), q => 1 + 0.035 * Math.cos(q * 6)); crown(pen, x, y + 0.05 * k, z, 4, 0.27 * k, 0.14 * k, 1.25, 0.07 * k, rgb(0x9fd06f), PALE);
}
export const cap = (pen: Pen, x: number, y: number, z: number, r: number, color: Paint) => { for (let k = 0; k < 5; k++) { const q = -k * 1.2566 - 0.4, at = (turn: number, out: number, up: number): V3 => [x + Math.cos(q + turn) * out, y + up, z + Math.sin(q + turn) * out]; pen.b.face([[x, y + 0.006, z], at(0.5, r * 0.36, 0.002), at(0, r, -r * 0.3), at(-0.5, r * 0.36, 0.002)], P, color); } };
export function tomato(pen: Pen, x: number, y: number, z: number, k: number, color: Paint) { body(pen, x, y - 0.085 * k, z, round(0.085 * k, 0.15 * k, pen.fine ? 6 : 4), pen.fine ? 10 : 7, (_, u) => mix(color, rgb(0xffb08a), u > 0.6 ? 0.25 : 0), q => 1 + 0.03 * Math.cos(q * 5)); if (pen.fine) cap(pen, x, y + 0.062 * k, z, 0.07 * k, DEEP); }
function chili(pen: Pen, x: number, y: number, z: number, k: number, lean: number, color: Paint) { const c = Math.cos(lean), s = Math.sin(lean); pen.b.tube([[x, y, z], [x + c * 0.015 * k, y + 0.07 * k, z + s * 0.015 * k], [x + c * 0.045 * k, y + 0.145 * k, z + s * 0.045 * k], [x + c * 0.09 * k, y + 0.19 * k, z + s * 0.09 * k]], [0.024 * k, 0.03 * k, 0.02 * k, 0.003], pen.fine ? 7 : 5, P, color); }
function cob(pen: Pen, x: number, y: number, z: number, k: number, turn: number) {
  const at = (r: number, h: number): V3 => [x + Math.cos(turn) * (h * 0.35 + 0.02) * k, y + h * k, z + Math.sin(turn) * (h * 0.35 + 0.02) * k + r * 0]; pen.b.tube([at(0, 0), at(0, 0.08), at(0, 0.2), at(0, 0.29), at(0, 0.33)], [0.03, 0.062, 0.06, 0.036, 0.004].map(r => r * k), pen.fine ? 9 : 6, P, rgb(0xffcf4a)); for (const d of [-0.9, 0.9]) leaf({ ...pen, fine: false }, x, y - 0.02 * k, z, turn + d, 0.22 * k, 0.06 * k, 1.05, 0, FRESH, PALE);
}
export function berry(pen: Pen, x: number, y: number, z: number, k: number, color: Paint) { body(pen, x, y - 0.1 * k, z, [[0.004, 0], [0.034 * k, 0.022 * k], [0.058 * k, 0.062 * k], [0.05 * k, 0.095 * k], [0.01, 0.105 * k]], pen.fine ? 9 : 6, (q, u) => Math.sin(q * 5 + u * 14) > 0.86 ? rgb(0xffe08a) : color); cap(pen, x, y + 0.006, z, 0.062 * k, LEAF); }
function sunflower(pen: Pen, x: number, y: number, z: number, k: number, open: boolean) {
  const s = pen.s, tilt = 0.5, face = (r: number, q: number, out: number): V3 => { const u = Math.cos(q) * r, v = Math.sin(q) * r; return [x + u, y + v * Math.cos(tilt) + out * Math.sin(tilt), z + s * (out * Math.cos(tilt) - v * Math.sin(tilt))]; }, n = pen.fine ? 14 : 9, b = pen.b, gold = rgb(0xffc62e), warm = rgb(0xffa41f), flip = (p: V3[]) => (s > 0 ? p : p.reverse());
  if (!open) { ball(b, x, y, z, 0.075 * k, LEAF); return; }
  for (let i = 0; i < n; i++) { const q = i / n * 6.283, w = 3.6 / n; for (const back of [false, true]) { const p = [face(0.1 * k, q - w * 0.5, 0.01), face(0.22 * k, q - w * 0.42, 0.03), face(0.31 * k, q, 0), face(0.22 * k, q + w * 0.42, 0.03), face(0.1 * k, q + w * 0.5, 0.01)]; b.face(flip(back ? [...p].reverse() : p), P, back || i % 2 ? warm : gold); } }
  const rings = [[0.14, 0.015], [0.115, 0.05], [0.06, 0.072], [0.004, 0.078]].map(([r, out]) => Array.from({ length: 13 }, (_, j) => face(r * k, j / 12 * 6.283, out * k))); b.patch(rings.map(r => (s > 0 ? r : [...r].reverse())), P, i => mix(rgb(0x7a4a24), rgb(0xb5793a), i / 3)); const rear = [[0.004, -0.05], [0.09, -0.035], [0.14, 0.01]].map(([r, out]) => Array.from({ length: 9 }, (_, j) => face(r * k, j / 8 * 6.283, out * k))); b.patch(rear.map(r => (s > 0 ? r : [...r].reverse())), P, LEAF);
}
function pumpkin(pen: Pen, x: number, y: number, z: number, k: number, color: Paint) { const n = pen.fine ? 30 : 15; body(pen, x, y, z, [[0.09, 0.012], [0.22, 0], [0.33, 0.09], [0.355, 0.2], [0.3, 0.31], [0.17, 0.365], [0.06, 0.345], [0.02, 0.33]].map(([r, h]) => [r * k, h * k] as const), n, q => mix(color, rgb(0xd96a1c), 0.55 * (0.5 - 0.5 * Math.cos(q * 10 + 3.14159)) ** 2), q => 1 - 0.09 * (0.5 - 0.5 * Math.cos(q * 10 + 3.14159)) ** 2); stalk(pen, [[x, y + 0.33 * k, z], [x + 0.015, y + 0.42 * k, z], [x + 0.06 * k, y + 0.49 * k, z + 0.02]], 0.04 * k, DEEP); }
export function melon(pen: Pen, x: number, y: number, z: number, k: number, turn: number) {
  const n = pen.fine ? 24 : 14, c = Math.cos(turn), s = Math.sin(turn), dark = rgb(0x2f7d3b), light = rgb(0x9bd05c), rows = Array.from({ length: pen.fine ? 11 : 8 }, (_, i, all = pen.fine ? 10 : 7) => { const q = (i / all - 0.5) * Math.PI, r = Math.max(0.006, Math.cos(q)) * 0.235 * k, l = Math.sin(q) * 0.33 * k; return Array.from({ length: n + 1 }, (_, j) => { const a = j / n * 6.28318, u = Math.cos(a) * r, v = Math.sin(a) * r; return [x + c * l - s * u, y + 0.225 * k + v, z + s * l + c * u] as V3; }); });
  pen.b.patch(rows, P, (i, j) => (Math.floor(j + (i % 2 ? 0.5 : 0)) % 3 === 0 ? dark : mix(light, PALE, j % 3 === 2 ? 0.25 : 0)));
}
export function greens(pen: Pen, x: number, y: number, z: number, k: number, count: number) { for (let i = 0; i < count; i++) { const q = i / count * 6.283 + pen.random(), out = 0.035 * k, h = (0.24 + pen.random() * 0.1) * k, lean = 0.09 * k, tx = x + Math.cos(q) * lean, tz = z + Math.sin(q) * lean; pen.b.tube([[x + Math.cos(q) * out * 0.4, y, z + Math.sin(q) * out * 0.4], [tx, y + h, tz]], [0.012 * k, 0.008 * k], 4, P, PALE); for (const [t, l] of [[0.55, 0.13], [0.8, 0.15], [1, 0.16]]) leaf({ ...pen, fine: false }, x + (tx - x) * t, y + h * t, z + (tz - z) * t, q + (t === 1 ? 0 : t < 0.7 ? 1.3 : -1.3), l * k, 0.032 * k, 0.75, 0.03 * k, LEAF, FRESH); } }

// --- how each of them grows
interface Kind { /** Where the plants stand: across and deep. */ grid: readonly [number, number]; grow: (pen: Pen, x: number, y: number, z: number, stage: number, i: number) => void; show: (pen: Pen) => void }
const SIZE = [0, 0.52, 0.86, 1], RED = rgb(0xe8432f), UNRIPE = rgb(0x9fce5c);
const bushy = (close: Pen, x: number, y: number, z: number, h: number, r: number, pen = { ...close, fine: false }) => { stalk(pen, [[x, y, z], [x, y + h * 0.7, z]], 0.022, STEM); for (const [t, n, l] of close.fine ? [[0.32, 5, 1.1], [0.6, 5, 1], [0.9, 4, 0.8]] : [[0.4, 4, 1.1], [0.8, 4, 0.9]]) crown(pen, x, y + h * t, z, n, r * l, r * 0.3, 0.5, r * 0.22, mix(DEEP, LEAF, t), FRESH); };
const KINDS: Record<string, Kind> = {
  rau_muong: { grid: [6, 3], grow: (pen, x, y, z, stage) => greens(pen, x, y, z, SIZE[stage] * 1.12, stage < 2 ? 3 : pen.fine ? 5 : 3), show: pen => { for (const u of [-0.08, 0, 0.08]) greens(pen, u, 0, 0, 1.15, 5); body(pen, 0, 0.055, 0, [[0.115, 0], [0.12, 0.03], [0.115, 0.06]], 14, rgb(0xe9b45c)); } },
  ca_rot: { grid: [6, 3], grow: (pen, x, y, z, stage) => { if (stage === 3) carrot(pen, x, y, z, 1.1, false); else crown(pen, x, y, z, pen.fine ? 6 : 4, 0.28 * SIZE[stage], 0.034, 1.15, 0.06, LEAF, FRESH); }, show: pen => { for (const [u, h] of [[-0.13, 0], [0.02, 0.05], [0.16, 0.01]]) carrot(pen, u, h, 0, 1, true); } },
  bap_cai: { grid: [3, 2], grow: (pen, x, y, z, stage) => cabbage(pen, x, y, z, SIZE[stage] * 1.06, stage === 3), show: pen => cabbage(pen, 0, 0, 0, 1, true) },
  ca_chua: { grid: [4, 2], grow: (pen, x, y, z, stage, i) => { const h = 0.92 * SIZE[stage]; if (stage > 1) pen.b.tube([[x + 0.04, y, z], [x + 0.04, y + 1.02, z]], [0.017, 0.014], 5, P, STICK, true); bushy(pen, x, y, z, h, 0.23 * SIZE[stage]); if (stage < 2) return; const ripe = stage === 3; for (let k = 0; k < 3; k++) { const q = i * 1.7 + k * 2.1; tomato(pen, x + Math.cos(q) * 0.15, y + h * (0.38 + k * 0.2), z + Math.sin(q) * 0.15, ripe ? 1 : 0.68, ripe ? RED : UNRIPE); } }, show: pen => { tomato(pen, -0.075, 0.1, 0.02, 1.15, RED); tomato(pen, 0.09, 0.09, 0, 1, RED); } },
  ot: { grid: [4, 2], grow: (pen, x, y, z, stage, i) => { const h = 0.5 * SIZE[stage]; bushy(pen, x, y, z, h, 0.21 * SIZE[stage]); if (stage < 2) return; for (let k = 0; k < (pen.fine ? 6 : 4); k++) { const q = i + k * 1.25; chili(pen, x + Math.cos(q) * 0.12, y + h * (0.62 + 0.12 * (k % 3)), z + Math.sin(q) * 0.12, stage === 3 ? 1 : 0.7, q, stage === 3 ? mix(RED, rgb(0xff8a3a), (k % 3) * 0.25) : UNRIPE); } }, show: pen => { chili(pen, -0.07, 0, 0, 1.35, 2.7, RED); chili(pen, 0, 0.01, 0.03, 1.5, 0.6, rgb(0xd8321f)); chili(pen, 0.08, 0, 0, 1.25, 0.2, rgb(0xf2663a)); } },
  ngo: { grid: [5, 2], grow: (pen, x, y, z, stage, i) => { const h = 1.5 * SIZE[stage]; stalk(pen, [[x, y, z], [x, y + h * 0.5, z], [x, y + h, z]], 0.03, STEM); const n = pen.fine ? 7 : 5; for (let k = 0; k < n; k++) leaf(pen, x, y + h * (0.12 + 0.72 * k / n), z, i * 0.9 + k * 2.5, 0.42 * SIZE[stage], 0.045, 0.95, 0.24, mix(DEEP, LEAF, k / n), FRESH); if (stage < 2) return; for (const k of [0, 1, 2]) pen.b.tube([[x, y + h, z], [x + Math.cos(k * 2.1) * 0.07, y + h + 0.13, z + Math.sin(k * 2.1) * 0.07]], [0.012, 0.005], 4, P, rgb(0xe5c26a)); if (stage === 3) cob(pen, x, y + h * 0.42, z, 1.05, pen.s * 1.3 + (i % 3 - 1) * 0.7); }, show: pen => { cob(pen, -0.07, 0, 0, 1, 2.6); cob(pen, 0.08, 0.02, 0.04, 1.05, 0.5); } },
  dau_tay: { grid: [5, 3], grow: (pen, x, y, z, stage, i) => { crown({ ...pen, fine: false }, x, y, z, pen.fine ? 7 : 5, 0.2 * SIZE[stage], 0.065 * SIZE[stage], 0.75, 0.05, mix(DEEP, LEAF, 0.5), FRESH); if (stage === 2) ball(pen.b, x + 0.05, y + 0.17, z + 0.04 * pen.s, 0.03, CREAM, P, 6); if (stage === 3) for (let k = 0; k < 3; k++) { const q = i * 0.8 + k * 2.1; berry(pen, x + Math.cos(q) * 0.15, y + 0.17, z + Math.sin(q) * 0.13 + 0.03 * pen.s, 1.35, rgb(0xf0394a)); } }, show: pen => { berry(pen, -0.06, 0.11, 0, 1.5, rgb(0xf0394a)); berry(pen, 0.07, 0.1, 0.03, 1.35, rgb(0xe02a40)); } },
  huong_duong: { grid: [4, 2], grow: (pen, x, y, z, stage, i) => { const h = (1.12 + (i % 3) * 0.13) * SIZE[stage]; stalk(pen, [[x, y, z], [x + 0.02, y + h * 0.5, z], [x, y + h, z]], 0.028, STEM); for (let k = 0; k < (pen.fine ? 5 : 3); k++) leaf(pen, x, y + h * (0.2 + 0.14 * k), z, i + k * 2.4, 0.27 * SIZE[stage], 0.09 * SIZE[stage], 0.45, 0.08, mix(DEEP, LEAF, 0.5), FRESH); if (stage > 1) sunflower(pen, x, y + h, z + 0.03 * pen.s, stage === 3 ? 1 : 0.8, stage === 3); }, show: pen => sunflower(pen, 0, 0.2, 0, 0.8, true) },
  bi_do: { grid: [2, 1], grow: (pen, x, y, z, stage, i) => { crown(pen, x, y, z, pen.fine ? 8 : 6, 0.5 * SIZE[stage], 0.16 * SIZE[stage], 0.62, 0.16, mix(DEEP, LEAF, 0.4), FRESH); if (stage === 2) pumpkin(pen, x + 0.05, y, z + 0.1 * pen.s, 0.55, UNRIPE); if (stage === 3) { pumpkin(pen, x - 0.05, y, z + 0.1 * pen.s, 1.05, rgb(0xff9632)); pumpkin(pen, x + (i ? -0.42 : 0.42), y, z - 0.18 * pen.s, 0.6, rgb(0xffab48)); } }, show: pen => pumpkin(pen, 0, 0, 0, 1, rgb(0xff9632)) },
  dua_hau: { grid: [2, 1], grow: (pen, x, y, z, stage, i) => { for (const [u, v] of [[0, -0.12], [0.3, 0.1], [-0.3, 0.08]]) crown(pen, x + u, y, z + v * pen.s, 5, 0.3 * SIZE[stage], 0.09 * SIZE[stage], 0.55, 0.1, mix(DEEP, LEAF, 0.3), FRESH); if (stage === 2) melon(pen, x, y, z + 0.12 * pen.s, 0.55, 0.3 + i); if (stage === 3) melon(pen, x, y, z + 0.1 * pen.s, 1.15, 0.25 - i * 0.6); }, show: pen => melon(pen, 0, 0, 0, 1, 0.35) },
};
export const CROPS = Object.keys(KINDS);
export const hasCrop = (code: string) => code in KINDS;
/** What is picked, lying at 0,0,0, for pictures. */
export function produce(pen: Pen, code: string) { KINDS[code].show(pen); }

/** How high the soil lies in a bed. */
export const SOIL = 0.23;
const W = 0.95, D = 0.65;
/** A wooden bed full of soil in soft ridges. x, z: its middle. */
export function bedFrame({ b, fine }: Pen, x: number, z: number) {
  const t = 0.07, h = 0.27; for (const s of [-1, 1]) { b.box(x - W, x + W, 0, h, s > 0 ? z + D - t : z - D, s > 0 ? z + D : z - D + t, P, TIMBER, 'ftlrk'); b.box(s > 0 ? x + W - t : x - W, s > 0 ? x + W : x - W + t, 0, h, z - D, z + D, P, mix(TIMBER, STICK, 0.3), 'ftlrk'); }
  for (const u of [-1, 1]) for (const v of [-1, 1]) b.lathe(x + u * (W - 0.03), z + v * (D - 0.03), fine ? [[0.075, 0], [0.075, h + 0.05], [0.055, h + 0.1], [0.012, h + 0.125]] : [[0.075, 0], [0.06, h + 0.09]], fine ? 8 : 5, P, STICK); soil(b, x, z, 0, EARTH, fine);
}
function soil(b: Builder, x: number, z: number, lift: number, color: Paint, fine: boolean) {
  const n = fine ? 12 : 6, deep = mix(color, rgb(0x3d281d), 0.35); b.patch(Array.from({ length: n + 1 }, (_, i) => { const v = i / n; return [-1, -0.94, 0.94, 1].map(u => [x + u * (W - 0.06), SOIL - 0.03 + lift + (Math.abs(u) === 1 ? 0 : 0.045 * (0.5 + 0.5 * Math.cos((v * 3 - 0.5) * 6.283))), z + (D - 0.06) * (1 - 2 * v)] as V3); }), P, i => mix(color, deep, 0.5 - 0.5 * Math.cos((i / n * 3) * 6.283)));
}
/** Soil that has drunk is darker. */
export const wetSoil = ({ b, fine }: Pen, x: number, z: number) => soil(b, x, z, 0.006, WET, fine);
/** The plants of one bed. */
export function plants(pen: Pen, code: string, stage: number, x: number, z: number) {
  const kind = KINDS[code], [across, deep] = kind.grid, { random } = pen; let i = 0;
  for (let row = 0; row < deep; row++) for (let k = 0; k < across; k++) {
    const u = x + ((k + 0.5) / across - 0.5) * 1.72 + (random() - 0.5) * 0.04, v = z + ((row + 0.5) / deep - 0.5) * 1.08 + (random() - 0.5) * 0.03, y = SOIL - 0.01;
    if (stage === 0) { for (const q of [0.4, 3.5]) leaf({ ...pen, fine: false }, u, y, v, q + random(), 0.13, 0.05, 0.8, 0.03, FRESH, PALE); } else kind.grow(pen, u, y, v, stage, i); i++;
  }
}
/** A friendly scarecrow between two beds, arms wide over the plants. */
export function scarecrow({ b, s }: Pen, x: number, z: number, shirt: Paint) {
  const f = (u: number, y: number, v: number): V3 => [x + u, y, z + v * s], straw = rgb(0xf0cf7a); b.lathe(x, z, [[0.035, 0], [0.03, 1.5]], 6, P, STICK); b.tube([f(-0.55, 1.2, 0), f(0, 1.24, 0), f(0.55, 1.2, 0)], [0.024, 0.026, 0.024], 6, P, STICK, true);
  b.lathe(x, z, [[0.2, 0.78], [0.17, 0.95], [0.13, 1.2], [0.09, 1.31]], 10, P, shirt); for (const k of [-1, 1]) { b.tube([f(k * 0.08, 1.24, 0), f(k * 0.44, 1.21, 0)], [0.085, 0.075], 7, P, shirt); for (const d of [-0.05, 0, 0.05]) b.tube([f(k * 0.44, 1.21, 0), f(k * 0.56, 1.19 + d, d)], [0.022, 0.008], 4, P, straw); }
  ball(b, x, 1.5, z, 0.185, rgb(0xfbe2b8), P, 12); b.lathe(x, z, [[0.36, 1.58], [0.34, 1.62], [0.17, 1.66], [0.13, 1.82], [0.01, 1.86]], 14, P, straw); b.lathe(x, z, [[0.176, 1.655], [0.17, 1.71]], 14, P, rgb(0xe2604a));
  for (const k of [-1, 1]) { ball(b, x + k * 0.068, 1.515, z + 0.168 * s, 0.022, rgb(0x4b362b), P, 6); ball(b, x + k * 0.115, 1.462, z + 0.145 * s, 0.026, rgb(0xff9c8c), P, 6); } b.tube([-0.05, -0.025, 0, 0.025, 0.05].map(u => f(u, 1.437 + u * u * 9, 0.176 - u * u * 3)), [0.007, 0.009, 0.009, 0.009, 0.007], 4, P, rgb(0x8a4a3a));
}
/** A tin watering can. y: its foot; the spout points along +x. */
export function wateringCan(b: Builder, x: number, y: number, z: number, color: Paint = rgb(0x5fa8c9)) {
  const rim = mix(color, CREAM, 0.45); b.lathe(x, z, [[0.09, y], [0.098, y + 0.02], [0.088, y + 0.15], [0.07, y + 0.175]], 12, P, color); b.lathe(x, z, [[0.102, y], [0.102, y + 0.018]], 12, P, rim); b.tube([[x + 0.07, y + 0.05, z], [x + 0.16, y + 0.12, z], [x + 0.235, y + 0.205, z]], [0.024, 0.018, 0.014], 7, P, color); b.tube([[x + 0.225, y + 0.195, z], [x + 0.262, y + 0.232, z]], [0.018, 0.042], 9, P, rim, true); b.tube([[x - 0.085, y + 0.03, z], [x - 0.165, y + 0.08, z], [x - 0.14, y + 0.19, z], [x - 0.02, y + 0.225, z], [x + 0.045, y + 0.17, z]], [0.012, 0.012, 0.012, 0.012, 0.012], 6, P, rim);
}
