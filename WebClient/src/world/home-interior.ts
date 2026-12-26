import { between, holds, middle, regions, size, type Region, type Span } from '../build/rooms';
import { Builder, Frame } from './builder';
import { DARK, WHITE } from './facade';
import { CREAM } from './story';
import type { Kit, Room } from './interior';
import { SURFACE, type Surface } from './material';
import { mix, rgb, type Rgb } from './types';

/** Floors and wall colours an owner can choose; 0 is how the house was handed over. */
export const HOME_FLOORS: { name: string; surface: Surface; color: number }[] = [{ name: 'Gỗ sồi', surface: SURFACE.oak, color: 0xdcae7e }, { name: 'Gỗ óc chó', surface: SURFACE.oak, color: 0xa9744e }, { name: 'Đá sáng', surface: SURFACE.marble, color: 0xf3ebdb }, { name: 'Xi măng mài', surface: SURFACE.concrete, color: 0xcfc9bd }];
export const HOME_PAINTS = [{ name: 'Kem', color: 0xfff4dc }, { name: 'Trắng', color: 0xfbf9f2 }, { name: 'Xanh bạc hà', color: 0xcdebd4 }, { name: 'Xanh biển nhạt', color: 0xcbe4f2 }, { name: 'Đất nung', color: 0xf6cba8 }, { name: 'Tím khói', color: 0xdacfec }] as const;
/** From one floor to the next; the same height as outside. */
export const STOREY = 3.1;
const GROUT = rgb(0xe6efe9), TILES = rgb(0xb4e0da), WET = ['toilet', 'shower', 'basin'], STEPS = 14;

/** Glazed wall tiles, 15 cm square. */
function tiled(b: Builder, f: Frame, from: number, to: number, y: number, height: number, color: Rgb) {
  b.block(f, from, to, y, y + height, 0, 0.012, SURFACE.plain, color, 'ftlr'); for (let u = from + 0.15; u < to; u += 0.15) b.panel(f, u - 0.002, u + 0.002, y, y + height, 0.0135, SURFACE.plain, GROUT); for (let v = 0.15; v < height; v += 0.15) b.panel(f, from, to, y + v - 0.002, y + v + 0.002, 0.0135, SURFACE.plain, GROUT);
}
/** The four strips around a hole. */
const around = ([x0, z0, x1, z1]: Span, h: Span): Span[] => ([[x0, z0, x1, h[1]], [x0, h[3], x1, z1], [x0, h[1], h[0], h[3]], [h[2], h[1], x1, h[3]]] as Span[]).filter(([a, c, d, e]) => d - a > 0.01 && e - c > 0.01);

