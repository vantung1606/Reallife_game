import { Builder, Frame, type V3 } from './builder';
import { DOORWAY, entrance, passage, setBack } from './cottage';
import { DARK, edges, flatRoof, pane, planter, rectangle, shrub, wall, WHITE, type Random } from './facade';
import { SURFACE, type Surface } from './material';
import { ball, blossoms, bush, chimney, COCOA, dormer, gable, gableRoof, hatRoof, HONEY, saddleRoof } from './story';
import { mix, rgb, type Rgb } from './types';

/** What a house is drawn with. z runs to the street; 0,0 is the middle of the footprint; x and z are half its width and depth. */
export interface Site { b: Builder; x: number; z: number; near: boolean; random: Random; color: Rgb; tiles: Rgb; door: Rgb; /** The front door is a mesh of its own just now. */ open?: boolean }
/** From one floor to the next, inside and outside. */
export const STOREY = 3.1;
const H = STOREY, GLASS = rgb(0x9fd3e2), STONE = rgb(0xd8cbb4), SLATE = rgb(0x59636b), WOOD = mix(HONEY, COCOA, 0.2), LEAVES = rgb(0x86b85a);

/** An opening in a wall: from u0 to u1 along it and from v0 to v1 above the floor. */
interface Hole { u0: number; u1: number; v0: number; v1: number; /** Panes side by side and above each other. */ cols?: number; rows?: number }
interface Skin { surface: Surface; color: Rgb; trim: Rgb; /** Thickness of the window frames. */ frame?: number; sill?: boolean }
type Side = 'front' | 'side' | 'rear';

/** A wall of one storey with square openings: the glass lies back, frames and bars stand before it. */
function pierced(b: Builder, f: Frame, length: number, y: number, holes: readonly Hole[], s: Skin, random: Random, high = H) {
  const w = s.frame ?? 0.09, back = -0.16; let from = 0;
  for (const h of [...holes].sort((p, q) => p.u0 - q.u0)) {
    b.panel(f, from, h.u0, y, y + high, 0, s.surface, s.color); b.panel(f, h.u0, h.u1, y, y + h.v0, 0, s.surface, s.color); b.panel(f, h.u0, h.u1, y + h.v1, y + high, 0, s.surface, s.color); from = h.u1;
    const v0 = y + h.v0, v1 = y + h.v1, cols = h.cols ?? 2, rows = h.rows ?? 1; b.panel(f, h.u0, h.u1, v0, v1, back, SURFACE.glass, pane(random));
    b.block(f, h.u0 - w, h.u0 + 0.02, v0 - w, v1 + w, back, 0.05, SURFACE.plain, s.trim); b.block(f, h.u1 - 0.02, h.u1 + w, v0 - w, v1 + w, back, 0.05, SURFACE.plain, s.trim); b.block(f, h.u0, h.u1, v1 - 0.02, v1 + w, back, 0.05, SURFACE.plain, s.trim); b.block(f, h.u0 - (s.sill ? 0.14 : 0), h.u1 + (s.sill ? 0.14 : 0), v0 - w, v0 + 0.02, back, s.sill ? 0.16 : 0.05, SURFACE.plain, s.trim);
    for (let k = 1; k < cols; k++) { const u = h.u0 + (h.u1 - h.u0) * k / cols; b.block(f, u - 0.025, u + 0.025, v0, v1, back, back + 0.07, SURFACE.plain, s.trim, 'flr'); }
    for (let k = 1; k < rows; k++) { const v = v0 + (v1 - v0) * k / rows; b.block(f, h.u0, h.u1, v - 0.02, v + 0.02, back, back + 0.06, SURFACE.plain, s.trim, 'ftb'); }
  }
  b.panel(f, from, length, y, y + high, 0, s.surface, s.color);
}
/** The same opening n times, spread evenly between a and e. */
const row = (a: number, e: number, n: number, width: number, v0: number, v1: number, cols = 2, rows = 1): Hole[] => Array.from({ length: n }, (_, k) => { const c = a + (k + 0.5) * (e - a) / n, h = Math.min(width, (e - a) / n - 0.3) / 2; return { u0: c - h, u1: c + h, v0, v1, cols, rows }; });
/** A square front door in the same opening as the round-topped ones, which the server knows; open: only the frame and the way through the wall. */
function squareDoor(b: Builder, f: Frame, c: number, color: Rgb, trim: Rgb, open = false) {
  const { half, low, top, wall } = DOORWAY; if (open) passage(b, f, c, -0.13, -wall); else { b.panel(f, c - half, c + half, 0, low, -0.13, SURFACE.plain, trim); squareLeaf(b, f, c - half, c + half, low, top, color, -0.13); }
  for (const [a, e, y0, y1] of [[c - 0.84, c - half, 0, top + 0.12], [c + half, c + 0.84, 0, top + 0.12], [c - half, c + half, top, top + 0.12]]) b.block(f, a, e, y0, y1, -0.13, 0.06, SURFACE.plain, trim); b.block(f, c - 0.5, c + 0.5, 0.12, 0.145, 0.16, 0.72, SURFACE.plain, mix(color, WHITE, 0.4));
}
/** Boards, a narrow pane and a long handle. */
export function squareLeaf(b: Builder, f: Frame, u0: number, u1: number, y0: number, y1: number, color: Rgb, d = 0) { b.panel(f, u0, u1, y0, y1, d, SURFACE.oak, color); b.panel(f, u1 - 0.36, u1 - 0.18, y0 + 0.3, y1 - 0.2, d + 0.006, SURFACE.glass, GLASS); b.block(f, u1 - 0.12, u1 - 0.07, 0.85, 1.45, d, d + 0.07, SURFACE.metal, rgb(0xd8d2c4), 'ftblr'); }
/** The styles with a square front door. */
export const SQUARE_DOORS: readonly number[] = [2, 4, 5, 6, 7, 10, 11, 12];
interface Look { skin: (floor: number, side: Side) => Skin; holes: (floor: number, side: Side, length: number) => Hole[]; door: 'arched' | 'square' | 'none'; /** What far houses show instead. */ far?: Rgb }
/** The four walls of every storey. The front door stands in the middle of the ground floor, as on the server. */
function shell(s: Site, floors: number, look: Look) {
  const { b, x, z, near, random } = s, sides = edges(rectangle(-x, -z, x, z));
  if (!near) { for (const { frame, length } of sides) b.panel(frame, 0, length, 0, floors * H, 0, SURFACE.farPunched, look.far ?? look.skin(0, 'front').color); return; }
  for (let k = 0; k < floors; k++) sides.forEach(({ frame, length }, i) => {
    const side: Side = i === 0 ? 'front' : i === 2 ? 'rear' : 'side', skin = look.skin(k, side); let holes = look.holes(k, side, length);
    if (side === 'rear' && k === 0) holes = [...holes.filter(h => h.u1 < length / 2 - 0.8 || h.u0 > length / 2 + 0.8), { u0: length / 2 - 0.6, u1: length / 2 + 0.6, v0: 0.1, v1: 2.3, cols: 2 }];
    if (side !== 'front' || k > 0 || look.door === 'none') { pierced(b, frame, length, k * H, holes, skin, random); return; }
    const c = length / 2, gap = 0.9; pierced(b, frame, c - gap, 0, holes.filter(h => h.u1 < c - gap), skin, random); pierced(b, new Frame(gap, z, 1, 0), c - gap, 0, holes.filter(h => h.u0 > c + gap).map(h => ({ ...h, u0: h.u0 - c - gap, u1: h.u1 - c - gap })), skin, random);
    b.panel(frame, c - gap, c - 0.84, 0, H, 0, skin.surface, skin.color); b.panel(frame, c + 0.84, c + gap, 0, H, 0, skin.surface, skin.color); b.panel(frame, c - 0.84, c + 0.84, look.door === 'arched' ? 2.45 : DOORWAY.top, H, 0, skin.surface, skin.color);
    if (look.door === 'arched') { setBack(b, frame, c, 0.84, 2.6, skin.surface, skin.color, s.open); entrance(b, frame, c, random, s.door, s.open); } else squareDoor(b, frame, c, s.door, skin.trim, s.open);
  });
}
/** Sloping planes from a rectangle at one height to a smaller one above it, with a soffit and a fascia: hips, skirts and mansards. */
function slopes(b: Builder, o: readonly [x0: number, z0: number, x1: number, z1: number], y0: number, i: readonly [number, number, number, number], y1: number, color: Rgb, trim: Rgb, surface: Surface = SURFACE.roofTile, thick = 0.16) {
  const [x0, z0, x1, z1] = o, [a0, c0, a1, c1] = i, t = y0 + thick;
  b.face([[x0, t, z1], [x1, t, z1], [a1, y1, c1], [a0, y1, c1]], surface, color); b.face([[x1, t, z0], [x0, t, z0], [a0, y1, c0], [a1, y1, c0]], surface, color); b.face([[x1, t, z1], [x1, t, z0], [a1, y1, c0], [a1, y1, c1]], surface, color); b.face([[x0, t, z0], [x0, t, z1], [a0, y1, c1], [a0, y1, c0]], surface, color);
  for (const { frame, length } of edges(rectangle(x0, z0, x1, z1))) b.panel(frame, 0, length, y0, t, 0, SURFACE.plain, trim); b.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], SURFACE.plain, mix(trim, HONEY, 0.3));
}
/** Rolls along the edges where two slopes meet. */
const hips = (b: Builder, lines: readonly (readonly [V3, V3])[], color: Rgb, near: boolean, r = 0.09) => { if (near) for (const [p, q] of lines) b.tube([p, q], [r, r], 6, SURFACE.plain, color, true); };
const steps = (b: Builder, z: number, half: number, deep: number, color = WHITE, surface: Surface = SURFACE.plaza) => { b.box(-half, half, 0, 0.12, z, z + deep, surface, color); b.box(-1.25, 1.25, 0, 0.06, z + deep, z + deep + 0.36, surface, color); };
const post = (b: Builder, x: number, z: number, y0: number, y1: number, half: number, surface: Surface, color: Rgb) => b.box(x - half, x + half, y0, y1, z - half, z + half, surface, color, 'flrk');
/** A sheet of glass with a rail, round the three open sides of a balcony. */
function glassRail(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, rail: Rgb) { for (const [f, l] of [[new Frame(x0, z1, 1, 0), x1 - x0], [new Frame(x0, z0, 0, 1), z1 - z0], [new Frame(x1, z1, 0, -1), z1 - z0]] as const) { b.block(f, 0, l, y, y + 0.9, -0.05, -0.02, SURFACE.glass, GLASS, 'fk'); b.block(f, -0.03, l + 0.03, y + 0.9, y + 0.97, -0.07, 0.01, SURFACE.metal, rail, 'ftblrk'); } }
/** Bars between two rails, round the same three sides. */
function barRail(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, color: Rgb, gap: number, thick: number, surface: Surface = SURFACE.plain) { for (const [f, l] of [[new Frame(x0, z1, 1, 0), x1 - x0], [new Frame(x0, z0, 0, 1), z1 - z0], [new Frame(x1, z1, 0, -1), z1 - z0]] as const) { for (const v of [0.08, 0.86]) b.block(f, -0.04, l + 0.04, y + v, y + v + 0.08, -0.1, 0.0, surface, color, 'ftblrk'); for (let u = gap / 2; u < l; u += gap) b.block(f, u - thick / 2, u + thick / 2, y + 0.12, y + 0.88, -0.075, -0.025, surface, color, 'flrk'); } }
/** Upright slats before a wall. */
function slats(b: Builder, f: Frame, u0: number, u1: number, y0: number, y1: number, d: number, color: Rgb, gap = 0.28) { for (let u = u0; u <= u1; u += gap) b.block(f, u - 0.04, u + 0.04, y0, y1, d, d + 0.14, SURFACE.oak, color, 'flr'); for (const v of [y0, y1 - 0.08]) b.block(f, u0 - 0.06, u1 + 0.06, v, v + 0.08, d - 0.02, d + 0.1, SURFACE.oak, color, 'ftb'); }
/** A trough full of leaves along the front, some of them hanging over the edge. */
function hedge(s: Site, x0: number, x1: number, z: number, y: number, r = 0.32, hang = false) { const n = Math.max(2, Math.round((x1 - x0) / (r * 1.7))); for (let k = 0; k < n; k++) { const u = x0 + (k + 0.5) / n * (x1 - x0); bush(s.b, u, z, y, r * (0.85 + s.random() * 0.3), s.random, 0.9, false); if (hang && k % 2) { bush(s.b, u, z + 0.2, y - r * 0.55, r * 0.8, s.random, 1.1, false); bush(s.b, u, z + 0.27, y - r * 1.25, r * 0.5, s.random, 1.2, false); }; if (s.random() < 0.4) blossoms(s.b, u, z, y, r, 3, s.random, 0.07); } }
/** Pale stones at the foot of the walls, open at both doors. */
function plinth(s: Site, high: number, color: Rgb, surface: Surface = SURFACE.sidewalk) { if (!s.near) return; edges(rectangle(-s.x, -s.z, s.x, s.z)).forEach(({ frame, length }, k) => { const c = length / 2, g = k === 0 ? 0.9 : 0.72; for (const [a, e] of k % 2 ? [[-0.07, length + 0.07]] : [[-0.07, c - g], [c + g, length + 0.07]]) s.b.block(frame, a, e, 0, high, 0, 0.08, surface, color, 'ftlr'); }); }

