import { Builder, FLAT, Frame } from './builder';
import { HOME_ROOFS, PORCH } from './cottage';
import { home } from './homes';
import { nightbar } from './nightbar';
import { cottageYard } from './yard';
import { house } from './houses';
import { SURFACE, type Surface } from './material';
import { curtain, DARK, edges, flatRoof, pane, pick, rectangle, roofPlant, rounded, shopfront, shrub, STONE, STOREY, wall, WHITE, type Point, type Random, type WallStyle } from './facade';
import { archCorners, archDoor, archFrame, ball, bellGable, chimney, clock, COCOA, dome, dormer, gableRoof, hatRoof, HONEY } from './story';
import { buildSite, garden, lane, localBounds, yard, type Stage } from './sites';
import { mix, randomFrom, rgb, standing, type Lot, type Rgb } from './types';

/** near = full detail, built only around the player; far = the same shape with windows computed in the shader. */
export interface Site { b: Builder; w: number; d: number; floors: number; random: Random; near: boolean }
export const GROUND_STOREY = 4.2;
export const PAINT = [0xffeec4, 0xffd9ba, 0xd3edd0, 0xfff7e6, 0xc8e5f0, 0xfbcfc6, 0xe2d5f0, 0xe0ecb8, 0xffe0a6].map(rgb), ACCENT = [0xe2604a, 0x3f9d9d, 0x64a65c, 0xf0a63c, 0x5b86c7, 0xc75f86, 0x9a6a45].map(rgb), ROOF = [0xe0704c, 0xc9584a, 0x5d9aa8, 0xe8964c, 0x8f79b0].map(rgb);

export const farWall = (s: Site, plan: readonly Point[], y0: number, y1: number, surface: Surface, color: Rgb) => { for (const { frame, length } of edges(plan)) s.b.panel(frame, 0, length, y0, y1, 0, surface, color); };

