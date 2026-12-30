import { Builder, Frame } from './builder';
import { SWEETS } from './cozy-looks';
import { WHITE } from './facade';
import { floorOf, type Room } from './interior';
import { SURFACE } from './material';
import { ball, CREAM, hatRoof } from './story';
import { mix, rgb, type Rgb } from './types';

/** Stairs one walks on: height 0 at foot, rise at head. by is 1 on the floor they leave and -1 on the floor above. The same as Flight on the server. */
export type Flight = [x0: number, z0: number, x1: number, z1: number, alongX: number, foot: number, head: number, rise: number, by: number];
type Hole = [number, number, number, number];
/** Height above the floor of a room where somebody stands, on its stairs or beside them. */
export function riseAt(room: Pick<Room, 'flights'>, x: number, z: number, stairFrom = 0): number {
  for (const [x0, z0, x1, z1, along, foot, head, rise, by] of room.flights ?? []) if (x > x0 && x < x1 && z > z0 && z < z1) { const t = Math.min(1, Math.max(0, ((along ? x : z) - foot) / (head - foot))); return by > 0 ? t * rise : by < 0 ? (t - 1) * rise : stairFrom < 0 ? (t - 1) * rise : t * rise; }
  return 0;
}
/** The holes the stairs need in the floor and in the ceiling. */
export const holes = (room: Room, by: number): Hole[] => (room.flights ?? []).filter(f => f[8] === by).map(([x0, z0, x1, z1]) => [x0, z0, x1, z1]);
/** What is left of an area around some holes. */
export const without = (area: Hole, list: Hole[]): Hole[] => list.reduce((parts, h) => parts.flatMap(([x0, z0, x1, z1]) => {
  if (h[0] >= x1 || h[2] <= x0 || h[1] >= z1 || h[3] <= z0) return [[x0, z0, x1, z1] as Hole]; const [a, c, d, e] = [Math.max(x0, h[0]), Math.max(z0, h[1]), Math.min(x1, h[2]), Math.min(z1, h[3])];
  return ([[x0, z0, x1, c], [x0, e, x1, z1], [x0, c, a, e], [d, c, x1, e]] as Hole[]).filter(([p, q, r, s]) => r - p > 0.01 && s - q > 0.01);
}), [area]);

interface StairPalette { tread: Rgb; stringer: Rgb; runner: Rgb; riser: Rgb; metal: Rgb; railPost: Rgb; glass?: boolean }
const BRASS = rgb(0xd9b366), BRONZE = rgb(0x7c6852), GLASS_RAIL = rgb(0xc2e2ec);

function stairPalette(style: string): StairPalette {
  if (style === 'billiards_vip') return { tread: rgb(0x52362d), stringer: rgb(0x321f1c), runner: rgb(0x7c2939), riser: rgb(0x3b222a), metal: rgb(0xe3bd6f), railPost: rgb(0x321f1c) };
  if (style === 'billiards' || style === 'bar') return { tread: rgb(0x634433), stringer: rgb(0x362a24), runner: rgb(0x1f624c), riser: rgb(0x213b37), metal: rgb(0xd8b164), railPost: rgb(0x2f2520) };
  if (SWEETS[style]) { const c = SWEETS[style]; return { tread: rgb(0xf3d3a6), stringer: mix(c.accent, WHITE, 0.35), runner: c.accent, riser: CREAM, metal: rgb(0xffd98a), railPost: CREAM }; }
  if (style === 'hotel' || style === 'casino') return { tread: rgb(0x765139), stringer: rgb(0x4b352a), runner: rgb(0x883842), riser: rgb(0xf4ebdc), metal: rgb(0xe0be73), railPost: rgb(0xf3ebde) };
  if (['office', 'open', 'meeting', 'mall', 'lobby', 'corridor'].includes(style)) return { tread: rgb(0xc8a47c), stringer: rgb(0x8c8276), runner: rgb(0x6f7b7a), riser: rgb(0xf5efe3), metal: rgb(0xb8a381), railPost: rgb(0x8c8276), glass: true };
  return { tread: rgb(0xc48e60), stringer: rgb(0x8c6747), runner: rgb(0x75907d), riser: rgb(0xfff5e6), metal: BRASS, railPost: CREAM };
}

/** The four sides of a shaft, seen from within, finished with room-matched wall paint and baseboard/cornice trim. */
function shaft(b: Builder, [x0, z0, x1, z1]: Hole, y0: number, y1: number, wall: Rgb, trim: Rgb) {
  for (const [f, l] of [[new Frame(x0, z0, 1, 0), x1 - x0], [new Frame(x1, z1, -1, 0), x1 - x0], [new Frame(x0, z1, 0, -1), z1 - z0], [new Frame(x1, z0, 0, 1), z1 - z0]] as const) {
    b.panel(f, 0, l, y0, y1, 0, SURFACE.painted, wall);
    b.block(f, 0, l, y0, Math.min(y1, y0 + 0.14), 0, 0.02, SURFACE.plain, trim, 'ft');
    if (y1 - y0 > 0.6) b.block(f, 0, l, y1 - 0.1, y1, 0, 0.025, SURFACE.plain, trim, 'fb');
  }
}

