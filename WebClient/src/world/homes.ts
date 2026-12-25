import { Builder, FLAT, Frame } from './builder';
import { cottage, entrance, HOME_DOORS, HOME_ROOFS, HOME_WALLS } from './cottage';
import { DARK, edges, flatRoof, FRAME, hipRoof, pane, planter, rectangle, shrub, STONE, wall, WHITE, type Random, type WallStyle } from './facade';
import { SURFACE } from './material';
import { mix, rgb, type BuildingInfo, type Rect, type Rgb } from './types';

/** The shape of a player's house at each level; the same numbers as HomePlan on the server. */
export const HOME_SHAPES = [{ floors: 1, back: 0 }, { floors: 1, back: 3.5 }, { floors: 2, back: 3.5 }, { floors: 2, back: 5.5 }, { floors: 3, back: 5.5 }] as const;
export const HOME_NAMES = ['Nhà khởi đầu', 'Nhà cải tạo', 'Nhà đầy đủ tiện nghi', 'Nhà hiện đại', 'Biệt thự'] as const;
const DEEP = 8, STOREY = 3.1, SLATE = rgb(0x57606a), TIMBER = rgb(0x9b6b43), TRAVERTINE = rgb(0xd8c9ae);
/** Footprint of a house of this level: it grows to the back, the front stays. The same rule as WorldMap.Raise. */
export function footprintAt(i: BuildingInfo, level: number): Rect { const f = i.footprint, d = DEEP + HOME_SHAPES[level - 1].back; return i.facing > 0 ? { ...f, z0: f.z1 - d } : { ...f, z1: f.z0 + d }; }

interface Site { b: Builder; x: number; z: number; near: boolean; random: Random; color: Rgb; tiles: Rgb; door: Rgb }

/** A player's house. z runs to the street; 0,0 is the middle of the footprint. */
export function home(b: Builder, i: BuildingInfo, near: boolean, random: Random) {
  const f = i.footprint, x = (f.x1 - f.x0) / 2, z = (f.z1 - f.z0) / 2, level = i.level ?? 1;
  if (level < 3) {
    const front = new Builder(); cottage(front, { ...i, footprint: footprintAt(i, 1) }, near, random); b.append(front, z - DEEP / 2);
    if (level === 2) extension({ b, x, z, near, random, color: HOME_WALLS[i.wall ?? 0], tiles: HOME_ROOFS[i.roof ?? 0], door: HOME_DOORS[i.door ?? 0] });
  } else [family, modern, villa][level - 3]({ b, x, z, near, random, color: HOME_WALLS[i.wall ?? 0], tiles: HOME_ROOFS[i.roof ?? 0], door: HOME_DOORS[i.door ?? 0] });
  if (i.target) scaffold(b, x, z, HOME_SHAPES[i.target - 1].back - HOME_SHAPES[level - 1].back, HOME_SHAPES[i.target - 1].floors, near, random);
}

const far = (s: Site, plan: ReturnType<typeof rectangle>, y0: number, y1: number, color: Rgb) => { for (const { frame, length } of edges(plan)) s.b.panel(frame, 0, length, y0, y1, 0, SURFACE.farPunched, color); };
const windows = (color: Rgb, trim: Rgb, more: Partial<WallStyle> = {}): WallStyle => ({ surface: SURFACE.painted, color, bay: 3, width: 1.5, sill: 0.95, head: 2.35, trim, ...more });
/** A door to the garden with a small roof over it. */
function gardenDoor(b: Builder, f: Frame, c: number, color: Rgb) { b.block(f, c - 0.52, c + 0.52, 0.1, 2.2, 0, 0.05, SURFACE.plain, WHITE); b.block(f, c - 0.44, c + 0.44, 0.12, 2.12, 0.03, 0.07, SURFACE.oak, color); b.panel(f, c - 0.28, c + 0.28, 1.05, 1.9, 0.075, SURFACE.glass, rgb(0x5d6f73)); b.block(f, c - 0.8, c + 0.8, 2.42, 2.5, 0, 0.8, SURFACE.metal, FRAME, 'ftblr'); }

