import { Group, Mesh, type Material } from 'three';
import { Builder, Frame } from './builder';
import { DARK, FRAME, WHITE } from './facade';
import { addFurniture } from './furniture';
/** What stands on the shelves, where it is not books. */
const SHELVES: Record<string, string> = { hospital: 'medicine', cafe: 'medicine', mall: 'stock', factory: 'stock' };
import { SURFACE, type Surface } from './material';
import { nightLight } from './night';
import { KERB } from './streets';
import { mix, rgb, type Rect, type Rgb } from './types';

export interface Station { id: number; action: 'work' | 'eat' | 'rest' | 'sit' | 'light' | 'wardrobe'; x: number; z: number; yaw: number; label: string }
/** The inside of a building exactly as the server describes it. */
export interface Room extends Rect { style: string; name: string; job: string | null; height: number; front: number; doorX: number; items: [kind: string, x: number, z: number, turn: number][]; stations: Station[]; solids: Area[]; /** Inner walls and the openings between them. */ partitions?: Area[]; doorways?: Area[] }
type Area = [x0: number, z0: number, x1: number, z1: number];
export const FLOOR = KERB + 0.1;

interface Look { floor: Surface; floorColor: Rgb; wall: Rgb; lower?: Rgb; sill: number; head: number; surface?: Surface }
const LOOKS: Record<string, Look> = {
  office: { floor: SURFACE.oak, floorColor: rgb(0xb9b2a6), wall: rgb(0xe9ebe8), sill: 0.25, head: 0.4 }, civic: { floor: SURFACE.marble, floorColor: rgb(0xe9e2d3), wall: rgb(0xe6dcc4), lower: rgb(0x8f6243), sill: 0.9, head: 0.7 }, post: { floor: SURFACE.tile, floorColor: rgb(0xe3d9c4), wall: rgb(0xf0e2b8), lower: rgb(0x2f5f7c), sill: 0.9, head: 0.7 },
  hospital: { floor: SURFACE.marble, floorColor: rgb(0xdfeceb), wall: rgb(0xf1f5f3), lower: rgb(0x9ccfcf), sill: 0.9, head: 0.6 }, school: { floor: SURFACE.oak, floorColor: rgb(0xd6b88d), wall: rgb(0xf4ecd6), lower: rgb(0x7fa58a), sill: 0.9, head: 0.5 }, mall: { floor: SURFACE.marble, floorColor: rgb(0xf4f0e6), wall: rgb(0xf5f3ee), lower: rgb(0xb8432a), sill: 0.12, head: 1 },
  cafe: { floor: SURFACE.oak, floorColor: rgb(0xb98a5e), wall: rgb(0xe9d6b6), lower: rgb(0x35564f), sill: 0.3, head: 0.6 }, factory: { floor: SURFACE.concrete, floorColor: rgb(0xb9bab5), wall: rgb(0xc9d0d0), lower: rgb(0x55707c), sill: 2.4, head: 1, surface: SURFACE.metal }, hall: { floor: SURFACE.marble, floorColor: rgb(0xdad6cb), wall: rgb(0xe8e5da), lower: rgb(0x46606c), sill: 0.9, head: 0.7 }, home: { floor: SURFACE.oak, floorColor: rgb(0xd0a578), wall: rgb(0xefe6d6), sill: 0.85, head: 0.45 }, cottage: { floor: SURFACE.oak, floorColor: rgb(0xc99a6a), wall: rgb(0xfff4dc), sill: 0.85, head: 0.5, surface: SURFACE.plaster }
};

