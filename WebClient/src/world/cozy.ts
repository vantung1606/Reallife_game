import { type Builder, Frame, type V3 } from './builder';
import { PETALS_SOFT, SWEETS, type Sweet } from './cozy-looks';
import { SURFACE } from './material';
import { dollop, heart, MILK, star } from './puffy';
import { ball, bush, COCOA, flower } from './story';
import { mix, randomFrom, rgb, type Rect, type Rgb } from './types';

/** The insides of the puffy houses: icing under the ceiling, a scalloped edge on the wainscot, round windows with curtains, lamps like balls of milk glass and paper clouds overhead.
 *  Nothing here can be walked into: it hangs, lies flat or keeps within a hand of the walls. */
export const sweetOf = (style: string): Sweet | null => SWEETS[style] ?? null;

/** Half circles along the top of the wainscot, with a line of cream around them. */
export function scallops(b: Builder, f: Frame, u0: number, u1: number, y: number, color: Rgb) {
  const n = Math.max(1, Math.round((u1 - u0) / 0.56)), w = (u1 - u0) / n; for (let k = 0; k < n; k++) for (const [grow, d, c] of [[0.045, 0.004, MILK], [0, 0.008, color]] as const) { const m = u0 + (k + 0.5) * w, r = w / 2, line = Array.from({ length: 9 }, (_, i) => { const q = Math.PI * i / 8; return f.at(m + Math.cos(q) * r, y + Math.sin(q) * r * 0.72 + grow, d); }); b.face([f.at(m - r, y - 0.02, d), f.at(m + r, y - 0.02, d), ...line], SURFACE.plain, c); }
}
/** A plump skirting at the foot of a wall. */
export const skirting = (b: Builder, f: Frame, u0: number, u1: number, y: number, color: Rgb) => { if (u1 - u0 > 0.05) b.patch([[0.055, 0], [0.075, 0.07], [0.06, 0.15], [0, 0.19]].map(([d, h]) => [f.at(u0, y + h, d), f.at(u1, y + h, d)]), SURFACE.plain, color); };
/** Icing where wall and ceiling meet: a soft hollow with drops of different length. */
export function cornice(b: Builder, f: Frame, length: number, top: number, color: Rgb, drops = true) {
  b.patch([[0, -0.3], [0.05, -0.29], [0.1, -0.22], [0.15, -0.12], [0.24, -0.05], [0.34, 0]].map(([d, h]) => [f.at(0, top + h, d), f.at(length, top + h, d)]), SURFACE.plain, color); if (!drops) return;
  const n = Math.max(2, Math.round(length / 0.62)); for (let k = 0; k < n; k++) { const u = (k + 0.5) * length / n, long = [0.12, 0.26, 0.08, 0.19][k % 4], r = length / n * 0.4, rows = [[r, 0.02], [r * 0.95, -long], [r * 0.62, -long - r * 0.55], [0.01, -long - r * 0.8]]; b.patch([...rows].reverse().map(([w, h]) => [-1, -0.6, 0, 0.6, 1].map(e => f.at(u + e * w, top - 0.26 + h, 0.03 + 0.055 * (1 - e * e)))), SURFACE.plain, color); }
}
/** A thick frame, a round shelf with small flowers and two gathered curtains. */
export function dress(b: Builder, f: Frame, l: number, r: number, sill: number, head: number, rise: number, tone: Rgb, frame: Rgb, seed: number) {
  const c = (l + r) / 2, half = (r - l) / 2, line: [number, number][] = [[r, sill]]; for (let k = 0; k <= 10; k++) { const t = 1 - k / 10 * 2; line.push([c + t * half, head - rise * t * t]); } line.push([l, sill]);
  const path = line.map(p => f.at(p[0], p[1], 0.03)); b.tube(path, path.map(() => 0.075), 7, SURFACE.plain, frame); b.tube([f.at(l - 0.16, sill - 0.02, 0.05), f.at(r + 0.16, sill - 0.02, 0.05)], [0.085, 0.085], 8, SURFACE.plain, frame, true); for (const e of [l - 0.16, r + 0.16]) { const q = f.at(e, sill - 0.02, 0.05); ball(b, q[0], q[1], q[2], 0.085, frame); }
  // Curtains hang from a rod, drawn in by a ribbon.
  const top = head + 0.16, low = sill - 0.32, waist = sill + (head - sill) * 0.34, rod = 0.12, wide = Math.min(0.62, half * 0.62); b.tube([f.at(l - 0.3, top, rod), f.at(r + 0.3, top, rod)], [0.024, 0.024], 6, SURFACE.plain, mix(tone, COCOA, 0.2)); for (const e of [l - 0.3, r + 0.3]) { const q = f.at(e, top, rod); ball(b, q[0], q[1], q[2], 0.055, rgb(0xffd98a)); }
  for (const s of [-1, 1]) { const edge = s < 0 ? l - 0.24 : r + 0.24, rows = [[low, 0.62], [low + 0.2, 0.6], [waist - 0.08, 0.4], [waist, 0.34], [waist + 0.1, 0.42], [(waist + top) / 2, 0.82], [top, 1]] as const, n = 10; b.patch(rows.map(([y, k]) => Array.from({ length: n + 1 }, (_, j) => { const t = s < 0 ? j / n : 1 - j / n; return f.at(edge - s * t * wide * k, y, 0.085 + Math.sin(t * 15.7) * 0.022 * (1.2 - k * 0.4)); })), SURFACE.plain, (i, j) => mix(tone, MILK, j % 4 < 2 ? 0.12 : 0.32)); const q = f.at(edge - s * wide * 0.17, waist, 0.12); ball(b, q[0], q[1], q[2], 0.06, MILK); }
  if (seed % 2 === 0) { const random = randomFrom(seed + 5); for (const e of [-0.22, 0.02, 0.25]) { const p = f.at(c + e, 0, 0.07); bush(b, p[0], p[2], sill + 0.04, 0.11, random, 0.9, false); flower(b, p[0], sill + 0.22, p[2], 0.05, PETALS_SOFT[(seed + Math.round(e * 9) + 9) % PETALS_SOFT.length]); } }
}
/** A ball of milk glass under a scalloped hat; close to the ceiling where the room is low or busy. */
export function lampBall(b: Builder, x: number, z: number, top: number, color: Rgb, hanging: boolean) {
  if (!hanging) { b.lathe(x, z, [[0.05, top - 0.24], [0.24, top - 0.2], [0.33, top - 0.1], [0.3, top - 0.03]], 18, SURFACE.lamp, rgb(0xfff4dc)); b.lathe(x, z, [[0.34, top - 0.09], [0.4, top - 0.05], [0.38, top]], 18, SURFACE.plain, color); return; }
  b.tube([[x, top, z], [x, top - 0.52, z]], [0.018, 0.018], 6, SURFACE.plain, MILK); b.lathe(x, z, [[0.36, top - 0.79], [0.37, top - 0.74], [0.3, top - 0.6], [0.14, top - 0.5], [0.04, top - 0.46]], 18, SURFACE.plain, color); for (let k = 0; k < 10; k++) { const q = k / 10 * 6.283; ball(b, x + Math.sin(q) * 0.345, top - 0.79, z + Math.cos(q) * 0.345, 0.06, MILK, SURFACE.plain, 6); } ball(b, x, top - 0.86, z, 0.17, rgb(0xfff1cf), SURFACE.lamp, 12);
}
/** Paper clouds, stars and hearts on threads, and small flags from wall to wall. Away from the lamps and out of reach. */
export function mobiles(b: Builder, r: Rect, top: number, look: Sweet, blocked: (x: number, z: number) => boolean) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0, random = randomFrom(Math.round(r.x0 * 7 + r.z0 * 3)), nx = Math.max(1, Math.round(w / 6.4)), nz = Math.max(1, Math.round(d / 6.4)); let n = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++, n++) { const x = r.x0 + (i + 0.5) * w / nx + (random() - 0.5) * 1.4 + 0.9, z = r.z0 + (j + 0.5) * d / nz + (random() - 0.5) * 1.4 + 0.9, y = top - 0.62 - random() * 0.2; if (blocked(x, z) || x > r.x1 - 1 || z > r.z1 - 1) continue; b.tube([[x, top, z], [x, y, z]], [0.006, 0.006], 3, SURFACE.plain, MILK); if (n % 3 === 0) { dollop(b, x, y, z, 0.24, 0.8, MILK, false); for (const s of [-1, 1]) dollop(b, x + s * 0.24, y - 0.04, z, 0.17, 0.8, MILK, false); } else if (n % 3 === 1) star(b, x, y - 0.1, z, 0.19); else heart(b, x, y - 0.1, z, 0.17, look.accent); }
}
/** Small flags on a slack line across a wall, high up. */
export function flags(b: Builder, f: Frame, length: number, y: number) {
  const spans = Math.max(1, Math.round(length / 4.5)), l = length / spans; for (let s = 0; s < spans; s++) { const at = (t: number): V3 => f.at((s + t) * l, y - Math.sin(t * Math.PI) * 0.24, 0.13), n = Math.round(l / 0.42); b.tube(Array.from({ length: 9 }, (_, k) => at(k / 8)), Array(9).fill(0.011), 4, SURFACE.plain, MILK); for (let k = 0; k < n; k++) { const p = at((k + 0.14) / n), q = at((k + 0.86) / n), m = at((k + 0.5) / n); b.face([p, [m[0], m[1] - 0.24, m[2]], q], SURFACE.plain, PETALS_SOFT[(k + s) % PETALS_SOFT.length]); } }
}
/** A floor like a cake board: large soft squares of two colours, a scalloped round in the middle of a hall. Lies a hair above the ground. */
export function pattern(b: Builder, area: readonly (readonly [number, number, number, number])[], y: number, a: Rgb, size: number) {
  for (const [x0, z0, x1, z1] of area) for (let i = Math.floor(x0 / size); i * size < x1; i++) for (let j = Math.floor(z0 / size); j * size < z1; j++) { if ((i + j) % 2) continue; const p = Math.max(x0, i * size), q = Math.max(z0, j * size), r = Math.min(x1, (i + 1) * size), s = Math.min(z1, (j + 1) * size); if (r - p > 0.01 && s - q > 0.01) b.face([[p, y, s], [r, y, s], [r, y, q], [p, y, q]], SURFACE.plain, a); }
}
export function roundRug(b: Builder, x: number, z: number, y: number, r: number, look: Sweet) {
  const n = 48, disc = (k: number, wave: number, h: number, c: Rgb) => b.face(Array.from({ length: n }, (_, i): V3 => { const q = -i / n * 6.2832, e = r * k * (1 + wave * Math.abs(Math.sin(q * 6))); return [x + Math.cos(q) * e, y + h, z + Math.sin(q) * e]; }), SURFACE.plain, c); disc(1, 0.07, 0, MILK); disc(0.93, 0.07, 0.0015, look.lower); disc(0.74, 0, 0.003, MILK); disc(0.7, 0, 0.0045, mix(look.accent, MILK, 0.45)); disc(0.42, 0.1, 0.006, MILK); disc(0.36, 0.1, 0.0075, mix(rgb(0xffe08a), MILK, 0.3));
}
