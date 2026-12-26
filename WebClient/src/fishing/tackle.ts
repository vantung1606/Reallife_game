import { type BufferGeometry, MeshStandardMaterial, Vector3 } from 'three';
import { Builder, type V3 } from '../world/builder';
import { SURFACE } from '../world/material';
import { lampLit, underLamps } from '../world/night';
import { ball } from '../world/story';
import { mix, rgb, type Rgb } from '../world/types';
import { SKIN, sweep, limb, tail, eyes, type Ring } from './shape';

const PLAIN = SURFACE.plain, CREAM = rgb(0xfff6e4), COCOA = rgb(0x5f4636), GOLD = rgb(0xf4c04e), CORAL = rgb(0xff7f6e), CORK = rgb(0xe2b480), SILVER = rgb(0xdfe7ea);
/** Rods point along +y, the hand holds them at 0, and -z is the side that hangs towards the ground. */
interface RodLook { /** Metres from the hand to the tip. */ long: number; /** How far it bends under a strong pull. */ soft: number; build: (b: Builder, long: number) => void }

const ring = (b: Builder, y: number, r: number, h: number, color: Rgb) => b.tube([[0, y - h / 2, 0], [0, y - h / 4, 0], [0, y + h / 4, 0], [0, y + h / 2, 0]], [r * 0.8, r, r, r * 0.8], 10, PLAIN, color, true);
/** An eye that leads the line: a small loop on a foot. */
function guide(b: Builder, y: number, r: number, off: number, color: Rgb) { const loop = Array.from({ length: 11 }, (_, k) => { const a = k / 10 * Math.PI * 2; return [Math.sin(a) * r, y, -off - r + Math.cos(a) * r] as V3; }); b.tube(loop, loop.map(() => 0.0042), 5, PLAIN, color); }
const thread = (b: Builder, points: readonly V3[]) => b.tube(points, points.map(() => 0.0032), 4, PLAIN, CREAM, true);
/** A reel that hangs under the rod: a foot, a drum with the line on it, and a crank on the left. */
function reel(b: Builder, y: number, r: number, body: Rgb, drum: Rgb, knob: Rgb, wide = 0.075) {
  b.tube([[0, y, 0], [0, y, -0.05 - r * 0.3]], [0.014, 0.017], 8, PLAIN, body, true); const z = -0.05 - r, disc = (x: number, w: number, q: number, c: Rgb) => b.tube([[x - w / 2, y, z], [x - w * 0.35, y, z], [x + w * 0.35, y, z], [x + w / 2, y, z]], [q * 0.86, q, q, q * 0.86], 18, PLAIN, c, true);
  disc(0, wide * 0.72, r * 0.74, drum); disc(-wide / 2, 0.018, r, body); disc(wide / 2, 0.018, r, body); disc(-wide / 2 - 0.013, 0.012, r * 0.4, knob);
  b.tube([[-wide / 2 - 0.024, y, z], [-wide / 2 - 0.028, y + r * 0.45, z - r * 0.55], [-wide / 2 - 0.03, y + r * 0.72, z - r * 0.8]], [0.008, 0.007, 0.007], 6, PLAIN, SILVER, true); b.tube([[-wide / 2 - 0.026, y + r * 0.72, z - r * 0.8], [-wide / 2 - 0.05, y + r * 0.72, z - r * 0.8], [-wide / 2 - 0.07, y + r * 0.72, z - r * 0.8]], [0.011, 0.016, 0.012], 9, PLAIN, knob, true);
}
/** A blank that gets thinner, with a colour that may change along it. */
function blank(b: Builder, from: number, long: number, thick: number, thin: number, color: (t: number) => Rgb, n = 18, sides = 8) { b.patch(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, y = from + (long - from) * t, r = thick + (thin - thick) * t ** 0.8; return Array.from({ length: sides + 1 }, (_, j) => { const q = j / sides * Math.PI * 2; return [Math.sin(q) * r, y, Math.cos(q) * r] as V3; }); }), PLAIN, i => color(i / n)); }