// --- one function for each way to build

/** Thai: steep crossing gables of different heights, one over a bay that steps forward. */
function thai(s: Site, n: number) {
  const { b, x, z, near, color, tiles, random } = s, top = n * H, out = 1.0, bay = -0.95, trim = WHITE;
  shell(s, n, { door: 'arched', skin: () => ({ surface: SURFACE.painted, color, trim, frame: 0.12, sill: true }), holes: (k, side, l) => side === 'front' ? (k ? row(l * 0.42, l, 2, 1.25, 0.85, 2.45, 2, 2) : [...row(0, l / 2 - 0.9, 1, 1.9, 0.7, 2.4, 3, 2), ...row(l / 2 + 0.9, l, 1, 1.9, 0.7, 2.4, 3, 2)]) : row(0, l, side === 'side' ? 3 : 2, 1.2, 0.9, 2.4, 2, 2) });
  const slope: [number, number][] = [[z + 0.75, top - 0.5], [z, top], [0, top + 2.6]], rear = slope.map(([d, y]) => [-d, y] as [number, number]); saddleRoof(b, -x - 0.6, x + 0.6, slope, rear, tiles, trim, near, 0.18, 0);
  for (const [f, flip] of [[new Frame(x, z, 0, -1), 1], [new Frame(-x, -z, 0, 1), 1]] as const) gable(b, f, top, [[2 * z, top], [z, top + 2.55], [0, top]].map(p => [p[0] * flip, p[1]] as const), SURFACE.painted, color);
  // The bay: from the first floor up on posts, or an open porch when there is one storey only.
  if (n > 1) { const y0 = H - 0.15; b.box(-x, bay, y0, y0 + 0.02, z, z + out, SURFACE.plain, trim, 'b'); for (let k = 1; k < n; k++) { const f = new Frame(-x, z + out, 1, 0), l = bay + x; if (near) pierced(b, f, l, k * H, row(0, l, 1, 2.1, 0.6, 2.5, 3, 2), { surface: SURFACE.painted, color: mix(color, WHITE, 0.45), trim, frame: 0.12, sill: true }, random); else b.panel(f, 0, l, k * H, k * H + H, 0, SURFACE.farPunched, color); }
    b.panel(new Frame(-x, z, 0, 1), 0, out, H, top, 0, SURFACE.painted, color); b.panel(new Frame(bay, z + out, 0, -1), 0, out, H, top, 0, SURFACE.painted, color); b.block(new Frame(-x, z + out, 1, 0), -0.06, bay + x + 0.06, H - 0.2, H + 0.06, -out, 0.08, SURFACE.plain, trim); }
  gableRoof(b, -x, bay, 0, z + out, top - 0.05, 2.9, tiles, SURFACE.painted, mix(color, WHITE, 0.45), near, 0.5); for (const p of [-x + 0.2, bay - 0.2]) b.column(p, z + out - 0.22, 0, n > 1 ? H - 0.15 : top, 0.15, SURFACE.plain, trim, near ? 12 : 5);
  gableRoof(b, 0.35, x - 0.2, z - (n > 1 ? 0.2 : 1.7), z + 1.5, n > 1 ? H - 0.1 : top - 0.55, 1.35, tiles, SURFACE.painted, mix(color, WHITE, 0.45), near, 0.35); b.column(x - 0.45, z + 1.3, 0, n > 1 ? H - 0.1 : top - 0.55, 0.13, SURFACE.plain, trim, near ? 12 : 5); steps(b, z, x, 1.55); if (!near) return;
  { const f = new Frame(-x, z + out + 0.03, 1, 0), c = (bay + x) / 2, y = top + 0.95; for (const [w, h] of [[0.5, 0.07], [0.07, 0.5]]) b.block(f, c - w, c + w, y - h, y + h, 0, 0.05, SURFACE.plain, mix(tiles, WHITE, 0.2)); b.tube(Array.from({ length: 17 }, (_, k) => f.at(c + Math.cos(k / 16 * 6.283) * 0.55, y + Math.sin(k / 16 * 6.283) * 0.55, 0.05)), Array(17).fill(0.06), 6, SURFACE.plain, trim); }
  if (n > 2) for (let k = 2; k < n; k++) { b.box(0.4, x, k * H - 0.15, k * H + 0.04, z, z + 0.9, SURFACE.plain, trim, 'ftblr'); barRail(b, 0.45, x - 0.03, z, z + 0.88, k * H + 0.04, trim, 0.22, 0.06); }
  plinth(s, 0.55, mix(tiles, WHITE, 0.6), SURFACE.brick); planter(b, x - 0.5, z + 0.5, 0.12, 0.22, random); planter(b, -1.35, z + 0.5, 0.12, 0.2, random);
}

