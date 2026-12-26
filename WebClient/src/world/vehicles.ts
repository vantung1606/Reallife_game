import type { BufferGeometry } from 'three';
import { Builder, type V3 } from './builder';
import { SURFACE, type Surface } from './material';
import { rgb, type Rgb } from './types';

/** Sizes agree with Traffic.Kinds on the server. */
export const VEHICLES = [{ name: 'sedan', length: 4.5, width: 1.8 }, { name: 'suv', length: 4.6, width: 1.88 }, { name: 'van', length: 5.8, width: 2 }, { name: 'bus', length: 10.4, width: 2.5 }] as const;
export const PAINTS = [0xfff4e2, 0xfff4e2, 0x4d5160, 0xb4c6d2, 0xe5685a, 0x5a9fd4, 0x86b56c, 0xf3c96f], BUS_PAINT = 0xf09a4e;

const DARK = rgb(0x4c423e), BLACK = rgb(0x5b463b), GLASS = rgb(0x5b8494), WHITE: Rgb = [1, 1, 1], CREAM = rgb(0xfff1d8), RED = rgb(0xe8493c);
/** One cross-section: z along the vehicle (+ is forward), half widths at the bottom and top, heights, corner radius. */
type Station = readonly [z: number, low: number, high: number, y0: number, y1: number, r: number];
type Pick = (side: number, z: number) => readonly [Builder, Surface, Rgb];

/** Half outline from the sill up to the middle of the roof. Points 0-4 are the side, 5-7 the shoulder, 8-10 the top. */
function outline([, low, high, y0, y1, r]: Station): [number, number][] {
  const h = y1 - y0, q = Math.min(r, h * 0.45, high * 0.6), side = (t: number): [number, number] => [low + (high - low) * t + Math.sin(t * Math.PI) * 0.03, y0 + (h - q) * t], arc = (a: number): [number, number] => [high - q + Math.cos(a) * q, y1 - q + Math.sin(a) * q];
  return [[low * 0.96, y0], side(0.12), side(0.4), side(0.7), side(1), arc(0.45), arc(0.95), arc(1.5), [(high - q) * 0.66, y1 + 0.012], [(high - q) * 0.33, y1 + 0.02], [0, y1 + 0.024]];
}
/** Stretches a skin over the stations. pick(side, z) chooses the material; side counts outline points from the sill. */
function loft(stations: readonly Station[], pick: Pick, caps?: Pick) {
  const ring = stations.map(s => { const half = outline(s); return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])].map(([x, y]) => [x, y, s[0]] as V3); }), n = ring[0].length, last = ring.length - 1;
  const normal = (k: number, j: number): V3 => { const a = ring[Math.max(0, k - 1)][j], b = ring[Math.min(last, k + 1)][j], c = ring[k][Math.max(0, j - 1)], d = ring[k][Math.min(n - 1, j + 1)], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], w = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...w) || 1; return [w[0] / l, w[1] / l, w[2] / l]; };
  const flip = stations[last][0] < stations[0][0] ? -1 : 1, turn = (v: V3): V3 => [v[0] * flip, v[1] * flip, v[2] * flip];
  for (let k = 0; k < last; k++) for (let j = 0; j < n - 1; j++) { const [b, surface, color] = pick(Math.min(j, n - 2 - j), (stations[k][0] + stations[k + 1][0]) / 2), q: [number, number][] = [[k, j], [k + 1, j], [k + 1, j + 1], [k, j + 1]]; if (flip > 0) q.reverse(); b.face(q.map(([a, c]) => ring[a][c]), surface, color, q.map(([a, c]) => turn(normal(a, c)))); }
  if (caps) for (const k of [0, last]) { const [b, surface, color] = caps(0, stations[k][0]), front = (k === 0) === (flip < 0); b.face(front ? ring[k] : [...ring[k]].reverse(), surface, color); }
}
const blob = (b: Builder, x: number, y: number, z: number, half: number, r: number, surface: Surface, color: Rgb) => b.tube([[x - half, y, z], [x - half * 0.8, y, z], [x, y, z + 0.01], [x + half * 0.8, y, z], [x + half, y, z]], [r * 0.25, r * 0.85, r, r * 0.85, r * 0.25], 10, surface, color, true);

