import { Frame, type Builder, type V3 } from './builder';
import { flagpole } from './flag';
import { edges, pick, rounded, shopfront, STOREY, type Point, type Random } from './facade';
import { SURFACE } from './material';
import { asleep, box, circling, cord, dollop, drawn, entrance, GROUND, groundFloor, hat, heart, icing, lid, MARSHMALLOW, MILK, pane3, pillow, plate, PUFFY_SIGN, star, straight, terrace, type Site, type Spot } from './puffy';
import { arch, archFrame, ball, clock, COCOA, PETALS } from './story';
import { mix, randomFrom, rgb, type Rgb } from './types';

/** The rest of the city from the same sweet shop as the flats and the hotel (puffy.ts): towers with a sundae on top, a shopping centre tied with a bow, a hospital with a heart, a school between crayons.
 *  As there, walls stay inside the footprint the server knows and doors stay where they were. */
type Plain = Omit<Site, 'named'>;
type Walls = { spots: Spot[]; bay: number }[];
const SHADES = [0xffc1c8, 0xffdca6, 0xc9ead0, 0xdccbf5, 0xbfe0f7].map(rgb), ICE = [0xffa9bf, 0xffd27f, 0x9fdcc4, 0xb9a5ee, 0x93c8f2, 0xffb48f].map(rgb), GOLD = rgb(0xffcf5c), CHERRY = rgb(0xf4647c);
const level = (k: number) => k ? GROUND + (k - 1) * STOREY : 0;

/** Windows of an ordinary storey: a few with flowers low down, none of the dear details high up. */
function windows(s: Plain, walls: Walls, y: number, floor: number, pots: Rgb, open: number, tall = 1.95) {
  const { b, random } = s, fine = floor < 4; for (const { spots, bay } of walls) spots.forEach(({ f, front, x }, k) => { if (front && Math.abs(x) < open) return; const w = Math.min(bay - 1, 2); pane3(b, f, 0, y + 0.72, w, tall, SHADES[(floor * 2 + k) % 5], random, fine); if (front && floor < 7 && (k + floor) % 2 === 0) box(b, f, 0, y + 0.62, w + 0.4, pots, PETALS[(floor + k) % PETALS.length], random, fine); });
}
/** Pillows from one floor to another, one or two storeys thick, in turning colours. */
function pile(s: Plain, plan: readonly Point[], walls: Walls, from: number, to: number, thick: number, colors: readonly Rgb[], accent: Rgb, name = false) {
  const { b, near } = s; let n = 0; for (let k = from; k < to; n++) {
    const end = k === 0 ? 1 : Math.min(to, k + thick), y0 = level(k), y1 = level(end), fat = end - k > 1 ? 1.05 : 0.7, high = k > 6; pillow(b, plan, y0, y1, near ? fat : fat * 0.8, colors[n % colors.length], near ? SURFACE.plain : k ? SURFACE.farPunched : SURFACE.farStrip, near ? (high ? 7 : 10) : end - k > 1 ? 4 : 2);
    if (near) { if (end < to) cord(b, drawn(plan, fat * 0.62), y1, 0.3, MILK, high ? 5 : 7); for (let q = k; q < end; q++) if (q) windows(s, walls, level(q), q, mix(accent, MILK, 0.25), name && q === 1 ? 4.7 : 0); else groundFloor({ ...s, named: name }, walls, accent); } k = end; }
}
/** The round back of a loaf over any outline. */
function loaf(b: Builder, plan: readonly Point[], y: number, rise: number, color: Rgb, near: boolean) { const c = plan.reduce((t, p) => [t[0] + p[0] / plan.length, t[1] + p[1] / plan.length], [0, 0]), m = near ? 8 : 3; b.patch(Array.from({ length: m + 1 }, (_, i) => { const e = i / m * 1.5608, k = Math.cos(e) ** 0.55; return [...plan, plan[0]].map(p => [c[0] + (p[0] - c[0]) * k, y + Math.sin(e) * rise, c[1] + (p[1] - c[1]) * k] as V3); }), SURFACE.plain, color); }
/** The heads of cotton along a roof. */
function clouds(b: Builder, x: number, z: number, y: number, r: number, random: Random, near: boolean) { const n = Math.max(1, Math.round((x - r * 0.9) / (r * 1.05))); for (let k = -n; k <= n; k++) { const q = r * (1 - 0.4 * (Math.abs(k) / (n + 0.35)) ** 1.6) * (k ? 0.9 + random() * 0.16 : 1.04); dollop(b, k * (x - r * 0.75) / n, y + q * 0.55, (random() - 0.5) * z * 0.2, q, 0.85, MILK, near); if (k) dollop(b, (k - Math.sign(k) * 0.5) * (x - r * 0.75) / n, y + q * 0.35, (k % 2 ? 1 : -1) * z * 0.34, q * 0.7, 0.85, MILK, near); } }
/** The way in with its board. */
function door(s: Site, z: number, accent: Rgb) { entrance(s.b, z, accent, s.random, s.near); if (s.named) plate(s.b, z + 0.3, PUFFY_SIGN.y, 8.4, accent, s.near); }