function bamboo(b: Builder, long: number) {
  const young = rgb(0xb9c765), old = rgb(0xe3c46d), knot = rgb(0xa98d3f), joints = 9, rows: V3[][] = [], tones: Rgb[] = [];
  for (let k = 0; k < joints; k++) for (const [f, bulge] of [[0, 1.3], [0.05, 1.32], [0.1, 1], [0.9, 0.97]] as const) { const t = (k + f) / joints, y = -0.3 + (long + 0.3) * t, r = (0.026 - 0.0195 * t ** 0.75) * bulge; rows.push(Array.from({ length: 11 }, (_, j) => { const q = j / 10 * Math.PI * 2; return [Math.sin(q) * r, y, Math.cos(q) * r] as V3; })); tones.push(bulge > 1.1 ? knot : mix(old, young, t)); }
  rows.push(rows[0].map(() => [0, long, 0] as V3)); tones.push(young); b.patch(rows, PLAIN, i => tones[i]); ball(b, 0, -0.3, 0, 0.032, knot, PLAIN, 10);
  // Cloth wound round the grip, and a twig that somebody forgot to cut.
  for (let k = 0; k < 7; k++) ring(b, -0.2 + k * 0.045, 0.034, 0.047, k % 2 ? CREAM : CORAL); reel(b, 0.2, 0.062, rgb(0xb97a4a), CORAL, GOLD, 0.07);
  b.tube([[0, 0.62, 0.012], [0.03, 0.68, 0.05], [0.045, 0.76, 0.075]], [0.006, 0.0045, 0.003], 5, PLAIN, knot); for (const [x, y, z, dx, dz] of [[0.045, 0.76, 0.075, 0.55, 0.5], [0.03, 0.69, 0.052, -0.4, 0.8]] as const) { const leaf = (side: number) => [0, 0.33, 0.66, 1].map(t => [-1, 0, 1].map(s => { const w = 0.024 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) * s * side; return [x + dx * 0.15 * t - dz * w, y + 0.11 * t - 0.05 * t * t, z + dz * 0.15 * t + dx * w] as V3; })); b.patch(leaf(1), PLAIN, rgb(0x86b552)); b.patch(leaf(-1), PLAIN, rgb(0x9cc866)); }
  thread(b, [[0, 0.26, -0.1], [0, 0.6, -0.028], [0, long * 0.6, -0.02], [0, long, 0]]); ring(b, long - 0.02, 0.011, 0.03, CORAL);
}
function fibre(b: Builder, long: number) {
  const teal = rgb(0x2fa7a3), deep = rgb(0x1f7f8c); ball(b, 0, -0.32, 0, 0.034, COCOA, PLAIN, 10); b.tube([[0, -0.32, 0], [0, -0.27, 0], [0, -0.14, 0], [0, -0.1, 0]], [0.03, 0.032, 0.027, 0.022], 12, PLAIN, CORK, true); b.tube([[0, -0.1, 0], [0, 0.16, 0]], [0.018, 0.018], 10, PLAIN, COCOA); b.tube([[0, 0.16, 0], [0, 0.2, 0], [0, 0.34, 0], [0, 0.38, 0]], [0.021, 0.03, 0.024, 0.016], 12, PLAIN, CORK, true);
  blank(b, 0.36, long, 0.014, 0.0045, t => mix(teal, deep, t)); for (const y of [0.42, 0.45, 0.74, 1.1, 1.42, 1.68]) ring(b, y, 0.017 - y * 0.0055, 0.018, y < 0.5 ? CREAM : GOLD); reel(b, 0.06, 0.07, rgb(0x3b6f9e), CREAM, GOLD);
  const eyesAt = [[0.74, 0.026], [1.1, 0.02], [1.42, 0.015], [1.68, 0.012], [long - 0.12, 0.01]] as const; for (const [y, r] of eyesAt) guide(b, y, r, 0.006, SILVER); thread(b, [[0, 0.12, -0.13], ...eyesAt.map(([y, r]) => [0, y, -0.006 - r] as V3), [0, long, -0.006]]); ball(b, 0, long, 0, 0.009, GOLD, PLAIN, 7);
}
function heavy(b: Builder, long: number) {
  const navy = rgb(0x3a4f8f), night = rgb(0x5b6fc0); ball(b, 0, -0.38, 0, 0.044, CORAL, PLAIN, 12); b.tube([[0, -0.38, 0], [0, -0.32, 0], [0, -0.16, 0], [0, -0.11, 0]], [0.037, 0.04, 0.036, 0.028], 12, PLAIN, rgb(0x4d4450), true); b.tube([[0, -0.11, 0], [0, 0.18, 0]], [0.024, 0.024], 10, PLAIN, navy); b.tube([[0, 0.18, 0], [0, 0.23, 0], [0, 0.42, 0], [0, 0.47, 0]], [0.028, 0.039, 0.032, 0.021], 12, PLAIN, rgb(0x4d4450), true);
  blank(b, 0.45, long, 0.021, 0.0075, t => mix(navy, night, t)); for (const y of [0.52, 0.56, 0.6, 0.95, 1.3, 1.62, 1.88]) ring(b, y, 0.025 - y * 0.0068, 0.024, y < 0.63 ? (y === 0.56 ? CREAM : CORAL) : GOLD); reel(b, 0.05, 0.1, GOLD, CREAM, CORAL, 0.1);
  const eyesAt = [[0.95, 0.034], [1.3, 0.028], [1.62, 0.022], [1.88, 0.017], [long - 0.1, 0.014]] as const; for (const [y, r] of eyesAt) guide(b, y, r, 0.009, GOLD); thread(b, [[0, 0.14, -0.19], ...eyesAt.map(([y, r]) => [0, y, -0.009 - r] as V3), [0, long, -0.008]]); ball(b, 0, long, 0, 0.014, CORAL, PLAIN, 8);
}
export const RODS: Record<string, RodLook> = { can_truc: { long: 2.05, soft: 0.62, build: bamboo }, can_may: { long: 2.0, soft: 0.5, build: fibre }, can_bien: { long: 2.15, soft: 0.38, build: heavy } };
export const rodOf = (code: string): RodLook => RODS[code] ?? RODS.can_truc;

