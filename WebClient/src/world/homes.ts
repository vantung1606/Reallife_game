import { COTTAGE_DEPTH } from './blueprint';
import { Builder, FLAT, Frame } from './builder';
import { entrance, setBack, HOME_DOORS, HOME_ROOFS, HOME_WALLS } from './cottage';
import { cottage } from './cottages';
import { DARK, edges, flatRoof, pane, planter, rectangle, shrub, wall, WHITE, type Random, type WallStyle } from './facade';
import { HOME_STYLES, STOREY, type Site } from './styles';
import { archCorners, archDoor, archFrame, ball, blossoms, bush, chimney, COCOA, dome, dormer, gableRoof, hatRoof, HONEY } from './story';
import { SURFACE } from './material';
import { mix, rgb, type BuildingInfo, type Rect, type Rgb } from './types';

/** The shape of a player's house at each level; the same numbers as HomePlan on the server. */
export const HOME_SHAPES = [{ floors: 1, back: 0 }, { floors: 1, back: 3.5 }, { floors: 2, back: 3.5 }, { floors: 2, back: 5.5 }, { floors: 3, back: 5.5 }, { floors: 4, back: 5.5 }, { floors: 5, back: 5.5 }] as const;
export const HOME_NAMES = ['Nhà khởi đầu', 'Nhà cải tạo', 'Nhà đầy đủ tiện nghi', 'Nhà hiện đại', 'Biệt thự', 'Biệt thự bốn tầng', 'Biệt thự năm tầng'] as const;
const DEEP = COTTAGE_DEPTH, TIMBER = mix(HONEY, COCOA, 0.2), FIELDSTONE = rgb(0xf4e2c6), PLANTS = rgb(0x86b85a);
/** Footprint of a house of this level: it grows to the back, the front stays. The same rule as WorldMap.Raise. */
export function footprintAt(i: BuildingInfo, level: number): Rect { const f = i.footprint, d = DEEP + HOME_SHAPES[level - 1].back; return i.facing > 0 ? { ...f, z0: f.z1 - d } : { ...f, z1: f.z0 + d }; }


/** A player's house. z runs to the street; 0,0 is the middle of the footprint. */
export function home(b: Builder, i: BuildingInfo, near: boolean, random: Random) {
  const f = i.footprint, x = (f.x1 - f.x0) / 2, z = (f.z1 - f.z0) / 2, level = i.level ?? 1, styled = HOME_STYLES[i.build ?? 0];
  if (styled) styled({ b, x, z, near, random, color: HOME_WALLS[i.wall ?? 0], tiles: HOME_ROOFS[i.roof ?? 0], door: HOME_DOORS[i.door ?? 0], open: i.open }, HOME_SHAPES[level - 1].floors);
  else if (level < 3) {
    const front = new Builder(); cottage(front, { ...i, footprint: footprintAt(i, 1) }, near, random); b.append(front, z - DEEP / 2);
    if (level === 2) extension({ b, x, z, near, random, color: HOME_WALLS[i.wall ?? 0], tiles: HOME_ROOFS[i.roof ?? 0], door: HOME_DOORS[i.door ?? 0] });
  } else { const site = { b, x, z, near, random, color: HOME_WALLS[i.wall ?? 0], tiles: HOME_ROOFS[i.roof ?? 0], door: HOME_DOORS[i.door ?? 0], open: i.open }; if (level === 3) family(site); else if (level === 4) modern(site); else villa(site, HOME_SHAPES[level - 1].floors); }
  if (i.target) scaffold(b, x, z, HOME_SHAPES[i.target - 1].back - HOME_SHAPES[level - 1].back, HOME_SHAPES[i.target - 1].floors, near, random);
}