/** What stands on a tower. */
function sundae(b: Builder, y: number, r: number, color: Rgb, near: boolean) { let at = y; [1, 0.78, 0.55, 0.32].forEach((k, i) => { const q = r * k; dollop(b, Math.sin(i * 2) * r * 0.05, at + q * 0.3, Math.cos(i * 2) * r * 0.05, q, 0.62, i % 2 ? mix(color, MILK, 0.35) : color, near); at += q * 0.62; }); ball(b, 0, at + r * 0.2, 0, r * 0.2, CHERRY, SURFACE.plain, near ? 14 : 6); if (near) b.tube([[0, at + r * 0.36, 0], [r * 0.05, at + r * 0.55, 0], [r * 0.17, at + r * 0.68, 0]], [0.07, 0.06, 0.05], 6, SURFACE.plain, rgb(0x86b46a)); }
function macarons(b: Builder, y: number, r: number, colors: readonly Rgb[], near: boolean) { const n = near ? 26 : 10; let at = y; [1, 0.74].forEach((k, i) => { const q = r * k, h = q * 0.34, c = colors[i]; for (const up of [0, 1]) { const o = at + up * h * 1.35; b.lathe(0, 0, up ? [[q * 1.02, o], [q, o + h * 0.3], [q * 0.86, o + h * 0.75], [q * 0.5, o + h], [0.05, o + h * 1.05]] : [[q * 0.7, o], [q * 0.95, o + h * 0.35], [q * 1.02, o + h * 0.95]], n, SURFACE.plain, c); } b.lathe(0, 0, [[q * 0.92, at + h * 0.9], [q * 0.98, at + h * 1.15], [q * 0.92, at + h * 1.4]], n, SURFACE.plain, MILK); at += h * 2.4; }); heart(b, 0, at + r * 0.62, 0, r * 0.42, CHERRY); }
/** A bear's head that sleeps, ears up. */
function bear(b: Builder, y: number, r: number, color: Rgb, near: boolean) { dollop(b, 0, y + r * 0.72, 0, r, 0.86, color, near); for (const s of [-1, 1]) { dollop(b, s * r * 0.68, y + r * 1.42, 0, r * 0.34, 1, color, near); dollop(b, s * r * 0.68, y + r * 1.42, r * 0.16, r * 0.22, 1, mix(color, rgb(0xffa9bf), 0.55), near); } dollop(b, 0, y + r * 0.52, r * 0.72, r * 0.36, 0.78, MILK, near); if (near) { ball(b, 0, y + r * 0.68, r * 1.06, r * 0.085, rgb(0x7a5148), SURFACE.plain, 12); asleep(b, y + r * 0.92, r * 0.99, r * 0.5); } }