/** Walls, floor, ceiling with lamps, windows to the street and the door. */
function shell(room: Room, b: Builder) {
  const { x0, z0, x1, z1, height: h } = room, look = LOOKS[room.style] ?? LOOKS.hall, w = x1 - x0, d = z1 - z0, Y = FLOOR, top = Y + h, paint = look.surface ?? SURFACE.painted, lower = look.lower, rail = 1.05;
  b.face([[x0, Y, z1], [x1, Y, z1], [x1, Y, z0], [x0, Y, z0]], look.floor, look.floorColor); b.face([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], SURFACE.plaster, rgb(0xf6f5f1));
  const wall = (f: Frame, u0: number, u1: number, y0: number, y1: number) => { if (lower && y0 < Y + rail) { b.panel(f, u0, u1, y0, Math.min(y1, Y + rail), 0, paint, lower); if (y1 > Y + rail) { b.panel(f, u0, u1, Y + rail, y1, 0, paint, look.wall); b.block(f, u0, u1, Y + rail - 0.03, Y + rail + 0.03, 0, 0.025, SURFACE.oak, mix(lower, WHITE, 0.4), 'ftb'); } } else b.panel(f, u0, u1, y0, y1, 0, paint, look.wall); if (y0 <= Y) b.block(f, u0, u1, Y, Y + 0.1, 0, 0.018, SURFACE.plain, WHITE, 'ft'); };
  const back = new Frame(x0, z0, 1, 0), far = new Frame(x1, z1, -1, 0), left = new Frame(x0, z1, 0, -1), right = new Frame(x1, z0, 0, 1), front = room.front > 0 ? far : back;
  const T = 0.22, opening = (f: Frame, l: number, r: number, sill: number, head: number) => {
    b.face([f.at(l, sill, 0), f.at(l, sill, -T), f.at(l, head, -T), f.at(l, head, 0)].reverse(), paint, look.wall); b.face([f.at(r, sill, -T), f.at(r, sill, 0), f.at(r, head, 0), f.at(r, head, -T)].reverse(), paint, look.wall); b.block(f, l, r, sill - 0.03, sill, -T, 0.07, SURFACE.marble, WHITE, 'ftlr'); b.face([f.at(l, head, 0), f.at(r, head, 0), f.at(r, head, -T), f.at(l, head, -T)].reverse(), paint, look.wall);
    for (const u of [l, (l + r) / 2 - 0.025, r - 0.05]) b.block(f, u, u + 0.05, sill, head, -T, -T + 0.05, SURFACE.metal, FRAME, 'flr'); for (const y of [sill, head - 0.05]) b.block(f, l, r, y, y + 0.05, -T, -T + 0.05, SURFACE.metal, FRAME, 'ftb');
  };
  /** A wall with windows given as [from, to, sill, head], in metres along it and above the floor. */
  const pierced = (f: Frame, length: number, windows: readonly (readonly [number, number, number, number])[]) => { let u = 0; for (const [l, r, s, h] of windows) { wall(f, u, l, Y, top); wall(f, l, r, Y, Y + s); wall(f, l, r, Y + h, top); opening(f, l, r, Y + s, Y + h); u = r; } wall(f, u, length, Y, top); };
  const rear = room.front > 0 ? back : far, [near, away] = room.front > 0 ? [left, right] : [right, left], small = room.style === 'cottage';
  pierced(rear, w, small ? [[1.4, 2.9, 0.85, 2.3], [6.15, 6.95, 1.5, 2.3]] : []); pierced(near, d, small ? [[1.0, 2.8, 0.85, 2.3]] : []); wall(away, 0, d, Y, top);
  // Street side: the door in the middle, windows on both sides, open to the real street outside.
  const c = room.front > 0 ? x1 - room.doorX : room.doorX - x0, half = 0.85, doorTop = Y + 2.35, sill = Y + look.sill, head = top - look.head;
  wall(front, c - half - 0.08, c + half + 0.08, doorTop, top); b.block(front, c - half - 0.08, c - half, Y, doorTop + 0.08, -0.02, 0.04, SURFACE.oak, FRAME, 'flr'); b.block(front, c + half, c + half + 0.08, Y, doorTop + 0.08, -0.02, 0.04, SURFACE.oak, FRAME, 'flr'); b.block(front, c - half, c + half, doorTop, doorTop + 0.08, -0.02, 0.04, SURFACE.oak, FRAME, 'ftb');
  for (const s of [-1, 1]) { const a = s < 0 ? c - half : c + 0.01, e = s < 0 ? c - 0.01 : c + half, wood = small || room.style === 'home' ? rgb(0x8a5a38) : rgb(0x5a6b70); b.block(front, a, e, Y, doorTop, -0.05, 0, SURFACE.oak, wood); for (const [y0, y1] of [[0.2, 1], [1.2, 2.15]]) b.block(front, a + 0.14, e - 0.14, Y + y0, Y + y1, 0, 0.02, SURFACE.oak, mix(wood, WHITE, 0.12), 'ftblr'); b.tube([front.at(s < 0 ? e - 0.09 : a + 0.09, Y + 0.95, 0.05), front.at(s < 0 ? e - 0.09 : a + 0.09, Y + 1.25, 0.05)], [0.014, 0.014], 8, SURFACE.metal, rgb(0xdfe4e6)); }
  for (const [a, e] of [[0, c - half - 0.08], [c + half + 0.08, w]]) {
    const n = Math.max(1, Math.round((e - a) / 2.6)), bay = (e - a) / n, pier = 0.22; wall(front, a, e, Y, sill); wall(front, a, e, head, top);
    for (let k = 0; k < n; k++) { const l = a + k * bay + pier, r = a + (k + 1) * bay - pier; wall(front, a + k * bay, l, sill, head); wall(front, r, a + (k + 1) * bay, sill, head); opening(front, l, r, sill, head); }
  }
  if (small) { rooms(room, b, top); return; }
  // Ceiling lamps.
  const nx = Math.max(1, Math.round(w / 3.4)), nz = Math.max(1, Math.round(d / 3)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + 0.5) * w / nx, z = z0 + (j + 0.5) * d / nz;
    if (['cafe', 'home'].includes(room.style)) { if ((i + j) % 2) continue; b.tube([[x, top, z], [x, top - 0.55, z]], [0.008, 0.008], 6, SURFACE.metal, DARK); b.lathe(x, z, [[0.2, top - 0.8], [0.17, top - 0.68], [0.06, top - 0.56], [0.02, top - 0.53]], 18, SURFACE.plain, room.style === 'cafe' ? rgb(0x35564f) : rgb(0xe9dcc3)); b.lathe(x, z, [[0.03, top - 0.83], [0.07, top - 0.8], [0.06, top - 0.72]], 12, SURFACE.lamp, WHITE); }
    else { b.box(x - 0.62, x + 0.62, top - 0.06, top, z - 0.17, z + 0.17, SURFACE.plain, WHITE, 'flrk'); b.face([[x - 0.58, top - 0.061, z - 0.13], [x + 0.58, top - 0.061, z - 0.13], [x + 0.58, top - 0.061, z + 0.13], [x - 0.58, top - 0.061, z + 0.13]], SURFACE.lamp, WHITE); } }
  if (room.style === 'factory') for (let x = x0 + 2.5; x < x1; x += 5) { b.box(x - 0.08, x + 0.08, top - 0.45, top, z0, z1, SURFACE.metal, rgb(0x55707c), 'ftblrk'); for (const z of [z0 + 0.1, z1 - 0.1]) b.box(x - 0.1, x + 0.1, Y, top - 0.45, z - 0.1, z + 0.1, SURFACE.metal, rgb(0x55707c), 'flrk'); }
}