const far = (s: Site, plan: ReturnType<typeof rectangle>, y0: number, y1: number, color: Rgb) => { for (const { frame, length } of edges(plan)) s.b.panel(frame, 0, length, y0, y1, 0, SURFACE.farPunched, color); };
const windows = (color: Rgb, trim: Rgb, more: Partial<WallStyle> = {}): WallStyle => ({ surface: SURFACE.painted, color, bay: 3, width: 1.35, sill: 0.95, head: 2.4, trim, flowers: 0.5, ...more });
/** A round-topped door to the garden with a small tiled roof over it. */
function gardenDoor(b: Builder, f: Frame, c: number, color: Rgb, tiles: Rgb) { archDoor(b, f, c, 0.1, 0.5, 2.15, color, WHITE, 0.01); const l = f.at(c - 0.85, 0, 0), r = f.at(c + 0.85, 0, 0.85); hatRoof(b, Math.min(l[0], r[0]), Math.max(l[0], r[0]), Math.min(l[2], r[2]), Math.max(l[2], r[2]), 2.36, 0.4, tiles, WHITE, true); }
/** The rear wall of the ground floor, whose windows leave room for the garden door in the middle. */
function rearWall(s: Site, style: WallStyle, storey: number) {
  const { b, x, z, random } = s, half = x - 0.75; for (const at of [x, -0.75]) wall(b, new Frame(at, -z, -1, 0), half, 0, 1, style, random, storey);
  const f = new Frame(0.75, -z, -1, 0); b.panel(f, 0, 1.5, 0, storey, 0, style.surface, style.color); gardenDoor(b, new Frame(x, -z, -1, 0), x, s.door, s.tiles);
}
/** Field stones round the foot of a house, open at the front door (door: half its width) and at the garden door. */
function foot(b: Builder, sides: ReturnType<typeof edges>, door: number, color: Rgb, high = 0.5) { sides.forEach(({ frame, length }, k) => { const c = length / 2; for (const [a, e] of k % 2 ? [[-0.07, length + 0.07]] : [[-0.07, c - (k ? 0.67 : door)], [c + (k ? 0.67 : door), length + 0.07]]) { b.block(frame, a, e, 0, high, 0, 0.09, SURFACE.sidewalk, mix(color, WHITE, 0.7), 'ftlr'); b.block(frame, a - 0.02, e + 0.02, high, high + 0.1, 0, 0.12, SURFACE.plain, WHITE, 'ftblr'); } }); }
/** The bit of wall round the front door; the door itself stands a little inside it. */
function doorway(b: Builder, f: Frame, c: number, gap: number, y1: number, surface: WallStyle['surface'], color: Rgb, open?: boolean) { b.panel(f, c - gap, c - 0.84, 0, y1, 0, surface, color); b.panel(f, c + 0.84, c + gap, 0, y1, 0, surface, color); b.panel(f, c - 0.84, c + 0.84, 2.45, y1, 0, surface, color); setBack(b, f, c, 0.84, 2.6, surface, color, open); }
/** Plump posts that stand under a porch. */
const post = (b: Builder, x: number, z: number, y0: number, y1: number, near: boolean, r = 0.15) => b.lathe(x, z, [[r * 1.8, y0], [r * 1.9, y0 + 0.2], [r * 1.5, y0 + 0.42], [r, y0 + 0.55], [r * 0.95, y1 - 0.45], [r * 1.6, y1 - 0.15], [r * 1.6, y1]], near ? 12 : 6, SURFACE.plain, WHITE);

/** Level 2: a rear wing under a lean-to roof, tucked beneath the eaves of the first house. */
function extension(s: Site) {
  const { b, x, z, near, random, color, tiles } = s, front = z - DEEP, plan = rectangle(-x, -z, x, front), low = 2.5, high = 2.8, T = 0.14;
  if (near) edges(plan).forEach(({ frame, length }, k) => { if (k) { const style = windows(color, WHITE, { head: 2.1, bay: 3.4, width: 1.3 }); if (k === 2) rearWall(s, style, low); else wall(b, frame, length, 0, 1, style, random, low); } }); if (near) foot(b, edges(plan), 0.9, color); else far(s, plan, 0, low, color);
  for (const [f, flip] of [[new Frame(-x, -z, 0, 1), false], [new Frame(x, front, 0, -1), true]] as const) { const l = front + z, q = [f.at(0, low, 0), f.at(l, low, 0), flip ? f.at(0, high, 0) : f.at(l, high, 0)]; b.face(flip ? [q[0], q[1], q[2]] : q, SURFACE.painted, color); b.face(flip ? [f.at(0, low, 0), f.at(0, high, 0), f.at(l, low, 0)].reverse() : [q[0], q[2], q[1]].reverse(), SURFACE.painted, color); }
  b.face([[-x - 0.35, low - 0.05 + T, -z - 0.45], [-x - 0.35, high + T, front], [x + 0.35, high + T, front], [x + 0.35, low - 0.05 + T, -z - 0.45]], SURFACE.roofTile, tiles); b.face([[-x - 0.35, low - 0.05, -z - 0.45], [x + 0.35, low - 0.05, -z - 0.45], [x + 0.35, high, front], [-x - 0.35, high, front]], SURFACE.plain, WHITE);
  b.tube([[-x - 0.35, high + T / 2, front], [-x - 0.35, low + T / 2 - 0.05, -z - 0.45], [x + 0.35, low + T / 2 - 0.05, -z - 0.45], [x + 0.35, high + T / 2, front]], [0.12, 0.12, 0.12, 0.12], near ? 8 : 4, SURFACE.plain, WHITE);
}

