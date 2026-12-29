import { Builder, Frame, type V3 } from './builder';
import { SURFACE, type Surface } from './material';
import { mix, rgb, type Rgb } from './types';

/** The plump, rounded parts the houses of the storybook town are put together from. */
type Random = () => number;
export const CREAM = rgb(0xfff6e4), COCOA = rgb(0x5f4636), HONEY = rgb(0xc98d55), PETALS = [0xff8fa8, 0xffc24d, 0xfffaf0, 0xf0705c, 0xc9a0ec].map(rgb);
const LEAF = [0x8fbf55, 0x7db463, 0xa6c95c].map(rgb), SHADE = rgb(0x4f8447), SUNNY = rgb(0xe4ee9a);
const dist = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

/** A round, slightly lumpy cushion of leaves, darker at the bottom and sunny on top. */
export function bush(b: Builder, x: number, z: number, y: number, r: number, random: Random, tall = 0.95, fine = true) {
  const green = LEAF[Math.floor(random() * LEAF.length)], a = random() * 6.28, around = fine ? 9 : 6, up = fine ? 5 : 3, lump = (q: number, e: number) => 1 + 0.13 * Math.sin(q * 3 + a + e * 2) * Math.cos(e * 1.2) + 0.09 * Math.sin(q * 4 - a * 2 - e * 3) * Math.cos(e);
  b.patch(Array.from({ length: up + 1 }, (_, i) => { const e = -0.5 + (i / up) * 2.0; return Array.from({ length: around + 1 }, (_, j) => { const q = j % around / around * 6.283, k = r * lump(q, e), wide = Math.cos(e) ** 0.75; return [x + Math.sin(q) * wide * k, y + (Math.sin(e) + 0.48) / 1.48 * r * 1.5 * tall * (0.7 + 0.3 * lump(q, e)), z + Math.cos(q) * wide * k] as V3; }); }), SURFACE.plain, i => i / up < 0.5 ? mix(SHADE, green, i / up * 2) : mix(green, SUNNY, (i / up - 0.5) * 0.9));
}
/** A five-petalled dot of colour. */
export function flower(b: Builder, x: number, y: number, z: number, r: number, color: Rgb) {
  const ring = (q: number, h: number, k: number): V3 => [x + Math.sin(q) * r * k, y + h * r, z + Math.cos(q) * r * k]; b.patch([0, 1, 2].map(i => Array.from({ length: 6 }, (_, j) => ring(j / 5 * 6.283, [-0.35, 0.2, 0.42][i], [0.35, 1, 0.3][i]))), SURFACE.plain, i => i === 2 ? mix(color, rgb(0xffd257), 0.65) : color);
}
/** Flowers scattered over the top of a cushion of leaves. */
export function blossoms(b: Builder, x: number, z: number, y: number, r: number, count: number, random: Random, size = 0.05, color = PETALS[Math.floor(random() * PETALS.length)]) {
  for (let k = 0; k < count; k++) { const q = random() * 6.283, e = 0.35 + random() * 0.95; flower(b, x + Math.sin(q) * Math.cos(e) * r, y + (Math.sin(e) + 0.48) / 1.48 * r * 1.42, z + Math.cos(q) * Math.cos(e) * r, size * (0.8 + random() * 0.4), color); }
}