/** The rear wall of the ground floor, whose windows leave room for the garden door in the middle. */
function rearWall(s: Site, style: WallStyle, storey: number) {
  const { b, x, z, random } = s, half = x - 0.75; for (const at of [x, -0.75]) wall(b, new Frame(at, -z, -1, 0), half, 0, 1, style, random, storey);
  const f = new Frame(0.75, -z, -1, 0); b.panel(f, 0, 1.5, 0, storey, 0, style.surface, style.color); gardenDoor(b, new Frame(x, -z, -1, 0), x, s.door);
}

/** Level 2: a rear wing under a lean-to roof, tucked beneath the eaves of the first house. */
function extension(s: Site) {
  const { b, x, z, near, random, color, tiles } = s, front = z - DEEP, plan = rectangle(-x, -z, x, front), low = 2.45, high = 2.78, T = 0.1;
  if (near) edges(plan).forEach(({ frame, length }, k) => { if (k) { const style = windows(color, WHITE, { head: 2.1, bay: 3.4, width: 1.3 }); if (k === 2) rearWall(s, style, low); else wall(b, frame, length, 0, 1, style, random, low); b.block(frame, -0.03, length + 0.03, 0, 0.5, 0, 0.03, SURFACE.painted, mix(color, rgb(0x6b4a38), 0.45), 'ftlr'); } });
  else far(s, plan, 0, low, color);
  for (const [f, flip] of [[new Frame(-x, -z, 0, 1), false], [new Frame(x, front, 0, -1), true]] as const) { const l = front + z, q = [f.at(0, low, 0), f.at(l, low, 0), flip ? f.at(0, high, 0) : f.at(l, high, 0)]; b.face(flip ? [q[0], q[1], q[2]] : q, SURFACE.painted, color); b.face(flip ? [f.at(0, low, 0), f.at(0, high, 0), f.at(l, low, 0)].reverse() : [q[0], q[2], q[1]].reverse(), SURFACE.painted, color); }
  b.face([[-x - 0.35, low - 0.05 + T, -z - 0.45], [-x - 0.35, high + T, front], [x + 0.35, high + T, front], [x + 0.35, low - 0.05 + T, -z - 0.45]], SURFACE.roofTile, tiles); b.face([[-x - 0.35, low - 0.05, -z - 0.45], [x + 0.35, low - 0.05, -z - 0.45], [x + 0.35, high, front], [-x - 0.35, high, front]], SURFACE.plain, WHITE);
  b.box(-x - 0.35, x + 0.35, low - 0.05, low - 0.05 + T, -z - 0.47, -z - 0.45, SURFACE.plain, WHITE, 'k');
}