/** Level 3: two storeys under a hat of tiles, with a balcony over the front door and dormers. */
function family(s: Site) {
  const { b, x, z, near, random, color, tiles } = s, top = STOREY * 2, plan = rectangle(-x, -z, x, z), sides = edges(plan), rise = 3.3;
  hatRoof(b, -x - 0.7, x + 0.7, -z - 0.7, z + 0.7, top, rise, tiles, WHITE, near); chimney(b, x * 0.5, -z * 0.35, top + 0.9, top + rise + 0.5, rgb(0xf0bfa2), near);
  // The balcony is the roof of the porch.
  b.box(-2.3, 2.3, 0, 0.12, z, z + 1.7, SURFACE.plaza, WHITE); b.box(-1.2, 1.2, 0, 0.06, z + 1.7, z + 2.05, SURFACE.plaza, WHITE); b.box(-2.45, 2.45, STOREY - 0.22, STOREY + 0.02, z, z + 1.85, SURFACE.plain, WHITE, 'ftblr'); for (const p of [-2.1, 2.1]) post(b, p, z + 1.45, 0.12, STOREY - 0.2, near);
  if (!near) { far(s, plan, 0, top, color); b.box(-2.3, 2.3, STOREY + 0.1, STOREY + 0.95, z + 1.7, z + 1.76, SURFACE.plain, WHITE); return; }
  const style = windows(color, WHITE, { shutters: mix(s.door, WHITE, 0.15) }), f = sides[0].frame, c = x, gap = 0.9;
  wall(b, f, c - gap, 0, 1, style, random, STOREY); wall(b, new Frame(gap, z, 1, 0), c - gap, 0, 1, style, random, STOREY); doorway(b, f, c, gap, STOREY, SURFACE.painted, color, s.open); entrance(b, f, c, random, s.door, s.open);
  // Upstairs in front: two windows and the balcony door between them.
  wall(b, new Frame(-x, z, 1, 0), 3, STOREY, 1, style, random, STOREY); wall(b, new Frame(1.5, z, 1, 0), 3, STOREY, 1, style, random, STOREY); balconyDoor(b, new Frame(-1.5, z, 1, 0), 3, STOREY, STOREY, color, s.door);
  for (const k of [1, 3]) wall(b, sides[k].frame, sides[k].length, 0, 2, { ...style, ac: 0.3 }, random, STOREY); rearWall(s, { ...style, shutters: undefined }, STOREY); wall(b, sides[2].frame, sides[2].length, STOREY, 1, style, random, STOREY);
  foot(b, sides, gap, color); for (const { frame, length } of sides) b.block(frame, -0.05, length + 0.05, STOREY - 0.1, STOREY + 0.08, 0, 0.1, SURFACE.plain, WHITE); for (const [px, pz] of [[-x, z], [x, z], [-x, -z], [x, -z]]) b.box(px - 0.14, px + 0.14, 0.5, top, pz - 0.14, pz + 0.14, SURFACE.plain, WHITE);
  for (const u of [-2.5, 2.5]) dormer(b, new Frame(0, z - 0.1, 1, 0), u, top + 0.3, 2, color, tiles);
  railing(b, -2.3, 2.3, z + 1.72, z, STOREY + 0.02); planter(b, -1.9, z + 1.35, STOREY + 0.02, 0.17, random); planter(b, 1.75, z + 0.45, 0.12, 0.21, random); planter(b, -1.75, z + 0.45, 0.12, 0.21, random);
}
/** A round-topped pair of glass doors that opens onto a balcony. */
function balconyDoor(b: Builder, f: Frame, length: number, y: number, storey: number, color: Rgb, door: Rgb) {
  const c = length / 2, half = 0.8, top = y + 2.45, rise = 0.6; b.panel(f, 0, c - half, y, y + storey, 0, SURFACE.painted, color); b.panel(f, c + half, length, y, y + storey, 0, SURFACE.painted, color); b.panel(f, c - half, c + half, top, y + storey, 0, SURFACE.painted, color); archCorners(b, f, c - half, c + half, top, rise, 0, SURFACE.painted, color);
  b.panel(f, c - half, c + half, y, top, -0.12, SURFACE.glass, rgb(0x9fd3e2)); archFrame(b, f, c - half, c + half, y, top, rise, 0.14, 0.09, -0.12, WHITE); b.block(f, c - 0.05, c + 0.05, y, top - 0.02, -0.12, -0.03, SURFACE.plain, door, 'flr'); for (const v of [y, y + 0.85]) b.block(f, c - half, c + half, v, v + 0.14, -0.12, -0.04, SURFACE.plain, door, 'ftb');
}
/** Plump balusters round a balcony. */
function railing(b: Builder, x0: number, x1: number, front: number, back: number, y: number) {
  for (const [f, l] of [[new Frame(x0, front, 1, 0), x1 - x0], [new Frame(x0, back, 0, 1), front - back], [new Frame(x1, back, 0, 1), front - back]] as const) { b.block(f, -0.06, l + 0.06, y + 0.8, y + 0.92, -0.08, 0.08, SURFACE.plain, WHITE, 'ftblrk'); for (let u = 0.08; u < l; u += 0.26) b.block(f, u, u + 0.1, y, y + 0.8, -0.05, 0.05, SURFACE.plain, WHITE, 'flrk'); }
}
/** A wide window with a gently curved top that starts near the floor. */
function glazing(b: Builder, f: Frame, u0: number, u1: number, y0: number, y1: number, parts: number, random: Random, surface: WallStyle['surface'], color: Rgb, deep = 0.18) {
  const rise = 0.42; b.panel(f, u0, u1, y0, y1, -deep, SURFACE.glass, pane(random)); archCorners(b, f, u0, u1, y1, rise, 0, surface, color, 8); archFrame(b, f, u0, u1, y0, y1, rise, 0.14, 0.1, -deep, WHITE, 8); b.block(f, u0 - 0.2, u1 + 0.2, y0 - 0.12, y0, -deep, 0.17, SURFACE.plain, WHITE);
  for (let k = 1; k < parts; k++) { const u = u0 + (u1 - u0) * k / parts; b.block(f, u - 0.035, u + 0.035, y0, y1 - 0.02, -deep, -deep + 0.08, SURFACE.plain, WHITE, 'flr'); } const bar = y0 + (y1 - y0) * 0.66; b.block(f, u0, u1, bar - 0.035, bar + 0.035, -deep, -deep + 0.08, SURFACE.plain, WHITE, 'ftb');
}
/** A wall with one opening in it. */
function framed(b: Builder, f: Frame, a: number, e: number, y0: number, y1: number, hole: readonly [number, number, number, number], surface: WallStyle['surface'], color: Rgb) { const [u0, u1, v0, v1] = hole; b.panel(f, a, e, y0, v0, 0, surface, color); b.panel(f, a, e, v1, y1, 0, surface, color); b.panel(f, a, u0, v0, v1, 0, surface, color); b.panel(f, u1, e, v0, v1, 0, surface, color); }