/** Japanese: low hipped roofs with deep eaves over every storey, dark timbers on pale walls, paper screens and a raised deck. */
function japanese(s: Site, n: number) {
  const { b, x, z, near, color, tiles } = s, dark = mix(s.door, DARK, 0.55), roof = mix(tiles, SLATE, 0.55), pale = mix(color, WHITE, 0.55), over = 1.05;
  shell(s, n, { door: 'square', far: pale, skin: () => ({ surface: SURFACE.plaster, color: pale, trim: dark, frame: 0.07 }), holes: (k, side, l) => side === 'front' ? (k ? row(0.3, l - 0.3, 3, 2.3, 0.35, 2.3, 4, 4) : [...row(0, l / 2 - 0.9, 1, 2.9, 0.3, 2.35, 4, 4), ...row(l / 2 + 0.9, l, 1, 2.9, 0.3, 2.35, 4, 4)]) : row(0, l, side === 'side' ? 3 : 2, 1.7, 0.9, 2.3, 3, 3) });
  for (let k = 1; k <= n; k++) {
    const y = k * H - 0.32, o = [-x - over, -z - over, x + over, z + over] as const, last = k === n;
    if (last) { const ridge = Math.max(0.6, x - 2.4), rise = y + 2.35; slopes(b, o, y, [-ridge, -0.02, ridge, 0.02], rise, roof, dark); hips(b, [[[-ridge - 0.35, rise + 0.04, 0], [ridge + 0.35, rise + 0.04, 0]], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [[i * (x + over), y + 0.18, j * (z + over)], [i * ridge, rise, 0]] as const)], mix(roof, DARK, 0.35), near, 0.12); if (near) for (const i of [-1, 1]) { b.lathe(i * (ridge + 0.35), 0, [[0.16, rise - 0.05], [0.2, rise + 0.12], [0.05, rise + 0.5]], 8, SURFACE.plain, mix(roof, DARK, 0.35)); ball(b, i * (x + over), y + 0.2, z + over, 0.14, mix(roof, DARK, 0.3)); } }
    else { slopes(b, o, y, [-x, -z, x, z], y + 0.62, roof, dark); hips(b, [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [[i * (x + over), y + 0.17, j * (z + over)], [i * x, y + 0.64, j * z]] as const), mix(roof, DARK, 0.3), near); }
  }
  b.box(-x - 0.1, x + 0.1, 0, 0.34, z, z + 0.05, SURFACE.oak, dark, 'f'); steps(b, z, x + 0.1, 1.45, mix(WOOD, WHITE, 0.35), SURFACE.oak); for (const p of [-x + 0.1, -1.6, 1.6, x - 0.1]) post(b, p, z + 1.25, 0.12, H - 0.3, 0.08, SURFACE.oak, dark); if (!near) return;
  edges(rectangle(-x, -z, x, z)).forEach(({ frame, length }, i) => { for (let k = 0; k < n; k++) { for (const v of [k ? 0.32 : 0.02, 2.42]) if (k || i || v > 1) b.block(frame, 0, length, k * H + v, k * H + v + 0.12, 0, 0.05, SURFACE.oak, dark); const m = Math.round(length / 1.5); for (let j = 0; j <= m; j++) { const u = j * length / m; if (i === 0 && k === 0 && Math.abs(u - length / 2) < 1) continue; b.block(frame, u - 0.055, u + 0.055, k * H, k * H + H - 0.3, 0, 0.055, SURFACE.oak, dark, 'flr'); } } });
  b.lathe(-1.2, z + 1.05, [[0.02, 1.62], [0.15, 1.68], [0.17, 1.9], [0.15, 2.12], [0.02, 2.18]], 10, SURFACE.lamp, WHITE); for (const [u, r] of [[-x + 0.7, 0.36], [-x + 1.4, 0.24], [x - 0.8, 0.3]]) b.lathe(u, z + 2.0, [[r, 0], [r * 1.05, r * 0.4], [r * 0.5, r * 0.8], [0.02, r * 0.86]], 9, SURFACE.sidewalk, STONE); shrub(b, x - 1.5, z + 2.0, 0, 0.34, s.random); planter(b, x - 0.5, z + 0.5, 0.12, 0.2, s.random);
}

/** Vietnamese countryside: a wide roof of rounded tiles whose ridge turns up at the ends, a row of folding timber doors behind round pillars, a gallery on every upper floor. */
function village(s: Site, n: number) {
  const { b, x, z, near, color, tiles, random } = s, top = n * H, out = 1.75, wood = mix(s.door, WOOD, 0.45), brown = mix(wood, DARK, 0.4), lime = mix(color, WHITE, 0.25);
  shell(s, n, { door: 'arched', far: lime, skin: () => ({ surface: SURFACE.plaster, color: lime, trim: wood, frame: 0.1 }), holes: (k, side, l) => side === 'front' ? (k ? [...row(0, l / 2 - 0.9, 1, 2.4, 0.1, 2.3, 4, 3), ...row(l / 2 - 0.9, l / 2 + 0.9, 1, 1.3, 0.1, 2.3, 2, 3), ...row(l / 2 + 0.9, l, 1, 2.4, 0.1, 2.3, 4, 3)] : [...row(0, l / 2 - 0.9, 1, 2.9, 0.1, 2.35, 5, 3), ...row(l / 2 + 0.9, l, 1, 2.9, 0.1, 2.35, 5, 3)]) : row(0, l, 2, 1.05, 0.95, 2.2, 2, 1) });
  const front: [number, number][] = [[z + out + 0.55, top - 0.62], [z + 0.4, top + 0.1], [z * 0.45, top + 1.35], [0, top + 2.35]], rear: [number, number][] = [[-z - 0.75, top - 0.3], [-z * 0.45, top + 1.2], [0, top + 2.35]]; saddleRoof(b, -x - 0.65, x + 0.65, front, rear, tiles, mix(tiles, WHITE, 0.45), near, 0.2, 0);
  for (const f of [new Frame(x, z, 0, -1), new Frame(-x, -z, 0, 1)]) { const right = f.x > 0, at = (d: number) => (right ? z - d : d + z); gable(b, f, top, ([[z, top], [z * 0.45, top + 1.33], [0, top + 2.3], [-z * 0.45, top + 1.18], [-z, top]] as const).map(([d, y]) => [at(d), y] as const).sort((p, q) => q[0] - p[0]), SURFACE.plaster, lime); }
  // The ridge with its raised ends.
  for (const i of [-1, 1]) b.tube([[i * (x - 0.6), top + 2.6, 0], [i * (x + 0.3), top + 2.72, 0], [i * (x + 0.75), top + 3.05, 0], [i * (x + 0.8), top + 3.45, 0]], [0.13, 0.13, 0.1, 0.03], near ? 8 : 4, SURFACE.plain, mix(tiles, DARK, 0.3), true);
  const pillars = [-x + 0.2, -x * 0.36, x * 0.36, x - 0.2]; for (const p of pillars) { b.lathe(p, z + out - 0.3, [[0.2, 0.12], [0.21, 0.3], [0.13, 0.36], [0.12, top - 0.75]], near ? 12 : 5, SURFACE.oak, brown); }
  steps(b, z, x + 0.15, out, mix(tiles, WHITE, 0.55), SURFACE.brick);
  for (let k = 1; k < n; k++) { b.box(-x, x, k * H - 0.2, k * H + 0.02, z, z + out - 0.1, SURFACE.oak, wood, 'ftblr'); slopes(b, [-x - 0.4, z + out - 0.35, x + 0.4, z + out + 0.55], k * H - 0.42, [-x, z + out - 0.3, x, z + out - 0.14], k * H - 0.02, tiles, brown); if (near) barRail(b, -x + 0.05, x - 0.05, z, z + out - 0.14, k * H + 0.02, wood, 0.2, 0.07, SURFACE.oak); }
  if (!near) return; for (const p of pillars) b.block(new Frame(p, z, 0, 1), 0, out - 0.3, top - 0.72, top - 0.52, -0.07, 0.07, SURFACE.oak, brown, 'ftblrk'); plinth(s, 0.35, mix(tiles, WHITE, 0.35), SURFACE.brick);
  // A water jar, a stool and pots, as before every farmhouse.
  b.lathe(x - 0.55, z + 0.55, [[0.2, 0.12], [0.36, 0.5], [0.34, 0.8], [0.24, 0.95], [0.27, 1.02]], 14, SURFACE.plain, rgb(0x8a5a3c)); b.lathe(x - 0.55, z + 0.55, [[0.23, 0.98], [0.02, 1.0]], 14, SURFACE.plain, rgb(0x7fb3c4)); b.box(-x + 0.4, -x + 1.5, 0.45, 0.52, z + 0.3, z + 0.65, SURFACE.oak, wood, 'ftblrk'); for (const u of [-x + 0.5, -x + 1.35]) b.box(u, u + 0.07, 0.12, 0.45, z + 0.34, z + 0.6, SURFACE.oak, brown); planter(b, -1.35, z + 0.4, 0.12, 0.2, random); planter(b, 1.35, z + 0.4, 0.12, 0.2, random);
}