/** Level 3: two storeys under a hipped roof, with a balcony over the front door. */
function family(s: Site) {
  const { b, x, z, near, random, color, tiles } = s, top = STOREY * 2, plan = rectangle(-x, -z, x, z), sides = edges(plan), base = mix(color, rgb(0x8a5a44), 0.5);
  hipRoof(b, -x - 0.65, x + 0.65, -z - 0.65, z + 0.65, top, 2.1, tiles); b.box(-x - 0.65, x + 0.65, top - 0.14, top + 0.02, -z - 0.65, z + 0.65, SURFACE.plain, WHITE, 'ftblrk');
  // The balcony is the roof of the porch.
  b.box(-2.3, 2.3, 0, 0.12, z, z + 1.7, SURFACE.painted, rgb(0xcdbfa8)); b.box(-1.2, 1.2, 0, 0.06, z + 1.7, z + 2.05, SURFACE.concrete, STONE); b.box(-2.4, 2.4, STOREY - 0.2, STOREY + 0.02, z, z + 1.8, SURFACE.plaster, WHITE, 'ftblr');
  for (const p of [-2.15, 2.15]) { if (near) b.box(p - 0.2, p + 0.2, 0.12, 0.8, z + 1.3, z + 1.7, SURFACE.brick, rgb(0xb8795c)); b.box(p - 0.12, p + 0.12, near ? 0.8 : 0.12, STOREY - 0.2, z + 1.38, z + 1.62, SURFACE.plaster, WHITE); }
  if (!near) { far(s, plan, 0, top, color); b.box(-2.3, 2.3, STOREY + 0.1, STOREY + 1, z + 1.7, z + 1.74, SURFACE.glass, rgb(0x7f979d)); return; }
  const style = windows(color, WHITE, { shutters: mix(s.door, WHITE, 0.15) }), f = sides[0].frame, c = x, gap = 0.82;
  wall(b, f, c - gap, 0, 1, style, random, STOREY); wall(b, new Frame(gap, z, 1, 0), c - gap, 0, 1, style, random, STOREY); b.panel(f, c - gap, c + gap, 2.52, STOREY, 0, SURFACE.painted, color); entrance(b, f, c, random, s.door);
  // Upstairs in front: two windows and the balcony door between them.
  wall(b, new Frame(-x, z, 1, 0), 3, STOREY, 1, style, random, STOREY); wall(b, new Frame(1.5, z, 1, 0), 3, STOREY, 1, style, random, STOREY); balconyDoor(b, new Frame(-1.5, z, 1, 0), 3, STOREY, STOREY, color, s.door);
  for (const k of [1, 3]) wall(b, sides[k].frame, sides[k].length, 0, 2, { ...style, ac: 0.4 }, random, STOREY); rearWall(s, { ...style, shutters: undefined }, STOREY); wall(b, sides[2].frame, sides[2].length, STOREY, 1, style, random, STOREY);
  sides.forEach(({ frame, length }, k) => { for (const [a, e] of k ? [[-0.03, length + 0.03]] : [[-0.03, c - gap], [c + gap, length + 0.03]]) { b.block(frame, a, e, 0, 0.62, 0, 0.04, SURFACE.brick, base, 'ftlr'); b.block(frame, a, e, 0.62, 0.68, 0, 0.06, SURFACE.plain, WHITE, 'ftblr'); } b.block(frame, -0.05, length + 0.05, STOREY - 0.1, STOREY + 0.05, 0, 0.07, SURFACE.plain, WHITE); });
  for (const [px, pz] of [[-x, z], [x, z], [-x, -z], [x, -z]]) b.box(px - 0.1, px + 0.1, 0, top - 0.14, pz - 0.1, pz + 0.1, SURFACE.painted, WHITE);
  railing(b, -2.3, 2.3, z + 1.72, z, STOREY + 0.02); planter(b, -1.9, z + 1.35, STOREY + 0.02, 0.16, random); planter(b, 1.75, z + 0.4, 0.12, 0.2, random); planter(b, -1.75, z + 0.4, 0.12, 0.2, random);
}
function balconyDoor(b: Builder, f: Frame, length: number, y: number, storey: number, color: Rgb, door: Rgb) {
  const c = length / 2, half = 0.85, top = y + 2.4; b.panel(f, 0, c - half, y, y + storey, 0, SURFACE.painted, color); b.panel(f, c + half, length, y, y + storey, 0, SURFACE.painted, color); b.panel(f, c - half, c + half, top, y + storey, 0, SURFACE.painted, color);
  b.panel(f, c - half, c + half, y, top, -0.1, SURFACE.glass, rgb(0x56696f)); for (const u of [c - half, c - 0.04, c + half - 0.08]) b.block(f, u, u + 0.08, y, top, -0.1, 0.02, SURFACE.oak, door); for (const v of [y, top - 0.08]) b.block(f, c - half, c + half, v, v + 0.08, -0.1, 0.02, SURFACE.oak, door);
}
/** Posts and upright bars round a balcony, or tight steel cables between thin posts. */
function railing(b: Builder, x0: number, x1: number, front: number, back: number, y: number, steel = false) {
  for (const [f, l] of [[new Frame(x0, front, 1, 0), x1 - x0], [new Frame(x0, back, 0, 1), front - back], [new Frame(x1, back, 0, 1), front - back]] as const) {
    b.block(f, 0, l, y + 0.98, y + 1.04, -0.025, 0.025, SURFACE.metal, FRAME, 'ftblrk'); if (steel) for (let v = 0.14; v < 0.95; v += 0.13) b.block(f, 0, l, y + v, y + v + 0.012, -0.006, 0.006, SURFACE.metal, rgb(0xc3cacd), 'ftbk');
    for (let u = 0.02; u < l; u += steel ? 1.2 : 0.14) b.block(f, u, u + (steel ? 0.04 : 0.02), y, y + 0.98, -0.01, 0.01, SURFACE.metal, FRAME, 'flrk');
  }
}
/** A wide window that starts near the floor, in a dark metal frame. */
function glazing(b: Builder, f: Frame, u0: number, u1: number, y0: number, y1: number, parts: number, random: Random, deep = 0.18) {
  b.panel(f, u0, u1, y0, y1, -deep, SURFACE.glass, pane(random)); b.block(f, u0, u1, y1, y1 + 0.001, -deep, 0, SURFACE.plain, FRAME, 'b'); b.block(f, u0, u1, y0 - 0.001, y0, -deep, 0, SURFACE.plain, FRAME, 't'); b.block(f, u0 - 0.001, u0, y0, y1, -deep, 0, SURFACE.plain, FRAME, 'r'); b.block(f, u1, u1 + 0.001, y0, y1, -deep, 0, SURFACE.plain, FRAME, 'l');
  for (let k = 0; k <= parts; k++) { const u = u0 + (u1 - u0 - 0.06) * k / parts; b.block(f, u, u + 0.06, y0, y1, -deep, -deep + 0.07, SURFACE.metal, FRAME, 'flr'); } for (const v of [y0, y1 - 0.06]) b.block(f, u0, u1, v, v + 0.06, -deep, -deep + 0.07, SURFACE.metal, FRAME, 'ftb');
}
/** A wall with one opening in it. */
function framed(b: Builder, f: Frame, a: number, e: number, y0: number, y1: number, hole: readonly [number, number, number, number], surface: (typeof SURFACE)[keyof typeof SURFACE], color: Rgb) { const [u0, u1, v0, v1] = hole; b.panel(f, a, e, y0, v0, 0, surface, color); b.panel(f, a, e, v1, y1, 0, surface, color); b.panel(f, a, u0, v0, v1, 0, surface, color); b.panel(f, u1, e, v0, v1, 0, surface, color); }