/** A tall pastel house in two or three steps, crowned by a dome or a hat with turrets. */
function tower(s: Site) {
  const { b, w, d, random, near } = s, x = w / 2, z = d / 2, style = Math.floor(random() * 4), body = pick(PAINT, random), accent = pick(ACCENT, random), tiles = pick(ROOF, random), tint = pick([0x9fd3e2, 0xa6dccd, 0xa9c8ec].map(rgb), random), round = style === 0 || style === 2;
  const podium = 2, baseTop = GROUND_STOREY + (podium - 1) * STOREY, inset = 2.2, upper = Math.max(3, s.floors - podium), stone = mix(body, WHITE, 0.45);
  const base = rectangle(-x, -z, x, z), shaft = (i: number) => style === 0 ? rounded(-x + i, -z + i, x - i, z - i, 5, 6) : style === 1 ? rounded(-x + i, -z + i, x - i, z - i, 4, 1) : style === 2 ? rounded(-x + i, -z + i, x - i, z - i, Math.min(x, z) * 0.55, 8) : rounded(-x + i, -z + i, x - i, z - i, 1.2, 3);
  const split = upper > 10 ? Math.round(upper * (0.62 + random() * 0.15)) : upper, tiers: [number, number, number][] = [[0, split, inset]];
  if (split < upper) tiers.push([split, upper, inset + 3]);
  if (near) {
    edges(base).forEach(({ frame, length }, k) => {
      const bays = Math.max(2, Math.round(length / 6)), bay = length / bays;
      for (let i = 0; i < bays; i++) shopfrontLobby(b, frame, i * bay, (i + 1) * bay, stone, random, k === 0 && i === bays >> 1, accent);
      b.block(frame, -0.1, length + 0.1, GROUND_STOREY - 0.25, GROUND_STOREY + 0.1, 0, 0.35, SURFACE.plain, WHITE);
      wall(b, frame, length, GROUND_STOREY, podium - 1, { surface: SURFACE.painted, color: stone, bay: 3, width: 1.7, sill: 0.8, head: 2.7, trim: WHITE, flowers: 0.6 }, random);
    });
    // Entrance canopy.
    hatRoof(b, -4.2, 4.2, z - 0.6, z + 2.4, 3.3, 1.3, tiles, WHITE); for (const c of [-3.6, 3.6]) b.lathe(c, z + 1.9, [[0.3, 0], [0.32, 0.3], [0.17, 0.6], [0.15, 2.9], [0.27, 3.3]], 12, SURFACE.plain, WHITE);
  } else farWall(s, base, 0, baseTop, SURFACE.farPunched, stone);
  flatRoof(b, base, baseTop, SURFACE.painted, stone, 0.6); if (near) for (const { frame, length } of edges(base)) for (let u = 1.4; u < length - 1; u += 2.6) { const p = frame.at(u, 0, -1.1); shrub(b, p[0], p[2], baseTop + 0.05, 0.75, random, 5); }
  tiers.forEach(([from, to, i], n) => {
    const y0 = baseTop + from * STOREY, y1 = baseTop + to * STOREY, plan = shaft(i), last = n === tiers.length - 1, paint = n ? mix(body, WHITE, 0.4) : body;
    if (near) { for (const { frame, length } of edges(plan)) curtain(b, frame, length, y0, to - from, paint, WHITE, 0.16, random, tint); for (let k = from + 4; k < to; k += 4) for (const { frame, length } of edges(plan)) b.block(frame, -0.06, length + 0.06, baseTop + k * STOREY - 0.14, baseTop + k * STOREY + 0.2, 0, 0.28, SURFACE.plain, mix(accent, WHITE, 0.55), 'ftb'); }
    else farWall(s, plan, y0, y1, SURFACE.farCurtain, paint);
    if (!last) { flatRoof(b, plan, y1, SURFACE.painted, paint, 1); if (near) for (const { frame, length } of edges(plan)) for (let u = 1.2; u < length - 0.8; u += 2.4) { const p = frame.at(u, 0, -1.2); shrub(b, p[0], p[2], y1 + 0.05, 0.8, random, 5); } return; }
    const a = x - i, c = z - i, r = Math.min(a, c);
    if (round) { flatRoof(b, plan, y1, SURFACE.painted, paint, 0.9); const R = r * 0.62, drum = Array.from({ length: 16 }, (_, k) => { const q = k / 16 * 6.283; return [Math.sin(q) * R, Math.cos(q) * R] as const; }); for (const { frame, length } of edges(drum)) { b.panel(frame, 0, length, y1, y1 + 3.2, 0, SURFACE.painted, WHITE); if (near && length > 1.4) { archFrame(b, frame, length / 2 - 0.42, length / 2 + 0.42, y1 + 1, y1 + 2.6, 0.42, 0.12, 0.08, 0.02, paint); b.panel(frame, length / 2 - 0.42, length / 2 + 0.42, y1 + 1, y1 + 2.45, 0.015, SURFACE.glass, tint); } } dome(b, 0, 0, y1 + 3.1, R * 1.04, tiles, 1, near); }
    else { hatRoof(b, -a - 0.7, a + 0.7, -c - 0.7, c + 0.7, y1, r * 0.95, tiles, WHITE, near); if (near) for (const [f, u] of [[new Frame(-a, c - 0.2, 1, 0), a], [new Frame(a, c, 0, -1), c], [new Frame(a, -c + 0.2, -1, 0), a], [new Frame(-a, -c, 0, 1), c]] as const) dormer(b, f, u, y1 + 0.3, 2.6, paint, tiles); for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.lathe(sx * a, sz * c, [[0.9, y1 - 2.2], [1.35, y1 - 1.2], [1.35, y1 + 2.2]], near ? 14 : 7, SURFACE.painted, WHITE); dome(b, sx * a, sz * c, y1 + 2.1, 1.4, tiles, 1.25, near); } }
  });
}
/** One bay of a ground floor: a big arched window, or the entrance. */
function shopfrontLobby(b: Builder, f: Frame, u0: number, u1: number, stone: Rgb, random: Random, entrance: boolean, accent = HONEY) {
  const h = GROUND_STOREY - 0.25, l = u0 + 0.55, r = u1 - 0.55, top = 3.45, rise = Math.min(0.9, (r - l) * 0.3), low = entrance ? 0 : 0.5; b.panel(f, u0, l, 0, h, 0, SURFACE.painted, stone); b.panel(f, r, u1, 0, h, 0, SURFACE.painted, stone); b.panel(f, l, r, top, h, 0, SURFACE.painted, stone); if (low) b.panel(f, l, r, 0, low, 0, SURFACE.painted, stone);
  archCorners(b, f, l, r, top, rise, 0, SURFACE.painted, stone, 8); b.panel(f, l, r, low, top, -0.2, SURFACE.glass, entrance ? rgb(0xffdf9e) : pane(random)); archFrame(b, f, l, r, low, top, rise, 0.16, 0.12, -0.2, WHITE, 8); if (low) b.block(f, l - 0.25, r + 0.25, low - 0.14, low, -0.2, 0.2, SURFACE.plain, WHITE, 'ftblr');
  const n = Math.max(2, Math.round((r - l) / 1.4)), spring = top - rise; for (let k = 1; k < n; k++) { const u = l + (r - l) * k / n; b.block(f, u - 0.04, u + 0.04, low, top - 0.05, -0.2, -0.1, SURFACE.plain, WHITE, 'flr'); } b.block(f, l, r, spring - 0.05, spring + 0.05, -0.2, -0.1, SURFACE.plain, WHITE, 'ftb');
  if (entrance) { const c = (u0 + u1) / 2; for (const s of [-1, 1]) { b.block(f, Math.min(c + s * 0.03, c + s * 0.95), Math.max(c + s * 0.03, c + s * 0.95), 0, spring - 0.05, -0.19, -0.12, SURFACE.plain, accent); b.panel(f, Math.min(c + s * 0.2, c + s * 0.78), Math.max(c + s * 0.2, c + s * 0.78), 0.8, spring - 0.3, -0.115, SURFACE.glass, rgb(0xffdf9e)); b.block(f, c + s * 0.12 - 0.02, c + s * 0.12 + 0.02, 0.9, 1.3, -0.12, -0.05, SURFACE.metal, rgb(0xf0bf4c)); } }
}