/** The curve over an opening from its right shoulder to its left one, both included. */
export const arch = (l: number, r: number, spring: number, rise: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, k) => { const q = k / n * Math.PI; return [(l + r) / 2 + Math.cos(q) * (r - l) / 2, spring + Math.sin(q) * rise]; });
/** Closes the corners between a square opening and the arch inside it. */
export function archCorners(b: Builder, f: Frame, l: number, r: number, top: number, rise: number, d: number, surface: Surface, color: Rgb, n = 6) {
  const line = arch(l, r, top - rise, rise, n), half = n / 2, at = ([u, y]: readonly [number, number]) => f.at(u, y, d);
  b.face([f.at(r, top, d), ...line.slice(0, half + 1).reverse().map(at)], surface, color); b.face([f.at(l, top, d), ...line.slice(half).reverse().map(at)], surface, color);
}
/** A thick rounded frame round an arched opening. low: where it ends at the bottom. */
export function archFrame(b: Builder, f: Frame, l: number, r: number, low: number, top: number, rise: number, wide: number, out: number, back: number, color: Rgb, n = 6) {
  const inner: [number, number][] = [[r, low], ...arch(l, r, top - rise, rise, n), [l, low]], outer: [number, number][] = [[r + wide, low], ...arch(l - wide, r + wide, top - rise, rise + wide, n), [l - wide, low]];
  for (let k = 0; k + 1 < inner.length; k++) { const a = inner[k], c = inner[k + 1], p = outer[k], q = outer[k + 1]; b.face([f.at(a[0], a[1], out), f.at(p[0], p[1], out), f.at(q[0], q[1], out), f.at(c[0], c[1], out)], SURFACE.plain, color); b.face([f.at(p[0], p[1], out), f.at(p[0], p[1], 0), f.at(q[0], q[1], 0), f.at(q[0], q[1], out)], SURFACE.plain, color); b.face([f.at(a[0], a[1], back), f.at(a[0], a[1], out), f.at(c[0], c[1], out), f.at(c[0], c[1], back)], SURFACE.plain, mix(color, COCOA, 0.12)); }
}
/** A box full of flowers under a window; high up on a wall, where nobody comes close, with flat blossoms and fewer cushions. */
export function flowerBox(b: Builder, f: Frame, l: number, r: number, y: number, color: Rgb, random: Random, fine = true) {
  b.block(f, l, r, y - 0.26, y, 0, 0.3, SURFACE.plain, color); b.block(f, l - 0.03, r + 0.03, y - 0.06, y, 0, 0.33, SURFACE.plain, mix(color, CREAM, 0.35)); const n = Math.max(2, Math.round((r - l) / (fine ? 0.42 : 0.6))), tone = PETALS[Math.floor(random() * PETALS.length)];
  for (let k = 0; k < n; k++) {
    const p = f.at(l + (k + 0.5) / n * (r - l), 0, 0.17), s = (fine ? 0.19 : 0.24) + random() * 0.05; bush(b, p[0], p[2], y - 0.08, s, random, 0.9, false);
    if (!fine) { for (const e of [-0.12, 0.1]) { const u = l + (k + 0.5) / n * (r - l) + e, h = y + 0.05 + random() * 0.12; b.face(Array.from({ length: 5 }, (_, j) => f.at(u + Math.sin(j * -1.2566) * 0.065, h + Math.cos(j * 1.2566) * 0.065, 0.17 + s)), SURFACE.plain, tone); } continue; }
    blossoms(b, p[0], p[2], y - 0.06, s, 3, random, 0.055, tone); }
}
/** A chunky arched door of boards with a round window and a brass knob. c: middle, y0: threshold. */
export function archDoor(b: Builder, f: Frame, c: number, y0: number, half: number, top: number, color: Rgb, frame: Rgb = CREAM, back = -0.12) { archFrame(b, f, c - half, c + half, y0, top, half * 0.92, 0.16, 0.1, back, frame, 8); archLeaf(b, f, c, y0, half, top, color, back); }
/** Handcrafted arched panel door with beveled raised panels, brass kickplate, divided-light arched glass window and brass escutcheon hardware. */
export function archLeaf(b: Builder, f: Frame, c: number, y0: number, half: number, top: number, color: Rgb, back = 0) {
  const rise = half * 0.92, spring = top - rise, line = arch(c - half, c + half, spring, rise, 10);
  const pale = mix(color, CREAM, 0.24), groove = mix(color, COCOA, 0.28), brass = rgb(0xe0b965), glow = rgb(0xffe6a6);
  // Base door leaf matching exact arch silhouette.
  b.face([f.at(c - half, y0, back), f.at(c + half, y0, back), ...line.map(p => f.at(p[0], p[1], back))], SURFACE.oak, color);
  // Outer side stiles, bottom kick rail & lock rail creating real joinery depth (tucked cleanly inside arch shoulder).
  b.block(f, c - half + 0.015, c - half + 0.125, y0, spring - 0.04, back, back + 0.016, SURFACE.oak, groove, 'flr');
  b.block(f, c + half - 0.125, c + half - 0.015, y0, spring - 0.04, back, back + 0.016, SURFACE.oak, groove, 'flr');
  b.block(f, c - half + 0.015, c + half - 0.015, y0, y0 + 0.22, back, back + 0.016, SURFACE.oak, groove, 'ftb');
  b.block(f, c - half + 0.11, c + half - 0.11, y0, y0 + 0.12, back, back + 0.022, SURFACE.metal, brass, 'ftb');
  b.block(f, c - half + 0.015, c + half - 0.015, y0 + 0.96, y0 + 1.1, back, back + 0.016, SURFACE.oak, groove, 'ftb');
  // Subtle vertical plank seams between raised panels.
  for (let k = 1; k < 4; k++) {
    const u = c - half + k * half * 2 / 4, h = spring + Math.sqrt(Math.max(0, 1 - ((u - c) / half) ** 2)) * rise;
    b.panel(f, u - 0.008, u + 0.008, y0 + 0.22, h - 0.04, back + 0.005, SURFACE.plain, mix(color, COCOA, 0.2));
  }
  // Two beveled raised-molding wood panels on the lower half.
  for (const s of [-1, 1]) {
    const u0 = s < 0 ? c - half + 0.18 : c + 0.06, u1 = s < 0 ? c - 0.06 : c + half - 0.18;
    b.block(f, u0, u1, y0 + 0.28, y0 + 0.9, back, back + 0.014, SURFACE.oak, groove, 'ftblr');
    b.block(f, u0 + 0.04, u1 - 0.04, y0 + 0.32, y0 + 0.86, back + 0.014, back + 0.024, SURFACE.oak, pale, 'ftblr');
  }
  // Decorative arched window with warm sunlit glass, molded cream ring & slim brass cross mullions.
  const eye = spring - 0.04, R = half * 0.44;
  const ring = (k: number, d: number) => Array.from({ length: 16 }, (_, i) => { const q = i / 16 * 6.283; return f.at(c + Math.cos(q) * R * k, eye + Math.sin(q) * R * k, d); });
  b.face(ring(1.24, back + 0.024), SURFACE.plain, CREAM);
  b.face(ring(1.06, back + 0.028), SURFACE.metal, brass);
  b.face(ring(0.96, back + 0.03), SURFACE.glass, glow);
  b.block(f, c - 0.014, c + 0.014, eye - R * 0.95, eye + R * 0.95, back + 0.028, back + 0.042, SURFACE.metal, brass, 'flr');
  b.block(f, c - R * 0.95, c + R * 0.95, eye - 0.014, eye + 0.014, back + 0.028, back + 0.042, SURFACE.metal, brass, 'ftb');
  // Brushed brass escutcheon backplate + lever handle.
  const hx = c + half - 0.19;
  b.block(f, hx - 0.03, hx + 0.03, y0 + 0.9, y0 + 1.14, back + 0.018, back + 0.026, SURFACE.metal, brass, 'ftblr');
  b.block(f, hx - 0.12, hx + 0.015, y0 + 1.02, y0 + 1.055, back + 0.026, back + 0.072, SURFACE.metal, brass, 'ftblr');
  const k = f.at(hx, 0, back + 0.038);
  b.lathe(k[0], k[2], [[0.018, y0 + 0.93], [0.018, y0 + 0.97]], 8, SURFACE.metal, COCOA);
}