/** Offices: a tall roll of pastel pillows in one or two steps, with something sweet on top. */
export function sundaeTower(s: Site) {
  const { b, w, d, floors, random, near } = s, look = pick(MARSHMALLOW, random), kind = Math.floor(random() * 4), first = Math.floor(random() * 4), ice = pick(ICE, random), x = w / 2, z = d / 2, steps = near ? 6 : 2, base = rounded(-x, -z, x, z, 3.5, steps), foot = Math.min(2, floors - 1) || 1, split = floors > 12 ? Math.round(floors * 0.68) : floors;
  pile(s, base, near ? straight(base, 4.2) : [], 0, foot, 1, [look.floors[first], look.floors[(first + 1) % 4]], look.accent, s.named); lid(b, drawn(base, 0.42), level(foot) - 0.05, 0.4, MILK); cord(b, drawn(base, 0.42), level(foot), 0.34, MILK, near ? 8 : 4);
  let top = level(foot), r = Math.min(x, z); const colors = [look.floors[(first + 2) % 4], mix(look.floors[(first + 2) % 4], MILK, 0.45), look.floors[(first + 3) % 4], mix(look.floors[(first + 3) % 4], MILK, 0.45)];
  for (const [from, to, by] of [[foot, split, 1.8], [split, floors, 4.2]] as const) { if (to <= from) continue; const px = x - by, pz = z - by, plan = rounded(-px, -pz, px, pz, Math.min(px, pz) * 0.7, near ? 7 : 3); pile(s, plan, near ? circling(plan, 4, () => true) : [], from, to, 2, colors, look.accent); top = level(to); r = Math.min(px, pz); lid(b, drawn(plan, 0.6), top - 0.05, 0.5, MILK); icing(b, drawn(plan, 0.35), top, near); }
  r *= 0.8; if (kind === 0) sundae(b, top + 0.2, r, ice, near); else if (kind === 1) { const tall = r * 0.95; hat(b, 0, 0, top + 0.2, r, tall, ice, near, 26); star(b, 0, top + tall + 1.3, 0, 1.25); } else if (kind === 2) bear(b, top + 0.1, r * 0.92, mix(ice, MILK, 0.25), near); else macarons(b, top + 0.3, r * 0.92, [ice, look.floors[first]], near);
  door(s, z, look.accent);
}