// --- floats and baits
function float(b: Builder) {
  const at = (rows: readonly (readonly [number, number])[], c: Rgb) => b.lathe(0, 0, rows, 14, PLAIN, c); at([[0.004, -0.13], [0.007, -0.1], [0.012, -0.075]], COCOA); at([[0.012, -0.078], [0.045, -0.062], [0.072, -0.025], [0.078, 0.008]], CREAM); at([[0.078, 0.006], [0.08, 0.014], [0.078, 0.022]], CREAM); at([[0.078, 0.02], [0.07, 0.055], [0.045, 0.085], [0.014, 0.102]], rgb(0xf0503f)); at([[0.012, 0.1], [0.009, 0.16], [0.009, 0.2]], CREAM); ball(b, 0, 0.215, 0, 0.022, rgb(0xffb238), PLAIN, 10);
}
/** A hook with its barb, hanging down from a place. */
function hook(b: Builder, x: number, y: number, z: number, size: number, turn = 0) { const s = Math.sin(turn), c = Math.cos(turn), way = ([[0, 0], [0, -0.55], [0.06, -0.82], [0.24, -1], [0.44, -0.9], [0.52, -0.66], [0.5, -0.46]] as const).map(([u, v]) => [x + u * size * c, y + v * size, z + u * size * s] as V3); b.tube(way, way.map((_, k) => size * (k > 4 ? 0.022 : 0.034)), 6, PLAIN, SILVER, true); }
function worm(b: Builder) {
  hook(b, -0.02, 0.34, 0, 0.5); const way = Array.from({ length: 21 }, (_, k) => { const t = k / 20; return [-0.42 + 0.84 * t, 0.02 + 0.17 * Math.sin(t * 9.5), 0.05 + 0.1 * Math.cos(t * 7)] as V3; }), pink = rgb(0xf09a94), band = rgb(0xf7bcae);
  const n = way.length; limb(b, way, way.map((_, k) => 0.06 * (k < 2 ? 0.62 + 0.19 * k : 1)), mix(pink, COCOA, 0.12), pink, 14); limb(b, way.slice(11, 16), [0.058, 0.068, 0.07, 0.068, 0.058], band, band, 14); for (let k = 2; k < n - 1; k++) if (k < 11 || k > 15) limb(b, [way[k], [0, 1, 2].map(i => way[k][i] + (way[k + 1][i] - way[k][i]) * 0.3) as unknown as V3], [0.0625, 0.0625], pink, pink, 14); const [hx, hy, hz] = way[n - 1]; ball(b, hx, hy, hz, 0.064, pink, PLAIN, 14); for (const s of [-1, 1]) { ball(b, hx + 0.028, hy + 0.03, hz + 0.03 * s + 0.02, 0.015, rgb(0x3b2a2a), PLAIN, 8); }
}
function dough(b: Builder) {
  const leaf = (up: number) => Array.from({ length: 9 }, (_, i) => Array.from({ length: 7 }, (_, j) => { const t = i / 8, s = (j / 6 * 2 - 1) * up, w = 0.3 * Math.sin(Math.PI * (0.06 + 0.9 * t)) ** 0.8; return [s * w, -0.17 + 0.05 * s * s + 0.09 * (t - 0.5) ** 2, 0.48 - 0.96 * t] as V3; })); b.patch(leaf(1), PLAIN, (_, j) => (j === 3 ? rgb(0xa9d174) : rgb(0x74a94a))); b.patch(leaf(-1), PLAIN, rgb(0x5f9440));
  const crumb = rgb(0xf6dfae); for (const [x, y, z, r] of [[-0.13, -0.02, 0.1, 0.15], [0.14, -0.03, 0.04, 0.14], [0.0, -0.03, -0.17, 0.14], [0.01, 0.17, 0.0, 0.14]] as const) { ball(b, x, y, z, r, mix(crumb, CORK, r > 0.145 ? 0.12 : 0), PLAIN, 16); for (let k = 0; k < 9; k++) { const a = k * 2.4, e = 0.25 + (k % 4) * 0.3; ball(b, x + Math.sin(a) * Math.cos(e) * r, y + Math.sin(e) * r, z + Math.cos(a) * Math.cos(e) * r, 0.011, k % 3 ? CREAM : COCOA, PLAIN, 5); } }
}
function shrimp(b: Builder) {
  const flesh = rgb(0xffa58a), pale = rgb(0xffd3bd), way = Array.from({ length: 15 }, (_, k) => { const a = -0.35 + k / 14 * 3.5; return [0, 0.06 + Math.cos(a - 0.25) * 0.26, 0.05 + Math.sin(a + 0.55) * -0.31] as V3; }).map(([x, y, z]) => [x, y, -z] as V3), r = (k: number) => 0.105 * (1 - 0.66 * (k / 14) ** 1.25) * (k === 0 ? 0.6 : 1);
  limb(b, way, way.map((_, k) => r(k)), pale, flesh, 14); for (let k = 1; k < 13; k += 2) limb(b, [way[k], [0, 1, 2].map(i => (way[k][i] + way[k + 1][i]) / 2) as unknown as V3, way[k + 1]], [r(k) * 1.01, r(k) * 1.05, r(k + 1) * 0.97], flesh, flesh, 14); const [, hy, hz] = way[0]; ball(b, 0, hy, hz, r(0) * 1.25, flesh, PLAIN, 14); for (const s of [-1, 1]) { ball(b, 0.055 * s, hy + 0.055, hz + 0.04, 0.026, rgb(0x33252a), PLAIN, 10); limb(b, [[0.03 * s, hy + 0.02, hz + 0.06], [0.1 * s, hy + 0.16, hz + 0.16], [0.17 * s, hy + 0.13, hz + 0.02], [0.2 * s, hy + 0.05, hz - 0.12]], [0.007, 0.006, 0.005, 0.003], 0xf2765a, 0xf2765a, 6, SKIN.bare); }
  for (let k = 3; k < 9; k++) for (const s of [-1, 1]) { const [, y, z] = way[k]; b.tube([[0.03 * s, y - 0.05, z], [0.055 * s, y - 0.12, z + 0.02], [0.045 * s, y - 0.16, z + 0.05]], [0.009, 0.007, 0.004], 5, PLAIN, pale, true); } const [, ty, tz] = way[14]; for (const a of [-0.6, 0, 0.6]) { const fan = (side: number) => [0, 0.5, 1].map(t => [-1, 0, 1].map(s => [Math.sin(a) * 0.15 * t + s * side * 0.035 * Math.sin(Math.PI * (0.2 + 0.6 * t)), ty - 0.05 * t, tz + Math.cos(a) * 0.14 * t] as V3)); b.patch(fan(1), PLAIN, rgb(0xf2765a)); b.patch(fan(-1), PLAIN, rgb(0xf2765a)); }
}
function lure(b: Builder) {
  const RINGS: Ring[] = [[0, 0.02, 0.02, 0.02], [0.08, 0.1, 0.09, 0.075], [0.35, 0.15, 0.14, 0.11], [0.7, 0.1, 0.1, 0.075], [1, 0.03, 0.03, 0.02]], at = sweep(b, { path: t => [0, 0.36 - 0.68 * t], rings: RINGS, paint: (t, up) => mix(t < 0.3 ? rgb(0xf0503f) : mix(rgb(0xfff7e2), rgb(0xffd35c), 0.5 + 0.5 * up), CREAM, up < -0.6 ? 0.5 : 0), skin: SKIN.bare });
  eyes(b, at, 0.15, 1.15, 0.05, 0x2c5f8a); tail(b, at, { long: 0.18, up: 0.13, fork: 0.3, tone: 0xf0503f, edge: 0xffb238 }); for (const [y, z] of [[-0.13, 0.12], [-0.08, -0.22]] as const) { ball(b, 0, y, z, 0.018, SILVER, PLAIN, 8); for (const a of [0.4, 2.5, 4.6]) hook(b, 0, y - 0.005, z, 0.17, a); } const loop = Array.from({ length: 11 }, (_, k) => { const a = k / 10 * 6.283; return [0, Math.sin(a) * 0.03, 0.4 + Math.cos(a) * 0.03] as V3; }); b.tube(loop, loop.map(() => 0.007), 6, PLAIN, SILVER);
}
const BAITS: Record<string, (b: Builder) => void> = { giun: worm, bot: dough, tep: shrimp, moi_gia: lure };
export const hasTackle = (code: string) => code in RODS || code in BAITS;