interface Far { paint: Builder; trim: Builder }
const flower = (b: Builder, x: number, y: number, z: number, r: number) => b.box(x - 0.01, x + 0.01, y - r, y + r, z - r, z + r, SURFACE.plain, rgb(0xf59db0), x > 0 ? 'r' : 'l');
function car(tall: boolean): Far {
  const paint = new Builder(), trim = new Builder(), f = tall ? 1.04 : 1, up = tall ? 0.09 : 0, belt = 0.98 + up, roof = tall ? 1.94 : 1.8;
  const body: Station[] = [[2.2, 0.52, 0.46, 0.36, 0.74 + up, 0.12], [2.05, 0.76, 0.68, 0.28, 0.9 + up, 0.16], [1.55, 0.86, 0.76, 0.26, 0.98 + up, 0.16], [0, 0.88, 0.8, 0.26, 1.02 + up, 0.1], [-1.5, 0.87, 0.78, 0.26, 1.02 + up, 0.16], [-2.05, 0.76, 0.68, 0.3, 0.96 + up, 0.16], [-2.2, 0.52, 0.46, 0.38, 0.8 + up, 0.12]];
  loft(body.map(q => [q[0] * (tall ? 1.02 : 1), q[1] * f, q[2] * f, q[3] + up * 0.7, q[4], q[5]] as Station), side => side === 0 ? [trim, SURFACE.plain, DARK] : [paint, SURFACE.paint, WHITE], () => [paint, SURFACE.paint, WHITE]);
  const rear: Station[] = tall ? [[-1.7, 0.8, 0.66, belt, roof - 0.04, 0.16], [-1.95, 0.77, 0.66, belt, roof - 0.3, 0.12], [-2.08, 0.72, 0.64, belt, belt + 0.1, 0.03]] : [[-0.75, 0.8, 0.66, belt, roof, 0.16], [-1.2, 0.77, 0.64, belt, roof - 0.18, 0.13], [-1.5, 0.72, 0.62, belt, belt + 0.08, 0.03]];
  loft([[1.12, 0.72, 0.66, belt, belt + 0.05, 0.02], [0.74, 0.78, 0.66, belt, roof - 0.2, 0.12], [0.3, 0.8, 0.66, belt, roof - 0.01, 0.16], ...rear], (side, z) => side >= 7 ? z > 0.5 || z < (tall ? -1.8 : -0.95) ? [trim, SURFACE.carGlass, GLASS] : [paint, SURFACE.paint, WHITE] : side >= 4 || z > 0.8 ? [paint, SURFACE.paint, WHITE] : [trim, SURFACE.carGlass, GLASS]);
  for (const s of [-1, 1]) { blob(trim, s * 0.57, 0.72 + up, 2.12, 0.15, 0.14, SURFACE.lamp, rgb(0xf4f6f4)); blob(trim, s * 0.57, 0.78 + up, -2.12, 0.12, 0.11, SURFACE.screen, RED); }
  for (const s of [-1, 1]) trim.tube([[-0.78 * f, 0.44, s * 1.98], [-0.42, 0.44, s * 2.24], [0.42, 0.44, s * 2.24], [0.78 * f, 0.44, s * 1.98]], [0.085, 0.085, 0.085, 0.085], 5, SURFACE.plain, CREAM);
  return { paint, trim };
}
function van(): Far {
  const paint = new Builder(), trim = new Builder();
  loft([[2.84, 0.74, 0.68, 0.46, 1.02, 0.12], [2.72, 0.88, 0.8, 0.38, 1.3, 0.16], [2.42, 0.96, 0.8, 0.34, 1.95, 0.22], [2.0, 0.97, 0.78, 0.34, 2.18, 0.24], [1.16, 0.97, 0.78, 0.34, 2.14, 0.22]], (side, z) => side === 0 ? [trim, SURFACE.plain, DARK] : side >= 6 && z > 2.4 && z < 2.74 || side >= 3 && side < 5 && z > 1.3 && z < 2.42 ? [trim, SURFACE.carGlass, GLASS] : [paint, SURFACE.paint, WHITE], () => [paint, SURFACE.paint, WHITE]);
  loft([[0.98, 0.84, 0.8, 0.68, 2.42, 0.2], [0.8, 0.99, 0.95, 0.6, 2.56, 0.22], [-2.62, 0.99, 0.95, 0.6, 2.56, 0.22], [-2.8, 0.84, 0.8, 0.68, 2.42, 0.2]], side => [side === 1 ? paint : trim, SURFACE.paint, side === 1 ? WHITE : CREAM], () => [trim, SURFACE.paint, CREAM]);
  trim.box(-0.7, 0.7, 0.42, 0.62, -2.7, 1.3, SURFACE.plain, DARK, 'lrk'); for (const s of [-1, 1]) { flower(trim, s, 1.72, -0.9, 0.3); blob(trim, s * 0.6, 0.88, 2.82, 0.15, 0.14, SURFACE.lamp, rgb(0xf4f6f4)); blob(trim, s * 0.72, 0.82, -2.8, 0.11, 0.1, SURFACE.screen, RED); }
  trim.tube([[-0.8, 0.5, 2.6], [-0.5, 0.5, 2.9], [0.5, 0.5, 2.9], [0.8, 0.5, 2.6]], [0.1, 0.1, 0.1, 0.1], 5, SURFACE.plain, CREAM); trim.tube([[-0.85, 0.52, -2.82], [0.85, 0.52, -2.82]], [0.075, 0.075], 5, SURFACE.plain, CREAM);
  return { paint, trim };
}
function bus(): Far {
  const paint = new Builder(), trim = new Builder(), L = 5.1, posts = Array.from({ length: 8 }, (_, i) => 4.05 - i * 1.221), at = (z: number): Station => [z, 1.24, 1.12, 0.34, 2.92, 0.36];
  loft([[L, 0.86, 0.76, 0.46, 2.5, 0.3], [L - 0.14, 1.06, 0.94, 0.38, 2.78, 0.34], [L - 0.6, 1.22, 1.1, 0.34, 2.9, 0.36], ...posts.flatMap(z => [at(z + 0.06), at(z - 0.06)]), [-L + 0.45, 1.23, 1.11, 0.34, 2.9, 0.36], [-L + 0.1, 1.06, 0.96, 0.38, 2.78, 0.34], [-L, 0.88, 0.8, 0.46, 2.55, 0.3]], (side, z) => side === 0 ? [trim, SURFACE.plain, DARK] : side >= 4 ? [trim, SURFACE.paint, CREAM] : side === 2 && z < 4.05 && z > -4.5 && !posts.some(p => Math.abs(z - p) < 0.05) ? [trim, SURFACE.carGlass, GLASS] : [paint, SURFACE.paint, WHITE], () => [paint, SURFACE.paint, WHITE]);
  trim.box(-0.8, 0.8, 1.3, 2.2, L - 0.02, L + 0.02, SURFACE.carGlass, GLASS, 'f'); trim.box(-0.75, 0.75, 2.3, 2.6, L - 0.1, L + 0.06, SURFACE.plain, BLACK, 'ftblr'); for (let k = 0; k < 7; k++) trim.box(-0.62 + k * 0.18, -0.52 + k * 0.18, 2.38, 2.52, L, L + 0.07, SURFACE.screen, rgb(0xffc558), 'f'); trim.box(-0.75, 0.75, 1.45, 2.2, -L - 0.02, -L + 0.02, SURFACE.carGlass, GLASS, 'k');
  // Doors are on the kerb side, which is the right: -x when facing +z.
  for (const z of [3.98, -0.42]) { trim.box(-1.29, -1.1, 0.4, 2.36, z - 0.62, z + 0.62, SURFACE.plain, CREAM, 'lfk'); for (const s of [-1, 1]) trim.box(-1.3, -1.2, 0.62, 2.22, z + s * 0.28 - 0.21, z + s * 0.28 + 0.21, SURFACE.carGlass, GLASS, 'l'); }
  for (const s of [-1, 1]) { blob(trim, s * 0.8, 0.92, L, 0.18, 0.17, SURFACE.lamp, rgb(0xf4f6f4)); blob(trim, s * 0.82, 1.02, -L, 0.13, 0.13, SURFACE.screen, RED); trim.tube([[-1.1, 0.54, s * (L - 0.4)], [-0.7, 0.54, s * (L + 0.06)], [0.7, 0.54, s * (L + 0.06)], [1.1, 0.54, s * (L - 0.4)]], [0.12, 0.12, 0.12, 0.12], 5, SURFACE.plain, CREAM); }
  return { paint, trim };
}

/** For vehicles far down the street; near ones come from cars/. */
export function farVehicle(kind: number): BufferGeometry {
  const { paint, trim } = kind === 3 ? bus() : kind === 2 ? van() : car(kind === 1), axles = kind === 3 ? [3, -2.9] : kind === 2 ? [1.98, -1.75] : [1.38, -1.38], radius = [0.39, 0.43, 0.42, 0.5][kind], half = VEHICLES[kind].width / 2;
  return mergeFar(paint, trim, axles.flatMap(z => [-1, 1].map(s => ({ x: s * (half - 0.1), z, radius }))));
}
/** Distant version: body and trim in one geometry. The colour of the vehicle tints all of it, which nobody sees from there. */
function mergeFar(paint: Builder, trim: Builder, wheels: { x: number; z: number; radius: number }[]): BufferGeometry { paint.append(trim); for (const w of wheels) paint.tube([[w.x - 0.1, w.radius, w.z], [w.x + 0.1, w.radius, w.z]], [w.radius, w.radius], 8, SURFACE.plain, DARK, true); return paint.build(); }