/** Shops with flats above: every owner has a loaf of his own. */
export function loafRow(s: Plain) {
  const { b, w, d, near } = s, units = Math.max(2, Math.round(w / 5.4)), unit = w / units, z = d / 2, order = Math.floor(s.random() * 9);
  for (let i = 0; i < units; i++) {
    // Two streams of chance: the second is only for details, so a building looks the same from afar and up close.
    const seed = Math.floor(s.random() * 1e9), random = randomFrom(seed), detail = randomFrom(seed + 1), x0 = -w / 2 + i * unit, x1 = x0 + unit, mid = (x0 + x1) / 2, floors = Math.max(2, s.floors - 1 - Math.floor(random() * 3)), look = MARSHMALLOW[(order + i) % 4], color = look.floors[(i + order) % 3], accent = mix(look.accent, ICE[(i + order) % 6], 0.35), depth = z - random() * 1.2, top = GROUND + floors * STOREY, front = new Frame(x0, depth, 1, 0), back = new Frame(x1, -z, -1, 0), plan = rounded(x0 + 0.04, -z, x1 - 0.04, depth, 1.15, near ? 4 : 1), kind = (i + order) % 4;
    b.panel(new Frame(x1, depth, 0, -1), 0, depth + z, 0, GROUND, 0, SURFACE.plain, color); b.panel(new Frame(x0, -z, 0, 1), 0, depth + z, 0, GROUND, 0, SURFACE.plain, color); b.panel(back, 0, unit, 0, GROUND, 0, SURFACE.plain, color); if (near) shopfront(b, front, 0, unit, GROUND, accent, detail, detail() < 0.85); else b.panel(front, 0, unit, 0, GROUND, 0, SURFACE.farStrip, mix(accent, color, 0.55));
    for (let k = 0; k < floors; k++) { const y = GROUND + k * STOREY; pillow(b, plan, y, y + STOREY, 0.42, k % 2 ? mix(color, MILK, 0.35) : color, SURFACE.plain, near ? 7 : 2); if (!near) { for (const f of [front, back]) b.panel(f, 1, unit - 1, y + 0.3, y + STOREY - 0.3, 0.03, SURFACE.farPunched, k % 2 ? mix(color, MILK, 0.35) : color); continue; } cord(b, drawn(plan, 0.22), y, 0.2, MILK, 6);
      const tone = PETALS[(i + k) % PETALS.length], two = kind % 2 === 1 && unit > 4.6; for (const c of two ? [unit * 0.29, unit * 0.71] : [unit / 2]) { const wide = two ? 1.25 : 1.9; pane3(b, front, c, y + 0.72, wide, 2.05, SHADES[(i + k) % 5], detail, k < 4); if (!two && (k + i) % 2 === 0) terrace(b, front, c, y + 0.6, 1.5, mix(accent, MILK, 0.5), tone, k < 3); else box(b, front, c, y + 0.62, wide + 0.4, accent, tone, detail, k < 3); } pane3(b, back, unit / 2, y + 0.72, 1.5, 1.85, SHADES[(i + k + 2) % 5], detail, false); }
    cord(b, drawn(plan, 0.2), top, 0.34, MILK, near ? 8 : 4); const inner = drawn(plan, 0.25), rise = unit * 0.42; loaf(b, inner, top, rise, kind === 2 ? MILK : accent, near);
    if (kind === 0) ball(b, mid, top + rise + 0.35, depth - unit * 0.55, 0.5, CHERRY, SURFACE.plain, near ? 12 : 5); else if (kind === 1) { const cz = -z * 0.2; b.lathe(mid + unit * 0.18, cz, [[0.42, top + rise * 0.6], [0.42, top + rise + 0.9], [0.62, top + rise + 1], [0.6, top + rise + 1.3], [0.35, top + rise + 1.4]], near ? 12 : 6, SURFACE.plain, mix(accent, MILK, 0.5)); if (near) heart(b, mid + unit * 0.18, top + rise + 2.2, cz, 0.42, rgb(0xff93a6)); } else if (kind === 2) { dollop(b, mid, top + rise * 0.7, depth - unit * 0.5, unit * 0.34, 0.85, MILK, near); dollop(b, mid - unit * 0.2, top + rise * 0.6, depth - unit * 0.95, unit * 0.26, 0.9, MILK, near); } else { const r = unit * 0.3; for (const e of [-1, 1]) b.patch(cone(mid + e * unit * 0.24, top + rise * 0.72, depth - unit * 0.5, r * 0.62, r, near ? 10 : 5), SURFACE.plain, accent); }
  }
}
/** An ear like that of a cat. */
const cone = (x: number, y: number, z: number, r: number, tall: number, n: number) => [[1, 0], [0.82, 0.45], [0.4, 0.88], [0.04, 1]].map(([k, h]) => Array.from({ length: n + 1 }, (_, j) => { const q = j / n * 6.2832; return [x + Math.sin(q) * r * k, y + h * tall, z + Math.cos(q) * r * k] as V3; }));