/** A sleek architectural handrail with slim balusters (or tinted glass infill for modern buildings) and brass-capped newels. */
function rail(b: Builder, a: readonly [number, number, number], e: readonly [number, number, number], pal: StairPalette, step = 0.44) {
  const n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[2] - a[2]) / step));
  const at = (t: number, up: number) => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t + up, a[2] + (e[2] - a[2]) * t] as const;
  for (let k = 0; k <= n; k++) {
    const [x, y, z] = at(k / n, 0), thick = k === 0 || k === n;
    if (pal.glass && !thick) continue;
    if (thick) {
      b.lathe(x, z, [[0.048, y], [0.052, y + 0.12], [0.038, y + 0.2], [0.038, y + 0.92], [0.056, y + 0.98]], 10, SURFACE.oak, pal.stringer);
      ball(b, x, y + 1.03, z, 0.052, pal.metal, SURFACE.metal);
    } else {
      b.tube([[x, y, z], [x, y + 0.92, z]], [0.014, 0.014], 6, SURFACE.metal, pal.metal);
    }
  }
  if (pal.glass && n >= 1) {
    const p0 = at(0.03, 0.12), p1 = at(0.97, 0.12), p2 = at(0.97, 0.86), p3 = at(0.03, 0.86);
    b.face([p0, p1, p2, p3], SURFACE.glass, GLASS_RAIL);
    b.face([p3, p2, p1, p0], SURFACE.glass, GLASS_RAIL);
  }
  b.tube([at(0, 0.93), at(1, 0.93)], [0.04, 0.04], 10, SURFACE.oak, pal.tread);
}

/** All stairs of a floor: theme-matched treads, closed stringers flush to walls, sleek brass/glass balustrades, and neat framed floor openings. */
export function stairs(b: Builder, room: Room, Y: number, top: number, wallColor?: Rgb, lowerColor?: Rgb, trimColor?: Rgb) {
  const pal = stairPalette(room.style), wallCol = wallColor ?? pal.riser, dado = lowerColor ?? pal.riser, trim = trimColor ?? pal.metal;
  const flights = room.flights ?? [];
  for (const [x0, z0, x1, z1, along, foot, head, rise, by] of flights) {
    const base = by > 0 ? Y : Y - rise, n = Math.round(rise / 0.21), run = (head - foot) / n, side = along ? [z0, z1] : [x0, x1];
    const box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, s: (typeof SURFACE)[keyof typeof SURFACE], c: Rgb, sides = 'ftblrk') => {
      const [a, e] = u0 < u1 ? [u0, u1] : [u1, u0];
      if (along) b.box(a, e, y0, y1, v0, v1, s, c, sides); else b.box(v0, v1, y0, y1, a, e, s, c, sides);
    };
    const [s0, s1] = side, mid = (s1 - s0) * 0.2;
    for (let k = 0; k < n; k++) {
      const u = foot + k * run, h = base + (k + 1) * rise / n, nose = u - Math.sign(run) * 0.028;
      // Solid riser & bullnose tread with brass edge trim and tailored runner.
      box(nose, u + run, s0 + 0.025, s1 - 0.025, h - 0.05, h, SURFACE.oak, pal.tread);
      box(u, u + run, s0 + 0.045, s1 - 0.045, Math.max(base, h - 0.34), h - 0.05, SURFACE.painted, pal.riser);
      box(nose - Math.sign(run) * 0.004, u + run, s0 + mid, s1 - mid, h - 0.045, h + 0.009, SURFACE.plain, pal.runner);
      box(nose - Math.sign(run) * 0.006, nose + Math.sign(run) * 0.022, s0 + mid - 0.015, s1 - mid + 0.015, h + 0.005, h + 0.013, SURFACE.metal, pal.metal, 't');
      // Closed stepped stringers hugging both sides flush with adjacent walls.
      box(u - Math.sign(run) * 0.015, u + run + Math.sign(run) * 0.01, s0 - 0.01, s0 + 0.045, Math.max(base, h - 0.44), h + 0.09, SURFACE.oak, pal.stringer);
      box(u - Math.sign(run) * 0.015, u + run + Math.sign(run) * 0.01, s1 - 0.045, s1 + 0.01, Math.max(base, h - 0.44), h + 0.09, SURFACE.oak, pal.stringer);
    }
    const p = (u: number, v: number, y: number) => (along ? [u, y, v] : [v, y, u]) as unknown as readonly [number, number, number];
    for (const v of [s0 + 0.025, s1 - 0.025]) rail(b, p(foot + Math.sign(run) * 0.08, v, base + 0.08), p(head - Math.sign(run) * 0.08, v, base + rise), pal);
    if (by > 0) {
      shaft(b, [x0, z0, x1, z1], top, top + 2.7, wallCol, trim);
      b.face([[x0, top + 2.7, z0], [x1, top + 2.7, z0], [x1, top + 2.7, z1], [x0, top + 2.7, z1]], SURFACE.plain, wallCol);
      // Clean fascia trim wrapping the ceiling stairwell cutout.
      box(foot, head, s0 - 0.04, s0 + 0.01, top - 0.06, top + 0.05, SURFACE.oak, pal.stringer);
      box(foot, head, s1 - 0.01, s1 + 0.04, top - 0.06, top + 0.05, SURFACE.oak, pal.stringer);
    } else {
      shaft(b, [x0, z0, x1, z1], base, Y, dado, trim);
      b.face([[x0, base, z1], [x1, base, z1], [x1, base, z0], [x0, base, z0]], SURFACE.oak, pal.tread);
      // Framed wood & brass coping around the floor stairwell opening.
      box(foot, head, s0 - 0.045, s0 + 0.02, Y - 0.02, Y + 0.045, SURFACE.oak, pal.stringer);
      box(foot, head, s1 - 0.02, s1 + 0.045, Y - 0.02, Y + 0.045, SURFACE.oak, pal.stringer);
      box(foot - Math.sign(run) * 0.02, foot + Math.sign(run) * 0.045, s0 - 0.045, s1 + 0.045, Y - 0.02, Y + 0.045, SURFACE.oak, pal.stringer);
      rail(b, p(foot, s0, Y + 0.02), p(foot, s1, Y + 0.02), pal);
      for (const v of [s0, s1]) rail(b, p(foot, v, Y + 0.02), p(head, v, Y + 0.02), pal);
    }
  }
  // Close the narrow 0.15m centre gap between paired Core stair flights with a crisp capped cheek-wall so it looks built-in and intentional.
  if (flights.length >= 2 && !flights[0][4] && !flights[1][4]) {
    const [a, e] = flights[0][0] < flights[1][0] ? [flights[0], flights[1]] : [flights[1], flights[0]];
    const gap = e[0] - a[2];
    if (gap > 0.02 && gap < 0.35) {
      b.box(a[2], e[0], Y, Y + 1.02, Math.min(a[1], e[1]) - 0.02, Math.max(a[3], e[3]) + 0.02, SURFACE.painted, wallCol, 'ftblrk');
      b.box(a[2] - 0.02, e[0] + 0.02, Y + 1.02, Y + 1.08, Math.min(a[1], e[1]) - 0.04, Math.max(a[3], e[3]) + 0.04, SURFACE.oak, pal.tread, 'ftblrk');
    }
  }
}

