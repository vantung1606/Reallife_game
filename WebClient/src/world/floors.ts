import { Builder, Frame } from './builder';
import { WHITE } from './facade';
import { floorOf, type Room } from './interior';
import { SURFACE } from './material';
import { ball, CREAM, hatRoof } from './story';
import { mix, rgb, type Rgb } from './types';

/** Stairs one walks on: height 0 at foot, rise at head. by is 1 on the floor they leave and -1 on the floor above. The same as Flight on the server. */
export type Flight = [x0: number, z0: number, x1: number, z1: number, alongX: number, foot: number, head: number, rise: number, by: number];
type Hole = [number, number, number, number];
/** Height above the floor of a room where somebody stands, on its stairs or beside them. */
export function riseAt(room: Pick<Room, 'flights'>, x: number, z: number): number {
  for (const [x0, z0, x1, z1, along, foot, head, rise, by] of room.flights ?? []) if (x > x0 && x < x1 && z > z0 && z < z1) { const t = Math.min(1, Math.max(0, ((along ? x : z) - foot) / (head - foot))); return by > 0 ? t * rise : (t - 1) * rise; }
  return 0;
}
/** The holes the stairs need in the floor and in the ceiling. */
export const holes = (room: Room, by: number): Hole[] => (room.flights ?? []).filter(f => f[8] === by).map(([x0, z0, x1, z1]) => [x0, z0, x1, z1]);
/** What is left of an area around some holes. */
export const without = (area: Hole, list: Hole[]): Hole[] => list.reduce((parts, h) => parts.flatMap(([x0, z0, x1, z1]) => {
  if (h[0] >= x1 || h[2] <= x0 || h[1] >= z1 || h[3] <= z0) return [[x0, z0, x1, z1] as Hole]; const [a, c, d, e] = [Math.max(x0, h[0]), Math.max(z0, h[1]), Math.min(x1, h[2]), Math.min(z1, h[3])];
  return ([[x0, z0, x1, c], [x0, e, x1, z1], [x0, c, a, e], [d, c, x1, e]] as Hole[]).filter(([p, q, r, s]) => r - p > 0.01 && s - q > 0.01);
}), [area]);