/** A row of narrow, individually owned houses with shops below, each with its own height, colour, roof and details. */
function shophouses(s: Site) {
  const { b, w, d, near } = s, units = Math.max(2, Math.round(w / 5.4)), unit = w / units, z = d / 2; let before = -1;
  for (let i = 0; i < units; i++) {
    // Two streams of chance: the second is only for details, so a building looks the same from afar and up close.
    const seed = Math.floor(s.random() * 1e9), random = randomFrom(seed), detail = randomFrom(seed + 1), x0 = -w / 2 + i * unit, x1 = x0 + unit, floors = Math.max(2, s.floors - 1 - Math.floor(random() * 3)), color = pick(PAINT, random), accent = pick(ACCENT, random), tiles = pick(ROOF, random), depth = z - random() * 1.2, top = GROUND_STOREY + floors * STOREY, front = new Frame(x0, depth, 1, 0), back = new Frame(x1, -z, -1, 0), surface = random() < 0.2 ? SURFACE.brick : SURFACE.painted, body = surface === SURFACE.brick ? rgb(0xeeb193) : color; let kind = Math.floor(random() * 4); if (kind === before) kind = (kind + 1) % 4; before = kind;
    const style: WallStyle = { surface, color: body, bay: unit / (random() < 0.5 ? 1 : 2), width: random() < 0.4 ? 2 : 1.3, sill: 0.85, head: 2.65, trim: WHITE, balcony: 0.45, ac: 0.3, shutters: random() < 0.5 ? accent : undefined, flowers: 0.45 };
    if (near) {
      shopfront(b, front, 0, unit, GROUND_STOREY, accent, detail, detail() < 0.8); wall(b, front, unit, GROUND_STOREY, floors, style, detail);
      wall(b, back, unit, 0, 1, { ...style, balcony: 0, shutters: undefined }, detail, GROUND_STOREY); wall(b, back, unit, GROUND_STOREY, floors, { ...style, balcony: 0.2, shutters: undefined }, detail);
      b.block(front, 0, unit, GROUND_STOREY - 0.06, GROUND_STOREY + 0.14, 0, 0.3, SURFACE.plain, WHITE); if (kind !== 0) b.block(front, 0, unit, top - 0.26, top, 0, 0.26, SURFACE.plain, WHITE); for (const k of [0, unit - 0.26]) b.block(front, k, k + 0.26, GROUND_STOREY, top, 0, 0.09, SURFACE.plain, WHITE, 'flr');
    } else { b.panel(front, 0, unit, 0, GROUND_STOREY, 0, SURFACE.farStrip, mix(accent, body, 0.55)); for (const f of [front, back]) b.panel(f, 0, unit, GROUND_STOREY, top, 0, SURFACE.farPunched, body); }
    // The side walls carry no windows, near or far.
    b.panel(new Frame(x1, depth, 0, -1), 0, depth + z, 0, top, 0, surface, mix(body, DARK, 0.06)); b.panel(new Frame(x0, -z, 0, 1), 0, depth + z, 0, top, 0, surface, mix(body, DARK, 0.06));
    if (kind === 0) { gableRoof(b, x0, x1, -z, depth, top, unit * 0.62, tiles, surface, body, near, 0.12); if (near) { const eye = top + unit * 0.22, l = unit / 2 - 0.42, r = unit / 2 + 0.42; archFrame(b, front, l, r, eye - 0.6, eye + 0.62, 0.42, 0.12, 0.08, 0.01, WHITE); b.panel(front, l, r, eye - 0.6, eye + 0.5, 0.012, SURFACE.glass, rgb(0x9fd3e2)); } }
    else if (kind === 1) { hatRoof(b, x0 + 0.08, x1 - 0.08, -z - 0.4, depth + 0.5, top, 2.9, tiles, WHITE, near); if (near) dormer(b, new Frame(x0, depth - 0.35, 1, 0), unit / 2, top + 0.3, 1.9, body, tiles); }
    else if (kind === 2) { flatRoof(b, rectangle(x0, -z, x1, depth - 0.05), top, surface, body, 0.7); bellGable(b, front, unit, top, 2.3, surface, body, near); roofPlant(b, x0 + 0.4, -z + 0.4, x1 - 0.4, depth - 0.4, top, random, tiles); }
    else { hatRoof(b, x0 + 0.08, x1 - 0.08, -z - 0.3, depth + 0.4, top, 2.6, tiles, WHITE, near, 0.45); if (near) for (const u of [unit * 0.28, unit * 0.72]) dormer(b, new Frame(x0, depth - 0.1, 1, 0), u, top + 0.3, 1.3, body, tiles); }
    if (near && kind !== 2 && detail() < 0.6) chimney(b, x0 + unit * 0.5, -z + (depth + z) * 0.25, top + 0.5, top + 3.4, rgb(0xeeb193), true);
  }
}

/** A long house of many flats that reads as a row of coloured fronts under one tiled roof with dormers. */
function apartment(s: Site) {
  const { b, w, d, floors, random, near } = s, x = w / 2, z = d / 2, first = Math.floor(random() * PAINT.length), colors = [0, 1, 2].map(k => PAINT[(first + k * 2) % PAINT.length]), tiles = pick(ROOF, random), top = GROUND_STOREY + (floors - 1) * STOREY, plan = rectangle(-x, -z, x, z), rise = 3.8;
  edges(plan).forEach(({ frame, length }, k) => {
    if (near) {
      if (k === 0) { const n = Math.max(3, Math.round(length / 6)), u = length / n; for (let i = 0; i < n; i++) i === n >> 1 ? shopfrontLobby(b, frame, i * u, (i + 1) * u, WHITE, random, true) : shopfront(b, frame, i * u, (i + 1) * u, GROUND_STOREY - 0.25, pick(ACCENT, random), random); }
      else wall(b, frame, length, 0, 1, { surface: SURFACE.painted, color: STONE, bay: 4, width: 1.7, sill: 1.2, head: 3, trim: WHITE }, random, GROUND_STOREY - 0.25);
      b.block(frame, 0, length, GROUND_STOREY - 0.25, GROUND_STOREY, 0, 0.3, SURFACE.plain, WHITE);
    }
    // Colour changes every few bays, so the block reads as several staircases.
    const strips = k % 2 ? 1 : Math.max(3, Math.round(length / 11)), u = length / strips;
    for (let i = 0; i < strips; i++) {
      const start = frame.at(i * u, 0, 0), part = new Frame(start[0], start[2], frame.ux, frame.uz), color = colors[k % 2 ? 1 : i % 3];
      if (!near) { b.panel(part, 0, u, GROUND_STOREY, top, 0, SURFACE.farPunched, color); continue; }
      wall(b, part, u, GROUND_STOREY, floors - 1, { surface: SURFACE.painted, color, bay: 3.6, width: 1.7, sill: 0.9, head: 2.65, trim: WHITE, balcony: i % 2 || k % 2 ? 0 : 0.7, ac: 0.25, flowers: 0.3, shutters: i % 3 === 1 ? tiles : undefined }, random); if (strips > 1) b.block(part, -0.17, 0.17, GROUND_STOREY, top, 0, 0.2, SURFACE.plain, WHITE, 'flr'); if (k % 2 === 0) for (const q of [0.28, 0.72]) dormer(b, part, u * q, top + 0.35, 2.2, color, tiles);
    }
  });
  if (!near) farWall(s, plan, 0, GROUND_STOREY, SURFACE.farStrip, STONE);
  hatRoof(b, -x - 0.6, x + 0.6, -z - 0.6, z + 0.6, top, rise, tiles, WHITE, near, 0.3); const e = Math.min(x, z) * 0.3; roofPlant(b, -x + e, -z + e, 0, z - e, top + 0.1 + rise, random, tiles); roofPlant(b, 0, -z + e, x - e, z - e, top + 0.1 + rise, random, tiles);
}