/** Town house: a flat roof, boxes that step out by turns, timber slats before one half and glass rails before the other. */
function town(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, grey = mix(color, SLATE, 0.62), wood = mix(door, WOOD, 0.5), white = mix(color, WHITE, 0.6), out = 1.15;
  shell(s, n, { door: 'square', far: white, skin: (k, side) => ({ surface: k === 0 && side === 'front' ? SURFACE.concrete : SURFACE.painted, color: k === 0 && side === 'front' ? grey : white, trim: SLATE, frame: 0.05 }), holes: (k, side, l) => side === 'front' ? (k ? [{ u0: 0.5, u1: l / 2 - 0.2, v0: 0.1, v1: 2.55, cols: 3 }, { u0: l / 2 + 0.2, u1: l - 0.5, v0: 0.1, v1: 2.55, cols: 3 }] : [{ u0: 0.4, u1: l / 2 - 1.05, v0: 0.25, v1: 2.5, cols: 3 }, { u0: l / 2 + 1.05, u1: l - 0.4, v0: 0.25, v1: 2.5, cols: 3 }]) : row(0, l, side === 'side' ? 3 : 2, 0.95, 0.5, 2.5, 1, 2) });
  flatRoof(b, rectangle(-x, -z, x, z), top, SURFACE.painted, white, 0.55); steps(b, z, x, 1.3, mix(grey, WHITE, 0.4));
  for (let k = 1; k < n; k++) {
    const left = k % 2 === 1, [a, e] = left ? [-x, 0.15] : [-0.15, x], [c, g] = left ? [0.35, x] : [-x, -0.35], y = k * H;
    // A frame of concrete round one half, a balcony before the other.
    for (const [x0, x1, y0, y1] of [[a, e, y - 0.18, y + 0.02], [a, e, y + H - 0.3, y + H - 0.1], [a, a + 0.18, y, y + H - 0.2], [e - 0.18, e, y, y + H - 0.2]]) b.box(x0, x1, y0, y1, z, z + out, SURFACE.concrete, grey, 'ftblr'); if (near) slats(b, new Frame(a, z, 1, 0), 0.4, e - a - 0.4, y + 0.04, y + H - 0.32, out - 0.35, wood); else b.panel(new Frame(a, z, 1, 0), 0.2, e - a - 0.2, y, y + H - 0.3, out - 0.3, SURFACE.oak, wood);
    b.box(c, g, y - 0.18, y + 0.02, z, z + out - 0.15, SURFACE.plain, WHITE, 'ftblr'); if (near) { glassRail(b, c + 0.04, g - 0.04, z, z + out - 0.17, y + 0.02, SLATE); planter(b, left ? x - 0.4 : -x + 0.4, z + 0.55, y + 0.02, 0.17, random); }
  }
  if (n === 1) { b.box(-x, x, H - 0.3, H - 0.08, z, z + 1.4, SURFACE.concrete, grey, 'ftblr'); post(b, -x + 0.12, z + 1.2, 0.12, H - 0.3, 0.1, SURFACE.concrete, grey); if (near) slats(b, new Frame(-x, z, 1, 0), 0.4, 1.6, 0.14, H - 0.32, 1.05, wood); }
  else b.box(-1.3, 1.3, 2.62, 2.74, z, z + 1.0, SURFACE.metal, SLATE, 'ftblr');
  // On the roof: a room for the stairs, a pergola and a hedge.
  b.box(0.4, 3.4, top, top + 2.3, -z + 0.4, -z + 3, SURFACE.painted, white); b.box(0.2, 3.6, top + 2.3, top + 2.45, -z + 0.2, -z + 3.2, SURFACE.concrete, grey, 'ftblrk'); if (!near) return; for (const u of [-x + 0.5, -0.6]) for (const v of [z - 0.7, z - 3]) post(b, u, v, top, top + 2.2, 0.06, SURFACE.oak, wood); for (let v = z - 3.1; v < z - 0.5; v += 0.38) b.box(-x + 0.3, -0.4, top + 2.2, top + 2.3, v, v + 0.08, SURFACE.oak, wood, 'ftblrk'); hedge(s, 0.4, x - 0.4, z - 0.6, top + 0.05, 0.36); b.panel(new Frame(-x, z + 0.012, 1, 0), 0, 0.3, H, top, 0, SURFACE.plain, tiles);
}

/** Minimalist: plain blocks, each storey slid a little over the one below, a band of glass and nothing else. */
function minimal(s: Site, n: number) {
  const { b, x, z, near, color, door, random } = s, white = mix(color, WHITE, 0.75), top = n * H, line = mix(SLATE, DARK, 0.3), wood = mix(door, WOOD, 0.55);
  shell(s, n, { door: 'square', far: white, skin: () => ({ surface: SURFACE.painted, color: white, trim: line, frame: 0.03 }), holes: (k, side, l) => side === 'front' ? (k ? [] : [{ u0: l / 2 + 1.15, u1: l - 0.25, v0: 0.1, v1: 2.6, cols: 2 }]) : side === 'rear' ? [{ u0: 0.6, u1: l - 0.6, v0: 1.0, v1: 2.3, cols: 5 }] : [{ u0: 0.8, u1: l * 0.45, v0: 1.7, v1: 2.4, cols: 3 }] });
  for (let k = 1; k < n; k++) {
    const slide = (k % 2 ? 1 : -1) * 0.55, out = k % 2 ? 1.25 : 0.55, x0 = -x + Math.min(0, slide), x1 = x + Math.max(0, slide), y = k * H, f = new Frame(x0, z + out, 1, 0), l = x1 - x0, end = k === n - 1 ? top + 0.45 : y + H;
    if (near) pierced(b, f, l, y, k % 2 ? [{ u0: 0.35, u1: l * 0.62, v0: 0.55, v1: 2.55, cols: 3 }] : [{ u0: l * 0.3, u1: l - 0.35, v0: 0.2, v1: 2.55, cols: 4 }], { surface: SURFACE.painted, color: white, trim: line, frame: 0.03 }, random, end - y); else b.panel(f, 0, l, y, end, 0, SURFACE.farPunched, white);
    b.panel(new Frame(x0, z - 2.4, 0, 1), 0, out + 2.4, y, end, 0, SURFACE.painted, white); b.panel(new Frame(x1, z + out, 0, -1), 0, out + 2.4, y, end, 0, SURFACE.painted, white); b.panel(new Frame(x1, z - 2.4, -1, 0), 0, l, y, end, 0, SURFACE.painted, white); b.face([[x0, y, z - 2.4], [x1, y, z - 2.4], [x1, y, z + out], [x0, y, z + out]], SURFACE.oak, wood); b.face([[x0, end, z + out], [x1, end, z + out], [x1, end, z - 2.4], [x0, end, z - 2.4]], SURFACE.concrete, STONE);
  }
  for (const { frame, length } of edges(rectangle(-x, -z, x, z))) b.block(frame, 0, length, top, top + 0.42, -0.2, 0, SURFACE.painted, white, 'ftk'); b.face([[-x, top + 0.03, z], [x, top + 0.03, z], [x, top + 0.03, -z], [-x, top + 0.03, -z]], SURFACE.concrete, STONE);
  if (n === 1) { b.box(-x - 0.5, 1.2, H - 0.32, H, z, z + 1.5, SURFACE.painted, white, 'ftblr'); }
  // One wall of timber beside the door, one thin pillar, a low bench of stone.
  b.box(-x, -1.0, 0.12, H - (n === 1 ? 0.32 : 0.02), z, z + 0.05, SURFACE.oak, wood, 'flr'); post(b, -x + 0.05, z + 1.15, 0, H - (n === 1 ? 0.3 : 0), 0.07, SURFACE.metal, line); b.box(-1.6, 1.6, 0, 0.12, z, z + 1.7, SURFACE.concrete, WHITE); if (!near) return; b.box(1.9, x - 0.1, 0.1, 0.42, z + 0.5, z + 0.95, SURFACE.concrete, STONE, 'ftblrk'); b.box(-x + 0.3, -1.2, 0, 0.3, z + 0.3, z + 0.95, SURFACE.concrete, STONE); hedge(s, -x + 0.4, -1.3, z + 0.62, 0.28, 0.24); shrub(b, x - 0.4, z + 1.6, 0, 0.3, random);
}