const TREAD = rgb(0xc98f62), RUNNER = rgb(0xe2705c), RISER = rgb(0xfff3df), BRASS = rgb(0xf0bd55);
/** The four sides of a shaft, seen from within. */
function shaft(b: Builder, [x0, z0, x1, z1]: Hole, y0: number, y1: number, c: Rgb) {
  for (const [f, l] of [[new Frame(x0, z0, 1, 0), x1 - x0], [new Frame(x1, z1, -1, 0), x1 - x0], [new Frame(x0, z1, 0, -1), z1 - z0], [new Frame(x1, z0, 0, 1), z1 - z0]] as const) b.panel(f, 0, l, y0, y1, 0, SURFACE.painted, c);
}
/** A handrail with turned balusters from one point to another. */
function rail(b: Builder, a: readonly [number, number, number], e: readonly [number, number, number], step = 0.42) {
  const n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[2] - a[2]) / step)), at = (t: number, up: number) => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t + up, a[2] + (e[2] - a[2]) * t] as const;
  for (let k = 0; k <= n; k++) { const [x, y, z] = at(k / n, 0), thick = k === 0 || k === n; b.lathe(x, z, thick ? [[0.05, y], [0.06, y + 0.12], [0.045, y + 0.2], [0.045, y + 0.95], [0.065, y + 1]] : [[0.018, y], [0.034, y + 0.35], [0.02, y + 0.62], [0.018, y + 0.9]], thick ? 8 : 5, SURFACE.plain, CREAM); if (thick) ball(b, x, y + 1.05, z, 0.075, BRASS); }
  b.tube([at(0, 0.93), at(1, 0.93)], [0.042, 0.042], 7, SURFACE.oak, TREAD);
}
/** All stairs of a floor: wooden steps with a red runner, open below, and railings round the opening where they come up. */
export function stairs(b: Builder, room: Room, Y: number, top: number) {
  for (const [x0, z0, x1, z1, along, foot, head, rise, by] of room.flights ?? []) {
    const base = by > 0 ? Y : Y - rise, n = Math.round(rise / 0.21), run = (head - foot) / n, side = along ? [z0, z1] : [x0, x1], box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, s: (typeof SURFACE)[keyof typeof SURFACE], c: Rgb, sides = 'ftblrk') => { const [a, e] = u0 < u1 ? [u0, u1] : [u1, u0]; if (along) b.box(a, e, y0, y1, v0, v1, s, c, sides); else b.box(v0, v1, y0, y1, a, e, s, c, sides); };
    const [s0, s1] = side, mid = (s1 - s0) * 0.22;
    for (let k = 0; k < n; k++) { const u = foot + k * run, h = base + (k + 1) * rise / n, nose = u - Math.sign(run) * 0.03; box(nose, u + run, s0 + 0.03, s1 - 0.03, h - 0.055, h, SURFACE.oak, TREAD); box(u, u + run, s0 + 0.06, s1 - 0.06, Math.max(base, h - 0.34), h - 0.055, SURFACE.painted, RISER); box(nose - Math.sign(run) * 0.004, u + run, s0 + mid, s1 - mid, h - 0.05, h + 0.012, SURFACE.plain, RUNNER); }
    const p = (u: number, v: number, y: number) => (along ? [u, y, v] : [v, y, u]) as unknown as readonly [number, number, number];
    for (const v of [s0 + 0.06, s1 - 0.06]) rail(b, p(foot + Math.sign(run) * 0.1, v, base + 0.12), p(head - Math.sign(run) * 0.1, v, base + rise));
    if (by > 0) { shaft(b, [x0, z0, x1, z1], top, top + 2.7, RISER); b.face([[x0, top + 2.7, z0], [x1, top + 2.7, z0], [x1, top + 2.7, z1], [x0, top + 2.7, z1]], SURFACE.plain, WHITE); }
    else { shaft(b, [x0, z0, x1, z1], base, Y, RISER); b.face([[x0, base, z1], [x1, base, z1], [x1, base, z0], [x0, base, z0]], SURFACE.oak, TREAD); rail(b, p(foot, s0, Y), p(foot, s1, Y)); for (const v of [s0, s1]) rail(b, p(foot, v, Y), p(head, v, Y)); }
  }
}

/** The doors of the lift in the wall behind the spot where one waits for it. */
export function lift(b: Builder, room: Room, Y: number) {
  const s = room.stations.find(q => q.action === 'lift'); if (!s) return; const right = Math.abs(room.x1 - s.x) < Math.abs(s.x - room.x0), f = right ? new Frame(room.x1, room.z0, 0, 1) : new Frame(room.x0, room.z1, 0, -1), u = right ? s.z - room.z0 : room.z1 - s.z, steel = rgb(0xe8d6b4), trim = rgb(0xd07a5c);
  if (room.style === 'roof') { const x0 = right ? room.x1 : room.x0 - 1.8, z0 = s.z - 1.3; b.box(x0, x0 + 1.8, Y, Y + 2.9, z0, z0 + 2.6, SURFACE.painted, CREAM); hatRoof(b, x0 - 0.3, x0 + 2.1, z0 - 0.3, z0 + 2.9, Y + 2.9, 1.3, trim); }
  b.block(f, u - 0.95, u + 0.95, Y, Y + 2.5, 0, 0.07, SURFACE.oak, trim, 'ftlr'); for (const k of [-1, 1]) { b.block(f, u + Math.min(0.02 * k, 0.76 * k), u + Math.max(0.02 * k, 0.76 * k), Y + 0.04, Y + 2.24, 0.07, 0.1, SURFACE.plain, steel); b.block(f, u + Math.min(0.12 * k, 0.62 * k), u + Math.max(0.12 * k, 0.62 * k), Y + 0.3, Y + 2.0, 0.1, 0.112, SURFACE.plain, mix(steel, WHITE, 0.4), 'f'); }
  for (let k = -2; k <= 2; k++) { const q = f.at(u + k * 0.22, Y + 2.36, 0.1); ball(b, q[0], q[1], q[2], 0.05, k ? mix(BRASS, WHITE, 0.5) : BRASS, SURFACE.lamp); } b.block(f, u + 1.06, u + 1.24, Y + 1.05, Y + 1.4, 0, 0.05, SURFACE.plain, BRASS); for (const y of [1.15, 1.3]) { const q = f.at(u + 1.15, Y + y, 0.055); ball(b, q[0], q[1], q[2], 0.035, WHITE, SURFACE.lamp); }
}