/** Level 4: a cream house with a timber bay under its own gable, a round turret and a roof garden. */
function modern(s: Site) {
  const { b, x, z, near, random, color, tiles } = s, top = STOREY * 2 + 0.1, plan = rectangle(-x, -z, x, z), out = 1.25, wood = mix(TIMBER, s.door, 0.3), bay = 1.6, tx = x - 1.15, tz = z - 0.4, R = 1.5;
  b.box(-2.6, 2.6, 0, 0.12, z, z + 1.9, SURFACE.plaza, WHITE); b.box(-1.3, 1.3, 0, 0.06, z + 1.9, z + 2.25, SURFACE.plaza, WHITE);
  // The timber bay hangs over the entrance on two posts, under a gable that looks at the street.
  b.box(-x - 0.12, bay, STOREY - 0.2, STOREY, z, z + out, SURFACE.oak, wood, 'b'); gableRoof(b, -x - 0.12, bay, -z * 0.2, z + out, top, 2.5, tiles, SURFACE.oak, wood, near, 0.35); for (const p of [-x + 0.15, bay - 0.25]) post(b, p, z + out - 0.25, 0, STOREY - 0.2, near, 0.13);
  // The turret at the other corner.
  b.lathe(tx, tz, [[R, STOREY - 0.7], [R + 0.12, STOREY - 0.1], [R + 0.12, STOREY + 0.05], [R, STOREY + 0.1], [R, top + 0.9]], near ? 18 : 9, SURFACE.painted, WHITE); b.lathe(tx, tz, [[0.25, STOREY - 1.7], [R * 0.75, STOREY - 1.05], [R, STOREY - 0.68]], near ? 18 : 9, SURFACE.plain, WHITE); dome(b, tx, tz, top + 0.85, R + 0.12, tiles, 1.15, near);
  flatRoof(b, plan, top, SURFACE.painted, color, 0.6);
  if (!near) { far(s, plan, 0, top, color); far(s, rectangle(-x - 0.12, z - 0.8, bay, z + out), STOREY - 0.2, top, wood); return; }
  for (let k = 0; k < 7; k++) { const q = (k - 1.5) / 7 * 3.9 + 0.35, f = new Frame(tx + Math.sin(q) * R - Math.cos(q) * 0.3, tz + Math.cos(q) * R + Math.sin(q) * 0.3, Math.cos(q), -Math.sin(q)); if (k % 2 && (tx + Math.sin(q) * R > x - 0.05 || tz + Math.cos(q) * R > z)) { b.panel(f, 0, 0.6, STOREY + 1, STOREY + 2.4, 0.06, SURFACE.glass, rgb(0x9fd3e2)); archFrame(b, f, 0, 0.6, STOREY + 1, STOREY + 2.6, 0.32, 0.11, 0.14, 0.05, color); } }
  const [front, right, rear, left] = edges(plan), f = front.frame, c = x, g = new Frame(0.9, z, 1, 0), w = x - 0.9;
  // Ground floor: a big arched window on either side of the door.
  framed(b, f, 0, c - 0.9, 0, STOREY, [0.6, c - 1.4, 0.55, 2.5], SURFACE.painted, color); glazing(b, f, 0.6, c - 1.4, 0.55, 2.5, 3, random, SURFACE.painted, color); framed(b, g, 0, w, 0, STOREY, [0.5, w - 0.6, 0.55, 2.3], SURFACE.painted, color); glazing(b, g, 0.5, w - 0.6, 0.55, 2.3, 3, random, SURFACE.painted, color); doorway(b, f, c, 0.9, STOREY, SURFACE.painted, color, s.open); entrance(b, f, c, random, s.door, s.open);
  b.panel(new Frame(bay, z, 1, 0), 0, x - bay, STOREY, top, 0, SURFACE.painted, color);
  const uf = new Frame(-x - 0.12, z + out, 1, 0), ul = x + 0.12 + bay; framed(b, uf, 0, ul, STOREY - 0.2, top, [0.9, ul - 0.9, STOREY + 0.65, STOREY + 2.6], SURFACE.oak, wood); glazing(b, uf, 0.9, ul - 0.9, STOREY + 0.65, STOREY + 2.6, 4, random, SURFACE.oak, wood, 0.24); b.block(uf, -0.04, ul + 0.04, STOREY - 0.26, STOREY - 0.08, 0, 0.1, SURFACE.plain, WHITE); b.block(uf, -0.04, ul + 0.04, top - 0.1, top + 0.08, 0, 0.1, SURFACE.plain, WHITE); for (const u of [0, ul - 0.2]) b.block(uf, u, u + 0.2, STOREY - 0.1, top, 0, 0.09, SURFACE.plain, WHITE, 'flr');
  { const eye = top + 0.95, r = 0.42, ring = (d: number) => Array.from({ length: 16 }, (_, j) => { const q = j / 16 * 6.283; return uf.at(ul / 2 + Math.cos(q) * r, eye + Math.sin(q) * r, d); }); b.face(ring(0.03), SURFACE.glass, rgb(0x9fd3e2)); b.tube([...ring(0.05), ring(0.05)[0]], Array(17).fill(0.09), 6, SURFACE.plain, WHITE); }
  for (const [frame, l] of [[new Frame(bay, z + out, 0, -1), out], [new Frame(-x - 0.12, z - 0.8, 0, 1), out + 0.8]] as const) b.panel(frame, 0, l, STOREY - 0.2, top, 0, SURFACE.oak, wood); b.box(-x - 0.12, -x, STOREY - 0.2, top, z - 0.8, z, SURFACE.oak, wood, 'k');
  const style = windows(color, WHITE, { width: 1.5, bay: 3.6, sill: 0.85, head: 2.5, shutters: mix(s.door, WHITE, 0.15) }); for (const e of [right, left]) wall(b, e.frame, e.length, 0, 2, { ...style, ac: 0.2 }, random, STOREY + 0.05); rearWall(s, { ...style, bay: 3.4, shutters: undefined }, STOREY + 0.05); wall(b, rear.frame, rear.length, STOREY + 0.05, 1, style, random, STOREY + 0.05);
  foot(b, [front, right, rear, left], 0.9, color);
  // The roof garden: bushes, pots and a round water tank.
  for (let k = 0; k < 6; k++) shrub(b, -x + 1 + k * 1.35, -z + 0.8, top + 0.05, 0.55, random, 6); for (const [u, v] of [[2.4, 0], [3.4, -1.2], [2.2, -2.4]]) planter(b, u, v, top + 0.05, 0.26, random); b.lathe(-x + 1.4, -z + 2.6, [[0.55, top + 0.35], [0.62, top + 0.5], [0.62, top + 1.35], [0.5, top + 1.6], [0.08, top + 1.7]], 14, SURFACE.plain, rgb(0x8fc6d2));
  for (let u = 1.9; u < 4.1; u += 0.62) shrub(b, u, z + 0.62, 0, 0.32, random, 6); planter(b, -2.1, z + 0.55, 0.12, 0.24, random);
}

