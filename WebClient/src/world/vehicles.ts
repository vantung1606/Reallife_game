import type { BufferGeometry } from 'three';
import { Builder, type V3 } from './builder';
import { SURFACE, type Surface } from './material';
import { rgb, type Rgb } from './types';

/** Sizes agree with Traffic.Kinds on the server. */
export const VEHICLES = [{ name: 'sedan', length: 4.5, width: 1.8 }, { name: 'suv', length: 4.6, width: 1.88 }, { name: 'van', length: 5.8, width: 2 }, { name: 'bus', length: 10.4, width: 2.5 }] as const;
export const PAINTS = [0xf3f3f0, 0xf3f3f0, 0x1d2226, 0x8f979c, 0xa32a26, 0x274c74, 0x5d6b52, 0xc9b48c], BUS_PAINT = 0x2f7f63;
export interface VehicleModel { paint: BufferGeometry; trim: BufferGeometry; far: BufferGeometry; wheels: { x: number; z: number; radius: number }[] }

const DARK = rgb(0x15181a), BLACK = rgb(0x0c0e0f), GLASS = rgb(0x1a2429), WHITE: Rgb = [1, 1, 1], CHROME = rgb(0xc9cdd0), RED = rgb(0xc01f1a);
/** One cross-section: z along the vehicle (+ is forward), half widths at the bottom and top, heights, corner radius. */
type Station = readonly [z: number, low: number, high: number, y0: number, y1: number, r: number];
type Pick = (side: number, z: number) => readonly [Builder, Surface, Rgb];

/** Smooth curve through the given stations (Catmull-Rom), so few numbers give a rounded body. */
function refine(s: readonly Station[], steps: number): Station[] {
  const out: Station[] = [];
  for (let i = 0; i + 1 < s.length; i++) { const p = [s[Math.max(0, i - 1)], s[i], s[i + 1], s[Math.min(s.length - 1, i + 2)]]; for (let k = 0; k < steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t; out.push(p[1].map((_, c) => c === 0 ? p[1][0] + (p[2][0] - p[1][0]) * t : 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t2 + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t3)) as unknown as Station); } }
  return [...out, s[s.length - 1]];
}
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

export function wheelGeometry(): BufferGeometry {
  // Radius 1, half width 0.33, turning around x.
  const b = new Builder(); b.tube([[-0.33, 0, 0], [-0.33, 0, 0], [-0.25, 0, 0], [0.25, 0, 0], [0.33, 0, 0], [0.33, 0, 0]], [0.62, 0.92, 1, 1, 0.92, 0.62], 22, SURFACE.plain, DARK);
  for (const s of [-1, 1]) {
    b.tube([[s * 0.2, 0, 0], [s * 0.24, 0, 0]], [0.66, 0.66], 22, SURFACE.plain, BLACK, true); b.tube([[s * 0.24, 0, 0], [s * 0.34, 0, 0]], [0.66, 0.62], 22, SURFACE.metal, CHROME); b.tube([[s * 0.2, 0, 0], [s * 0.32, 0, 0]], [0.17, 0.14], 12, SURFACE.metal, CHROME, true);
    for (let k = 0; k < 5; k++) { const q = k / 5 * Math.PI * 2, d: V3 = [0, Math.cos(q), Math.sin(q)], o = (r: number, w: number): V3 => [s * 0.3, d[1] * r - d[2] * w, d[2] * r + d[1] * w], p = [o(0.1, -0.09), o(0.64, -0.06), o(0.64, 0.06), o(0.1, 0.09)]; b.face(s > 0 ? p : p.reverse(), SURFACE.metal, CHROME); }
  }
  return b.build();
}