/** Public offices: a jelly pudding behind plump columns, a clock over the steps. */
export function jellyHall(s: Plain) {
  const { b, w, d, floors, random, near } = s, x = w / 2, z = d / 2, front = z - 4.2, body = pick([0xfff0cb, 0xffdfd0, 0xdff3e6, 0xe6dffa, 0xd9ecfb].map(rgb), random), jelly = pick(ICE, random), base = 0.9, hall = Math.min(x * 0.55, 13), columns = Math.max(4, Math.round(hall * 2 / 3.8)), top = base + floors * 4, colTop = base + Math.min(floors, 3) * 4 - 0.8, plan = rounded(-x, -z, x, front, 3.2, near ? 6 : 2), walls = near ? straight(plan, 4.4) : [];
  pillow(b, plan, 0, base, 0.1, MILK, SURFACE.plain, 2); for (let k = 0; k < floors; k++) { const y = base + k * 4; pillow(b, plan, y, y + 4, near ? 0.6 : 0.5, k % 2 ? mix(body, MILK, 0.45) : body, near ? SURFACE.plain : SURFACE.farPunched, near ? 9 : 2); if (near) { cord(b, drawn(plan, 0.35), y, 0.26, MILK, 7); windows(s, walls, y + 0.15, k, mix(jelly, MILK, 0.2), k ? 0 : 2.4, 2.2); } }
  lid(b, drawn(plan, 0.35), top, 0.5, MILK); icing(b, plan, top, near); const mid = (front - z) / 2, R = Math.min(x * 0.42, (front + z) * 0.4, 8), tall = R * 0.85; b.lathe(0, mid, [[R * 0.98, top], [R * 1.04, top + 0.9], [R * 0.98, top + 1.8]], near ? 24 : 9, SURFACE.plain, body); hat(b, 0, mid, top + 1.7, R * 1.05, tall, jelly, near, 22); ball(b, 0, top + 1.8 + tall + 0.45, mid, 0.62, GOLD, SURFACE.metal, near ? 14 : 6); for (const e of [-1, 1]) { const cx = e * (x - 3.4), q = 2.1; b.lathe(cx, mid, [[q, top], [q, top + 1]], near ? 18 : 7, SURFACE.plain, body); hat(b, cx, mid, top + 0.9, q * 1.1, q * 1.2, mix(jelly, MILK, 0.3), near, 0); }
  // The porch: a floor with rounded ends, steps, columns like candles, and a round gable.
  b.box(-hall, hall, 0, base, front, z, SURFACE.plaza, MILK); for (let k = 0; k < 5; k++) b.box(-hall + 1, hall - 1, 0, base - (k + 1) * 0.15, z + k * 0.36, z + (k + 1) * 0.36, SURFACE.plaza, MILK);
  for (let k = 0; k < columns; k++) { const c = -hall + 0.95 + k * (hall * 2 - 1.9) / (columns - 1); b.lathe(c, z - 0.85, near ? [[0.72, base], [0.76, base + 0.3], [0.52, base + 0.62], [0.58, base + (colTop - base) * 0.5], [0.5, colTop - 0.7], [0.78, colTop - 0.28], [0.74, colTop]] : [[0.6, base], [0.55, colTop]], near ? 16 : 6, SURFACE.plain, k % 2 ? MILK : mix(jelly, MILK, 0.72)); }
  b.box(-hall - 0.2, hall + 0.2, colTop, colTop + 1.1, front - 0.2, z, SURFACE.plain, body, 'ftblrk'); const f = new Frame(0, z, 1, 0), n = near ? 20 : 8, h = hall * 0.46, line = arch(-hall - 0.2, hall + 0.2, colTop + 1.1, h, n).reverse(), back = front - 0.6 - z; b.face([...line].reverse().map(p => f.at(p[0], p[1], 0)), SURFACE.plain, mix(body, MILK, 0.3)); b.patch([line.map(p => f.at(p[0], p[1], 0)), line.map(p => f.at(p[0], p[1], back))], SURFACE.plain, jelly); const rim = line.map(p => f.at(p[0], p[1], 0.02)); b.tube(rim, rim.map(() => 0.36), near ? 8 : 4, SURFACE.plain, MILK); b.tube([f.at(-hall - 0.3, colTop + 1.12, 0), f.at(hall + 0.3, colTop + 1.12, 0)], [0.24, 0.24], near ? 8 : 4, SURFACE.plain, MILK); clock(b, f, 0, colTop + 1.1 + h * 0.48, Math.min(1.7, h * 0.33), 0.06, jelly);
  const g = new Frame(0, front, 1, 0), y1 = base + 3.3; archFrame(b, g, -1.5, 1.5, base, y1, 1.3, 0.34, 0.28, -0.15, MILK, near ? 12 : 6); b.face([g.at(-1.5, base, 0.06), g.at(1.5, base, 0.06), ...arch(-1.5, 1.5, y1 - 1.3, 1.3, near ? 12 : 6).map(p => g.at(p[0], p[1], 0.06))], SURFACE.plain, mix(jelly, COCOA, 0.18)); if (near) { b.block(g, -0.03, 0.03, base, y1, 0.06, 0.1, SURFACE.plain, mix(jelly, COCOA, 0.45), 'flr'); for (const e of [-1, 1]) { const p = g.at(e * 0.24, base + 1.1, 0.15); ball(b, p[0], p[1], p[2], 0.09, GOLD, SURFACE.metal, 10); } }
  flagpole(b, x - 1.5, z - 1, 0);
}