/** Levels 5 to 7: a little castle: three to five storeys, two towers with bell roofs, columns before the door and a terrace full of plants. */
function villa(s: Site, storeys = 3) {
  const { b, x, z, near, random, color, tiles } = s, floor = STOREY + 0.05, /** Where the terrace lies, under the last storey. */ two = floor * (storeys - 1), top = floor * storeys, setback = z - 4.6, plan = rectangle(-x, -z, x, z), attic = rectangle(-x, -z, x, setback), out = 2, R = 1.25;
  hatRoof(b, -x - 0.7, x + 0.7, -z - 0.7, setback + 0.7, top, 3.2, tiles, WHITE, near); chimney(b, x * 0.45, -z * 0.5, top + 0.8, top + 3.6, rgb(0xf0bfa2), near);
  // Entrance: steps, four plump columns through two storeys and the balcony between them.
  b.box(-3, 3, 0, 0.12, z, z + out, SURFACE.plaza, WHITE); b.box(-1.7, 1.7, 0, 0.07, z + out, z + out + 0.35, SURFACE.plaza, WHITE); for (const c of [-2.6, -1.35, 1.35, 2.6]) post(b, c, z + out - 0.36, 0.12, two - 0.42, near, 0.18);
  b.box(-3.15, 3.15, two - 0.42, two + 0.05, z, z + out + 0.08, SURFACE.plain, WHITE, 'ftblr'); for (let k = 1; k < storeys - 1; k++) b.box(-3.05, 3.05, k * floor - 0.18, k * floor + 0.02, z, z + out - 0.62, SURFACE.plain, WHITE, 'ftblr'); b.box(-x, x, two, two + 0.06, setback, z, SURFACE.plaza, WHITE, 't');
  gableRoof(b, -3.15, 3.15, setback + 0.5, z + out, two + 0.05, 1.5, tiles, SURFACE.painted, color, near, 0.3);
  // Towers at both front corners.
  for (const k of [-1, 1]) { const cx = k * (x - 0.75), cz = z - 0.75; b.lathe(cx, cz, [[R + 0.1, 0], [R + 0.1, 0.5], [R, 0.6], [R, two - 0.1], [R + 0.12, two], [R + 0.12, two + 0.12], [R, two + 0.2], [R, two + 2.1]], near ? 18 : 9, SURFACE.painted, WHITE); dome(b, cx, cz, two + 2.05, R + 0.14, tiles, 1.35, near); if (near) for (const [y, h] of [[0.95, 1.4], ...Array.from({ length: storeys - 2 }, (_, j) => [(j + 1) * floor + 0.8, 1.5]), [two + 0.6, 1.15]]) for (const q of [k * 0.25, k * 1.35]) { const f = new Frame(cx + Math.sin(q) * R - Math.cos(q) * 0.33, cz + Math.cos(q) * R + Math.sin(q) * 0.33, Math.cos(q), -Math.sin(q)); b.panel(f, 0, 0.66, y, y + h - 0.2, 0.07, SURFACE.glass, rgb(0x9fd3e2)); archFrame(b, f, 0, 0.66, y, y + h, 0.33, 0.11, 0.15, 0.06, color); } }
  if (!near) { far(s, plan, 0, two, color); far(s, attic, two, top, color); return; }
  const sides = edges(plan), f = sides[0].frame, c = x, style = windows(color, WHITE, { width: 1.3, sill: 0.75, head: 2.5, bay: 2.9, flowers: 0.7 });
  wall(b, f, c - 0.9, 0, 1, style, random, floor); wall(b, new Frame(0.9, z, 1, 0), c - 0.9, 0, 1, style, random, floor); doorway(b, f, c, 0.9, floor, SURFACE.painted, color, s.open); entrance(b, f, c, random, s.door, s.open);
  for (let k = 1; k < storeys - 1; k++) { const y = k * floor; wall(b, new Frame(-x, z, 1, 0), 3, y, 1, style, random, floor); wall(b, new Frame(1.5, z, 1, 0), 3, y, 1, style, random, floor); balconyDoor(b, new Frame(-1.5, z, 1, 0), 3, y, floor, color, s.door); railing(b, -2.95, 2.95, z + out - 0.7, z, y + 0.02); }
  for (const k of [1, 3]) wall(b, sides[k].frame, sides[k].length, 0, storeys - 1, { ...style, bay: 3.2, shutters: mix(s.door, WHITE, 0.15) }, random, floor); rearWall(s, style, floor); wall(b, sides[2].frame, sides[2].length, floor, storeys - 2, style, random, floor);
  edges(attic).forEach(({ frame, length }, k) => { if (k) wall(b, frame, length, two, 1, style, random, floor); else { framed(b, frame, 0, length, two, top, [0.8, length - 0.8, two + 0.1, two + 2.5], SURFACE.painted, color); glazing(b, frame, 0.8, length - 0.8, two + 0.1, two + 2.5, 6, random, SURFACE.painted, color); } });
  foot(b, sides, 0.9, FIELDSTONE); for (const { frame, length } of sides) for (let y = floor; y < two + 0.1; y += floor) b.block(frame, -0.08, length + 0.08, y - 0.14, y + 0.08, 0, 0.12, SURFACE.plain, WHITE); for (const k of [-1, 1]) dormer(b, new Frame(0, setback - 0.1, 1, 0), k * 2.4, top + 0.3, 1.8, color, tiles);
  // The terrace: balusters, a pergola with climbers, plants.
  const pots = [[3.1, setback + 0.6], [-3.4, setback + 0.6]] as const; for (const [u, v] of pots) planter(b, u, v, two + 0.06, 0.24, random); for (const k of [-1, 1]) { const f0 = new Frame(k * (x - 0.08), k > 0 ? z - 2 : setback, 0, k > 0 ? -1 : 1), l = z - 2 - setback; b.block(f0, 0, l, two + 0.8, two + 0.92, -0.08, 0.08, SURFACE.plain, WHITE, 'ftblrk'); for (let u = 0.08; u < l; u += 0.26) b.block(f0, u, u + 0.1, two + 0.06, two + 0.8, -0.05, 0.05, SURFACE.plain, WHITE, 'flrk'); }
  for (const k of [-1, 1]) for (let y = 0.4; y < floor * 1.6; y += 0.42) { const cx = k * (x - 0.75), cz = z - 0.75, q = k * (0.8 + Math.sin(y * 1.7) * 0.22); bush(b, cx + Math.sin(q) * R, cz + Math.cos(q) * R, y - 0.1, 0.24, random, 0.9, false); if (random() < 0.6) blossoms(b, cx + Math.sin(q) * (R + 0.05), cz + Math.cos(q) * (R + 0.05), y, 0.24, 2, random, 0.07); }
  for (const u of [-3.6, 3.6]) planter(b, u, z + 0.9, 0, 0.28, random); for (const u of [-1.35, 1.35]) planter(b, u * 1.6, z + out + 0.5, 0, 0.22, random); ball(b, 0, two + 1.95, z + out + 0.42, 0.2, rgb(0xf4c04e), SURFACE.metal);
}