/** How a roof rises from the eaves to the ridge: gently at first and then steeply, like a hat. */
const sweep = (t: number) => t * 0.5 + t * t * 0.5;
/** Rolls of tiles along a ridge with a ball at each free end. */
function ridge(b: Builder, path: readonly V3[], r: number, color: Rgb, balls = true, sides = 8) { b.tube(path, path.map(() => r), sides, SURFACE.plain, color, true); if (balls) for (const p of [path[0], path[path.length - 1]]) ball(b, p[0], p[1] + r * 0.2, p[2], r * 1.6, color); }
export function ball(b: Builder, x: number, y: number, z: number, r: number, color: Rgb, surface: Surface = SURFACE.plain, sides = 8) { b.patch([-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map(e => Array.from({ length: sides + 1 }, (_, j) => { const q = j / sides * 6.283; return [x + Math.sin(q) * Math.cos(e) * r, y + Math.sin(e) * r, z + Math.cos(q) * Math.cos(e) * r] as V3; })), surface, color); }
/** The thick rounded border along the eaves. */
function border(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, r: number, color: Rgb, sides: number) {
  const c = 0.28, path: V3[] = []; for (const [x, z, from] of [[x1 - c, z1 - c, 0], [x1 - c, z0 + c, 1], [x0 + c, z0 + c, 2], [x0 + c, z1 - c, 3]] as const) for (let k = 0; k <= 2; k++) { const q = (from + k / 2) * Math.PI / 2; path.push([x + Math.sin(q) * c, y, z + Math.cos(q) * c]); } path.push(path[0]); b.tube(path, path.map(() => r), sides, SURFACE.plain, color);
}
/** A roof with four slopes that curve like a hat. fine: more steps in the curve, for buildings close by. */
export function hatRoof(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, color: Rgb, trim: Rgb = CREAM, fine = true, cut = 1) {
  const inset = Math.min(x1 - x0, z1 - z0) / 2 * cut, n = fine ? 5 : 2, dark = mix(color, COCOA, 0.28), levels = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, e = t * inset; return { e, y: y + 0.1 + sweep(t) * rise }; }), slope = levels.map((l, i) => i ? Math.hypot(l.e - levels[i - 1].e, l.y - levels[i - 1].y) : 0).map((_, i, a) => a.slice(0, i + 1).reduce((s, v) => s + v, 0));
  // Every side is a sheet; the pattern runs along its own eave, so rows of tiles meet at the corners.
  const side = (at: (e: number, h: number) => [V3, V3], along: 0 | 2, way: number) => { const rows = levels.map(l => at(l.e, l.y)); b.patch(rows, SURFACE.roofTile, color, (i, j) => [rows[i][j][along] * way, slope[i]]); };
  side((e, h) => [[x0 + e, h, z1 - e], [x1 - e, h, z1 - e]], 0, 1); side((e, h) => [[x1 - e, h, z1 - e], [x1 - e, h, z0 + e]], 2, -1); side((e, h) => [[x1 - e, h, z0 + e], [x0 + e, h, z0 + e]], 0, -1); side((e, h) => [[x0 + e, h, z0 + e], [x0 + e, h, z1 - e]], 2, 1);
  b.face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], SURFACE.plain, mix(trim, HONEY, 0.35)); const bold = Math.max(0.35, Math.min(1, Math.min(x1 - x0, z1 - z0) / 3.6)); border(b, x0, x1, z0, z1, y + 0.03, (fine ? 0.14 : 0.16) * bold, trim, fine ? 8 : 4);
  const top = levels[n]; if (cut < 1) { b.face([[x0 + top.e, top.y, z1 - top.e], [x1 - top.e, top.y, z1 - top.e], [x1 - top.e, top.y, z0 + top.e], [x0 + top.e, top.y, z0 + top.e]], SURFACE.concrete, trim); border(b, x0 + top.e, x1 - top.e, z0 + top.e, z1 - top.e, top.y, 0.13, dark, fine ? 6 : 4); }
  if (fine) for (const [cx, cz, sx, sz] of [[x0, z0, 1, 1], [x1, z0, -1, 1], [x1, z1, -1, -1], [x0, z1, 1, -1]]) ridge(b, levels.map(l => [cx + sx * l.e, l.y + 0.03, cz + sz * l.e] as V3), 0.1 * bold, dark, false, 6);
  if (cut === 1) { const wide = x1 - x0 > z1 - z0, a: V3 = wide ? [x0 + inset, top.y + 0.05, (z0 + z1) / 2] : [(x0 + x1) / 2, top.y + 0.05, z0 + inset], c: V3 = wide ? [x1 - inset, top.y + 0.05, (z0 + z1) / 2] : [(x0 + x1) / 2, top.y + 0.05, z1 - inset]; if (dist(a, c) > 0.2) ridge(b, [a, c], 0.15 * bold, dark, fine, fine ? 8 : 4); else if (fine) ball(b, a[0], a[1] + 0.12 * bold, a[2], 0.24 * bold, dark); }
}
/** A roof with two slopes whose cross-section is given from the front eave over the ridge to the rear eave as [z, y]. The ridge dips a little in the middle, as on old houses. */
export function saddleRoof(b: Builder, x0: number, x1: number, front: readonly (readonly [number, number])[], rear: readonly (readonly [number, number])[], color: Rgb, trim: Rgb = CREAM, fine = true, thick = 0.2, dip = 0.16) {
  const n = fine ? 7 : 2, curve = (line: readonly (readonly [number, number])[]) => { if (!fine || line.length > 2) return line; const [a, c] = line; return Array.from({ length: 6 }, (_, k) => { const t = k / 5; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * sweep(t)] as const; }); }, dark = mix(color, COCOA, 0.28), lift = (j: number) => dip * ((j / (n - 1) * 2 - 1) ** 2 - 1) * 0.8 + dip * 0.25;
  const across = (j: number) => x0 + (x1 - x0) * j / (n - 1);
  for (const [line, way] of [[curve(front), 1], [curve(rear), -1]] as const) {
    let run = 0; const v = line.map((p, i) => i ? run += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), rows = line.map(([z, y]) => Array.from({ length: n }, (_, k) => { const j = way > 0 ? k : n - 1 - k; return [across(j), y + thick + lift(j), z] as V3; })); b.patch(rows, SURFACE.roofTile, color, (i, j) => [rows[i][j][0] * way, v[i]]);
    b.patch(line.map(([z, y]) => Array.from({ length: n }, (_, k) => { const j = way > 0 ? n - 1 - k : k; return [across(j), y + lift(j), z] as V3; })), SURFACE.plain, mix(trim, HONEY, 0.35));
    // A thick roll closes the edges.
    const r = thick * 0.62, eave = line[0]; b.tube(Array.from({ length: n }, (_, j) => [across(j), eave[1] + thick / 2 + lift(j), eave[0]] as V3), Array(n).fill(r), fine ? 8 : 4, SURFACE.plain, trim, true); for (const j of [0, n - 1]) { b.tube(line.map(([z, y]) => [across(j), y + thick / 2 + lift(j), z] as V3), line.map(() => r), fine ? 8 : 4, SURFACE.plain, trim); if (fine) ball(b, across(j), eave[1] + thick / 2 + lift(j), eave[0], r * 1.15, trim); }
  }
  const [z, y] = front[front.length - 1]; ridge(b, Array.from({ length: n }, (_, j) => [across(j), y + thick + 0.04 + lift(j), z] as V3), 0.14, dark, fine, fine ? 8 : 4);
}
/** A roof whose gable looks at the street, with the pointed walls under it. x0…x1, z0…z1: the walls it covers. */
export function gableRoof(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, tiles: Rgb, surface: Surface, color: Rgb, fine = true, over = 0.42, /** An opening in the front wall: half its width and its height above the ground. */ hole?: readonly [half: number, top: number]) {
  const h = (x1 - x0) / 2, c = (x0 + x1) / 2, k = sweep(over / (h + over)), low = k * rise / (1 - k), steps = fine ? 5 : 2, line = Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return [(h + over) * (1 - t), y - low + sweep(t) * (rise + low)] as const; });
  const roof = new Builder(); saddleRoof(roof, -z1 - 0.4, -z0 + 0.3, line, line.map(p => [-p[0], p[1]] as const), tiles, CREAM, fine, 0.18, fine ? 0.1 : 0); b.append(roof, 0, c, true);
  const wall = line.slice(1).map(p => [p[0], p[1] + 0.1] as const).filter(p => p[0] < h), all = [[-h, y] as const, ...wall.map(p => [-p[0], p[1]] as const), ...wall.slice(0, -1).reverse(), [h, y] as const]; for (const f of [new Frame(x0, z1, 1, 0), new Frame(x1, z0, -1, 0)]) {
    const whole = all.map(([u, v]) => [u + h, v] as const); if (!hole || f.ux < 0) { gable(b, f, y, whole, surface, color); continue; }
    const [half, top] = hole, l = h - half, r = h + half, over = (u: number) => { const k = whole.findIndex(p => p[0] >= u), [a, c] = [whole[k - 1], whole[k]]; return a[1] + (c[1] - a[1]) * (u - a[0]) / (c[0] - a[0]); }, up = over(l);
    gable(b, f, y, [...whole.filter(p => p[0] < l), [l, up], [l, y]], surface, color); gable(b, f, y, [[r, y], [r, up], ...whole.filter(p => p[0] > r)], surface, color); gable(b, f, top, [[l, top], [l, up], ...whole.filter(p => p[0] > l && p[0] < r), [r, up], [r, top]], surface, color);
  }
}
/** A tall front whose top swings up in the shape of a bell, before a flat roof. */
export function bellGable(b: Builder, f: Frame, length: number, y: number, rise: number, surface: Surface, color: Rgb, fine = true) {
  const half = length / 2, curve: [number, number][] = [[1, 0], [1, 0.3], [0.86, 0.36], [0.72, 0.5], [0.62, 0.72], [0.44, 0.9], [0.22, 0.98], [0, 1]], line = [...curve.map(([u, v]) => [half + u * half, y + v * rise] as const), ...curve.slice(0, -1).reverse().map(([u, v]) => [half - u * half, y + v * rise] as const)];
  gable(b, f, y, line, surface, color); const back = new Frame(...([f.at(length, 0, -0.25)[0], f.at(length, 0, -0.25)[2], -f.ux, -f.uz] as [number, number, number, number])); gable(b, back, y, line, surface, color); b.tube(line.map(([u, v]) => f.at(u, v, -0.12)), line.map(() => 0.17), fine ? 8 : 4, SURFACE.plain, CREAM, true); if (!fine) return;
  const top = f.at(half, y + rise, -0.12); ball(b, top[0], top[1] + 0.32, top[2], 0.24, CREAM); const eye = y + rise * 0.52, R = Math.min(0.42, rise * 0.22), ring = (r: number, d: number) => Array.from({ length: 16 }, (_, j) => { const q = j / 16 * 6.283; return f.at(half + Math.cos(q) * r, eye + Math.sin(q) * r, d); }); b.face(ring(R, 0.03), SURFACE.glass, rgb(0x9fd3e2)); b.tube([...ring(R, 0.05), ring(R, 0.05)[0]], Array(17).fill(0.08), 6, SURFACE.plain, CREAM);
}
/** The wall under a saddle roof: from y0 up to the line of the roof, whose points run along the wall. */
export function gable(b: Builder, f: Frame, y0: number, line: readonly (readonly [number, number])[], surface: Surface, color: Rgb) { const a = line[0][0], c = line[line.length - 1][0], pts = line.map(([u, y]) => f.at(u, y, 0)); if (a < c) pts.reverse(); const foot = f.at((a + c) / 2, y0, 0); for (let k = 0; k + 1 < pts.length; k++) b.face([foot, pts[k], pts[k + 1]], surface, color); }