/** A floor of a player's house: its rooms are found from the walls, so tiles, lamps and windows follow whatever the owner builds. */
export function homeShell(room: Room, b: Builder, kit: Kit, Y: number, top: number) {
  const all: Span = [room.x0, room.z0, room.x1, room.z1], s = room.front, cx = (room.x0 + room.x1) / 2, cz = (s > 0 ? room.z1 : room.z0) - s * 3.7, floor = room.floor ?? 0, up = floor + 1 < (room.floors ?? 1), down = floor > 0, walls = [...(room.partitions ?? []), ...(room.doorways ?? [])];
  const turned = ([x0, z0, x1, z1]: Span): Span => (s > 0 ? [cx + x0, cz + z0, cx + x1, cz + z1] : [cx - x1, cz - z1, cx - x0, cz - z0]), stairs = turned([0.6, -5, 3.2, -4]), look = HOME_FLOORS[room.floorStyle ?? 0];
  const ground = ([x0, z0, x1, z1]: Span, y: number, surface: Surface, c: Rgb) => b.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], surface, c);
  for (const part of down && !up ? around(all, stairs) : [all]) ground(part, Y, look.surface, rgb(look.color));
  for (const [x0, z0, x1, z1] of up ? around(all, stairs) : [all]) b.face([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], SURFACE.plain, rgb(0xfffaf0));
  const found = regions(all, walls), has = (r: Region, kinds: string[]) => room.items.some(([k, x, z]) => kinds.includes(k) && holds(r, x, z)), area = (r: Region) => r.reduce((n, q) => n + size(q), 0);
  const wet = found.filter(r => area(r) < 20 && has(r, WET)), cooking = found.filter(r => !wet.includes(r) && area(r) < 24 && has(r, ['kitchen']));
  for (const part of [...wet, ...cooking].flat()) { const [x0, z0, x1, z1] = part; ground(part, Y + 0.004, SURFACE.marble, rgb(0xe9ece6)); for (let x = x0; x < x1; x += 0.4) b.box(x - 0.003, x + 0.003, Y, Y + 0.006, z0, z1, SURFACE.plain, GROUT, 't'); for (let z = z0; z < z1; z += 0.4) b.box(x0, x1, Y, Y + 0.006, z - 0.003, z + 0.003, SURFACE.plain, GROUT, 't'); }
  for (const r of wet) for (const part of r) tileWalls(room, b, part, Y);
  for (const [kind, x, z, turn] of room.items) if (kind === 'kitchen') { const a = turn * Math.PI / 2, f = new Frame(x, z, Math.round(Math.cos(a)), -Math.round(Math.sin(a))), [px, , pz] = f.at(0, 0, -0.42); if (px < room.x0 + 0.05 || px > room.x1 - 0.05 || pz < room.z0 + 0.05 || pz > room.z1 - 0.05 || (room.partitions ?? []).some(p => px > p[0] && px < p[2] && pz > p[1] && pz < p[3])) { const [ox, , oz] = f.at(0, 0, -0.34); tiled(b, new Frame(ox, oz, f.ux, f.uz), -1.3, 1.3, Y + 0.9, 0.6, rgb(0xf0e6d0)); } }
  // On the drawing board there is no ceiling for lamps to hang from.
  if (room.base === undefined) for (const r of found) for (const [x, z] of [middle(r), ...r.filter(q => size(q) > 9).map(q => middle([q]))].filter(([x, z], k, l) => l.findIndex(q => Math.hypot(q[0] - x, q[1] - z) < 1) === k)) if (!(up && x > stairs[0] - 0.3 && x < stairs[2] + 0.3 && z > stairs[1] - 0.3 && z < stairs[3] + 0.3)) { b.lathe(x, z, [[0.05, top - 0.09], [0.15, top - 0.075], [0.2, top - 0.035], [0.2, top - 0.02]], 24, SURFACE.lamp, WHITE); b.lathe(x, z, [[0.215, top - 0.035], [0.215, top]], 24, SURFACE.plain, WHITE); }
  outerWalls(room, kit, wet, walls);
  if (up || down) flight(b, turned, stairs, Y, top, up, down);
}

/** Tiles on every wall of a bathroom, up to the shoulder, leaving the doorways open. */
function tileWalls(room: Room, b: Builder, [x0, z0, x1, z1]: Span, Y: number) {
  const H = 1.5, half = 0.06, sides = [{ along: true, at: z0, edge: room.z0, from: x0, to: x1, frame: (o: number) => new Frame(x0, z0 + o, 1, 0) }, { along: true, at: z1, edge: room.z1, from: x0, to: x1, frame: (o: number) => new Frame(x1, z1 - o, -1, 0), flip: true }, { along: false, at: x0, edge: room.x0, from: z0, to: z1, frame: (o: number) => new Frame(x0 + o, z1, 0, -1), flip: true }, { along: false, at: x1, edge: room.x1, from: z0, to: z1, frame: (o: number) => new Frame(x1 - o, z0, 0, 1) }];
  for (const s of sides) {
    const outer = Math.abs(s.at - s.edge) < 0.01; if (outer && s.along && s.at === (room.front > 0 ? room.z1 : room.z0) && !room.floor) continue;
    const on = (list: Span[] | undefined) => (list ?? []).filter(w => (w[2] - w[0] > w[3] - w[1]) === s.along && Math.abs((s.along ? w[1] + w[3] : w[0] + w[2]) / 2 - s.at) < 0.1).map(w => (s.along ? [w[0], w[2]] : [w[1], w[3]])).filter(([a, e]) => e > s.from + 0.02 && a < s.to - 0.02);
    const standing = outer ? [[s.from, s.to]] : on(room.partitions).map(([a, e]) => [Math.max(a, s.from), Math.min(e, s.to)]), f = s.frame(outer ? 0 : half);
    for (const [a, e] of standing) { const [u0, u1] = s.flip ? [s.to - e, s.to - a] : [a - s.from, e - s.from], l = Math.max(u0, a === s.from ? half : 0), r = Math.min(u1, s.to - s.from - (e === s.to ? half : 0)); if (r - l < 0.05) continue; tiled(b, f, l, r, Y, H, TILES); b.block(f, l, r, Y + H, Y + H + 0.04, 0, 0.02, SURFACE.marble, mix(TILES, DARK, 0.35), 'ftb'); }
  }
}

