import type { Builder } from './builder';
import { Frame } from './builder';
import type { Site } from './buildings';
import { edges, flatRoof, rounded, shrub, WHITE } from './facade';
import { archDoor, archFrame } from './story';
import { SURFACE } from './material';
import { mix, rgb, type Rgb } from './types';

/** Colours of the bar, outside and inside. */
export const PLUM = rgb(0x6a5296), DEEP = rgb(0x43346b), PINK = rgb(0xff6fb5), CYAN = rgb(0x5fe3ff), GOLD = rgb(0xffd36b), NEON = [PINK, CYAN, GOLD, rgb(0xa68bff)];
const HIGH = 8.4, MIDDLE = 4.5;

/** Bent glass tubes in the shape of a cocktail glass, as tall as three metres. */
function glass(b: Builder, x: number, y: number, z: number) {
  const tube = (p: [number, number][], c: Rgb, r = 0.055) => b.tube(p.map(([u, v]) => [x + u, y + v, z] as [number, number, number]), p.map(() => r), 7, SURFACE.screen, c);
  tube([[-1.05, 2.9], [1.05, 2.9], [0, 1.45], [-1.05, 2.9]], CYAN); tube([[0, 1.45], [0, 0.12]], CYAN); tube([[-0.6, 0.06], [0.6, 0.06]], CYAN); tube([[-0.72, 2.45], [0.72, 2.45]], PINK); tube([[0.15, 1.95], [0.95, 3.45]], GOLD, 0.045);
  const ring = Array.from({ length: 13 }, (_, k) => [-0.85 + Math.cos(k / 12 * 6.283) * 0.34, 3.0 + Math.sin(k / 12 * 6.283) * 0.34] as [number, number]); tube(ring, GOLD, 0.045);
}
function notes(b: Builder, x: number, y: number, z: number) {
  const tube = (p: [number, number][], c: Rgb) => b.tube(p.map(([u, v]) => [x + u, y + v, z] as [number, number, number]), p.map(() => 0.055), 7, SURFACE.screen, c), dot = (u: number, v: number, c: Rgb) => tube(Array.from({ length: 11 }, (_, k) => [u + Math.cos(k / 10 * 6.283) * 0.3, v + Math.sin(k / 10 * 6.283) * 0.22] as [number, number]), c);
  dot(-0.7, 0.3, PINK); dot(0.7, 0.55, PINK); tube([[-0.4, 0.3], [-0.4, 2.3], [1, 2.6], [1, 0.55]], PINK); tube([[-0.4, 1.95], [1, 2.25]], PINK);
}
/** A low house with round corners, tall arched windows, neon round its edges and a terrace on the roof. */
export function nightbar(s: Site) {
  const { b, w, d, random, near } = s, x = w / 2, z = d / 2, plan = rounded(-x, -z, x, z, 1.6, near ? 5 : 2), front = new Frame(-x, z, 1, 0), all = edges(plan);
  for (const { frame, length } of all) { b.panel(frame, 0, length, 0, 0.7, 0, SURFACE.painted, DEEP); b.panel(frame, 0, length, 0.7, HIGH, 0, SURFACE.painted, PLUM); for (const [y, c] of [[MIDDLE, CYAN], [HIGH - 0.5, PINK]] as const) b.block(frame, -0.03, length + 0.03, y, y + 0.11, 0, 0.1, SURFACE.screen, c, 'ftb'); }
  flatRoof(b, plan, HIGH, SURFACE.painted, PLUM, 0.8);
  const c = x, bays: [number, number][] = [], side = (x - 3.4 - 1.8), n = Math.max(1, Math.round(side / 3.2)), step = side / n; for (let k = 0; k < n; k++) { bays.push([1.8 + k * step + 0.3, 1.8 + (k + 1) * step - 0.3]); bays.push([w - 1.8 - (k + 1) * step + 0.3, w - 1.8 - k * step - 0.3]); }
  for (const [l, r] of bays) { b.panel(front, l, r, 0.7, 3.5, 0.015, SURFACE.glass, rgb(0xf6b7e0)); if (near) archFrame(b, front, l, r, 0.7, 3.6, 0.5, 0.12, 0.1, 0.02, PINK); }
  if (near) {
    archDoor(b, front, c, 0, 1, 3, GOLD, WHITE, 0.06);
    b.block(front, c - 3.1, c + 3.1, 3.55, 3.95, 0, 2.1, SURFACE.plain, DEEP); b.block(front, c - 3.16, c + 3.16, 3.68, 3.8, 2.1, 2.16, SURFACE.screen, GOLD); for (const u of [c - 3.16, c + 3.1]) b.block(front, u, u + 0.06, 3.68, 3.8, 0, 2.16, SURFACE.screen, GOLD);
    for (const u of [-2.5, 2.5]) { b.lathe(u, z + 1.7, [[0.2, 0], [0.2, 0.25], [0.11, 0.4], [0.1, 3.3], [0.2, 3.55]], 12, SURFACE.plain, WHITE); b.lathe(u * 0.86, z + 0.7, [[0.3, 0], [0.38, 0.5], [0.32, 0.52]], 12, SURFACE.plain, DEEP); shrub(b, u * 0.86, z + 0.7, 0.5, 0.5, random, 0); }
    b.box(-1.5, 1.5, 0, 0.03, z, z + 3.4, SURFACE.plain, rgb(0xb23a6e), 'ftlr');
    // The terrace on the roof: parasols, and lamps on a line.
    for (const [u, v, k] of [[-0.6, 0.35, 0], [0, 0.45, 1], [0.6, 0.35, 2], [-0.3, -0.3, 3], [0.35, -0.35, 0]] as const) { const px = u * x, pz = v * z; b.lathe(px, pz, [[0.05, HIGH], [0.045, HIGH + 2.4]], 8, SURFACE.plain, WHITE); b.lathe(px, pz, [[1.5, HIGH + 2.1], [0.8, HIGH + 2.45], [0.04, HIGH + 2.7]], 10, SURFACE.plain, mix(NEON[k], WHITE, 0.35)); b.lathe(px, pz, [[0.5, HIGH + 0.75], [0.5, HIGH + 0.8]], 12, SURFACE.oak, WHITE); }
    for (let k = 0; k <= 16; k++) { const u = -x + 1 + (w - 2) * k / 16, y = HIGH + 2.9 - Math.sin(k / 16 * Math.PI * 4) ** 2 * 0.4; b.lathe(u, z - 1, [[0.02, y - 0.16], [0.09, y - 0.08], [0.02, y]], 8, SURFACE.screen, NEON[k % 4]); } for (const u of [-x + 1, 0, x - 1]) b.lathe(u, z - 1, [[0.06, HIGH], [0.05, HIGH + 2.95]], 8, SURFACE.plain, DEEP);
  }
  glass(b, -x * 0.64, MIDDLE + 0.35, z + 0.16); notes(b, x * 0.64, MIDDLE + 0.6, z + 0.16);
}