const GROUT = rgb(0x9aa39f);
/** Glazed wall tiles, 15 cm square. */
function tiled(b: Builder, f: Frame, length: number, y: number, height: number, color: Rgb) {
  b.block(f, 0, length, y, y + height, 0, 0.012, SURFACE.plain, color, 'ft'); for (let u = 0; u <= length; u += 0.15) b.panel(f, u - 0.002, u + 0.002, y, y + height, 0.0135, SURFACE.plain, GROUT); for (let v = 0; v <= height; v += 0.15) b.panel(f, 0, length, y + v - 0.002, y + v + 0.002, 0.0135, SURFACE.plain, GROUT);
}
/** A home of several rooms: tiles where it gets wet, and a flat lamp on every ceiling. */
function rooms(room: Room, b: Builder, top: number) {
  const cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2, s = room.front, Y = FLOOR, area = (x0: number, z0: number, x1: number, z1: number) => { const a = [cx + x0 * s, cx + x1 * s].sort((p, q) => p - q), c = [cz + z0 * s, cz + z1 * s].sort((p, q) => p - q); return [a[0], c[0], a[1], c[1]]; };
  for (const [x0, z0, x1, z1] of [area(0.7, -3.7, 4.2, -0.2), area(2.6, -0.2, 4.2, 3.7)]) { b.face([[x0, Y + 0.004, z1], [x1, Y + 0.004, z1], [x1, Y + 0.004, z0], [x0, Y + 0.004, z0]], SURFACE.marble, rgb(0xe9ece6)); for (let x = x0; x < x1; x += 0.4) b.box(x - 0.003, x + 0.003, Y, Y + 0.006, z0, z1, SURFACE.plain, GROUT, 't'); for (let z = z0; z < z1; z += 0.4) b.box(x0, x1, Y, Y + 0.006, z - 0.003, z + 0.003, SURFACE.plain, GROUT, 't'); }
  const tiles = rgb(0xb5d3cf), f = (x: number, z: number, ux: number, uz: number) => new Frame(cx + x * s, cz + z * s, ux * s, uz * s);
  for (const [frame, length] of [[f(0.76, -3.7, 1, 0), 3.44], [f(4.2, -3.7, 0, 1), 3.44], [f(0.76, -0.26, 0, -1), 3.44]] as const) { tiled(b, frame, length, Y, 1.5, tiles); b.block(frame, 0, length, Y + 1.5, Y + 1.54, 0, 0.02, SURFACE.marble, mix(tiles, DARK, 0.35), 'ftb'); } tiled(b, f(4.2, 0.85, 0, 1), 2.65, Y + 0.9, 0.6, rgb(0xf0e6d0));
  for (const [x, z] of [[-1.6, 1.8], [2.1, 1.8], [-1.8, -2], [2.4, -2]]) { const px = cx + x * s, pz = cz + z * s; b.lathe(px, pz, [[0.05, top - 0.09], [0.15, top - 0.075], [0.2, top - 0.035], [0.2, top - 0.02]].map(q => [q[0], q[1]] as const), 24, SURFACE.lamp, WHITE); b.lathe(px, pz, [[0.215, top - 0.035], [0.215, top]], 24, SURFACE.plain, WHITE); }
}
/** One inner wall, or the lintel over an opening, drawn on its own so it can step aside for the camera. */
export function buildPartition([x0, z0, x1, z1]: Area, room: Room, opening: boolean): Builder {
  const b = new Builder(), Y = FLOOR, top = Y + room.height, color = (LOOKS[room.style] ?? LOOKS.home).wall, head = Y + 2.12, along = x1 - x0 > z1 - z0;
  b.box(x0, x1, opening ? head : Y, top, z0, z1, (LOOKS[room.style] ?? LOOKS.home).surface ?? SURFACE.painted, color, 'ftblrk');
  if (!opening) { b.box(x0 - 0.015, x1 + 0.015, Y, Y + 0.1, z0 - 0.015, z1 + 0.015, SURFACE.plain, WHITE); return b; }
  const t = 0.07, e = 0.02; for (const side of [0, 1]) if (along) b.box(side ? x1 - t : x0, side ? x1 : x0 + t, Y, head, z0 - e, z1 + e, SURFACE.plain, WHITE); else b.box(x0 - e, x1 + e, Y, head, side ? z1 - t : z0, side ? z1 : z0 + t, SURFACE.plain, WHITE);
  if (along) b.box(x0, x1, head - t, head + 0.02, z0 - e, z1 + e, SURFACE.plain, WHITE, 'ftblrk'); else b.box(x0 - e, x1 + e, head - t, head + 0.02, z0, z1, SURFACE.plain, WHITE, 'ftblrk'); return b;
}
export function buildRoom(room: Room): { shell: Builder; furniture: Builder } {
  const walls = new Builder(), furniture = new Builder(), shelf = SHELVES[room.style] ?? 'shelf'; shell(room, walls); for (const [kind, x, z, turn] of room.items) addFurniture(furniture, kind === 'shelf' ? shelf : kind, x, z, turn, FLOOR); return { shell: walls, furniture };
}