/** Slabs of pale stone in courses, each a little different. */
function cladding(b: Builder, f: Frame, a: number, e: number, y0: number, y1: number, random: Random) {
  b.panel(f, a, e, y0, y1 + 0.13, 0.01, SURFACE.plain, mix(TRAVERTINE, DARK, 0.45)); const rows = Math.round((y1 - y0) / 0.33), h = (y1 - y0) / rows; for (let k = 0; k < rows; k++) for (let u = a - (k % 2) * 0.45; u < e; u += 0.9) { const l = Math.max(a, u), r = Math.min(e, u + 0.888); if (r > l) b.block(f, l, r, y0 + k * h, y0 + (k + 1) * h - 0.012, 0, 0.045 + random() * 0.025, SURFACE.painted, mix(TRAVERTINE, random() < 0.5 ? WHITE : TIMBER, random() * 0.22), 'ftblr'); }
}

/** Level 4: white and stone volumes, timber cladding, tall glass and a flat roof. */
function modern(s: Site) {
  const { b, x, z, near, random, color } = s, top = STOREY * 2 + 0.1, plan = rectangle(-x, -z, x, z), out = 1.25, upper = rectangle(-x - 0.12, -z, 1.6, z + out), paint = mix(color, WHITE, 0.55), wood = mix(TIMBER, s.door, 0.35);
  b.box(-2.6, 2.6, 0, 0.12, z, z + 1.9, SURFACE.painted, rgb(0xbdb8ae)); b.box(-1.3, 1.3, 0, 0.06, z + 1.9, z + 2.25, SURFACE.concrete, STONE);
  // The upper volume hangs over the entrance.
  b.box(-x - 0.12, 1.6, STOREY - 0.2, STOREY, z, z + out, SURFACE.oak, wood, 'b');
  if (!near) { far(s, plan, 0, top, paint); far(s, upper, STOREY - 0.2, top, wood); flatRoof(b, plan, top, SURFACE.painted, paint, 0.5); flatRoof(b, upper, top, SURFACE.painted, wood, 0.5); return; }
  const [front, right, rear, left] = edges(plan), f = front.frame, c = x;
  // Ground floor: a stone wall beside the door, glass on the other side.
  framed(b, f, 0, c - 0.82, 0, STOREY, [0.55, c - 1.35, 0.35, 2.5], SURFACE.painted, paint); glazing(b, f, 0.55, c - 1.35, 0.35, 2.5, 3, random); cladding(b, f, c + 0.82, x * 2, 0, STOREY - 0.13, random); b.panel(f, c - 0.82, c + 0.82, 2.52, STOREY, 0, SURFACE.painted, paint); entrance(b, f, c, random, s.door);
  // Upstairs right: set back, with a balcony; left: the timber box with its picture window.
  const g = new Frame(1.6, z, 1, 0), w = x - 1.6; framed(b, g, 0, w, STOREY, top, [0.45, w - 0.45, STOREY + 0.05, STOREY + 2.45], SURFACE.painted, paint); glazing(b, g, 0.45, w - 0.45, STOREY + 0.05, STOREY + 2.45, 2, random); b.box(1.6, x, STOREY - 0.12, STOREY + 0.02, z, z + out, SURFACE.concrete, WHITE, 'ftblr'); railing(b, 1.62, x - 0.02, z + out - 0.04, z, STOREY + 0.02, true);
  const uf = new Frame(-x - 0.12, z + out, 1, 0), ul = x + 0.12 + 1.6; framed(b, uf, 0, ul, STOREY - 0.2, top, [0.7, ul - 0.7, STOREY + 0.5, STOREY + 2.55], SURFACE.oak, wood); glazing(b, uf, 0.7, ul - 0.7, STOREY + 0.5, STOREY + 2.55, 4, random, 0.3);
  for (let u = 0; u < ul; u += 0.16) for (const [v0, v1] of u > 0.68 && u < ul - 0.72 ? [[STOREY - 0.2, STOREY + 0.5], [STOREY + 2.55, top]] : [[STOREY - 0.2, top]]) b.block(uf, u, u + 0.015, v0, v1, 0, 0.018, SURFACE.oak, mix(wood, DARK, 0.45), 'flr');
  for (const [frame, l] of [[new Frame(1.6, z + out, 0, -1), out], [new Frame(-x - 0.12, z - 0.8, 0, 1), out + 0.8]] as const) b.panel(frame, 0, l, STOREY - 0.2, top, 0, SURFACE.oak, wood); b.box(-x - 0.12, -x, STOREY - 0.2, top, z - 0.8, z, SURFACE.oak, wood, 'k');
  const style = windows(paint, FRAME, { width: 1.8, bay: 4.4, sill: 0.8, head: 2.45 }); for (const e of [right, left]) wall(b, e.frame, e.length, 0, 2, { ...style, ac: 0.3 }, random, STOREY + 0.05); rearWall(s, { ...style, bay: 3.4 }, STOREY + 0.05); wall(b, rear.frame, rear.length, STOREY + 0.05, 1, style, random, STOREY + 0.05);
  for (const e of [right, rear, left]) b.block(e.frame, -0.02, e.length + 0.02, 0, 0.3, 0, 0.03, SURFACE.concrete, SLATE, 'ftlr');
  flatRoof(b, plan, top, SURFACE.painted, paint, 0.5); flatRoof(b, rectangle(-x - 0.12, z - 0.8, 1.6, z + out), top, SURFACE.oak, wood, 0.5);
  // Solar panels and a tank.
  for (let k = 0; k < 4; k++) { const u = -3.4 + k * 1.75; b.face([[u, top + 0.35, 0.4], [u + 1.6, top + 0.35, 0.4], [u + 1.6, top + 0.95, -1.2], [u, top + 0.95, -1.2]], SURFACE.glass, rgb(0x1d2f4a)); b.face([[u, top + 0.95, -1.2], [u + 1.6, top + 0.95, -1.2], [u + 1.6, top + 0.35, 0.4], [u, top + 0.35, 0.4]], SURFACE.metal, rgb(0xb9c0c4)); } b.lathe(2.6, -z + 1.6, [[0.55, top + 0.4], [0.6, top + 0.5], [0.6, top + 1.7], [0.2, top + 1.95]], 18, SURFACE.metal, rgb(0xd5dadd));
  b.box(1.75, 3.9, 0.12, 0.6, z + 0.55, z + 1, SURFACE.concrete, SLATE); for (let u = 1.95; u < 3.9; u += 0.42) shrub(b, u, z + 0.78, 0.55, 0.32, random, 40); planter(b, -2.1, z + 0.5, 0.12, 0.24, random);
}