/** The doors of the lift in the wall behind the spot where one waits for it, trimmed in warm brass/wood matching the room. */
export function lift(b: Builder, room: Room, Y: number, trimColor?: Rgb) {
  const s = room.stations.find(q => q.action === 'lift'); if (!s) return;
  const right = Math.abs(room.x1 - s.x) < Math.abs(s.x - room.x0), f = right ? new Frame(room.x1, room.z0, 0, 1) : new Frame(room.x0, room.z1, 0, -1), u = right ? s.z - room.z0 : room.z1 - s.z;
  const steel = ['billiards', 'billiards_vip', 'bar'].includes(room.style) ? rgb(0xd9b879) : rgb(0xe6dfd2);
  const trim = ['billiards', 'billiards_vip', 'bar'].includes(room.style) ? rgb(0x4a342a) : (trimColor ?? BRONZE);
  if (room.style === 'roof') { const x0 = right ? room.x1 : room.x0 - 1.8, z0 = s.z - 1.3; b.box(x0, x0 + 1.8, Y, Y + 2.9, z0, z0 + 2.6, SURFACE.painted, CREAM); hatRoof(b, x0 - 0.3, x0 + 2.1, z0 - 0.3, z0 + 2.9, Y + 2.9, 1.3, trim); }
  b.block(f, u - 0.98, u + 0.98, Y, Y + 2.54, 0, 0.08, SURFACE.oak, trim, 'ftlr');
  for (const k of [-1, 1]) {
    b.block(f, u + Math.min(0.015 * k, 0.78 * k), u + Math.max(0.015 * k, 0.78 * k), Y + 0.03, Y + 2.28, 0.08, 0.11, SURFACE.metal, steel);
    b.block(f, u + Math.min(0.12 * k, 0.64 * k), u + Math.max(0.12 * k, 0.64 * k), Y + 0.28, Y + 2.04, 0.11, 0.122, SURFACE.metal, mix(steel, WHITE, 0.42), 'f');
  }
  for (let k = -2; k <= 2; k++) { const q = f.at(u + k * 0.22, Y + 2.4, 0.105); ball(b, q[0], q[1], q[2], 0.045, k ? mix(BRASS, WHITE, 0.5) : BRASS, SURFACE.lamp); }
  b.block(f, u + 1.08, u + 1.26, Y + 1.04, Y + 1.42, 0, 0.05, SURFACE.metal, BRASS);
  for (const y of [1.14, 1.32]) { const q = f.at(u + 1.17, Y + y, 0.056); ball(b, q[0], q[1], q[2], 0.032, WHITE, SURFACE.lamp); }
}

/** The top of a tower: planks under the sky, a parapet with a rail, and the wall of the house below it. */
const TREAD = rgb(0xc98f62);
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