/** Public buildings: a cream hall with plump columns, a clock in the gable, steps and a small dome. */
function civic(s: Site) {
  const { b, w, d, floors, random, near } = s, x = w / 2, z = d / 2, front = z - 4.2, stone = pick([rgb(0xffefd0), rgb(0xffe6c8), rgb(0xfff6e4)], random), tiles = pick(ROOF, random), base = 0.9, top = base + floors * 4, plan = rectangle(-x, -z, x, front), hall = Math.min(x * 0.55, 13), columns = Math.max(4, Math.round(hall * 2 / 3.6)), colTop = base + Math.min(floors, 3) * 4 - 0.8;
  b.box(-x, x, 0, base, -z, front, SURFACE.sidewalk, WHITE, 'flr' + 'k');
  if (near) edges(plan).forEach(({ frame, length }) => { wall(b, frame, length, base, floors, { surface: SURFACE.painted, color: stone, bay: 3.8, width: 1.6, sill: 0.9, head: 3.1, trim: WHITE, flowers: 0.4 }, random, 4); for (let k = 1; k <= floors; k++) b.block(frame, -0.15, length + 0.15, base + k * 4 - 0.3, base + k * 4 - 0.05, 0, k === floors ? 0.5 : 0.16, SURFACE.plain, WHITE); });
  else farWall(s, plan, base, top, SURFACE.farPunched, stone);
  hatRoof(b, -x - 0.7, x + 0.7, -z - 0.7, front + 0.7, top, Math.min(5, z * 0.5), tiles, WHITE, near, 0.55); const crown = top + 0.1 + Math.min(5, z * 0.5), mid = (front - z) / 2, R = Math.min(3.6, x * 0.2); b.lathe(0, mid, [[R, crown], [R, crown + 2.6]], near ? 16 : 8, SURFACE.painted, WHITE); if (near) for (let k = 0; k < 8; k++) { const q = k / 8 * 6.283, f = new Frame(Math.sin(q) * R * 0.985 - Math.cos(q) * 0.5, mid + Math.cos(q) * R * 0.985 + Math.sin(q) * 0.5, Math.cos(q), -Math.sin(q)); b.panel(f, 0.12, 0.88, crown + 0.7, crown + 1.9, 0.04, SURFACE.glass, rgb(0x9fd3e2)); archFrame(b, f, 0.12, 0.88, crown + 0.7, crown + 2.05, 0.36, 0.1, 0.1, 0.03, stone); } dome(b, 0, mid, crown + 2.5, R * 1.06, tiles, 0.95, near);
  b.box(-hall, hall, 0, base, front, z, SURFACE.plaza, WHITE); for (let k = 0; k < 5; k++) b.box(-hall + 1, hall - 1, 0, base - (k + 1) * 0.15, z + k * 0.36, z + (k + 1) * 0.36, SURFACE.plaza, WHITE);
  for (let k = 0; k < columns; k++) { const c = -hall + 0.9 + k * (hall * 2 - 1.8) / (columns - 1); if (near) b.lathe(c, z - 0.78, [[0.66, base], [0.68, base + 0.4], [0.5, base + 0.7], [0.52, base + 3], [0.44, colTop - 0.7], [0.7, colTop - 0.2], [0.7, colTop]], 16, SURFACE.plain, WHITE); else b.column(c, z - 0.78, base, colTop, 0.5, SURFACE.plain, WHITE, 6); }
  b.box(-hall - 0.3, hall + 0.3, colTop, colTop + 1.1, front - 0.2, z, SURFACE.painted, stone, 'ftblrk'); gableRoof(b, -hall - 0.3, hall + 0.3, front - 1.5, z, colTop + 1.1, hall * 0.42, tiles, SURFACE.painted, stone, near, 0.7); clock(b, new Frame(0, z, 1, 0), 0, colTop + 1.1 + hall * 0.13, Math.min(1.25, hall * 0.13), 0.05, HONEY);
  if (near) archDoor(b, new Frame(0, front, 1, 0), 0, base, 1.5, base + 3.5, rgb(0xb0714a));
  flagpole(b, x - 1.5, z - 1, 0);
}
function flagpole(b: Builder, x: number, z: number, y: number) {
  b.tube([[x, y, z], [x, y + 9, z]], [0.07, 0.04], 8, SURFACE.metal, rgb(0xd8dbdd)); b.lathe(x, z, [[0.03, y + 9], [0.1, y + 9.08], [0.02, y + 9.18]], 8, SURFACE.metal, rgb(0xd9b45a));
  const red = rgb(0xd0231f), n = 8; for (let k = 0; k < n; k++) { const u = (i: number) => [x + 0.05 + i / n * 2, z + Math.sin(i * 0.9) * 0.1] as const, [ax, az] = u(k), [cx, cz] = u(k + 1); const q = [[ax, y + 7.5, az], [cx, y + 7.45, cz], [cx, y + 8.78, cz], [ax, y + 8.83, az]] as const; b.face(q, SURFACE.plain, red); b.face([...q].reverse(), SURFACE.plain, red); }
  const star = Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 0.13 : 0.34, q = Math.PI / 2 + k * Math.PI / 5; return [x + 1.05 + Math.cos(q) * r, y + 8.15 + Math.sin(q) * r] as const; }); for (const side of [0.13, -0.13]) for (let k = 0; k < 10; k++) { const p = star[k], q = star[(k + 1) % 10], t = [[x + 1.05, y + 8.15, z + side], [p[0], p[1], z + side], [q[0], q[1], z + side]] as const; b.face(side > 0 ? t : [t[0], t[2], t[1]], SURFACE.plain, rgb(0xf6d02f)); }
}