/** Level 5: a villa of three storeys. The top one is set back behind a terrace with a pergola. */
function villa(s: Site) {
  const { b, x, z, near, random, color, tiles } = s, floor = STOREY + 0.05, two = floor * 2, top = floor * 3, setback = z - 4.6, plan = rectangle(-x, -z, x, z), attic = rectangle(-x, -z, x, setback), stone = mix(TRAVERTINE, WHITE, 0.35), out = 2;
  hipRoof(b, -x - 0.7, x + 0.7, -z - 0.7, setback + 0.7, top, 1.9, tiles); b.box(-x - 0.7, x + 0.7, top - 0.22, top + 0.02, -z - 0.7, setback + 0.7, SURFACE.plaster, stone, 'ftblrk');
  // Entrance: steps, four columns through two storeys and the balcony between them.
  b.box(-3, 3, 0, 0.12, z, z + out, SURFACE.plaster, stone); b.box(-1.7, 1.7, 0, 0.07, z + out, z + out + 0.35, SURFACE.plaster, stone);
  for (const c of [-2.75, -1.35, 1.35, 2.75]) { if (near) { b.box(c - 0.27, c + 0.27, 0.12, 0.34, z + out - 0.6, z + out - 0.06, SURFACE.plaster, stone); b.lathe(c, z + out - 0.33, [[0.24, 0.34], [0.25, 0.44], [0.19, 0.55], [0.19, 3], [0.16, two - 0.75], [0.18, two - 0.68], [0.25, two - 0.55]], 20, SURFACE.plaster, stone); b.box(c - 0.26, c + 0.26, two - 0.55, two - 0.42, z + out - 0.59, z + out - 0.07, SURFACE.plaster, stone); } else b.box(c - 0.18, c + 0.18, 0.12, two - 0.42, z + out - 0.51, z + out - 0.15, SURFACE.plaster, stone); }
  b.box(-3.15, 3.15, two - 0.42, two + 0.05, z, z + out + 0.08, SURFACE.plaster, stone, 'ftblr'); b.box(-3.05, 3.05, floor - 0.18, floor + 0.02, z, z + out - 0.62, SURFACE.plaster, stone, 'ftblr');
  b.box(-x, x, two, two + 0.06, setback, z, SURFACE.painted, rgb(0xcdbfa8), 't');
  if (!near) { far(s, plan, 0, two, color); far(s, attic, two, top, color); b.box(-x, x, two, two + 1, z - 0.1, z, SURFACE.glass, rgb(0x8aa1a6), 'fk'); return; }
  const sides = edges(plan), f = sides[0].frame, c = x, style = windows(color, WHITE, { surface: SURFACE.plaster, width: 1.55, sill: 0.6, head: 2.5, bay: 2.9 });
  wall(b, f, c - 0.82, 0, 1, style, random, floor); wall(b, new Frame(0.82, z, 1, 0), c - 0.82, 0, 1, style, random, floor); b.panel(f, c - 0.82, c + 0.82, 2.52, floor, 0, SURFACE.plaster, color); entrance(b, f, c, random, s.door);
  wall(b, new Frame(-x, z, 1, 0), 3, floor, 1, style, random, floor); wall(b, new Frame(1.5, z, 1, 0), 3, floor, 1, style, random, floor); balconyDoor(b, new Frame(-1.5, z, 1, 0), 3, floor, floor, color, s.door); railing(b, -3, 3, z + out - 0.66, z, floor + 0.02, true);
  for (const k of [1, 3]) wall(b, sides[k].frame, sides[k].length, 0, 2, { ...style, bay: 3.2 }, random, floor); rearWall(s, style, floor); wall(b, sides[2].frame, sides[2].length, floor, 1, style, random, floor);
  const roof = edges(attic); roof.forEach(({ frame, length }, k) => { if (k) wall(b, frame, length, two, 1, style, random, floor); else { framed(b, frame, 0, length, two, top, [0.8, length - 0.8, two + 0.1, two + 2.45], SURFACE.plaster, color); glazing(b, frame, 0.8, length - 0.8, two + 0.1, two + 2.45, 6, random); } });
  sides.forEach(({ frame, length }, k) => { for (const [a, e] of k ? [[-0.04, length + 0.04]] : [[-0.04, c - 0.82], [c + 0.82, length + 0.04]]) { b.block(frame, a, e, 0, 0.55, 0, 0.06, SURFACE.plaster, stone, 'ftlr'); } for (const y of [floor, two]) b.block(frame, -0.08, length + 0.08, y - 0.16, y + 0.05, 0, 0.1, SURFACE.plaster, stone); });
  for (const [px, pz] of [[-x, z], [x, z], [-x, -z], [x, -z]]) for (let y = 0.55; y < two - 0.4; y += 0.5) b.box(px - 0.13, px + 0.13, y, y + 0.4, pz - 0.13, pz + 0.13, SURFACE.plaster, stone);
  // The terrace: glass railing, pergola with climbers, plants.
  railing(b, -x + 0.05, x - 0.05, z - 0.06, setback, two + 0.06, true); const p0 = setback + 0.4, p1 = z - 0.7; for (const u of [-x + 0.5, -0.9]) for (const v of [p0, p1]) b.box(u - 0.06, u + 0.06, two + 0.06, two + 2.5, v - 0.06, v + 0.06, SURFACE.oak, TIMBER); for (const u of [-x + 0.5, -0.9]) b.box(u - 0.05, u + 0.05, two + 2.5, two + 2.66, p0 - 0.3, p1 + 0.3, SURFACE.oak, TIMBER, 'ftblrk'); for (let v = p0 - 0.2; v < p1 + 0.3; v += 0.42) b.box(-x + 0.2, -0.6, two + 2.66, two + 2.76, v, v + 0.06, SURFACE.oak, TIMBER, 'ftblrk');
  for (let k = 0; k < 9; k++) shrub(b, -x + 0.5 + random() * 3, p0 + random() * (p1 - p0), two + 2.62, 0.3, random, 34); for (const [u, v, r] of [[1, z - 0.6, 0.24], [2.4, z - 0.6, 0.2], [3.8, z - 0.6, 0.26], [3.9, setback + 0.5, 0.22]] as const) planter(b, u, v, two + 0.06, r, random);
  for (const u of [-3.6, 3.6]) planter(b, u, z + 0.6, 0, 0.28, random); for (const u of [-1.35, 1.35]) { const q = z + out + 0.5; planter(b, u * 1.5, q, 0, 0.2, random); }
}