/** The hospital: white pillows with mint cords, a cloud on the roof and a heart with a cross. */
export function heartHospital(s: Site) {
  const { b, w, d, floors, random, near } = s, x = w / 2, z = d / 2, mint = rgb(0x6cc7b4), plan = rounded(-x, -z, x, z, 4, near ? 7 : 2), top = level(floors);
  pile(s, plan, near ? straight(plan, 4) : [], 0, floors, floors > 5 ? 2 : 1, [rgb(0xd3f0e8), rgb(0xfffaf3), rgb(0xffe3e6), rgb(0xfffaf3)], mint, s.named); lid(b, drawn(plan, 0.55), top - 0.05, 0.6, MILK); cord(b, drawn(plan, 0.5), top, 0.4, mix(mint, MILK, 0.35), near ? 8 : 4); clouds(b, x - 0.8, z, top, Math.min(4.6, z * 0.5), random, near);
  const y = top + 3.6, r = 3.6; b.tube([[0, top, z - 1.6], [0, y, z - 1.6]], [0.5, 0.4], 8, SURFACE.plain, MILK); heart(b, 0, y, z - 1.1, r, rgb(0xff8fa3)); const f = new Frame(0, z - 1.1, 1, 0); for (const [a, c, e, g] of [[-0.42, 0.42, -1.35, 1.35], [-1.35, 1.35, -0.42, 0.42]]) b.block(f, a, c, y + 0.45 + e, y + 0.45 + g, 0.6, r * 0.32 + 0.16, SURFACE.plain, MILK); door(s, z, mint);
}

/** The school: butter-yellow between two giant crayons, a clock under a red hat. */
export function crayonSchool(s: Site) {
  const { b, w, d, floors, near } = s, x = w / 2, z = d / 2, red = rgb(0xf4806e), plan = rounded(-x, -z, x, z, 3, near ? 6 : 2), top = level(floors), R = Math.min(1.9, x * 0.13);
  pile(s, plan, near ? straight(plan, 4).map(o => ({ ...o, spots: o.spots.filter(p => !p.front || Math.abs(p.x) < x - R * 2 - 1.2) })) : [], 0, floors, 1, [rgb(0xffe9a8), rgb(0xfff4cf), rgb(0xffdcb0), rgb(0xfff4cf)], red, s.named); lid(b, drawn(plan, 0.42), top - 0.05, 0.5, MILK); icing(b, drawn(plan, 0.2), top, near);
  [0x7cbcf0, 0x86cf9a].map(rgb).forEach((c, k) => { const cx = (k ? 1 : -1) * (x - R - 0.15), cz = z - R - 0.1, h = top + 2.2, n = near ? 20 : 8; b.lathe(cx, cz, [[R, 0], [R, h]], n, SURFACE.plain, c); for (const y of [1, h - 1.4]) b.lathe(cx, cz, [[R * 1.04, y], [R * 1.06, y + 0.25], [R * 1.04, y + 0.5]], n, SURFACE.plain, MILK); b.lathe(cx, cz, [[R * 1.02, h], [R * 0.98, h + 0.3], [R * 0.45, h + R * 1.5], [R * 0.42, h + R * 1.6]], n, SURFACE.plain, rgb(0xffe6c9)); b.lathe(cx, cz, [[R * 0.44, h + R * 1.5], [R * 0.36, h + R * 1.95], [0.05, h + R * 2.2]], n, SURFACE.plain, c); if (near) heart(b, cx, h * 0.55, cz + R * 0.86, 0.6, MILK); });
  const q = 3, tower = rounded(-q, -q, q, q, 1.4, near ? 6 : 2), y = top + 0.2; pillow(b, tower, y, y + 4.6, 0.4, rgb(0xfff4cf), SURFACE.plain, near ? 9 : 2); clock(b, new Frame(0, q, 1, 0), 0, y + 2.4, 1.45, 0.08, red); cord(b, drawn(tower, 0.15), y + 4.6, 0.32, MILK, near ? 8 : 4); hat(b, 0, 0, y + 4.6, q * 1.08, q * 1.05, red, near, 14); ball(b, 0, y + 4.8 + q * 1.05, 0, 0.42, GOLD, SURFACE.metal, near ? 12 : 5); door(s, z, red); flagpole(b, x * 0.55, z + 3, 0);
}