/** Builders at work: poles, planks and netting round the house, materials beside it. extra is how much further back the new house will reach. */
function scaffold(b: Builder, x: number, z: number, extra: number, floors: number, near: boolean, random: Random) {
  const gap = 0.85, x0 = -x - gap, x1 = x + gap, z0 = -z - extra - gap, z1 = z - 0.2, high = floors * STOREY + 1.4, steel = rgb(0xd9a466), net = mix(PLANTS, WHITE, 0.35), plank = rgb(0xd9ab72);
  const runs: [number, number, number, number][] = [[x0, z0, x0, z1], [x1, z0, x1, z1], [x0, z0, x1, z0]];
  for (const [ax, az, bx, bz] of runs) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.round(l / 1.9), at = (k: number) => [ax + (bx - ax) * k / n, az + (bz - az) * k / n] as const, ox = ax === bx ? -Math.sign(ax) * 0.55 : 0, oz = ax === bx ? 0 : 0.55, along = ax === bx;
    if (near) for (let k = 0; k <= n; k++) { const [px, pz] = at(k); for (const m of [0, 1]) b.tube([[px + ox * m, 0, pz + oz * m], [px + ox * m, high, pz + oz * m]], [0.05, 0.05], 6, SURFACE.plain, steel); }
    for (let y = 1.95; y < high; y += 2) { const [x2, z2] = [Math.min(ax, bx, ax + ox) - 0.02, Math.min(az, bz, az + oz) - 0.02], [x3, z3] = [Math.max(ax, bx, ax + ox) + 0.02, Math.max(az, bz, az + oz) + 0.02]; b.box(x2, x3, y, y + 0.05, z2, z3, SURFACE.oak, plank, 'ftblrk'); if (near) b.tube([[ax, y + 1, az], [bx, y + 1, bz]], [0.04, 0.04], 6, SURFACE.plain, steel); }
    // Safety netting on the outer side, open at the bottom.
    const f = along ? new Frame(ax, ax < 0 ? az : bz, 0, ax < 0 ? 1 : -1) : new Frame(bx, az, -1, 0), y0 = 2; for (let k = 0; k < n; k++) for (let y = y0; y < high - 1.2; y += 2) if (random() < (near ? 0.45 : 0.3)) { const u0 = k * l / n + 0.03, u1 = (k + 1) * l / n - 0.03, tone = mix(net, WHITE, random() * 0.25), hang = y + 0.1 + random() * 0.25; for (const d of [0.03, 0.02]) { const q = [f.at(u0, hang, d), f.at(u1, hang, d), f.at(u1, y + 1.9, d), f.at(u0, y + 1.9, d)]; b.face(d > 0.025 ? q : q.reverse(), SURFACE.plain, tone); } }
  }
  if (!near) return;
  // Bricks on a pallet, sand, cement bags and a sign.
  const bx = -x + 0.2, bz = -z - extra - 2.1; b.box(bx - 0.1, bx + 1.2, 0, 0.12, bz - 0.1, bz + 0.9, SURFACE.oak, plank); b.box(bx, bx + 1.1, 0.12, 0.85, bz, bz + 0.8, SURFACE.brick, rgb(0xc07050)); b.lathe(bx + 2.6, bz + 0.4, [[1, 0], [0.7, 0.3], [0.3, 0.6], [0.02, 0.72]], 18, SURFACE.ground, rgb(0xd9c08a)); for (let k = 0; k < 6; k++) b.box(bx + 4 + (k % 2) * 0.55, bx + 4.5 + (k % 2) * 0.55, 0.02 + (k >> 1) * 0.15, 0.16 + (k >> 1) * 0.15, bz, bz + 0.75, SURFACE.plain, rgb(0xd8d6cf));
  const sx = x + 0.35, sz = z + 1.2; b.box(sx, sx + 0.05, 0, 1.5, sz, sz + 0.05, SURFACE.oak, plank); b.box(sx - 0.45, sx + 0.5, 0.95, 1.55, sz + 0.05, sz + 0.08, SURFACE.plain, rgb(0xf0b429), 'ftblrk'); b.block(FLAT, sx - 0.4, sx + 0.45, 1.2, 1.3, sz + 0.08, sz + 0.085, SURFACE.plain, DARK, 'f');
}