function car(kind: 0 | 1, steps: number, taxi = false): { paint: Builder; trim: Builder } {
  void taxi; const paint = new Builder(), trim = new Builder(), tall = kind === 1, seam = 0.012, f = tall ? 1.05 : 1, up = tall ? 0.14 : 0;
  const body: Station[] = [[2.24, 0.62, 0.6, 0.36, 0.6 + up, 0.09], [2.17, 0.8, 0.74, 0.27, 0.69 + up, 0.12], [1.95, 0.88, 0.8, 0.21, 0.76 + up, 0.13], [1.35, 0.9, 0.83, 0.2, 0.84 + up, 0.13], [0.8, 0.9, 0.84, 0.2, 0.9 + up, 0.11], [0, 0.9, 0.85, 0.2, 0.93 + up, 0.09], [-1.2, 0.9, 0.85, 0.2, 0.96 + up, 0.1], [-1.85, 0.88, 0.8, 0.23, 0.95 + up, 0.13], [-2.14, 0.8, 0.72, 0.3, 0.88 + up, 0.13], [-2.24, 0.64, 0.6, 0.4, 0.76 + up, 0.1]];
  const wide = (s: readonly Station[]) => s.map(q => [q[0] * (tall ? 1.022 : 1), q[1] * f, q[2] * f, q[3] + (tall ? 0.06 : 0), q[4], q[5]] as Station);
  // Doors are thin dark stations in the skin.
  const smooth = refine(wide(body), steps), doors = tall ? [0.78, -0.18, -1.12] : [0.82, -0.14, -1.05], z0 = smooth.map(s => s[0]);
  const at = (z: number): Station => { let i = z0.findIndex(q => q <= z); i = Math.max(1, i); const a = smooth[i - 1], b = smooth[i], t = (z - a[0]) / (b[0] - a[0]); return a.map((v, c) => v + (b[c] - v) * t) as unknown as Station; };
  const all = steps > 1 ? [...smooth, ...doors.flatMap(d => [at(d + seam / 2), at(d - seam / 2)])].sort((a, b) => b[0] - a[0]) : smooth;
  loft(all, (side, z) => side === 0 ? [trim, SURFACE.plain, DARK] : steps > 1 && side < 5 && doors.some(d => Math.abs(z - d) < seam) ? [trim, SURFACE.plain, BLACK] : [paint, SURFACE.paint, WHITE], (_, z) => z > 0 ? [trim, SURFACE.plain, DARK] : [paint, SURFACE.paint, WHITE]);
  const belt = 0.88 + up, roof = tall ? 1.7 : 1.45, back = tall ? -2.14 : -1.62;
  const cabin: Station[] = tall ? [[1.0, 0.8, 0.72, belt, belt + 0.05, 0.02], [0.62, 0.83, 0.71, belt, belt + 0.33, 0.06], [0.2, 0.85, 0.67, belt, roof - 0.05, 0.1], [-0.3, 0.86, 0.68, belt, roof, 0.1], [-1.2, 0.86, 0.68, belt, roof - 0.01, 0.1], [-1.8, 0.85, 0.66, belt, roof - 0.06, 0.1], [-2.0, 0.83, 0.68, belt, belt + 0.4, 0.07], [back, 0.8, 0.72, belt - 0.02, belt + 0.04, 0.02]]
    : [[1.12, 0.78, 0.72, belt - 0.03, belt + 0.02, 0.02], [0.7, 0.82, 0.68, belt, belt + 0.27, 0.06], [0.22, 0.84, 0.6, belt, roof - 0.05, 0.1], [-0.25, 0.85, 0.6, belt, roof, 0.1], [-0.8, 0.85, 0.6, belt, roof - 0.03, 0.1], [-1.2, 0.83, 0.62, belt, roof - 0.17, 0.09], [back, 0.78, 0.7, belt, belt + 0.06, 0.02]];
  const front = tall ? 0.24 : 0.26, rear = tall ? -1.82 : -0.98, pillars = tall ? [-0.18, -1.12] : [-0.14, -1.02];
  loft(refine(cabin, steps), (side, z) => {
    if (side >= 7) return z > front || z < rear ? [trim, SURFACE.carGlass, GLASS] : [paint, SURFACE.paint, WHITE];
    if (side >= 4) return [paint, SURFACE.paint, WHITE];
    return pillars.some(p => Math.abs(z - p) < 0.05) || z > front + 0.42 ? [trim, SURFACE.plain, DARK] : [trim, SURFACE.carGlass, GLASS];
  });
  const nose = 2.19 * (tall ? 1.022 : 1), light = 0.62 + up;
  for (const s of [-1, 1]) { blob(trim, s * 0.62 * f, light, nose - 0.1, 0.225, 0.1, SURFACE.plain, BLACK); blob(trim, s * 0.62 * f, light, nose - 0.055, 0.17, 0.062, SURFACE.lamp, rgb(0xf4f6f4)); blob(trim, s * 0.62 * f, light + 0.14, -nose + 0.06, 0.18, 0.06, SURFACE.screen, RED); if (steps > 1) { blob(trim, s * 1.0 * f, belt + 0.12, 0.72, 0.1, 0.075, SURFACE.plain, DARK); for (const d of [0.02, -0.92]) trim.tube([[s * 0.905 * f, belt - 0.12, d], [s * 0.915 * f, belt - 0.12, d - 0.07], [s * 0.905 * f, belt - 0.12, d - 0.15]], [0.012, 0.014, 0.012], 6, SURFACE.metal, CHROME); } }
  trim.box(-0.42, 0.42, 0.5 + up, 0.62 + up, nose - 0.02, nose + 0.065, SURFACE.plain, BLACK); trim.box(-0.56, 0.56, 0.31, 0.42, nose - 0.06, nose + 0.05, SURFACE.plain, BLACK); trim.box(-0.24, 0.24, 0.43, 0.53, nose, nose + 0.07, SURFACE.plain, WHITE); trim.box(-0.24, 0.24, 0.62 + up, 0.73 + up, -nose - 0.07, -nose, SURFACE.plain, WHITE); trim.box(-0.6, 0.6, 0.33, 0.44, -nose - 0.055, -nose + 0.05, SURFACE.plain, DARK);
  return { paint, trim };
}
function van(steps: number): { paint: Builder; trim: Builder } {
  const paint = new Builder(), trim = new Builder();
  const cab: Station[] = [[2.88, 0.82, 0.76, 0.4, 0.9, 0.1], [2.8, 0.93, 0.86, 0.32, 1.12, 0.12], [2.55, 0.97, 0.9, 0.3, 1.55, 0.12], [2.2, 0.98, 0.84, 0.3, 2.05, 0.14], [1.75, 0.98, 0.84, 0.3, 2.16, 0.14], [1.25, 0.98, 0.86, 0.3, 2.14, 0.12]];
  loft(refine(cab, steps + 1), (side, z) => side === 0 ? [trim, SURFACE.plain, DARK] : side >= 6 && z > 2.18 && z < 2.74 ? [trim, SURFACE.carGlass, GLASS] : side >= 3 && side < 5 && z > 1.45 && z < 2.3 ? [trim, SURFACE.carGlass, GLASS] : [paint, SURFACE.paint, WHITE], (_, z) => z > 2 ? [trim, SURFACE.plain, DARK] : [paint, SURFACE.paint, WHITE]);
  const load: Station[] = [[1.18, 0.98, 0.98, 0.62, 2.55, 0.05], [1.1, 1, 1, 0.6, 2.58, 0.05], [-2.82, 1, 1, 0.6, 2.58, 0.05], [-2.88, 0.98, 0.98, 0.62, 2.55, 0.05]]; loft(load, () => [trim, SURFACE.plain, rgb(0xe9ebea)], () => [trim, SURFACE.plain, rgb(0xdfe2e1)]);
  trim.box(-0.9, 0.9, 0.42, 0.62, -2.8, 1.3, SURFACE.plain, DARK, 'lrk'); for (const y of [0.95, 2.2]) for (const s of [-1, 1]) trim.box(s * 1.003 - 0.004, s * 1.003 + 0.004, y, y + 0.05, -2.75, 1.05, SURFACE.metal, CHROME, 'lr');
  trim.box(-0.006, 0.006, 0.7, 2.5, -2.9, -2.87, SURFACE.plain, BLACK, 'kl'); for (const s of [-1, 1]) { blob(trim, s * 0.7, 0.78, 2.8, 0.15, 0.085, SURFACE.lamp, rgb(0xf4f6f4)); blob(trim, s * 0.8, 0.74, -2.88, 0.14, 0.05, SURFACE.screen, RED); trim.box(s * 1.12 - 0.05, s * 1.12 + 0.05, 1.35, 1.72, 2.2, 2.26, SURFACE.plain, DARK, 'ftblrk'); }
  trim.box(-0.5, 0.5, 0.6, 0.76, 2.82, 2.93, SURFACE.plain, BLACK); trim.box(-0.24, 0.24, 0.44, 0.55, 2.86, 2.95, SURFACE.plain, WHITE); trim.box(-0.24, 0.24, 0.48, 0.59, -2.92, -2.86, SURFACE.plain, WHITE);
  return { paint, trim };
}
function bus(steps: number): { paint: Builder; trim: Builder } {
  const paint = new Builder(), trim = new Builder(), L = 5.2;
  const shell: Station[] = [[L, 1.08, 1.02, 0.42, 2.7, 0.14], [L - 0.08, 1.19, 1.14, 0.32, 2.9, 0.2], [L - 0.45, 1.24, 1.18, 0.3, 3.0, 0.22], [2.5, 1.24, 1.18, 0.3, 3.02, 0.22], [-2.5, 1.24, 1.18, 0.3, 3.02, 0.22], [-L + 0.35, 1.24, 1.18, 0.32, 3.0, 0.22], [-L + 0.06, 1.18, 1.13, 0.36, 2.9, 0.2], [-L, 1.08, 1.02, 0.45, 2.75, 0.14]];
  const windows: number[] = []; for (let z = -4.5; z < 4.4; z += 1.45) windows.push(z); const skin = [...refine(shell, steps)], split = windows.flatMap(z => [z + 0.04, z - 0.04]).map(z => { const i = skin.findIndex(q => q[0] <= z), a = skin[i - 1], b = skin[i], t = (z - a[0]) / (b[0] - a[0]); return a.map((v, c) => v + (b[c] - v) * t) as unknown as Station; });
  loft([...skin, ...split].sort((a, b) => b[0] - a[0]), (side, z) => side === 0 ? [trim, SURFACE.plain, DARK] : side === 2 || side === 3 ? Math.abs(z) < 4.72 && !windows.some(w => Math.abs(z - w) < 0.05) ? [trim, SURFACE.carGlass, GLASS] : [trim, SURFACE.plain, DARK] : side >= 4 && side <= 5 ? [trim, SURFACE.paint, rgb(0xf0ede2)] : [side > 5 ? trim : paint, SURFACE.paint, side > 5 ? rgb(0xf0ede2) : WHITE], () => [trim, SURFACE.plain, DARK]);
  const e = L + 0.015; trim.box(-0.98, 0.98, 1.15, 2.35, e - 0.05, e, SURFACE.carGlass, GLASS, 'f'); trim.box(-0.7, 0.7, 2.42, 2.68, e - 0.05, e, SURFACE.plain, BLACK, 'f'); for (let k = 0; k < 9; k++) trim.box(-0.56 + k * 0.125, -0.49 + k * 0.125, 2.48, 2.62, e - 0.02, e + 0.004, SURFACE.screen, rgb(0xf0a52c), 'f'); trim.box(-0.95, 0.95, 1.3, 2.3, -e, -e + 0.05, SURFACE.carGlass, GLASS, 'k'); trim.box(-1.02, 1.02, 0.48, 1.1, e - 0.05, e, SURFACE.paint, rgb(BUS_PAINT), 'f'); trim.box(-1.02, 1.02, 0.52, 1.24, -e, -e + 0.05, SURFACE.paint, rgb(BUS_PAINT), 'k');
  // Doors are on the kerb side, which is the right: -x when facing +z.
  for (const z of [4.05, -0.3]) { trim.box(-1.262, -1.2, 0.36, 2.42, z - 0.62, z + 0.62, SURFACE.plain, BLACK, 'l'); for (const s of [-1, 1]) trim.box(-1.268, -1.2, 0.5, 2.34, z + s * 0.3 - 0.27, z + s * 0.3 + 0.27, SURFACE.carGlass, GLASS, 'l'); }
  for (const s of [-1, 1]) { blob(trim, s * 0.8, 0.72, L, 0.18, 0.1, SURFACE.lamp, rgb(0xf4f6f4)); blob(trim, s * 0.88, 0.9, -L, 0.1, 0.12, SURFACE.screen, RED); trim.tube([[s * 1.1, 2.55, L - 0.1], [s * 1.34, 2.5, L + 0.16], [s * 1.34, 2.3, L + 0.18]], [0.02, 0.02, 0.02], 6, SURFACE.plain, DARK); trim.box(s * 1.34 - 0.1, s * 1.34 + 0.1, 1.92, 2.32, L + 0.14, L + 0.2, SURFACE.plain, DARK, 'ftblrk'); }
  trim.box(-0.8, 0.8, 3.02, 3.2, -2.2, 0.2, SURFACE.plain, rgb(0xd9d9d2)); trim.box(-0.26, 0.26, 0.36, 0.47, e - 0.02, e + 0.03, SURFACE.plain, WHITE);
  return { paint, trim };
}