/** The room on screen. Only one exists at a time. */
export class InteriorView {
  readonly object = new Group();
  private readonly walls: { mesh: Mesh; area: Area }[] = [];
  constructor(readonly room: Room, material: Material) {
    for (const [list, open] of [[room.partitions, false], [room.doorways, true]] as const) for (const area of list ?? []) { const mesh = new Mesh(buildPartition(area, room, open).build(), material); mesh.receiveShadow = true; this.walls.push({ mesh, area }); this.object.add(mesh); }
    const parts = buildRoom(room), walls = new Mesh(parts.shell.build(), material), things = new Mesh(parts.furniture.build(), material); walls.receiveShadow = things.receiveShadow = things.castShadow = true; this.object.add(walls, things);
    nightLight.room.value.set(room.x0, room.z0, room.x1, room.z1); nightLight.roomShape.value.set(FLOOR + room.height, room.front > 0 ? room.z1 : room.z0); nightLight.indoors.value = 1;
  }
  lights(on: boolean) { nightLight.roomLamp.value = on ? 1 : 0; }
  /** Inner walls between the camera and the player are not drawn. */
  clear(cx: number, cz: number, x: number, z: number) {
    for (const { mesh, area: [x0, z0, x1, z1] } of this.walls) {
      let from = 0, to = 1; for (const [p, d, a, b] of [[x, cx - x, x0 - 0.12, x1 + 0.12], [z, cz - z, z0 - 0.12, z1 + 0.12]]) { if (Math.abs(d) < 1e-6) { if (p < a || p > b) to = -1; continue; } const s = (a - p) / d, e = (b - p) / d; from = Math.max(from, Math.min(s, e)); to = Math.min(to, Math.max(s, e)); }
      mesh.visible = from > to;
    }
  }
  dispose() { nightLight.roomLamp.value = 1; nightLight.indoors.value = 0; this.object.removeFromParent(); for (const m of this.object.children) (m as Mesh).geometry.dispose(); }
}
/** Slides out of furniture, then stays within the walls: the same rules as Interior.Resolve on the server. */
export class RoomCollision {
  constructor(private readonly room: Room) {}
  resolve(x: number, z: number, radius = 0.3): [number, number] {
    for (const [x0, z0, x1, z1] of this.room.solids) { const left = x - (x0 - radius), right = x1 + radius - x, top = z - (z0 - radius), bottom = z1 + radius - z; if (left <= 0 || right <= 0 || top <= 0 || bottom <= 0) continue; const least = Math.min(left, right, top, bottom); if (least === left) x -= left; else if (least === right) x += right; else if (least === top) z -= top; else z += bottom; }
    const r = this.room; return [Math.min(r.x1 - radius, Math.max(r.x0 + radius, x)), Math.min(r.z1 - radius, Math.max(r.z0 + radius, z))];
  }
}