/** The shopping centre: a present, with a bow as wide as the roof. */
export function giftMall(s: Site) {
  const { b, w, d, floors, near } = s, x = w / 2, z = d / 2, rose = rgb(0xf58aa5), plan = rounded(-x, -z, x, z, 7, near ? 9 : 3), top = level(floors);
  pile(s, plan, near ? circling(plan, 4.6, () => true) : [], 0, floors, 1, [rgb(0xffd3dc), rgb(0xfff2dc), rgb(0xffdfe5), rgb(0xfff2dc)], rose, s.named); const lidded = drawn(plan, 0.1); pillow(b, lidded, top - 0.1, top + 1.5, 0.35, mix(rose, MILK, 0.35), SURFACE.plain, near ? 7 : 2); lid(b, drawn(plan, 0.45), top + 1.45, 0.7, mix(rose, MILK, 0.55)); if (near) for (const { frame, length } of edges(lidded)) for (let u = 0.6; u < length; u += 1.6) { const p = frame.at(u, 0, 0.02); ball(b, p[0], top + 0.7, p[2], 0.26, MILK, SURFACE.plain, 7); }
  // Ribbons over the lid, two loops, two ends and the knot.
  const y = top + 2.25, r = Math.min(x, z) * 0.36; b.tube([[-x + 0.6, top + 1.5, 0], [-x * 0.6, y - 0.1, 0], [x * 0.6, y - 0.1, 0], [x - 0.6, top + 1.5, 0]], [0.8, 0.8, 0.8, 0.8], near ? 10 : 5, SURFACE.plain, GOLD); b.tube([[0, top + 1.5, -z + 0.6], [0, y - 0.1, -z * 0.6], [0, y - 0.1, z * 0.6], [0, top + 1.5, z - 0.6]], [0.8, 0.8, 0.8, 0.8], near ? 10 : 5, SURFACE.plain, GOLD);
  for (const e of [-1, 1]) { const n = near ? 20 : 8, loop = Array.from({ length: n + 1 }, (_, k) => { const t = k / n * Math.PI * 2; return [e * (1 - Math.cos(t)) * r * 0.75, y + 0.9 + Math.sin(t) * r * 0.42 + (1 - Math.cos(t)) * r * 0.24, 0] as V3; }); b.tube(loop, loop.map((_, k) => r * (0.15 + 0.1 * Math.sin(k / n * Math.PI))), near ? 12 : 5, SURFACE.plain, GOLD); b.tube([[0, y + 0.8, 0], [e * r * 0.5, y + 0.9, r * 0.55], [e * r * 0.8, y + 0.4, r * 1.25]], [r * 0.12, r * 0.15, r * 0.19], near ? 10 : 5, SURFACE.plain, mix(GOLD, rgb(0xffb04a), 0.4), true); } dollop(b, 0, y + 0.9, 0, r * 0.32, 0.95, mix(GOLD, rgb(0xffb04a), 0.3), near); door(s, z, rose);
}

/** The casino: lilac cake with rows of lamps, a star and a hat full of sprinkles. */
export function partyCasino(s: Site) {
  const { b, w, d, floors, near } = s, x = w / 2, z = d / 2, plum = rgb(0xb87be0), plan = rounded(-x, -z, x, z, 6, near ? 9 : 3), top = level(floors), R = Math.min(x, z) * 0.62, tall = R * 0.7;
  pile(s, plan, near ? circling(plan, 4.4, () => true) : [], 0, floors, 1, [rgb(0xe3cff8), rgb(0xffdcea), rgb(0xd9d6fb)], plum, s.named); lid(b, drawn(plan, 0.42), top - 0.05, 0.5, MILK); icing(b, drawn(plan, 0.2), top, near); hat(b, 0, 0, top + 0.3, R, tall, rgb(0xf58fb5), near, 40); star(b, 0, top + tall + 2, 0, 1.7);
  for (let k = near ? 1 : floors; k <= floors; k++) for (const { frame, length } of edges(plan)) { const n = Math.round(length / (near ? 1.3 : 2.6)); for (let i = 0; i < n; i++) { const p = frame.at((i + 0.5) / n * length, 0, 0.12); ball(b, p[0], level(k) + (k === floors ? 0.35 : 0), p[2], near ? 0.17 : 0.24, i % 2 ? rgb(0xffe08a) : rgb(0xffc0d4), SURFACE.lamp, near ? 7 : 3); } }
  for (const [u, r] of [[-4.6, 0.95], [0, 1.6], [4.6, 0.95]]) { star(b, u, top + 1.2 + r, z - 0.6, r); b.tube([[u, top, z - 0.6], [u, top + 1.3, z - 0.6]], [0.14, 0.12], 6, SURFACE.plain, MILK); } door(s, z, plum);
}