/** The top of a tower: planks under the sky, a parapet with a rail, and the wall of the house below it. */
export function terrace(b: Builder, room: Room) {
  const { x0, z0, x1, z1 } = room, Y = floorOf(room), wall = rgb(0xffe9c9); for (const [a, c, d, e] of without([x0, z0, x1, z1], holes(room, -1))) b.face([[a, Y, e], [d, Y, e], [d, Y, c], [a, Y, c]], SURFACE.oak, rgb(0xe2b888));
  const out = 0.35; for (const [f, l] of [[new Frame(x0 - out, z1 + out, 1, 0), x1 - x0], [new Frame(x1 + out, z1 + out, 0, -1), z1 - z0], [new Frame(x1 + out, z0 - out, -1, 0), x1 - x0], [new Frame(x0 - out, z0 - out, 0, 1), z1 - z0]] as const) {
    const w = l + out * 2; b.panel(f, 0, w, 0, Y - 0.3, 0, SURFACE.farPunched, wall); b.block(f, -0.15, w + 0.15, Y - 0.35, Y - 0.05, 0, 0.25, SURFACE.plain, WHITE, 'ftb'); b.block(f, 0, w, Y - 0.05, Y + 0.72, -out, 0, SURFACE.painted, wall, 'ftk'); b.block(f, -0.06, w + 0.06, Y + 0.72, Y + 0.82, -out - 0.06, 0.08, SURFACE.plain, WHITE, 'ftbk');
    for (let u = 0.2; u < w; u += 1.6) { const q = f.at(u, 0, -out / 2); b.lathe(q[0], q[2], [[0.035, Y + 0.82], [0.03, Y + 1.12]], 6, SURFACE.plain, CREAM); ball(b, q[0], Y + 1.16, q[2], 0.06, BRASS); } const a = f.at(0.1, Y + 1.12, -out / 2), e = f.at(w - 0.1, Y + 1.12, -out / 2); b.tube([a, e], [0.035, 0.035], 6, SURFACE.oak, TREAD);
  }
  // Strings of lamps from corner to corner.
  const poles = [[x0 + 0.4, z0 + 0.4], [x1 - 0.4, z0 + 0.4], [x1 - 0.4, z1 - 0.4], [x0 + 0.4, z1 - 0.4]] as const; for (const [x, z] of poles) b.lathe(x, z, [[0.09, Y], [0.05, Y + 0.3], [0.045, Y + 3.1], [0.08, Y + 3.2]], 8, SURFACE.oak, TREAD);
  poles.forEach(([x, z], k) => { const [u, v] = poles[(k + 1) % 4], n = 10, at = (t: number) => [x + (u - x) * t, Y + 3.1 - Math.sin(t * Math.PI) * 0.7, z + (v - z) * t] as const; b.tube(Array.from({ length: n + 1 }, (_, j) => at(j / n)), Array(n + 1).fill(0.012), 4, SURFACE.plain, rgb(0x7a5a43)); for (let j = 1; j < n; j++) { const q = at(j / n); ball(b, q[0], q[1] - 0.09, q[2], 0.07, [rgb(0xffd98a), rgb(0xffb7a0), rgb(0xbfe6f0)][j % 3], SURFACE.lamp); } });
}
