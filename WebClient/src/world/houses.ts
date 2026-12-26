import { Frame } from './builder';
import { ACCENT, farWall, PAINT, ROOF, type Site } from './buildings';
import { eye, nook, turret } from './cottages';
import { balconyAt, edges, flatRoof, pick, planter, rectangle, shrub, STOREY, wall, WHITE, type Point, type WallStyle } from './facade';
import { SURFACE } from './material';
import { archDoor, bellGable, chimney, COCOA, dormer, gableRoof, hatRoof, HONEY, saddleRoof } from './story';
import { mix, rgb, type Rgb } from './types';

const BASE = 0.45;
/** What all big houses choose for themselves: size, paint, tiles and windows. */
function choose(s: Site, wide = 0.86, deep = 0.72) {
  const { random } = s, floors = Math.min(3, s.floors), color = pick(PAINT, random), accent = pick(ACCENT, random), roof = pick(ROOF, random);
  const style: WallStyle = { surface: SURFACE.painted, color, bay: 3.4, width: 1.55, sill: 0.85, head: 2.65, trim: WHITE, balcony: 0, shutters: random() < 0.7 ? accent : undefined, flowers: 0.5 };
  return { x: s.w * wide / 2, z: s.d * deep / 2, floors, color, accent, roof, style, top: BASE + floors * STOREY };
}
/** Walls round a plan with stones at the foot and a band at every storey. door: where on the street side the front door is, so that no window sits behind it. */
function walls(s: Site, plan: readonly Point[], floors: number, style: WallStyle, door: number | null = null, foot = 0) {
  if (!s.near) { farWall(s, plan, foot, BASE + floors * STOREY, SURFACE.farPunched, style.color); return; }
  edges(plan).forEach(({ frame, length }, k) => {
    if (length < 0.4) return; s.b.block(frame, -0.1, length + 0.1, 0, 0.5, 0, 0.12, SURFACE.sidewalk, WHITE); s.b.block(frame, -0.12, length + 0.12, 0.5, 0.6, 0, 0.15, SURFACE.plain, WHITE, 'ftb');
    if (k || door === null) wall(s.b, frame, length, BASE, floors, style, s.random);
    else { const c = door - plan[0][0], a = c - 1.05, e = c + 1.05, right = frame.at(e, 0, 0); wall(s.b, frame, a, BASE, 1, style, s.random); wall(s.b, new Frame(right[0], right[2], 1, 0), length - e, BASE, 1, style, s.random); s.b.panel(frame, a, e, BASE, BASE + STOREY, 0, style.surface, style.color); if (floors > 1) wall(s.b, frame, length, BASE + STOREY, floors - 1, style, s.random); }
    for (let k = 1; k < floors; k++) s.b.block(frame, 0, length, BASE + k * STOREY - 0.12, BASE + k * STOREY + 0.08, 0, 0.11, SURFACE.plain, WHITE);
  });
}
/** Steps, a round-topped door and two plump posts under a small roof. at: where along the front, z: the wall it stands on. */
function porch(s: Site, at: number, z: number, roof: Rgb, accent: Rgb, color: Rgb, pointed = false) {
  const { b, near, random } = s, half = 2; b.box(at - half, at + half, 0, BASE, z, z + 2, SURFACE.plaza, WHITE); for (let k = 0; k < 2; k++) b.box(at - 1.3, at + 1.3, 0, 0.3 - k * 0.15, z + 2 + k * 0.32, z + 2.32 + k * 0.32, SURFACE.plaza, WHITE);
  for (const c of [-1, 1]) b.lathe(at + c * (half - 0.3), z + 1.65, [[0.26, BASE], [0.28, 0.7], [0.16, 0.95], [0.14, 2.9], [0.24, 3.4]], near ? 12 : 6, SURFACE.plain, WHITE);
  if (pointed) { b.box(at - half, at + half, 3.36, 3.56, z, z + 1.85, SURFACE.plain, WHITE, 'ftblrk'); gableRoof(b, at - half, at + half, z - 0.8, z + 1.85, 3.56, 1.7, roof, SURFACE.painted, color, near, 0.34); } else hatRoof(b, at - half - 0.3, at + half + 0.3, z - 0.8, z + 2.3, 3.4, 1.35, roof, WHITE, near);
  if (!near) return; const f = new Frame(at, z, 1, 0); b.panel(f, -0.95, 0.95, BASE, 3.1, 0.005, SURFACE.painted, color); archDoor(b, new Frame(at, z + 0.13, 1, 0), 0, BASE, 0.72, 2.95, accent); for (const k of [-1.5, 1.5]) planter(b, at + k, z + 0.75, BASE, 0.24, random);
}