const shapes = new Map<string, BufferGeometry>(), made = (code: string, build: (b: Builder) => void) => { let g = shapes.get(code); if (!g) { const b = new Builder(); build(b); g = b.build(); shapes.set(code, g); } return g; };
export const rodShape = (code: string): BufferGeometry => { const r = rodOf(code); return made(code in RODS ? code : 'can_truc', b => r.build(b, r.long)); };
export const baitShape = (code: string): BufferGeometry => made(code, BAITS[code] ?? worm);
export const floatShape = (): BufferGeometry => made('float', float);

const smooth = () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.9 });
/** For floats and baits. */
export const tackleMaterial = () => underLamps(smooth());
export interface RodMaterial extends MeshStandardMaterial { /** How far the tip is pushed aside (x and z), and the length of the rod (y). */ bend: Vector3 }
/** A rod that bends like a bow towards what pulls at it. Every one has its own. */
export function rodMaterial(long: number): RodMaterial {
  const bend = new Vector3(0, long, 0), m = Object.assign(smooth(), { bend });
  m.onBeforeCompile = s => { lampLit(s); s.uniforms.bend = { value: bend }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 bend;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = max(0.0, position.y) / bend.y; transformed.xz += bend.xz * k * k; transformed.y -= dot(bend.xz, bend.xz) / bend.y * 0.6 * k * k * k; }'); };
  return m;
}