/** Long blocks: hospital, school, shopping centre. */
function ribbon(s: Site, look: { color: Rgb; accent: Rgb; glazed: boolean; canopy: string }) {
  const { b, w, d, floors, random, near } = s, x = w / 2, z = d / 2, top = GROUND_STOREY + (floors - 1) * STOREY, plan = look.glazed ? rounded(-x, -z, x, z, 6, 8) : rectangle(-x, -z, x, z);
  if (near) edges(plan).forEach(({ frame, length }) => {
    if (length > 6) { const n = Math.max(2, Math.round(length / 6)), u = length / n; for (let i = 0; i < n; i++) shopfrontLobby(b, frame, i * u, (i + 1) * u, look.color, random, i === n >> 1, look.accent); } else { b.panel(frame, 0, length, 0, 0.5, 0, SURFACE.painted, look.color); b.panel(frame, 0, length, 0.5, GROUND_STOREY - 0.25, 0, SURFACE.glass, pane(random)); }
    b.block(frame, 0, length, GROUND_STOREY - 0.25, GROUND_STOREY, 0, 0.3, SURFACE.plain, WHITE);
    if (look.glazed) curtain(b, frame, length, GROUND_STOREY, floors - 1, mix(look.accent, WHITE, 0.45), WHITE, 0.2, random, rgb(0x9fd3e2));
    else { wall(b, frame, length, GROUND_STOREY, floors - 1, { surface: SURFACE.painted, color: look.color, bay: 3, width: 1.8, sill: 0.9, head: 2.65, trim: WHITE, flowers: 0.35 }, random); for (let k = 1; k < floors; k++) b.block(frame, 0, length, GROUND_STOREY + k * STOREY - 0.14, GROUND_STOREY + k * STOREY + 0.12, 0, 0.2, SURFACE.plain, k % 2 ? WHITE : mix(look.accent, WHITE, 0.3)); }
  });
  else { farWall(s, plan, 0, GROUND_STOREY, SURFACE.farStrip, look.color); farWall(s, plan, GROUND_STOREY, top, look.glazed ? SURFACE.farCurtain : SURFACE.farPunched, look.glazed ? mix(look.accent, WHITE, 0.45) : look.color); }
  const rise = 4; if (look.glazed) { flatRoof(b, plan, top, SURFACE.painted, look.color, 1.1); dome(b, 0, 0, top + 0.3, Math.min(x, z) * 0.5, rgb(0x9fd3e2), 0.8, near); for (const [sx, sz] of [[-1, 1], [1, 1]]) dome(b, sx * x * 0.72, sz * z * 0.62, top + 0.3, 2.4, look.accent, 1.1, near); }
  else { hatRoof(b, -x - 0.6, x + 0.6, -z - 0.6, z + 0.6, top, rise, look.accent, WHITE, near, 0.35); if (near) for (let u = 4; u < w - 3; u += 7) if (Math.abs(u - x) > 4) dormer(b, new Frame(-x, z, 1, 0), u, top + 0.35, 2.2, look.color, look.accent); }
  hatRoof(b, -6, 6, z - 0.8, z + 4, 3.6, 1.7, look.accent, WHITE, near); for (const c of [-5.4, 5.4]) b.lathe(c, z + 3.4, [[0.34, 0], [0.36, 0.4], [0.2, 0.7], [0.18, 3.1], [0.32, 3.6]], near ? 14 : 6, SURFACE.plain, WHITE);
  if (look.canopy === 'cross') { const f = new Frame(0, z + 0.4, 1, 0), y = top + 1.7, disc = (r: number, k: number, back = false) => { const p = Array.from({ length: 24 }, (_, j) => { const q = j / 24 * 6.283; return f.at(Math.cos(q) * r, y + Math.sin(q) * r, k); }); return back ? p.reverse() : p; }; b.face(disc(2, 0.1), SURFACE.plain, WHITE); b.face(disc(2, -0.3, true), SURFACE.plain, WHITE); b.tube([...disc(2, -0.1), disc(2, -0.1)[0]], Array(25).fill(0.26), near ? 8 : 4, SURFACE.plain, mix(look.accent, WHITE, 0.2)); for (const [a, c, e, g] of [[-0.42, 0.42, -1.3, 1.3], [-1.3, 1.3, -0.42, 0.42]]) b.block(f, a, c, y + e, y + g, 0.1, 0.22, SURFACE.plain, rgb(0xe85a50), 'ftblr'); }
  if (look.canopy === 'stars') { const f = new Frame(0, z + 0.45, 1, 0), y = top + 1.5; for (let k = -2; k <= 2; k++) star(b, f, k * 2.1, y + (2 - Math.abs(k)) * 0.28, 0.85 + (k ? 0 : 0.35), rgb(0xffcf4d)); b.lathe(0, 0, [[1.7, top + 2], [1.7, top + 6], [2.1, top + 6.2]], near ? 20 : 8, SURFACE.painted, WHITE); dome(b, 0, 0, top + 6.1, 2.3, look.accent, 1.1, near); if (near) for (let k = 2; k < floors; k++) for (const u of [-x * 0.72, -x * 0.36, x * 0.36, x * 0.72]) balconette(b, new Frame(u, z, 1, 0), GROUND_STOREY + (k - 1) * STOREY, look.accent); }
  if (look.canopy === 'lights') { const f = new Frame(0, z + 0.2, 1, 0), y = top + 1.9; star(b, f, 0, y + 1.2, 2.1, rgb(0xffd45c)); for (const s1 of [-1, 1]) { star(b, f, s1 * 4.2, y + 0.2, 1.1, rgb(0xff9f6a)); star(b, f, s1 * 7, y - 0.3, 0.75, rgb(0xffd45c)); } for (const e of edges(plan)) for (let u = 0.5; u < e.length; u += near ? 0.9 : 2.7) for (const h of [GROUND_STOREY + 0.1, top + 0.4]) { const p = e.frame.at(u, 0, 0.36); ball(b, p[0], h, p[2], near ? 0.12 : 0.2, rgb(0xffe08a), SURFACE.lamp); } }
  if (look.canopy === 'flag') { const y = top + 0.1 + rise, f = new Frame(0, 1.9, 1, 0); b.box(-1.9, 1.9, y - 0.4, y + 3.4, -1.9, 1.9, SURFACE.painted, look.color); clock(b, f, 0, y + 1.9, 1.05, 0.05, look.accent); hatRoof(b, -2.5, 2.5, -2.5, 2.5, y + 3.4, 2.9, look.accent, WHITE, near); ball(b, 0, y + 6.7, 0, 0.26, rgb(0xf4c04e), SURFACE.metal); flagpole(b, x * 0.6, z + 3, 0); }
}