/** A stout chimney of big stones with a pot and a cap. */
export function chimney(b: Builder, x: number, z: number, y0: number, y1: number, color: Rgb, fine = true) {
  b.box(x - 0.36, x + 0.36, y0, y1, z - 0.32, z + 0.32, SURFACE.brick, color); b.box(x - 0.45, x + 0.45, y1, y1 + 0.16, z - 0.41, z + 0.41, SURFACE.plain, CREAM); if (fine) b.lathe(x, z, [[0.2, y1 + 0.16], [0.24, y1 + 0.3], [0.17, y1 + 0.5], [0.22, y1 + 0.56], [0.13, y1 + 0.57]], 10, SURFACE.plain, rgb(0xd87b55));
}
/** A window with its own little roof, standing out of a slope. z: its front; back: how far it reaches into the roof. facing 1 looks along +z. */
export function dormer(b: Builder, f: Frame, c: number, y: number, back: number, color: Rgb, tiles: Rgb, fine = true) {
  const h = 0.62, top = y + 1.15; b.block(f, c - h, c + h, y, top, -back, 0, SURFACE.painted, color, 'flr'); const peak = top + 0.62, face = [f.at(c - h, top, 0), f.at(c + h, top, 0), f.at(c, peak, 0)]; b.face(face, SURFACE.painted, color);
  for (const s of [-1, 1]) { const o = (u: number, v: number, d: number) => f.at(c + s * u, v, d), q = [o(h + 0.28, top - 0.18, 0.28), o(0, peak + 0.12, 0.28), o(0, peak + 0.12, -back), o(h + 0.28, top - 0.18, -back)]; b.face(s > 0 ? q : [...q].reverse(), SURFACE.plain, CREAM); b.face(s > 0 ? [...q].reverse() : q, SURFACE.roofTile, tiles); b.tube([q[0], q[1]], [0.09, 0.09], fine ? 6 : 4, SURFACE.plain, CREAM); }
  if (fine) { archFrame(b, f, c - 0.32, c + 0.32, y + 0.22, y + 1.1, 0.3, 0.1, 0.06, 0.02, CREAM); b.panel(f, c - 0.32, c + 0.32, y + 0.22, y + 0.82, 0.012, SURFACE.glass, rgb(0x9fd3e2)); b.face([f.at(c - 0.32, y + 0.8, 0.012), f.at(c + 0.32, y + 0.8, 0.012), ...arch(c - 0.32, c + 0.32, y + 0.8, 0.3, 6).slice(1, -1).map(p => f.at(p[0], p[1], 0.012))], SURFACE.glass, rgb(0x9fd3e2)); b.block(f, c - 0.025, c + 0.025, y + 0.22, y + 1.08, 0.01, 0.05, SURFACE.plain, CREAM, 'flr'); b.tube([f.at(c, peak + 0.14, 0.28), f.at(c, peak + 0.14, -back)], [0.08, 0.08], 6, SURFACE.plain, mix(tiles, COCOA, 0.28), true); }
  else b.panel(f, c - 0.35, c + 0.35, y + 0.2, y + 1.05, 0.01, SURFACE.glass, rgb(0x9fd3e2));
}
/** An onion or bell-shaped dome with a golden ball; profile heights grow with the radius. */
export function dome(b: Builder, x: number, z: number, y: number, r: number, color: Rgb, tall = 1, fine = true) {
  const line: [number, number][] = [[1.12, 0], [1.1, 0.08], [0.98, 0.22], [0.9, 0.5], [0.72, 0.85], [0.42, 1.12], [0.17, 1.32], [0.07, 1.62]]; const n = fine ? 20 : 10; b.patch(line.map(([k, h]) => Array.from({ length: n + 1 }, (_, j) => { const q = j / n * 6.283; return [x + Math.sin(q) * k * r, y + h * r * tall, z + Math.cos(q) * k * r] as V3; })), SURFACE.roofTile, color, (i, j) => [j / n * Math.round(6.283 * r / 0.9) * 0.9, line[i][1] * r * tall * 1.15]);
  const top = y + 1.62 * r * tall; ball(b, x, top + r * 0.05, z, Math.max(0.14, r * 0.09), rgb(0xf4c04e), SURFACE.metal, fine ? 10 : 6); b.tube([[x, top, z], [x, top + r * 0.5, z]], [0.05, 0.02], 5, SURFACE.metal, rgb(0xf4c04e));
}
/** A round clock face on a wall. */
export function clock(b: Builder, f: Frame, c: number, y: number, r: number, d: number, rim: Rgb) {
  const disc = (k: number, at: number, color: Rgb) => b.face(Array.from({ length: 20 }, (_, i) => { const q = i / 20 * 6.283; return f.at(c + Math.cos(q) * r * k, y + Math.sin(q) * r * k, at); }), SURFACE.plain, color); b.tube(Array.from({ length: 21 }, (_, i) => { const q = i / 20 * 6.283; return f.at(c + Math.cos(q) * r, y + Math.sin(q) * r, d); }), Array(21).fill(r * 0.12), 6, SURFACE.plain, rim); disc(1, d + 0.02, CREAM);
  for (let k = 0; k < 12; k++) { const q = k / 12 * 6.283, u = c + Math.sin(q) * r * 0.78, v = y + Math.cos(q) * r * 0.78, s = r * (k % 3 ? 0.04 : 0.07); b.panel(f, u - s, u + s, v - s, v + s, d + 0.03, SURFACE.plain, COCOA); }
  for (const [q, l, w] of [[-1.05, 0.5, 0.055], [1.05, 0.72, 0.04]]) { const dx = Math.sin(q), dy = Math.cos(q), p = (a: number, s: number) => f.at(c + dx * a * r + dy * s * r, y + dy * a * r - dx * s * r, d + 0.04); b.face([p(-0.1, w), p(-0.1, -w), p(l, -w), p(l, w)].reverse(), SURFACE.plain, COCOA); }
}