/** Outer walls with a window in every room that touches them, high and small where there is a bath. */
function outerWalls(room: Room, kit: Kit, wet: Region[], walls: Span[]) {
  const { x0, z0, x1, z1 } = room, w = x1 - x0, d = z1 - z0, front = room.front > 0 ? 'far' : 'back';
  for (const side of ['back', 'far', 'left', 'right'] as const) {
    if (side === front && !room.floor) continue;
    const along = side === 'back' || side === 'far', f = kit[side], length = along ? w : d, touches = walls.filter(q => (q[2] - q[0] > q[3] - q[1]) !== along && (side === 'back' ? q[1] < z0 + 0.1 : side === 'far' ? q[3] > z1 - 0.1 : side === 'left' ? q[0] < x0 + 0.1 : q[2] > x1 - 0.1));
    const meets = touches.map(q => { const c = along ? (q[0] + q[2]) / 2 : (q[1] + q[3]) / 2; return side === 'back' ? c - x0 : side === 'far' ? x1 - c : side === 'left' ? z1 - c : c - z0; });
    const windows = between(length, meets).flatMap(([a, e]) => { const l = e - a, n = Math.max(1, Math.round(l / 4.2)); return Array.from({ length: n }, (_, k) => [a + k * l / n, a + (k + 1) * l / n] as const); }).filter(([a, e]) => e - a > 1.3).map(([a, e]) => {
      const c = (a + e) / 2, [px, , pz] = f.at(c, 0, 0.3), bath = wet.some(r => holds(r, px, pz)), half = bath ? 0.4 : Math.min(0.85, (e - a - 0.6) / 2); return [c - half, c + half, bath ? 1.56 : 0.85, bath ? 0.74 : 1.45] as const; });
    kit.pierced(f, length, windows);
  }
}

/** The way up: solid steps, a handrail and the shaft above them. The way down: an opening with a railing round it. */
function flight(b: Builder, turned: (s: Span) => Span, hole: Span, Y: number, top: number, up: boolean, down: boolean) {
  const tread = rgb(0xc98f62), white = rgb(0xfff6e6), run = 2.6 / STEPS, box = (r: Span, y0: number, y1: number, s: Surface, c: Rgb, sides = 'ftblrk') => { const [x0, z0, x1, z1] = turned(r); b.box(x0, x1, y0, y1, z0, z1, s, c, sides); };
  const steps = (y: number) => { for (let k = 0; k < STEPS; k++) { const x1 = 3.2 - k * run, h = y + (k + 1) * STOREY / STEPS; box([x1 - run, -4.98, x1, -4.02], y, h - 0.03, SURFACE.painted, white); box([x1 - run, -5, x1 + 0.025, -4], h - 0.03, h, SURFACE.oak, tread); } };
  const rail = (y0: number, y1: number, z: number) => { for (let k = 0; k <= 7; k++) { const x = 3.12 - k * 2.44 / 7, y = y0 + (y1 - y0) * (3.2 - x) / 2.6, [px, pz] = turned([x, z, x, z]); b.tube([[px, y, pz], [px, y + 0.9, pz]], [0.026, 0.026], 6, SURFACE.plain, CREAM); } const at = (x: number) => { const [px, pz] = turned([x, z, x, z]); return [px, y0 + (y1 - y0) * (3.2 - x) / 2.6 + 0.92, pz] as const; }; b.tube([at(3.2), at(0.62)], [0.045, 0.045], 8, SURFACE.oak, tread); };
  const [x0, z0, x1, z1] = hole, shaft = (y0: number, y1: number, c: Rgb) => { b.panel(new Frame(x0, z0, 1, 0), 0, x1 - x0, y0, y1, 0, SURFACE.painted, c); b.panel(new Frame(x1, z1, -1, 0), 0, x1 - x0, y0, y1, 0, SURFACE.painted, c); b.panel(new Frame(x0, z1, 0, -1), 0, z1 - z0, y0, y1, 0, SURFACE.painted, c); b.panel(new Frame(x1, z0, 0, 1), 0, z1 - z0, y0, y1, 0, SURFACE.painted, c); };
  if (up) { steps(Y); rail(Y + 0.2, Y + STOREY + 0.1, -4.04); rail(Y + 0.2, Y + STOREY + 0.1, -4.96); shaft(top, top + 2.4, white); b.face([[x0, top + 2.4, z0], [x1, top + 2.4, z0], [x1, top + 2.4, z1], [x0, top + 2.4, z1]], SURFACE.plaster, white); }
  else if (down) { steps(Y - STOREY); shaft(Y - STOREY, Y, white); rail(Y, Y, -4.04); rail(Y, Y, -4.96); const [a, c, e, g] = turned([3.17, -5, 3.2, -4]); b.box(a, e, Y + 0.88, Y + 0.92, c, g, SURFACE.oak, tread, 'ftblrk'); }
}