/** A plump star on a wall, five points round a raised middle. */
function star(b: Builder, f: Frame, u: number, y: number, r: number, color: Rgb) { const edge = (k: number, d: number) => { const q = k / 10 * 6.2832 + Math.PI / 2, e = k % 2 ? r * 0.48 : r; return f.at(u + Math.cos(q) * e, y + Math.sin(q) * e, d); }; for (let k = 0; k < 10; k++) { b.face([f.at(u, y, 0.34), edge(k, 0.14), edge(k + 1, 0.14)], SURFACE.lamp, k % 2 ? color : mix(color, WHITE, 0.3)); b.face([edge(k + 1, 0.14), edge(k, 0.14), edge(k, -0.04), edge(k + 1, -0.04)], SURFACE.plain, mix(color, COCOA, 0.3)); } }
/** A small rounded balcony with a rail and flowers. */
function balconette(b: Builder, f: Frame, y: number, accent: Rgb) { const arc = (h: number, r = 1) => Array.from({ length: 9 }, (_, k) => { const q = Math.PI * k / 8; return f.at(-Math.cos(q) * 1.25 * r, h, Math.sin(q) * 0.75 * r); }); const lo = arc(y - 0.1), hi = arc(y + 0.08); b.face([...hi], SURFACE.plain, WHITE); b.face([...lo].reverse(), SURFACE.plain, WHITE); for (let k = 0; k < 8; k++) b.face([lo[k], lo[k + 1], hi[k + 1], hi[k]], SURFACE.plain, WHITE); b.tube(arc(y + 0.95), Array(9).fill(0.045), 6, SURFACE.plain, accent); for (const [p, q] of arc(y + 0.08, 0.97).map((v, k) => [v, arc(y + 0.95, 1)[k]] as const)) b.tube([p, q], [0.025, 0.025], 5, SURFACE.plain, accent); }

/** Works: a row of painted barns, with a striped chimney or round silos behind the larger ones. */
function industrial(s: Site) {
  const { b, w, d, floors, random, near } = s, x = w / 2, z = d / 2, h = 5 + floors * 1.5, color = pick([rgb(0xe58a6c), rgb(0x8fc3c4), rgb(0xf6d48f), rgb(0xb7d39a)], random), accent = pick(ACCENT, random), tiles = pick(ROOF, random), spans = Math.max(1, Math.round(w / 13)), span = w / spans;
  for (const { frame, length } of edges(rectangle(-x, -z, x, z))) { b.panel(frame, 0, length, 0, 1, 0, SURFACE.sidewalk, WHITE); b.panel(frame, 0, length, 1, h, 0, SURFACE.oak, color); if (near) { b.block(frame, 0, length, 0.98, 1.14, 0, 0.12, SURFACE.plain, WHITE, 'ftb'); for (let u = 0; u <= length + 0.01; u += length / Math.max(1, Math.round(length / 4.3))) b.block(frame, Math.max(0, u - 0.14), Math.min(length, u + 0.14), 1.1, h, 0, 0.1, SURFACE.plain, WHITE, 'flr'); } }
  for (let i = 0; i < spans; i++) {
    const a = -x + i * span, c = a + span, m = (a + c) / 2, f = new Frame(a, z, 1, 0), g = Math.min(2.3, span * 0.28), mid = span / 2; gableRoof(b, a, c, -z, z, h, span * 0.34, tiles, SURFACE.oak, color, near, 0.1); b.lathe(m, 0, [[0.55, h + span * 0.3], [0.55, h + span * 0.34 + 0.8], [0.95, h + span * 0.34 + 1], [0.1, h + span * 0.34 + 1.7]], near ? 14 : 7, SURFACE.plain, WHITE);
    b.block(f, mid - g - 0.24, mid + g + 0.24, 0, 4.4, 0, 0.12, SURFACE.plain, WHITE); for (const s1 of [-1, 1]) { const l = s1 < 0 ? mid - g : mid + 0.04, r = s1 < 0 ? mid - 0.04 : mid + g; b.block(f, l, r, 0, 4.15, 0.12, 0.2, SURFACE.oak, accent); if (!near) continue; const cross = (p: readonly [number, number], q: readonly [number, number]) => { const dx = q[0] - p[0], dy = q[1] - p[1], k = Math.hypot(dx, dy), nx = -dy / k * 0.1, ny = dx / k * 0.1; b.face([f.at(p[0] - nx, p[1] - ny, 0.23), f.at(q[0] - nx, q[1] - ny, 0.23), f.at(q[0] + nx, q[1] + ny, 0.23), f.at(p[0] + nx, p[1] + ny, 0.23)], SURFACE.plain, WHITE); }; for (const [y0, y1] of [[0.15, 2.05], [2.1, 4]]) { cross([l + 0.12, y0], [r - 0.12, y1]); cross([r - 0.12, y1].map((v, k) => k ? y0 : v) as [number, number], [l + 0.12, y1]); b.block(f, l, r, y0 - 0.08, y0 + 0.1, 0.2, 0.24, SURFACE.plain, WHITE, 'ftb'); } }
    if (near) { const eye = h + span * 0.13; porthole(b, f, mid, eye, 0.6); for (const k of [0.12, 0.88]) { const l = span * k - 0.55, r = span * k + 0.55; b.panel(f, l, r, h - 2.4, h - 0.95, 0.02, SURFACE.glass, pane(random)); archFrame(b, f, l, r, h - 2.4, h - 0.8, 0.5, 0.13, 0.12, 0.01, WHITE); } }
  }
  if (w < 34) return; const back = -z - 2.6, kind = Math.floor(random() * 3);
  if (kind !== 1) { const cx = x * (random() < 0.5 ? -0.55 : 0.55), tall = 17 + random() * 5; b.lathe(cx, back, [[1.9, 0], [1.6, 2], [1.15, tall], [1.5, tall + 0.4], [1.5, tall + 1], [0.9, tall + 1]], near ? 18 : 9, SURFACE.brick, rgb(0xf3b596)); for (let k = 0; k < 3; k++) { const y = tall - 1 - k * 3.2, r = 1.2 + (tall - y) * 0.032; b.lathe(cx, back, [[r + 0.05, y - 1.4], [r, y]], near ? 18 : 9, SURFACE.plain, WHITE); } }
  if (kind !== 0) for (let k = 0; k < 3; k++) { const cx = (k - 1) * 4.6 + x * 0.1, y = h + 1; b.lathe(cx, back, [[1.9, 0], [1.9, y]], near ? 18 : 9, SURFACE.oak, mix(color, WHITE, 0.4)); for (const v of [1.4, y * 0.5, y - 0.6]) b.lathe(cx, back, [[1.96, v], [1.96, v + 0.22]], near ? 18 : 9, SURFACE.plain, WHITE); dome(b, cx, back, y, 1.85, tiles, 0.8, near); }
}
/** A plain round window with a thick frame. */
function porthole(b: Builder, f: Frame, c: number, y: number, r: number) { const ring = (d: number) => Array.from({ length: 16 }, (_, j) => { const q = j / 16 * 6.283; return f.at(c + Math.cos(q) * r, y + Math.sin(q) * r, d); }); b.face(ring(0.03), SURFACE.glass, rgb(0x9fd3e2)); b.tube([...ring(0.05), ring(0.05)[0]], Array(17).fill(0.11), 6, SURFACE.plain, WHITE); b.block(f, c - 0.035, c + 0.035, y - r, y + r, 0.03, 0.09, SURFACE.plain, WHITE, 'flr'); b.block(f, c - r, c + r, y - 0.035, y + 0.035, 0.03, 0.09, SURFACE.plain, WHITE, 'ftb'); }