/** Scandinavian: upright boards from the ground to a steep plain gable without eaves, a tall window under the ridge. */
function nordic(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, rise = 4.1, board = color, line = mix(WHITE, color, 0.1), slate = mix(tiles, SLATE, 0.7), wood = mix(door, WOOD, 0.5);
  shell(s, n, { door: 'square', skin: () => ({ surface: SURFACE.oak, color: board, trim: line, frame: 0.11 }), holes: (k, side, l) => side === 'front' ? (k ? [...row(0, l / 2 - 0.9, 1, 1.3, 0.8, 2.3, 2, 2), { u0: l / 2 - 0.55, u1: l / 2 + 0.55, v0: 0.12, v1: 2.4, cols: 2, rows: 3 }, ...row(l / 2 + 0.9, l, 1, 1.3, 0.8, 2.3, 2, 2)] : [...row(0, l / 2 - 0.9, 1, 1.6, 0.7, 2.3, 2, 2), ...row(l / 2 + 0.9, l, 1, 1.6, 0.7, 2.3, 2, 2)]) : row(0, l, side === 'side' ? 3 : 2, 1.05, 0.95, 2.25, 2, 2) });
  const r: V3[][] = [-1, 1].map(i => [[i * (x + 0.12), top - 0.1, z + 0.12], [i * (x + 0.12), top - 0.1, -z - 0.12], [0, top + rise, -z - 0.12], [0, top + rise, z + 0.12]]); b.face(r[1], SURFACE.metal, slate); b.face([...r[0]].reverse(), SURFACE.metal, slate);
  for (const f of [new Frame(-x, z, 1, 0), new Frame(x, -z, -1, 0)]) { b.face([f.at(0, top, 0), f.at(2 * x, top, 0), f.at(x, top + rise - 0.1, 0)], SURFACE.oak, board); for (const [p, q] of [[f.at(-0.1, top - 0.1, 0.08), f.at(x, top + rise + 0.02, 0.08)], [f.at(2 * x + 0.1, top - 0.1, 0.08), f.at(x, top + rise + 0.02, 0.08)]]) b.tube([p, q], [0.12, 0.12], near ? 6 : 4, SURFACE.plain, line, true); }
  chimney(b, x * 0.45, -z * 0.4, top + 1.4, top + rise + 0.7, mix(SLATE, WHITE, 0.2), near); steps(b, z, 1.7, 1.35, mix(WOOD, WHITE, 0.4), SURFACE.oak); b.box(-1.35, 1.35, 2.72, 2.84, z, z + 1.3, SURFACE.metal, slate, 'ftblr'); for (const p of [-1.25, 1.25]) post(b, p, z + 1.18, 0.12, 2.72, 0.05, SURFACE.oak, wood); if (!near) return;
  // The window under the ridge follows the slope of the roof.
  { const f = new Frame(-x, z, 1, 0), at = (u: number, y: number, d = 0.02) => f.at(x + u, y, d), y0 = top + 0.35, k = (rise - 0.1) / x, peak = (u: number) => top + (x - Math.abs(u)) * k - 0.75; b.face([at(-1.5, y0), at(1.5, y0), at(1.5, peak(1.5)), at(0, peak(0)), at(-1.5, peak(1.5))], SURFACE.glass, GLASS); const rim: V3[] = [at(-1.5, y0, 0.05), at(1.5, y0, 0.05), at(1.5, peak(1.5), 0.05), at(0, peak(0), 0.05), at(-1.5, peak(1.5), 0.05), at(-1.5, y0, 0.05)]; for (let q = 0; q < 5; q++) b.tube([rim[q], rim[q + 1]], [0.07, 0.07], 6, SURFACE.plain, line, true); b.block(f, x - 0.035, x + 0.035, y0, peak(0), 0.02, 0.07, SURFACE.plain, line, 'flr'); b.block(f, x - 1.5, x + 1.5, top + 1.3, top + 1.37, 0.02, 0.07, SURFACE.plain, line, 'ftb'); }
  for (const [px, pz] of [[-x, z], [x, z], [-x, -z], [x, -z]]) b.box(px - 0.09, px + 0.09, 0, top, pz - 0.09, pz + 0.09, SURFACE.plain, line); for (let k = 1; k < n; k++) { const f = new Frame(-x, z, 1, 0); b.block(f, x - 0.75, x + 0.75, k * H, k * H + 0.06, 0, 0.32, SURFACE.plain, line, 'ftblr'); barRail(b, -0.72, 0.72, z, z + 0.32, k * H + 0.04, line, 0.16, 0.035, SURFACE.metal); }
  // Firewood under the window, spruce by the steps.
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4 - (i % 2); j++) b.tube([[1.9 + i * 0.2, 0.12 + j * 0.18, z + 0.08], [1.9 + i * 0.2, 0.12 + j * 0.18, z + 0.5]], [0.085, 0.085], 6, SURFACE.oak, mix(WOOD, WHITE, random() * 0.3), true); for (const u of [-x + 0.6, -x + 1.5]) for (let j = 0; j < 3; j++) b.lathe(u, z + 0.9, [[0.42 - j * 0.11, 0.2 + j * 0.45], [0.03, 0.95 + j * 0.45]], 9, SURFACE.plain, mix(LEAVES, rgb(0x2f5d45), 0.6));
}

/** Tropical: verandas as wide as the house on every floor, screens of slats, a roof lifted off the walls so the wind goes through. */
function tropical(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, out = 1.85, wood = mix(door, WOOD, 0.5), pale = mix(color, WHITE, 0.3);
  shell(s, n, { door: 'square', far: pale, skin: (k, side) => ({ surface: k === 0 ? SURFACE.sidewalk : SURFACE.painted, color: k === 0 ? mix(STONE, color, 0.3) : pale, trim: wood, frame: 0.08 }), holes: (k, side, l) => side === 'front' ? (k ? [{ u0: 0.4, u1: l / 2 - 0.3, v0: 0.08, v1: 2.5, cols: 4 }, { u0: l / 2 + 0.3, u1: l - 0.4, v0: 0.08, v1: 2.5, cols: 4 }] : [{ u0: 0.35, u1: l / 2 - 1.1, v0: 0.1, v1: 2.5, cols: 3 }, { u0: l / 2 + 1.1, u1: l - 0.35, v0: 0.1, v1: 2.5, cols: 3 }]) : row(0, l, side === 'side' ? 3 : 2, 1.2, 0.7, 2.4, 3, 1) });
  // Two roofs with a gap between them.
  const y = top + 0.35; for (let u = -x + 0.1; u <= x; u += (2 * x - 0.2) / 5) for (const v of [-z + 0.1, z - 0.1]) post(b, u, v, top, y + 0.05, 0.07, SURFACE.oak, wood); slopes(b, [-x - 0.9, -z - 0.9, x + 0.9, z + out + 0.45], y, [-1.9, -1.5, 1.9, 1.5 + out / 2], y + 1.75, tiles, wood); slopes(b, [-2.4, -2, 2.4, 2 + out / 2], y + 1.95, [-1.1, -0.02 + out / 4, 1.1, 0.02 + out / 4], y + 3, tiles, wood); for (const [u, v] of [[-1.8, -1.4], [1.8, -1.4], [-1.8, 1.4 + out / 2], [1.8, 1.4 + out / 2]]) post(b, u, v, y + 1.6, y + 1.97, 0.06, SURFACE.oak, wood);
  hips(b, [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [[i * (x + 0.9), y + 0.18, j > 0 ? z + out + 0.45 : -z - 0.9], [i * 1.9, y + 1.77, j > 0 ? 1.5 + out / 2 : -1.5]] as const), mix(tiles, DARK, 0.25), near);
  steps(b, z, x, out, mix(WOOD, WHITE, 0.35), SURFACE.oak); for (const p of [-x + 0.12, -1.45, 1.45, x - 0.12]) post(b, p, z + out - 0.18, 0.12, y, 0.09, SURFACE.oak, wood);
  for (let k = 1; k < n; k++) { const f = new Frame(-x, z, 1, 0), left = k % 2 === 1; b.box(-x, x, k * H - 0.2, k * H + 0.02, z, z + out, SURFACE.oak, wood, 'ftblr'); if (!near) continue; barRail(b, -x + 0.04, x - 0.04, z, z + out - 0.05, k * H + 0.02, wood, 0.34, 0.05, SURFACE.oak); slats(b, f, left ? 0.3 : 2 * x - 2.7, left ? 2.7 : 2 * x - 0.3, k * H + 0.05, k * H + H - 0.25, out - 0.32, mix(wood, WHITE, 0.15), 0.24); hedge(s, left ? 0.4 : -x + 0.5, left ? x - 0.5 : -0.4, z + out - 0.05, k * H + 0.1, 0.24, true); }
  if (!near) return; for (const u of [-x + 0.55, x - 0.55, x - 1.3]) { planter(b, u, z + 0.5, 0.12, 0.26, random); for (let q = 0; q < 6; q++) { const a = q * 1.05 + random(), r = 0.75; b.tube([[u, 0.6, z + 0.5], [u + Math.cos(a) * r * 0.6, 1.5, z + 0.5 + Math.sin(a) * r * 0.4], [u + Math.cos(a) * r, 1.3, z + 0.5 + Math.sin(a) * r * 0.6]], [0.03, 0.11, 0.01], 4, SURFACE.plain, mix(LEAVES, rgb(0x3f8a4f), random())); } } plinth(s, 0.3, STONE);
}