/** Builders at work: poles, planks and netting round the house, materials beside it. extra is how much further back the new house will reach. */
function scaffold(b: Builder, x: number, z: number, extra: number, floors: number, near: boolean, random: Random) {
  const gap = 0.85, x0 = -x - gap, x1 = x + gap, z0 = -z - extra - gap, z1 = z - 0.2, high = floors * STOREY + 1.4, steel = rgb(0x9aa3a8), net = rgb(0x8fb9a0), plank = rgb(0xc49a62);
  const runs: [number, number, number, number][] = [[x0, z0, x0, z1], [x1, z0, x1, z1], [x0, z0, x1, z0]];
  for (const [ax, az, bx, bz] of runs) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.round(l / 1.9), at = (k: number) => [ax + (bx - ax) * k / n, az + (bz - az) * k / n] as const, ox = ax === bx ? -Math.sign(ax) * 0.55 : 0, oz = ax === bx ? 0 : 0.55, along = ax === bx;
    if (near) for (let k = 0; k <= n; k++) { const [px, pz] = at(k); for (const m of [0, 1]) b.tube([[px + ox * m, 0, pz + oz * m], [px + ox * m, high, pz + oz * m]], [0.025, 0.025], 6, SURFACE.metal, steel); }
    for (let y = 1.95; y < high; y += 2) { const [x2, z2] = [Math.min(ax, bx, ax + ox) - 0.02, Math.min(az, bz, az + oz) - 0.02], [x3, z3] = [Math.max(ax, bx, ax + ox) + 0.02, Math.max(az, bz, az + oz) + 0.02]; b.box(x2, x3, y, y + 0.05, z2, z3, SURFACE.oak, plank, 'ftblrk'); if (near) b.tube([[ax, y + 1, az], [bx, y + 1, bz]], [0.022, 0.022], 6, SURFACE.metal, steel); }
    // Safety netting on the outer side, open at the bottom.
    const f = along ? new Frame(ax, ax < 0 ? az : bz, 0, ax < 0 ? 1 : -1) : new Frame(bx, az, -1, 0), y0 = 2; for (let k = 0; k < n; k++) for (let y = y0; y < high - 1.2; y += 2) if (random() < (near ? 0.45 : 0.3)) { const u0 = k * l / n + 0.03, u1 = (k + 1) * l / n - 0.03, tone = mix(net, WHITE, random() * 0.25), hang = y + 0.1 + random() * 0.25; for (const d of [0.03, 0.02]) { const q = [f.at(u0, hang, d), f.at(u1, hang, d), f.at(u1, y + 1.9, d), f.at(u0, y + 1.9, d)]; b.face(d > 0.025 ? q : q.reverse(), SURFACE.plain, tone); } }
  }
  if (!near) return;
  // Bricks on a pallet, sand, cement bags and a sign.
  const bx = -x + 0.2, bz = -z - extra - 2.1; b.box(bx - 0.1, bx + 1.2, 0, 0.12, bz - 0.1, bz + 0.9, SURFACE.oak, plank); b.box(bx, bx + 1.1, 0.12, 0.85, bz, bz + 0.8, SURFACE.brick, rgb(0xc07050)); b.lathe(bx + 2.6, bz + 0.4, [[1, 0], [0.7, 0.3], [0.3, 0.6], [0.02, 0.72]], 18, SURFACE.ground, rgb(0xd9c08a)); for (let k = 0; k < 6; k++) b.box(bx + 4 + (k % 2) * 0.55, bx + 4.5 + (k % 2) * 0.55, 0.02 + (k >> 1) * 0.15, 0.16 + (k >> 1) * 0.15, bz, bz + 0.75, SURFACE.plain, rgb(0xd8d6cf));
  const sx = x + 0.35, sz = z + 1.2; b.box(sx, sx + 0.05, 0, 1.5, sz, sz + 0.05, SURFACE.oak, plank); b.box(sx - 0.45, sx + 0.5, 0.95, 1.55, sz + 0.05, sz + 0.08, SURFACE.plain, rgb(0xf0b429), 'ftblrk'); b.block(FLAT, sx - 0.4, sx + 0.45, 1.2, 1.3, sz + 0.08, sz + 0.085, SURFACE.plain, DARK, 'f');
}