/** Parking bays on both sides of the way to the door, where Garage.Bays puts cars. False where the yard is too shallow. */
function bays(b: Builder, front: number, whole: { x0: number; x1: number; z1: number }, near: boolean) {
  const W = 2.9, D = 5.2, F = 5.2, z0 = front + 1, z1 = z0 + D; if (whole.z1 - front < D + 1.2) return false; const line = (u0: number, u1: number, a: number, c: number) => b.face([[u0, 0.135, c], [u1, 0.135, c], [u1, 0.135, a], [u0, 0.135, a]], SURFACE.plain, WHITE);
  for (const s of [1, -1]) { let n = 0; while (s > 0 ? F + n * W + W / 2 <= whole.x1 - 0.6 : -F - n * W - W / 2 >= whole.x0 + 0.6) n++; if (!n) continue; const a = s > 0 ? F - W / 2 : -F - (n - 1) * W - W / 2, e = a + n * W; b.face([[a, 0.125, z1], [e, 0.125, z1], [e, 0.125, z0], [a, 0.125, z0]], SURFACE.asphalt, rgb(0xb9b4b8)); for (let k = 0; k <= n; k++) line(a + k * W - 0.05, a + k * W + 0.05, z0, z1); line(a, e, z0, z0 + 0.1); if (!near) continue;
    for (let k = 0; k < n; k++) b.box(a + k * W + 0.7, a + (k + 1) * W - 0.7, 0.12, 0.26, z0 + 0.35, z0 + 0.5, SURFACE.plain, HONEY); const px = s > 0 ? F - W / 2 - 0.35 : -F + W / 2 + 0.35; b.lathe(px, z1 - 0.3, [[0.05, 0.1], [0.05, 2.1]], 10, SURFACE.metal, WHITE); b.box(px - 0.32, px + 0.32, 2.05, 2.7, z1 - 0.34, z1 - 0.26, SURFACE.plain, rgb(0x3f7fc0)); const f = new Frame(px, z1 - 0.26, 1, 0); b.block(f, -0.14, -0.05, 2.15, 2.6, 0, 0.015, SURFACE.plain, WHITE, 'f'); b.block(f, -0.05, 0.13, 2.52, 2.6, 0, 0.015, SURFACE.plain, WHITE, 'f'); b.block(f, -0.05, 0.13, 2.33, 2.41, 0, 0.015, SURFACE.plain, WHITE, 'f'); b.block(f, 0.07, 0.15, 2.36, 2.57, 0, 0.015, SURFACE.plain, WHITE, 'f'); }
  return true;
}