/** A forward wing under its own gable gives the plan an L shape. */
function winged(s: Site) {
  const { b, random, near } = s, w = s.w * 0.86, d = s.d * 0.72, x = w / 2, z = d / 2, floors = Math.min(3, s.floors), color = pick(PAINT, random), roof = pick(ROOF, random), top = 0.45 + floors * STOREY, wing = random() < 0.5 ? -1 : 1, plan = rectangle(-x, -z, x, z), accent = pick(ACCENT, random);
  const style: WallStyle = { surface: random() < 0.25 ? SURFACE.brick : SURFACE.painted, color, bay: 3.6, width: 1.6, sill: 0.85, head: 2.65, trim: WHITE, balcony: 0.12, shutters: random() < 0.6 ? accent : undefined, flowers: 0.45 };
  if (style.surface === SURFACE.brick) style.color = rgb(0xf0bfa2);
  // Forward wing under its own gable gives the plan an L shape.
  const wx = wing * x * 0.52, hw = x * 0.42, fz = Math.min(s.d / 2, z + s.d * 0.13), wingPlan = rectangle(wx - hw, z - 0.5, wx + hw, fz), wingFloors = Math.max(1, floors - 1), wingTop = 0.45 + wingFloors * STOREY;
  walls(s, plan, floors, style, -wing * x * 0.4); walls(s, wingPlan, wingFloors, style);
  const rise = Math.min(4.4, z * 0.8); hatRoof(b, -x - 0.8, x + 0.8, -z - 0.8, z + 0.8, top, rise, roof, WHITE, near); gableRoof(b, wx - hw, wx + hw, z - 2.2, fz, wingTop, hw * 0.95, roof, style.surface, style.color, near); chimney(b, -wing * x * 0.45, -z * 0.3, top + 0.8, top + rise + 0.7, rgb(0xf0bfa2), near);
  if (near) { dormer(b, new Frame(-x, z - 0.1, 1, 0), x - wing * x * 0.4, top + 0.35, 2.4, style.color, roof); const f = new Frame(wx - hw, fz, 1, 0), eye = wingTop + hw * 0.36, ring = (r: number, k: number) => Array.from({ length: 16 }, (_, j) => { const q = j / 16 * 6.283; return f.at(hw + Math.cos(q) * r, eye + Math.sin(q) * r, k); }); b.face(ring(0.4, 0.03), SURFACE.glass, rgb(0x9fd3e2)); b.tube([...ring(0.4, 0.05), ring(0.4, 0.05)[0]], Array(17).fill(0.09), 6, SURFACE.plain, WHITE); }
  // Porch with steps, plump posts and a round-topped door.
  const px = -wing * x * 0.4, pw = 2.1, f = new Frame(px, z, 1, 0);
  b.box(px - pw, px + pw, 0, 0.45, z, z + 2.1, SURFACE.plaza, WHITE); for (let k = 0; k < 2; k++) b.box(px - 1.3, px + 1.3, 0, 0.3 - k * 0.15, z + 2.1 + k * 0.32, z + 2.42 + k * 0.32, SURFACE.plaza, WHITE);
  for (const c of [px - pw + 0.3, px + pw - 0.3]) b.lathe(c, z + 1.75, [[0.26, 0.45], [0.28, 0.7], [0.16, 0.95], [0.14, 2.9], [0.24, 3.4]], near ? 12 : 6, SURFACE.plain, WHITE); hatRoof(b, px - pw - 0.3, px + pw + 0.3, z - 0.8, z + 2.4, 3.4, 1.35, roof, WHITE, near);
  if (near) { archDoor(b, new Frame(px, z + 0.13, 1, 0), 0, 0.45, 0.72, 2.95, accent); for (const k of [-1.55, 1.55]) planter(b, px + k, z + 0.75, 0.45, 0.24, random); b.panel(f, -0.9, 0.9, 0.45, 3, 0.005, style.surface, style.color); }
}