/** European: cornices and corner stones, tall arched windows, a balcony on columns and a steep mansard with dormers. */
function european(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, cream = WHITE, roof = mix(tiles, SLATE, 0.35), out = 1.8, plan = rectangle(-x, -z, x, z), sides = edges(plan), style = { surface: SURFACE.painted, color, bay: 2.6, width: 1.05, sill: 0.6, head: 2.5, trim: cream, flowers: 0.25 } as const;
  if (!near) for (const { frame, length } of sides) b.panel(frame, 0, length, 0, top, 0, SURFACE.farPunched, color);
  else {
    const [front, right, rear, left] = sides, c = x, gap = 0.9; for (const f of [front.frame, new Frame(gap, z, 1, 0)]) wall(b, f, c - gap, 0, 1, style, random, H); setBack(b, front.frame, c, 0.84, 2.6, SURFACE.painted, color, s.open); for (const [a, e, y0] of [[c - gap, c - 0.84, 0], [c + 0.84, c + gap, 0], [c - 0.84, c + 0.84, 2.45]]) b.panel(front.frame, a, e, y0, H, 0, SURFACE.painted, color); entrance(b, front.frame, c, random, door, s.open);
    for (let k = 1; k < n; k++) { wall(b, front.frame, 3, k * H, 1, style, random, H); wall(b, new Frame(1.5, z, 1, 0), 3, k * H, 1, style, random, H); wall(b, new Frame(-1.5, z, 1, 0), 3, k * H, 1, { ...style, bay: 3, width: 1.5, sill: 0.1, flowers: 0 }, random, H); }
    for (const q of [right, rear, left]) wall(b, q.frame, q.length, 0, n, style, random, H);
  }
  // The mansard: steep sides with dormers, a low cap above.
  slopes(b, [-x - 0.35, -z - 0.35, x + 0.35, z + 0.35], top, [-x + 0.75, -z + 0.75, x - 0.75, z - 0.75], top + 2.3, roof, cream); slopes(b, [-x + 0.6, -z + 0.6, x - 0.6, z - 0.6], top + 2.28, [-x + 3, -0.4, x - 3, 0.4], top + 3.1, roof, cream, SURFACE.roofTile, 0.12); for (const u of [-2.6, 0, 2.6]) dormer(b, new Frame(0, z + 0.05, 1, 0), u, top + 0.42, 1.2, color, roof, near); for (const u of [-2, 2]) dormer(b, new Frame(0, -z - 0.05, -1, 0), u, top + 0.42, 1.2, color, roof, near); for (const i of [-1, 1]) chimney(b, i * (x - 0.9), -z * 0.35, top + 1, top + 3.7, mix(color, rgb(0xc07050), 0.4), near);
  // Portico.
  steps(b, z, 2.4, out, WHITE, SURFACE.marble); const beam = n > 1 ? H : H - 0.25; for (const p of [-2.1, -1.25, 1.25, 2.1]) b.lathe(p, z + out - 0.35, [[0.22, 0.12], [0.22, 0.3], [0.15, 0.36], [0.13, beam - 0.55], [0.21, beam - 0.42], [0.22, beam - 0.34]], near ? 14 : 6, SURFACE.plain, cream); b.box(-2.4, 2.4, beam - 0.34, beam + 0.02, z, z + out, SURFACE.plain, cream, 'ftblr'); if (n === 1) gableRoof(b, -2.4, 2.4, z - 0.5, z + out, beam, 1.0, roof, SURFACE.painted, cream, near, 0.2);
  if (!near) return; for (let k = 1; k <= n; k++) for (const { frame, length } of sides) { b.block(frame, -0.14, length + 0.14, k * H - 0.16, k * H - 0.02, 0, 0.14, SURFACE.plain, cream, 'ftblr'); b.block(frame, -0.2, length + 0.2, k * H - 0.02, k * H + 0.08, 0, 0.2, SURFACE.plain, cream, 'ftblr'); }
  // Corner stones, long and short by turns.
  for (const { frame, length } of sides) for (let y = 0.1, j = 0; y < top - 0.4; y += 0.42, j++) { const w = j % 2 ? 0.3 : 0.48; b.block(frame, -0.05, w, y, y + 0.37, 0, 0.06, SURFACE.plain, cream, 'ftblr'); b.block(frame, length - w, length + 0.05, y, y + 0.37, 0, 0.06, SURFACE.plain, cream, 'ftblr'); }
  const balustrade = (x0: number, x1: number, z1: number, y: number) => { for (const [f, l] of [[new Frame(x0, z1, 1, 0), x1 - x0], [new Frame(x0, z, 0, 1), z1 - z], [new Frame(x1, z1, 0, -1), z1 - z]] as const) { b.block(f, -0.05, l + 0.05, y + 0.76, y + 0.88, -0.14, 0.02, SURFACE.plain, cream, 'ftblrk'); for (let u = 0.12; u < l; u += 0.27) { const [px, , pz] = f.at(u, 0, -0.06); b.lathe(px, pz, [[0.06, y], [0.04, y + 0.12], [0.085, y + 0.3], [0.04, y + 0.6], [0.06, y + 0.76]], 7, SURFACE.plain, cream); } } };
  if (n > 1) balustrade(-2.35, 2.35, z + out - 0.05, H + 0.02); for (let k = 2; k < n; k++) { b.box(-1.5, 1.5, k * H - 0.18, k * H + 0.02, z, z + 0.85, SURFACE.plain, cream, 'ftblr'); balustrade(-1.45, 1.45, z + 0.8, k * H + 0.02); } for (const u of [-3.3, 3.3]) { b.lathe(u, z + 0.8, [[0.26, 0], [0.18, 0.12], [0.14, 0.3], [0.32, 0.55], [0.36, 0.68]], 14, SURFACE.plain, cream); ball(b, u, 0.98, z + 0.8, 0.36, mix(LEAVES, rgb(0x4f8447), 0.6)); } plinth(s, 0.5, mix(STONE, WHITE, 0.3));
}