export function vehicleModel(kind: number): VehicleModel {
  const make = (steps: number) => kind === 3 ? bus(steps) : kind === 2 ? van(steps) : car(kind as 0 | 1, steps), full = make(4), axles = kind === 3 ? [3.05, -2.75] : kind === 2 ? [2.02, -1.75] : [1.4, -1.36], radius = kind === 3 ? 0.48 : kind === 2 ? 0.37 : kind === 1 ? 0.37 : 0.33, half = VEHICLES[kind].width / 2;
  // Wheel arches: a dark disc in the body side behind every wheel.
  const wheels = axles.flatMap(z => [-1, 1].map(s => ({ x: s * (half - 0.1), z, radius }))); for (const w of wheels) { const s = Math.sign(w.x), arch = (b: Builder) => b.tube([[s * (half - 0.32), radius, w.z], [s * (half + 0.004), radius, w.z]], [radius * 1.2, radius * 1.2], 20, SURFACE.plain, BLACK, true); arch(full.trim); }
  // Far away one mesh is enough: the trim keeps its colours and the paint is tinted by the instance.
  const far = make(1);
  return { paint: full.paint.build(), trim: full.trim.build(), far: mergeFar(far.paint, far.trim, wheels), wheels };
}
/** Distant version: body and trim in one geometry. Trim is dark or glass, so a tint hardly shows on it. */
function mergeFar(paint: Builder, trim: Builder, wheels: VehicleModel['wheels']): BufferGeometry { paint.append(trim); for (const w of wheels) paint.tube([[w.x - 0.1, w.radius, w.z], [w.x + 0.1, w.radius, w.z]], [w.radius, w.radius], 8, SURFACE.plain, DARK, true); return paint.build(); }