/** The same on both sides: two gables look at the street, the door stands between them under a balcony. */
function manor(s: Site) {
  const { b, near } = s, h = choose(s, 0.88, 0.66), { x, z, top, floors, style, roof, accent } = h, wide = Math.min(x * 0.36, 3.2), out = Math.min(s.d / 2, z + 1.6), pale = { ...style, color: mix(style.color, WHITE, 0.4) }, rise = Math.min(4.6, z * 0.85);
  walls(s, rectangle(-x, -z, x, z), floors, style, 0); hatRoof(b, -x - 0.75, x + 0.75, -z - 0.75, z + 0.75, top, rise, roof, WHITE, near); for (const k of [-1, 1]) chimney(b, k * x * 0.3, -z * 0.3, top + 0.8, top + rise + 0.8, rgb(0xf0bfa2), near);
  for (const k of [-1, 1]) { const c = k * (x - wide - 0.05), plan = rectangle(c - wide, z - 0.5, c + wide, out); walls(s, plan, floors, pale); gableRoof(b, c - wide, c + wide, z - 3, out, top, wide * 1.05, roof, SURFACE.painted, pale.color, near); if (near) { const f = new Frame(c - wide, out, 1, 0); eye(b, f, wide, top + wide * 0.36, 0.4); b.block(f, 0, wide * 2, top - 0.1, top + 0.1, 0, 0.1, SURFACE.plain, mix(HONEY, COCOA, 0.25)); } }
  porch(s, 0, z, roof, accent, style.color); if (near && floors > 1) dormer(b, new Frame(-x, z - 0.1, 1, 0), x, top + 0.35, 2.2, style.color, roof);
}
/** A round tower at one corner, higher than the roof. */
function castle(s: Site) {
  const { b, near, random } = s, h = choose(s, 0.8, 0.68), { x, z, top, floors, style, roof, accent, color } = h, k = random() < 0.5 ? -1 : 1, r = Math.min(2.7, x * 0.42), rise = Math.min(4.4, z * 0.8), high = top + 2.7;
  walls(s, rectangle(-x, -z, x, z), floors, style, -k * x * 0.38); hatRoof(b, -x - 0.75, x + 0.75, -z - 0.75, z + 0.75, top, rise, roof, WHITE, near); turret(b, k * (x - r * 0.45), z - r * 0.35, r, 0, high, mix(color, WHITE, 0.45), roof, random, near, Array.from({ length: floors + 1 }, (_, i) => BASE + 0.75 + i * STOREY), 1.3);
  if (floors > 1) turret(b, -k * (x - 0.3), -z + 0.3, 1.15, top - 2.4, top + 1.6, mix(color, WHITE, 0.45), roof, random, near, [], 1.35); chimney(b, -k * x * 0.4, -z * 0.35, top + 0.8, top + rise + 0.8, rgb(0xf0bfa2), near); porch(s, -k * x * 0.38, z, roof, accent, color, true); if (near) dormer(b, new Frame(-x, z - 0.1, 1, 0), x - k * x * 0.38, top + 0.35, 2.2, color, roof);
}
/** Boxes shifted against each other, with gardens on every flat roof. */
function stacked(s: Site) {
  const { b, near, random } = s, h = choose(s, 0.86, 0.72), { x, z, floors, style, roof, accent, color } = h, k = random() < 0.5 ? -1 : 1, wood = mix(HONEY, COCOA, 0.12), glass: WallStyle = { ...style, bay: 2.9, width: 2.1, sill: 0.35, head: 2.75, shutters: undefined, flowers: 0 };
  for (let i = 0; i < floors; i++) {
    const shift = i ? k * (i % 2 ? 1 : -1) * x * 0.13 : 0, cut = i * 0.09, x0 = Math.max(-s.w / 2, -x * (1 - cut) + shift), x1 = Math.min(s.w / 2, x * (1 - cut) + shift), z0 = -z * (1 - cut * 0.6), z1 = z * (1 - cut) + (i % 2 ? 0.9 : 0), plan = rectangle(x0, z0, x1, z1), y0 = i ? BASE + i * STOREY : 0, y1 = BASE + (i + 1) * STOREY, tone = i % 2 ? { ...glass, surface: SURFACE.oak, color: wood } : { ...glass, color: i ? mix(color, WHITE, 0.4) : color };
    if (near) for (const { frame, length } of edges(plan)) { wall(b, frame, length, BASE + i * STOREY, 1, tone, random); if (!i) b.block(frame, -0.1, length + 0.1, 0, 0.5, 0, 0.12, SURFACE.sidewalk, WHITE); } else farWall(s, plan, y0, y1, SURFACE.farPunched, tone.color);
    b.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], SURFACE.plain, WHITE); flatRoof(b, plan, y1, SURFACE.painted, tone.color, i === floors - 1 ? 0.5 : 0.35); if (near) for (let u = x0 + 0.9; u < x1 - 0.5; u += 1.35) shrub(b, u, z1 - 0.7, y1 + 0.05, 0.55, random, 6);
  }
  const top = BASE + floors * STOREY; b.tube([[k * x * 0.3, top, 0], [k * x * 0.3, top + 2.4, 0]], [0.06, 0.06], 6, SURFACE.plain, WHITE); b.lathe(k * x * 0.3, 0, [[1.7, top + 1.8], [1.72, top + 1.86], [1, top + 2.3], [0.05, top + 2.65]], near ? 16 : 8, SURFACE.plain, accent); porch(s, -k * x * 0.42, z, roof, accent, color);
}
/** A long house under one steep roof with a row of dormers and a veranda along the front. */
function farmhouse(s: Site) {
  const { b, near, random } = s, h = choose(s, 0.9, 0.6), { x, z, style, roof, accent, color } = h, floors = Math.min(2, h.floors), top = BASE + floors * STOREY, rise = z * 0.95, timber = mix(HONEY, COCOA, 0.25), n = Math.max(2, Math.round(x / 2.6)), out = z + 1.9; walls(s, rectangle(-x, -z, x, z), floors, style, 0);
  saddleRoof(b, -x - 0.6, x + 0.6, [[z + 0.75, top - 0.12], [0, top + rise]], [[-z - 0.75, top - 0.12], [0, top + rise]], roof, WHITE, near, 0.24); for (const [f, q] of [[new Frame(x, z, 0, -1), 1], [new Frame(-x, -z, 0, 1), -1]] as const) { const at = (t: number) => top - 0.1 + (t * 0.5 + t * t * 0.5) * rise, line = Array.from({ length: 9 }, (_, j) => { const u = j / 8 * 2 * z, d = Math.abs(u - z); return f.at(u, Math.max(top, at(1 - d / (z + 0.75)) + 0.12), 0); }).reverse(), foot = f.at(z, top - 0.05, 0); for (let j = 0; j + 1 < line.length; j++) b.face([foot, line[j], line[j + 1]], style.surface, color); if (near) eye(b, f, z, top + rise * 0.36, 0.45); void q; }
  for (let i = 0; i < n; i++) dormer(b, new Frame(-x, z - 0.35, 1, 0), (i + 0.5) * 2 * x / n, top + 0.55, 2.4, color, roof, near); chimney(b, x * 0.62, -z * 0.25, top + 1, top + rise + 0.9, rgb(0xf0bfa2), near);
  // The veranda, open in the middle for the door.
  b.box(-x, x, 0, 0.3, z, out, SURFACE.plaza, WHITE); hatRoof(b, -x - 0.2, x + 0.2, z - 0.7, out + 0.35, 3.05, 1.05, roof, WHITE, near); b.box(-x, x, 2.85, 3.05, out - 0.3, out - 0.08, SURFACE.plain, timber, 'ftblrk'); const posts = Math.max(4, 2 * Math.round(x / 2.4)); for (let i = 0; i <= posts; i++) { const u = -x + 0.2 + i * (2 * x - 0.4) / posts; if (Math.abs(u) < 0.9) continue; b.lathe(u, out - 0.2, [[0.2, 0.3], [0.13, 0.6], [0.12, 2.4], [0.2, 2.86]], near ? 10 : 5, SURFACE.plain, WHITE); }
  if (!near) return; archDoor(b, new Frame(0, z + 0.13, 1, 0), 0, 0.3, 0.72, 2.7, accent); b.panel(new Frame(0, z, 1, 0), -0.95, 0.95, 0.3, 3, 0.005, style.surface, color); for (const q of [-1, 1]) { b.box(q > 0 ? 1.2 : -x + 0.2, q > 0 ? x - 0.2 : -1.2, 1.02, 1.12, out - 0.26, out - 0.12, SURFACE.plain, WHITE, 'ftbk'); for (let u = 1.35; u < x - 0.3; u += 0.3) b.box(q * u - 0.045, q * u + 0.045, 0.3, 1.02, out - 0.23, out - 0.15, SURFACE.plain, WHITE, 'flrk'); planter(b, q * (x - 0.7), z + 0.6, 0.3, 0.26, random); }
}
/** A narrow, tall front whose top swings up like a bell, with balconies. */
function gabledTown(s: Site) {
  const { b, near, random } = s, h = choose(s, 0.8, 0.7), { x, z, top, floors, style, roof, accent, color } = h, f = new Frame(-x, z + 0.02, 1, 0), rise = Math.min(4.6, x * 0.7); walls(s, rectangle(-x, -z, x, z), floors, style, 0); hatRoof(b, -x - 0.45, x + 0.45, -z - 0.7, z - 0.25, top, rise * 0.8, roof, WHITE, near); bellGable(b, f, x * 2, top, rise, SURFACE.painted, color, near); chimney(b, x * 0.5, -z * 0.3, top + 0.8, top + rise * 0.8 + 0.7, rgb(0xf0bfa2), near);
  porch(s, 0, z, roof, accent, color, true); if (!near) return; for (const k of [-1, 1]) nook(b, f, x + k * x * 0.45, 0.42, top + 0.4, top + 1.5, random, accent); b.block(f, -0.1, x * 2 + 0.1, top - 0.12, top + 0.12, 0, 0.18, SURFACE.plain, WHITE); if (floors > 1) for (const k of [-1, 1]) balconyAt(b, f, x + k * x * 0.55, 1.05, BASE + (floors - 1) * STOREY, random, accent);
}

const SHAPES = [winged, manor, castle, stacked, farmhouse, gabledTown] as const;
/** A detached house in one of six shapes; its number decides which. */
export function house(s: Site) { SHAPES[Math.floor(s.random() * SHAPES.length)](s); }