/** Timber: round logs that cross at the corners, a stone foot, a broad low gable and balconies as wide as the front. */
function timber(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, log = mix(WOOD, color, 0.3), dark = mix(door, DARK, 0.35), out = 1.6, roof = mix(tiles, DARK, 0.2), over = 0.95, rise = 2.5, reach = z + out + 0.35;
  const holes = (k: number, side: Side, l: number) => side === 'front' ? (k ? [...row(0, l / 2 - 0.9, 1, 1.5, 0.7, 2.2, 2, 2), { u0: l / 2 - 0.6, u1: l / 2 + 0.6, v0: 0.1, v1: 2.25, cols: 2, rows: 3 }, ...row(l / 2 + 0.9, l, 1, 1.5, 0.7, 2.2, 2, 2)] : [...row(0, l / 2 - 0.9, 1, 1.6, 0.85, 2.2, 2, 2), ...row(l / 2 + 0.9, l, 1, 1.6, 0.85, 2.2, 2, 2)]) : row(0, l, side === 'side' ? 3 : 2, 1, 0.95, 2.15, 2, 2);
  shell(s, n, { door: 'arched', far: log, skin: () => ({ surface: SURFACE.oak, color: log, trim: dark, frame: 0.13, sill: true }), holes });
  const k0 = rise / x, eave = top - over * k0, r: V3[][] = [-1, 1].map(i => [[i * (x + over), eave, reach], [i * (x + over), eave, -z - 0.7], [0, top + rise, -z - 0.7], [0, top + rise, reach]]); for (const [q, i] of [[r[1], 1], [r[0], -1]] as const) { const up = q.map(([u, y, v]) => [u, y + 0.2, v] as V3); b.face(i > 0 ? up : [...up].reverse(), SURFACE.roofTile, roof); b.face(i > 0 ? [...q].reverse() : q, SURFACE.oak, mix(log, WHITE, 0.2)); for (const v of [reach, -z - 0.7]) b.tube([[i * (x + over), eave + 0.08, v], [0, top + rise + 0.1, v]], [0.16, 0.16], near ? 7 : 4, SURFACE.oak, dark, true); b.tube([[i * (x + over), eave + 0.09, reach], [i * (x + over), eave + 0.09, -z - 0.7]], [0.12, 0.12], near ? 6 : 4, SURFACE.oak, dark, true); }
  for (const f of [new Frame(-x, z, 1, 0), new Frame(x, -z, -1, 0)]) b.face([f.at(0, top, 0), f.at(2 * x, top, 0), f.at(x, top + rise, 0)], SURFACE.oak, log); chimney(b, -x * 0.5, -z * 0.3, top + 0.8, top + rise + 0.8, STONE, near);
  steps(b, z, x, out, mix(WOOD, WHITE, 0.2), SURFACE.oak); for (const p of [-x + 0.2, -1.5, 1.5, x - 0.2]) b.column(p, z + out - 0.2, 0.12, Math.min(top + rise * (1 - Math.abs(p) / x), top + 1.4), 0.14, SURFACE.oak, dark, near ? 9 : 5);
  for (let k = 1; k < n; k++) { b.box(-x, x, k * H - 0.2, k * H + 0.02, z, z + out, SURFACE.oak, dark, 'ftblr'); if (!near) continue; for (let u = -x + 0.06; u < x - 0.1; u += 0.3) b.block(new Frame(u, z + out, 1, 0), 0, 0.24, k * H + 0.12, k * H + 0.86, -0.07, -0.02, SURFACE.oak, mix(log, WHITE, 0.12), 'ftblrk'); b.box(-x, x, k * H + 0.86, k * H + 0.98, z + out - 0.13, z + out + 0.03, SURFACE.oak, dark, 'ftblrk'); for (const i of [-1, 1]) b.box(i * x - 0.05, i * x + 0.05, k * H + 0.12, k * H + 0.98, z, z + out, SURFACE.oak, dark, 'ftblrk'); hedge(s, -x + 0.3, x - 0.3, z + out + 0.08, k * H + 0.82, 0.19); }
  if (!near) return;
  // Logs between the openings, with their ends crossing at the corners.
  edges(rectangle(-x, -z, x, z)).forEach(({ frame, length }, i) => { const side: Side = i === 0 ? 'front' : i === 2 ? 'rear' : 'side'; for (let k = 0; k < n; k++) { const cut = holes(k, side, length).map(h => [h.u0 - 0.13, h.u1 + 0.13, h.v0 - 0.13, h.v1 + 0.13]); if (k === 0 && i % 2 === 0) cut.push([length / 2 - 0.86, length / 2 + 0.86, 0, 2.6]); for (let v = 0.6 * +(k === 0) + 0.14; v < H; v += 0.28) { let from = -0.3; for (const [a, e] of [...cut.filter(q => v > q[2] - 0.05 && v < q[3] + 0.05).sort((p, q) => p[0] - q[0]), [length + 0.3, length + 0.3]]) { if (a - from > 0.1) b.tube([frame.at(from, k * H + v, 0.02), frame.at(a, k * H + v, 0.02)], [0.13, 0.13], 6, SURFACE.oak, mix(log, v % 0.56 < 0.28 ? WHITE : DARK, 0.06), true); from = e; } } } });
  plinth(s, 0.6, STONE); { const f = new Frame(-x, z, 1, 0); b.tube(Array.from({ length: 13 }, (_, q) => f.at(x + Math.cos(q / 12 * 6.283) * 0.42, top + 1.05 + Math.sin(q / 12 * 6.283) * 0.42, 0.06)), Array(13).fill(0.07), 6, SURFACE.oak, dark); b.face(Array.from({ length: 12 }, (_, q) => f.at(x + Math.cos(q / 12 * 6.283) * 0.42, top + 1.05 + Math.sin(q / 12 * 6.283) * 0.42, 0.03)), SURFACE.glass, GLASS); } planter(b, 1.6, z + 0.5, 0.12, 0.22, random); planter(b, -1.6, z + 0.5, 0.12, 0.22, random);
}

/** Garden villa: glass behind long troughs of plants on every floor, a meadow on the roof and a green wall at the corner. */
function gardenVilla(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, slab = mix(color, WHITE, 0.55), wood = mix(door, WOOD, 0.5), soil = mix(tiles, COCOA, 0.55);
  shell(s, n, { door: 'square', far: slab, skin: (_, side) => ({ surface: side === 'front' ? SURFACE.oak : SURFACE.painted, color: side === 'front' ? wood : slab, trim: mix(SLATE, DARK, 0.3), frame: 0.05 }), holes: (k, side, l) => side === 'front' ? (k ? [{ u0: 0.9, u1: l - 0.9, v0: 0.08, v1: 2.6, cols: 6 }] : [{ u0: 0.9, u1: l / 2 - 1.05, v0: 0.1, v1: 2.6, cols: 2 }, { u0: l / 2 + 1.05, u1: l - 0.3, v0: 0.1, v1: 2.6, cols: 3 }]) : side === 'rear' ? [{ u0: 0.6, u1: l - 0.6, v0: 0.3, v1: 2.5, cols: 5 }] : row(0, l, 2, 1.6, 0.5, 2.5, 2) });
  // Every slab reaches less far than the one below it, like steps of a hillside.
  for (let k = 1; k <= n; k++) { const out = 0.75 + (n - k) * (n > 3 ? 0.32 : 0.45), y = k * H; b.box(-x - 0.35, x + 0.35, y - 0.26, y + 0.02, -z - 0.2, z + out, SURFACE.painted, slab, 'ftblrk'); b.box(-x - 0.35, x + 0.35, y + 0.02, y + 0.42, z + out - 0.62, z + out, SURFACE.painted, slab, 'fblrk'); b.box(-x - 0.25, x + 0.25, y + 0.36, y + 0.37, z + out - 0.54, z + out - 0.08, SURFACE.ground, soil, 't'); if (near) { hedge(s, -x - 0.2, x + 0.2, z + out - 0.32, y + 0.3, 0.33, true); if (k < n) glassRail(b, -x - 0.2, x + 0.2, z, z + out - 0.62, y + 0.05, SLATE); } else b.box(-x - 0.2, x + 0.2, y + 0.35, y + 0.75, z + out - 0.55, z + out - 0.1, SURFACE.plain, LEAVES); }
  b.box(-x - 0.3, x + 0.3, top + 0.02, top + 0.2, -z - 0.15, z + 0.1, SURFACE.grass, rgb(0xe6f0d8), 'tfblrk'); if (near) { for (let k = 0; k < 7; k++) shrub(b, -x + 0.7 + k * 1.25, -z + 1 + random() * (2 * z - 2.4), top + 0.18, 0.35 + random() * 0.25, random, 4); b.tube([[x * 0.4, top, -z * 0.3], [x * 0.42, top + 1.4, -z * 0.3], [x * 0.38, top + 2, -z * 0.3]], [0.13, 0.1, 0.08], 7, SURFACE.bark, WHITE); bush(b, x * 0.4, -z * 0.3, top + 1.7, 1.05, random, 0.85); } else b.lathe(x * 0.4, -z * 0.3, [[0.1, top], [0.1, top + 1.6], [1, top + 2], [0.9, top + 2.7], [0.05, top + 3.1]], 6, SURFACE.plain, LEAVES);
  steps(b, z, x + 0.35, 1.5, STONE); for (const p of [-x - 0.15, x + 0.15]) post(b, p, z + 0.6, 0, H - 0.25, 0.09, SURFACE.concrete, slab); if (!near) return; for (let y = 0.3; y < top - 0.4; y += 0.38) for (const u of [-x + 0.2, -x + 0.58]) bush(b, u, z + 0.06, y, 0.24, random, 0.9, false); planter(b, 1.35, z + 0.5, 0.12, 0.24, random); hedge(s, 2, x + 0.1, z + 1.35, 0.1, 0.26);
}