/** Works: loaves side by side, a chimney that puffs cotton. */
export function breadWorks(s: Plain) {
  const { b, w, d, floors, random, near } = s, x = w / 2, z = d / 2, h = 5 + floors * 1.5, look = pick(MARSHMALLOW, random), spans = Math.max(1, Math.round(w / 13)), span = w / spans;
  for (let i = 0; i < spans; i++) {
    const a = -x + i * span, c = (a + a + span) / 2, plan = rounded(a + 0.05, -z, a + span - 0.05, z, 2, near ? 6 : 2), color = look.floors[i % 4], f = new Frame(c, z, 1, 0), g = Math.min(2.3, span * 0.28), accent = i % 2 ? mix(look.accent, GOLD, 0.45) : look.accent; pillow(b, plan, 0, h, 0.7, color, SURFACE.plain, near ? 12 : 3); cord(b, drawn(plan, 0.4), h, 0.38, MILK, near ? 8 : 4); loaf(b, drawn(plan, 0.45), h, span * 0.3, mix(accent, MILK, 0.2), near);
    archFrame(b, f, -g, g, 0, 4.4, 1.5, 0.36, 0.3, -0.15, MILK, near ? 12 : 6); b.face([f.at(-g, 0, 0.06), f.at(g, 0, 0.06), ...arch(-g, g, 2.9, 1.5, near ? 12 : 6).map(p => f.at(p[0], p[1], 0.06))], SURFACE.plain, accent); if (!near) continue; b.block(f, -0.04, 0.04, 0, 4.4, 0.06, 0.11, SURFACE.plain, mix(accent, COCOA, 0.3), 'flr'); for (const e of [-1, 1]) { heart(b, c + e * g * 0.5, 2.3, z + 0.1, 0.42, MILK); if (span > 9) pane3(b, f, e * span * 0.36, 1.2, 1.6, 2.1, SHADES[(i + e + 5) % 5], random, true); } for (const { spots } of straight(plan, 4.6)) spots.forEach((p, k) => { if (!p.front) pane3(b, p.f, 0, 1.6, 1.8, 2.2, SHADES[k % 5], random, false); });
  }
  const cx = x - 2.4, cz = -z + 2.6, y = h + span * 0.3 + 3; b.lathe(cx, cz, [[0.95, h * 0.8], [0.8, y], [1.05, y + 0.1], [1.05, y + 0.5], [0.7, y + 0.6]], near ? 18 : 7, SURFACE.plain, mix(look.accent, MILK, 0.45)); dollop(b, cx + 0.3, y + 1.6, cz, 1, 0.85, MILK, near); dollop(b, cx + 1.3, y + 2.9, cz, 0.7, 0.85, MILK, near);
}

/** A pastel back with two heaps of cotton for the long flat roofs of the stations. */
export function softRoof(b: Builder, r: { x0: number; x1: number; z0: number; z1: number }, y: number, color: Rgb) {
  const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, x = (r.x1 - r.x0) / 2, z = (r.z1 - r.z0) / 2, plan = rounded(r.x0 + 0.15, r.z0 + 0.15, r.x1 - 0.15, r.z1 - 0.15, 2.1, 6), q = Math.min(2.2, z * 0.4); cord(b, plan, y, 0.32, MILK, 8); loaf(b, plan, y, 1.3, color, true);
  for (const e of [-1, 1]) for (const [u, v, k] of [[0.66, 0, 1], [0.66 - q * 0.95 / x, 0.12, 0.72], [0.66 + q * 0.9 / x, -0.1, 0.66]]) dollop(b, cx + e * x * u, y + 1 + q * k * 0.4, cz + z * v, q * k, 0.85, MILK, true);
}