/** Fences, hedges and planting between the pavement and the building. z runs toward the street. */
function forecourt(s: Site, style: string, whole: { x0: number; x1: number; z1: number }) {
  const { b, w, random } = s, street = whole.z1 - 0.4, left = whole.x0 + 0.5, right = whole.x1 - 0.5;
  if (style === 'house') {
    const gate = Math.max(left + 3, -w * 0.17), f = new Frame(left, street, 1, 0), wallColor = pick([WHITE, rgb(0xffe9cf)], random);
    for (const [a, c] of [[0, gate - left - 1.5], [gate - left + 1.5, right - left]]) {
      b.block(f, a, c, 0, 0.55, -0.26, 0, SURFACE.sidewalk, WHITE, 'ftlrk'); b.block(f, a, c, 0.55, 0.65, -0.3, 0.04, SURFACE.plain, wallColor, 'ftblrk'); for (let u = a + 0.3; u < c - 0.2; u += 0.32) { b.block(f, u, u + 0.13, 0.65, 1.25, -0.16, -0.1, SURFACE.plain, wallColor, 'flrk'); } for (const y of [0.78, 1.05]) b.block(f, a, c, y, y + 0.09, -0.1, -0.06, SURFACE.plain, mix(wallColor, HONEY, 0.18), 'ftb');
      const step = Math.max(2.6, (c - a) / Math.max(1, Math.round((c - a) / 3.2))); for (let u = a; u <= c + 0.01; u += step) { b.block(f, u - 0.2, u + 0.2, 0, 1.35, -0.33, 0.07, SURFACE.sidewalk, WHITE, 'flrk'); b.block(f, u - 0.27, u + 0.27, 1.35, 1.47, -0.4, 0.14, SURFACE.plain, wallColor, 'ftblrk'); const p = f.at(u, 0, -0.13); ball(b, p[0], 1.66, p[2], 0.2, wallColor); }
    }
    for (const k of [-1, 1]) { const l = k < 0 ? gate - 1.28 : gate + 0.03, r = k < 0 ? gate - 0.03 : gate + 1.28; for (let u = l + 0.04; u < r; u += 0.24) b.block(FLAT, u, u + 0.12, 0.1, 1.2 + 0.25 * (1 - Math.abs(u + 0.06 - gate) / 1.28), street - 0.15, street - 0.1, SURFACE.plain, HONEY, 'ftlrk'); for (const y of [0.3, 0.95]) b.block(FLAT, l, r, y, y + 0.1, street - 0.1, street - 0.07, SURFACE.plain, mix(HONEY, COCOA, 0.3), 'ftb'); }
    for (let u = left + 1; u < right; u += 1.15) if (Math.abs(u - gate) > 2.1) shrub(b, u, street - 0.95, 0, 0.55 + random() * 0.2, random, random() < 0.5 ? 7 : 0);
  } else if (style !== 'industrial') {
    for (let u = left + 3; u < right - 2; u += 7) if (Math.abs(u) > 5) { const z = street - 0.6; b.box(u - 1.5, u + 1.5, 0, 0.45, z - 0.5, z + 0.5, SURFACE.sidewalk, WHITE); b.box(u - 1.58, u + 1.58, 0.45, 0.56, z - 0.58, z + 0.58, SURFACE.plain, WHITE); for (let k = -1; k <= 1.1; k += 1) shrub(b, u + k, z, 0.5, 0.48, random, 7); }
  }
}

/** The garden round a player's house. While its door is in use it is a mesh of its own, and stays when the house gives way to its rooms. */
export function homeYard(lot: Lot): Builder { const b = new Builder(), i = standing(lot)!; cottageYard(b, lot, HOME_ROOFS[i.roof ?? 0], randomFrom(i.seed + 9)); if (i.open) { const z = (i.footprint.z1 - i.footprint.z0) / 2, x = (i.footprint.x1 - i.footprint.x0) / 2; b.box(-x - 0.12, x + 0.12, 0, 0.117, z, z + PORCH, SURFACE.plaza, rgb(0xffffff)); b.box(-1.15, 1.15, 0, 0.057, z + PORCH, z + PORCH + 0.4, SURFACE.plaza, rgb(0xffffff)); } return b; }
export function buildLot(lot: Lot, near: boolean, stage?: Stage): Builder {
  if (lot.site) { const b = new Builder(), i = lot.site.plan, whole = localBounds(lot, i); yard(b, whole, i.style, i.footprint.z1 - i.footprint.z0); buildSite(b, i, stage ?? { phase: 'dig', floors: 0 }, near, () => { b.append(buildLot({ ...lot, site: null, made: false, building: i }, false)); }); return b; }
  const b = new Builder(), i = standing(lot)!, f = i.footprint, w = f.x1 - f.x0, d = f.z1 - f.z0, s: Site = { b, w, d, floors: i.floors, random: randomFrom(i.seed), near };
  switch (i.style) {
    case 'tower': tower(s); break; case 'shophouse': if (lot.kind === 'bar') nightbar(s); else shophouses(s); break; case 'house': house(s); break; case 'apartment': apartment(s); break; case 'civic': civic(s); break; case 'industrial': industrial(s); break;
    case 'hospital': ribbon(s, { color: rgb(0xf3fbf2), accent: rgb(0x55aeb0), glazed: false, canopy: 'cross' }); break; case 'school': ribbon(s, { color: rgb(0xffe6a0), accent: rgb(0xdd6a4c), glazed: false, canopy: 'flag' }); break; case 'mall': ribbon(s, { color: rgb(0xfff0dc), accent: rgb(0xdf7f95), glazed: true, canopy: '' }); break;
    case 'hotel': ribbon(s, { color: pick([0xfff0d6, 0xffe3d2, 0xe9f2ea].map(rgb), s.random), accent: pick([0xc46a52, 0x3f8f92, 0xb0567a].map(rgb), s.random), glazed: false, canopy: 'stars' }); break; case 'casino': ribbon(s, { color: rgb(0xf7dfc0), accent: rgb(0x9c4a70), glazed: true, canopy: 'lights' }); break;
    case 'cottage': home(b, i, near, s.random); if (near && !i.open) b.append(homeYard(lot)); return b;
    case 'garden': { const whole = localBounds(lot, i); yard(b, whole, i.style, d); garden(b, i, whole.z1, near, s.random); return b; }
    case 'lane': yard(b, { ...localBounds(lot, i) }, i.style, d); lane(b, i, lot.mouth ?? 0, near); return b;
    default: throw new Error(`Unknown building style ${i.style}`);
  }
  if (lot.made) { const whole = localBounds(lot, i); yard(b, whole, i.style, d); if (i.style === 'house') { const c = Math.max(whole.x0 + 3.5, -w * 0.17); b.face([[c - 1.3, 0.115, whole.z1], [c + 1.3, 0.115, whole.z1], [c + 1.3, 0.115, d / 2 - 3], [c - 1.3, 0.115, d / 2 - 3]], SURFACE.plaza, rgb(0xffffff)); } }
  const parks = (i.style === 'apartment' || i.style === 'hotel') && bays(b, d / 2, localBounds(lot, i), near); if (near && !parks) forecourt({ ...s, random: randomFrom(i.seed + 9) }, i.style, localBounds(lot, i));
  return b;
}