/** Resort: a pavilion on a platform, round pillars in pairs, folding doors, lanterns, a high thatched roof in two tiers and a skirt of thatch over every floor. */
function resort(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, thatch = mix(rgb(0xc9a468), tiles, 0.22), wood = mix(door, WOOD, 0.55), sand = mix(color, rgb(0xf0dcb4), 0.4), out = 1.9;
  shell(s, n, { door: 'square', far: sand, skin: (k, side) => ({ surface: side === 'front' ? SURFACE.oak : SURFACE.plaster, color: side === 'front' ? mix(wood, WHITE, 0.3) : sand, trim: wood, frame: 0.1 }), holes: (k, side, l) => side === 'front' ? (k ? row(0.2, l - 0.2, 3, 2.35, 0.08, 2.45, 4, 1) : [...row(0.1, l / 2 - 0.95, 1, 2.9, 0.08, 2.45, 5, 1), ...row(l / 2 + 0.95, l - 0.1, 1, 2.9, 0.08, 2.45, 5, 1)]) : row(0, l, side === 'side' ? 3 : 2, 1.1, 0.6, 2.3, 3, 2) });
  hatRoof(b, -x - 1, x + 1, -z - 0.9, z + out + 0.5, top - 0.35, 2.5, thatch, mix(thatch, DARK, 0.15), near); const m = out / 2; hatRoof(b, -x * 0.52, x * 0.52, -z * 0.5 + m * 0.5, z * 0.5 + m * 0.7, top + 1.75, 2.5, thatch, mix(thatch, DARK, 0.15), near); ball(b, 0, top + 4.5, m * 0.6, 0.2, rgb(0xe9b24a), SURFACE.metal, near ? 10 : 6);
  steps(b, z, x + 0.3, out, rgb(0xeadcc2), SURFACE.marble); for (const p of [-x + 0.15, -x + 0.65, -1.55, 1.55, x - 0.65, x - 0.15]) b.column(p, z + out - 0.25, 0.12, top - 0.2, 0.11, SURFACE.oak, wood, near ? 10 : 5);
  for (let k = 1; k < n; k++) { b.box(-x, x, k * H - 0.18, k * H + 0.02, z, z + out - 0.1, SURFACE.oak, wood, 'ftblr'); slopes(b, [-x - 0.75, -z - 0.7, x + 0.75, z + out + 0.45], k * H - 0.62, [-x, -z, x, z + out - 0.15], k * H - 0.05, thatch, mix(thatch, DARK, 0.2), SURFACE.wood); if (!near) continue; const y = k * H + 0.02; for (const [f, l] of [[new Frame(-x, z + out - 0.14, 1, 0), 2 * x]] as const) { b.block(f, 0, l, y + 0.82, y + 0.92, -0.05, 0.05, SURFACE.oak, wood, 'ftblrk'); for (let u = 0; u < l - 0.1; u += l / 6) for (const flip of [0, 1]) b.tube([f.at(u, y + (flip ? 0.82 : 0.05), 0), f.at(u + l / 6, y + (flip ? 0.05 : 0.82), 0)], [0.035, 0.035], 5, SURFACE.oak, wood); } }
  if (!near) return; for (let k = 0; k < n; k++) for (const u of [-2.9, 2.9]) { const y = k * H + (k === n - 1 ? 1.95 : 2.0); b.tube([[u, y + 0.35, z + out - 0.7], [u, y + 0.8, z + out - 0.7]], [0.015, 0.015], 4, SURFACE.plain, DARK); b.lathe(u, z + out - 0.7, [[0.05, y - 0.12], [0.2, y], [0.22, y + 0.18], [0.12, y + 0.36]], 10, SURFACE.lamp, rgb(0xffe2a8)); }
  for (const i of [-1, 1]) { b.box(i * 2.15 - 0.3, i * 2.15 + 0.3, 0, 0.6, z + out + 0.35, z + out + 0.95, SURFACE.sidewalk, STONE); b.lathe(i * 2.15, z + out + 0.65, [[0.28, 0.6], [0.34, 0.75], [0.3, 0.8], [0.03, 0.82]], 12, SURFACE.plain, rgb(0x8fc6d2)); for (let q = 0; q < 5; q++) blossoms(b, i * 2.15, z + out + 0.65, 0.55, 0.26, 2, random, 0.07); } b.box(-x + 0.3, -x + 1.9, 0.12, 0.42, z + 0.45, z + 1.1, SURFACE.oak, wood, 'ftblrk'); b.box(-x + 0.35, -x + 1.85, 0.42, 0.55, z + 0.48, z + 1.07, SURFACE.plain, WHITE, 'ftblrk');
}

/** Lake house: clapboard under a barn roof with two pitches, round windows, white decks with rope between the posts. */
function lakeside(s: Site, n: number) {
  const { b, x, z, near, color, tiles, door, random } = s, top = n * H, blue = color, out = 1.75, roof = mix(tiles, SLATE, 0.4), rope = rgb(0xe8cf9a);
  shell(s, n, { door: 'square', skin: () => ({ surface: SURFACE.painted, color: blue, trim: WHITE, frame: 0.12, sill: true }), holes: (k, side, l) => side === 'front' ? (k ? [...row(0, l / 2 - 0.9, 1, 1.5, 0.6, 2.35, 2, 3), { u0: l / 2 - 0.65, u1: l / 2 + 0.65, v0: 0.1, v1: 2.35, cols: 2, rows: 4 }, ...row(l / 2 + 0.9, l, 1, 1.5, 0.6, 2.35, 2, 3)] : [...row(0, l / 2 - 0.9, 1, 1.9, 0.65, 2.35, 3, 3), ...row(l / 2 + 0.9, l, 1, 1.9, 0.65, 2.35, 3, 3)]) : row(0, l, side === 'side' ? 3 : 2, 1.05, 0.85, 2.3, 2, 3) });
  // The profile from the eave to the ridge; the steep part hides the attic.
  const line: [number, number][] = [[x + 0.5, top - 0.25], [x + 0.08, top + 0.1], [x * 0.68, top + 2.15], [0, top + 3.35]], barn = new Builder(); saddleRoof(barn, -z - 0.45, z + 0.35, line, line.map(([d, y]) => [-d, y] as [number, number]), roof, WHITE, near, 0.16, 0); b.append(barn, 0, 0, true);
  for (const f of [new Frame(-x, z, 1, 0), new Frame(x, -z, -1, 0)]) b.face([f.at(0, top, 0), f.at(2 * x, top, 0), f.at(x * 1.68, top + 2.1, 0), f.at(x, top + 3.3, 0), f.at(x * 0.32, top + 2.1, 0)], SURFACE.painted, blue);
  steps(b, z, x + 0.35, out, mix(WOOD, WHITE, 0.45), SURFACE.oak); const roofed = n > 1 ? H : H - 0.2; b.box(-x - 0.3, x + 0.3, roofed - 0.2, roofed + 0.02, z, z + out, SURFACE.plain, WHITE, 'ftblr'); const posts = [-x - 0.1, -1.6, 1.6, x + 0.1]; for (const p of posts) post(b, p, z + out - 0.15, 0.12, roofed - 0.2, 0.09, SURFACE.plain, WHITE);
  for (let k = 2; k < n; k++) b.box(-x - 0.3, x + 0.3, k * H - 0.18, k * H + 0.02, z, z + 1.15, SURFACE.plain, WHITE, 'ftblr'); if (!near) return;
  for (let k = 1; k < n; k++) barRail(b, -x - 0.25, x + 0.25, z, z + (k === 1 ? out : 1.15) - 0.03, k * H + 0.02, WHITE, 0.19, 0.045);
  edges(rectangle(-x, -z, x, z)).forEach(({ frame, length }, i) => { for (let y = 0.35; y < top - 0.1; y += 0.24) { const v = y % H, open = !(v > 0.45 && v < 2.55) && !(i % 2 === 0 && v < 2.6); if (open) b.block(frame, 0, length, y, y + 0.03, 0, 0.03, SURFACE.plain, mix(blue, DARK, 0.14), 'fb'); } });
  // A round window in the gable, a lifebelt beside the door, rope between the posts, oars against the wall.
  { const f = new Frame(-x, z, 1, 0), ring = (u: number, y: number, r: number, d: number) => Array.from({ length: 17 }, (_, k) => f.at(u + Math.cos(k / 16 * 6.283) * r, y + Math.sin(k / 16 * 6.283) * r, d)); b.face(ring(x, top + 1.45, 0.62, 0.03).slice(0, 16), SURFACE.glass, GLASS); b.tube(ring(x, top + 1.45, 0.62, 0.06), Array(17).fill(0.09), 6, SURFACE.plain, WHITE); for (const [w, h] of [[0.6, 0.03], [0.03, 0.6]]) b.block(f, x - w, x + w, top + 1.45 - h, top + 1.45 + h, 0.03, 0.08, SURFACE.plain, WHITE); const belt = ring(x - 1.18, 1.75, 0.24, 0.1); for (let k = 0; k < 16; k++) b.tube([belt[k], belt[k + 1]], [0.075, 0.075], 6, SURFACE.plain, k % 4 < 2 ? rgb(0xe2553f) : WHITE); for (const u of [2 * x - 0.35, 2 * x - 0.18]) { b.tube([f.at(u, 0.15, 0.3), f.at(u, 1.9, 0.08)], [0.03, 0.03], 6, SURFACE.oak, WOOD); b.block(f, u - 0.09, u + 0.09, 1.75, 2.3, 0.05, 0.09, SURFACE.oak, door, 'ftblrk'); } }
  for (const [p, q] of [[posts[0], posts[1]], [posts[2], posts[3]]]) for (const y of [0.55, 0.9]) b.tube(Array.from({ length: 7 }, (_, k) => [p + (q - p) * k / 6, y - Math.sin(k / 6 * Math.PI) * 0.12, z + out - 0.15] as V3), Array(7).fill(0.03), 5, SURFACE.plain, rope); planter(b, 1.35, z + 0.45, 0.12, 0.2, random); plinth(s, 0.3, STONE);
}

/** Every way to build that a player can choose. 0 is the house as it was handed over. The numbers are stored on the server (home_styles). */
export const HOME_STYLES: Record<number, (s: Site, floors: number) => void> = { 1: thai, 2: japanese, 3: village, 4: town, 5: minimal, 6: nordic, 7: tropical, 8: european, 9: timber, 10: gardenVilla, 11: resort, 12: lakeside };
