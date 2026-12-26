import { Builder, FLAT, Frame } from './builder';
import { cottageYard } from './cottage';
import { home } from './homes';
import { SURFACE, type Surface } from './material';
import { curtain, DARK, edges, flatRoof, FRAME, pane, pick, planter, RAIL, rectangle, roofPlant, rounded, shopfront, shrub, STONE, STOREY, wall, WHITE, type Point, type Random, type WallStyle, hipRoof } from './facade';
import { buildSite, garden, lane, localBounds, yard, type Stage } from './sites';
import { mix, randomFrom, rgb, standing, type Lot, type Rgb } from './types';

/** near = full detail, built only around the player; far = the same shape with windows computed in the shader. */
interface Site { b: Builder; w: number; d: number; floors: number; random: Random; near: boolean }
export const GROUND_STOREY = 4.2;
const PAINT = [0xf0e6d2, 0xe9cf9c, 0xd9e2d0, 0xf4f1ea, 0xcfdbe0, 0xe8c3a8, 0xd6c7b2, 0xc4cfc0, 0xf2d9b8].map(rgb), ACCENT = [0xb3392f, 0x1f5f7a, 0x2f6b4a, 0xd98a1f, 0x3a3f75, 0x8a2f55, 0x20262b].map(rgb), ROOF = [0xa14e35, 0x8a4431, 0x6d3f35, 0x51555c].map(rgb);

const farWall = (s: Site, plan: readonly Point[], y0: number, y1: number, surface: Surface, color: Rgb) => { for (const { frame, length } of edges(plan)) s.b.panel(frame, 0, length, y0, y1, 0, surface, color); };

function tower(s: Site) {
  const { b, w, d, random } = s, x = w / 2, z = d / 2, style = Math.floor(random() * 4), tint = pick([0x6f93a3, 0x7f9f96, 0x6681a3, 0x929a90].map(rgb), random), fin = pick([rgb(0xc9ced1), rgb(0x3d4349), rgb(0xb59a6d)], random), spandrel = mix(tint, rgb(0x59636b), 0.35);
  const podium = 2, baseTop = GROUND_STOREY + (podium - 1) * STOREY, inset = 2.2, upper = Math.max(3, s.floors - podium), stone = pick([rgb(0xcfc6b6), rgb(0x8f8a82), rgb(0xe4e0d8)], random);
  const base = rectangle(-x, -z, x, z), shaft = (i: number) => style === 0 ? rounded(-x + i, -z + i, x - i, z - i, 5, 6) : style === 1 ? rounded(-x + i, -z + i, x - i, z - i, 4, 1) : style === 2 ? rounded(-x + i, -z + i, x - i, z - i, Math.min(x, z) * 0.55, 8) : rectangle(-x + i, -z + i, x - i, z - i);
  const split = upper > 10 ? Math.round(upper * (0.62 + random() * 0.15)) : upper, tiers: [number, number, Point[]][] = [[0, split, shaft(inset)]];
  if (split < upper) tiers.push([split, upper, shaft(inset + 3)]);
  if (s.near) {
    edges(base).forEach(({ frame, length }, k) => {
      const bays = Math.max(2, Math.round(length / 6)), bay = length / bays;
      for (let i = 0; i < bays; i++) { shopfrontLobby(b, frame, i * bay, (i + 1) * bay, stone, random, k === 0 && i === bays >> 1); }
      b.block(frame, -0.1, length + 0.1, GROUND_STOREY - 0.25, GROUND_STOREY + 0.1, 0, 0.35, SURFACE.marble, stone);
      wall(b, frame, length, GROUND_STOREY, podium - 1, { surface: SURFACE.marble, color: stone, bay: 3, width: 2.3, sill: 0.5, head: 2.9, trim: FRAME }, random);
    });
    // Entrance canopy.
    b.block(FLAT, -4, 4, 3.3, 3.5, z, z + 2.2, SURFACE.metal, fin, 'ftblrk'); for (const c of [-3.7, 3.7]) b.column(c, z + 1.9, 0, 3.3, 0.12, SURFACE.metal, fin, 12);
  } else farWall(s, base, 0, baseTop, SURFACE.farPunched, stone);
  flatRoof(b, base, baseTop, SURFACE.marble, stone, 0.6);
  for (const [from, to, plan] of tiers) {
    const y0 = baseTop + from * STOREY, y1 = baseTop + to * STOREY;
    if (s.near) for (const { frame, length } of edges(plan)) curtain(b, frame, length, y0, to - from, spandrel, fin, style === 3 ? 0.4 : 0.16, random, tint);
    else farWall(s, plan, y0, y1, SURFACE.farCurtain, spandrel);
    flatRoof(b, plan, y1, SURFACE.metal, spandrel, 1.3);
  }
  const top = baseTop + upper * STOREY; roofPlant(b, -x * 0.5, -z * 0.5, x * 0.5, z * 0.5, top, random);
  if (s.floors > 15) b.tube([[0, top, 0], [0, top + 6, 0], [0, top + 14, 0]], [0.22, 0.14, 0.04], 8, SURFACE.metal, rgb(0xdfe3e5));
}
function shopfrontLobby(b: Builder, f: Frame, u0: number, u1: number, stone: Rgb, random: Random, entrance: boolean) {
  const h = GROUND_STOREY - 0.25; b.block(f, u0, u0 + 0.45, 0, h, -0.3, 0.1, SURFACE.marble, stone, 'flr'); b.block(f, u1 - 0.45, u1, 0, h, -0.3, 0.1, SURFACE.marble, stone, 'flr'); b.panel(f, u0 + 0.45, u1 - 0.45, 3.5, h, -0.02, SURFACE.marble, stone);
  b.panel(f, u0 + 0.45, u1 - 0.45, 0, 3.5, -0.3, SURFACE.glass, entrance ? rgb(0x4b4637) : pane(random));
  const n = 3, w = (u1 - u0 - 0.9) / n; for (let k = 0; k <= n; k++) b.block(f, u0 + 0.45 + k * w - 0.03, u0 + 0.45 + k * w + 0.03, 0, 3.5, -0.3, -0.2, SURFACE.metal, FRAME, 'flr'); b.block(f, u0 + 0.45, u1 - 0.45, 2.45, 2.52, -0.3, -0.21, SURFACE.metal, FRAME, 'ftb');
  if (entrance) for (const k of [-0.12, 0.12]) { const c = (u0 + u1) / 2 + k; b.block(f, c - 0.02, c + 0.02, 0.85, 1.7, -0.3, -0.17, SURFACE.metal, rgb(0xd8dbdc)); }
}

/** A row of narrow, individually owned houses with shops below, each with its own height, colour and details. */
function shophouses(s: Site) {
  const { b, w, d } = s, units = Math.max(2, Math.round(w / 5.4)), unit = w / units, z = d / 2;
  for (let i = 0; i < units; i++) {
    // Two streams of chance: the second is only for details, so a building looks the same from afar and up close.
    const seed = Math.floor(s.random() * 1e9), random = randomFrom(seed), detail = randomFrom(seed + 1), x0 = -w / 2 + i * unit, x1 = x0 + unit, floors = Math.max(2, s.floors - 1 - Math.floor(random() * 3)), color = pick(PAINT, random), accent = pick(ACCENT, random), depth = z - random() * 1.2, top = GROUND_STOREY + floors * STOREY, front = new Frame(x0, depth, 1, 0), plan = rectangle(x0, -z, x1, depth), surface = random() < 0.2 ? SURFACE.brick : SURFACE.painted, body = surface === SURFACE.brick ? rgb(0xb89483) : color;
    const style: WallStyle = { surface, color: body, bay: unit / (random() < 0.5 ? 1 : 2), width: random() < 0.4 ? 2.6 : 1.3, sill: 0.85, head: 2.65, trim: random() < 0.5 ? WHITE : FRAME, balcony: 0.6, ac: 0.45, shutters: random() < 0.35 ? mix(accent, DARK, 0.3) : undefined };
    if (s.near) {
      shopfront(b, front, 0, unit, GROUND_STOREY, accent, detail, detail() < 0.75); wall(b, front, unit, GROUND_STOREY, floors, style, detail);
      const back = new Frame(x1, -z, -1, 0); wall(b, back, unit, 0, 1, { ...style, balcony: 0, shutters: undefined }, detail, GROUND_STOREY); wall(b, back, unit, GROUND_STOREY, floors, { ...style, balcony: 0.2, shutters: undefined }, detail);
      b.block(front, 0, unit, GROUND_STOREY - 0.06, GROUND_STOREY + 0.12, 0, 0.28, SURFACE.plaster, WHITE); b.block(front, 0, unit, top - 0.25, top, 0, 0.3, SURFACE.plaster, WHITE);
      for (const k of [0, unit - 0.22]) b.block(front, k, k + 0.22, GROUND_STOREY, top, 0, 0.07, SURFACE.plaster, WHITE, 'flr');
    } else { b.panel(front, 0, unit, 0, GROUND_STOREY, 0, SURFACE.farStrip, mix(accent, body, 0.4)); for (const f of [front, new Frame(x1, -z, -1, 0)]) b.panel(f, 0, unit, GROUND_STOREY, top, 0, SURFACE.farPunched, body); }
    // The side walls carry no windows, near or far.
    b.panel(new Frame(x1, depth, 0, -1), 0, depth + z, 0, top, 0, surface, mix(body, DARK, 0.08)); b.panel(new Frame(x0, -z, 0, 1), 0, depth + z, 0, top, 0, surface, mix(body, DARK, 0.08));
    flatRoof(b, plan, top, surface, body);
    if (random() < 0.5) { const h = 2.5; b.box(x0 + 0.5, x1 - 0.5, top, top + h, -z + 0.6, -z + 4, surface, body); hipRoof(b, x0 + 0.1, x1 - 0.1, -z + 0.2, -z + 4.6, top + h, 1.1, pick(ROOF, random)); }
    else roofPlant(b, x0 + 0.4, -z + 0.4, x1 - 0.4, depth - 0.4, top, random);
  }
}


function house(s: Site) {
  const { b, random } = s, w = s.w * 0.86, d = s.d * 0.72, x = w / 2, z = d / 2, floors = Math.min(3, s.floors), color = pick(PAINT, random), roof = pick(ROOF, random), top = 0.45 + floors * STOREY, wing = random() < 0.5 ? -1 : 1, plan = rectangle(-x, -z, x, z);
  const style: WallStyle = { surface: random() < 0.25 ? SURFACE.brick : SURFACE.plaster, color, bay: 3.6, width: 1.7, sill: 0.8, head: 2.6, trim: WHITE, balcony: 0.18, shutters: random() < 0.6 ? pick([rgb(0x3f5b4a), rgb(0x5b3d2a), rgb(0x3c566b)], random) : undefined };
  if (style.surface === SURFACE.brick) style.color = rgb(0xb99a88);
  // Forward wing under its own roof gives the plan an L shape.
  const wx = wing * x * 0.52, hw = x * 0.42, fz = Math.min(s.d / 2, z + s.d * 0.13), wingPlan = rectangle(wx - hw, z - 0.5, wx + hw, fz), wingFloors = Math.max(1, floors - 1), wingTop = 0.45 + wingFloors * STOREY;
  for (const [p, n, t] of [[plan, floors, top], [wingPlan, wingFloors, wingTop]] as const) {
    if (s.near) edges(p).forEach(({ frame, length }) => { b.block(frame, -0.1, length + 0.1, 0, 0.45, 0, 0.1, SURFACE.concrete, STONE); wall(b, frame, length, 0.45, n, style, random); for (let k = 1; k < n; k++) b.block(frame, 0, length, 0.45 + k * STOREY - 0.12, 0.45 + k * STOREY + 0.05, 0, 0.09, SURFACE.plaster, WHITE); });
    else farWall(s, p, 0, t, SURFACE.farPunched, style.color);
  }
  hipRoof(b, -x - 0.8, x + 0.8, -z - 0.8, z + 0.8, top, Math.min(3.2, z * 0.55), roof); hipRoof(b, wx - hw - 0.6, wx + hw + 0.6, z - 1.5, fz + 0.6, wingTop, 1.7, roof);
  // Porch with steps, columns and a panelled door.
  const px = -wing * x * 0.4, pw = 2.1, f = new Frame(px, z, 1, 0);
  b.box(px - pw, px + pw, 0, 0.45, z, z + 2.1, SURFACE.tile, STONE); for (let k = 0; k < 2; k++) b.box(px - 1.3, px + 1.3, 0, 0.3 - k * 0.15, z + 2.1 + k * 0.32, z + 2.42 + k * 0.32, SURFACE.marble, STONE);
  for (const c of [px - pw + 0.25, px + pw - 0.25]) { if (s.near) { b.box(c - 0.24, c + 0.24, 0.45, 0.65, z + 1.55, z + 2.03, SURFACE.plaster, WHITE); b.column(c, z + 1.79, 0.65, 3.35, 0.15, SURFACE.plaster, WHITE, 18); } b.box(c - 0.22, c + 0.22, 3.35, 3.5, z + 1.57, z + 2.01, SURFACE.plaster, WHITE); }
  b.box(px - pw - 0.15, px + pw + 0.15, 3.5, 3.72, z, z + 2.2, SURFACE.plaster, WHITE, 'ftblrk');
  if (s.near) { b.block(f, -0.62, 0.62, 0.45, 2.95, 0, 0.08, SURFACE.plain, WHITE); b.block(f, -0.5, 0.5, 0.45, 2.75, 0.02, 0.12, SURFACE.oak, rgb(0x8a5a38)); for (const [y0, y1] of [[0.65, 1.35], [1.55, 2.6]]) for (const u of [-0.42, 0.06]) b.block(f, u, u + 0.36, y0, y1, 0.12, 0.15, SURFACE.oak, rgb(0x9b6a45)); b.lathe(px + 0.4, z + 0.17, [[0.02, 1.4], [0.04, 1.43], [0.02, 1.47]], 8, SURFACE.metal, rgb(0xcaa85a)); for (const k of [-1.6, 1.6]) planter(b, px + k, z + 1.1, 0.45, 0.2, random); }
}

function apartment(s: Site) {
  const { b, w, d, floors, random } = s, x = w / 2, z = d / 2, color = pick(PAINT, random), second = pick([rgb(0x8c5a44), rgb(0x9a8f86), rgb(0xc4ab92), rgb(0xa07a68)], random), top = GROUND_STOREY + (floors - 1) * STOREY, plan = rectangle(-x, -z, x, z);
  if (s.near) edges(plan).forEach(({ frame, length }, k) => {
    if (k === 0) { const n = Math.max(3, Math.round(length / 6)), u = length / n; for (let i = 0; i < n; i++) i === n >> 1 ? shopfrontLobby(b, frame, i * u, (i + 1) * u, STONE, random, true) : shopfront(b, frame, i * u, (i + 1) * u, GROUND_STOREY - 0.25, pick(ACCENT, random), random); }
    else wall(b, frame, length, 0, 1, { surface: SURFACE.tile, color: STONE, bay: 4, width: 2, sill: 1.6, head: 3, trim: FRAME }, random, GROUND_STOREY - 0.25);
    b.block(frame, 0, length, GROUND_STOREY - 0.25, GROUND_STOREY, 0, 0.3, SURFACE.concrete, STONE);
    // Colour changes every few bays so the slab reads as several staircases.
    const strips = k % 2 ? 1 : Math.max(3, Math.round(length / 11)), u = length / strips;
    for (let i = 0; i < strips; i++) { const part = new Frame(...([frame.at(i * u, 0, 0)[0], frame.at(i * u, 0, 0)[2], frame.ux, frame.uz] as [number, number, number, number])), alt = i % 2 === 1; wall(b, part, u, GROUND_STOREY, floors - 1, { surface: alt ? SURFACE.brick : SURFACE.painted, color: alt ? second : color, bay: 3.6, width: alt ? 1.4 : 2.2, sill: 0.9, head: 2.65, trim: WHITE, balcony: alt || k % 2 ? 0 : 0.85, ac: 0.35 }, random); if (strips > 1) b.block(part, -0.15, 0.15, GROUND_STOREY, top, 0, 0.35, SURFACE.painted, WHITE, 'flr'); }
  });
  else { farWall(s, plan, 0, GROUND_STOREY, SURFACE.farStrip, STONE); edges(plan).forEach(({ frame, length }, k) => { const n = k % 2 ? 1 : Math.max(3, Math.round(length / 11)), u = length / n; for (let i = 0; i < n; i++) b.panel(frame, i * u, (i + 1) * u, GROUND_STOREY, top, 0, SURFACE.farPunched, i % 2 ? second : color); }); }
  flatRoof(b, plan, top, SURFACE.painted, color); roofPlant(b, -x * 0.8, -z * 0.7, 0, z * 0.7, top, random); roofPlant(b, 0, -z * 0.7, x * 0.8, z * 0.7, top, random);
}

/** Public buildings: a stone hall with a colonnade, pediment and steps. */
function civic(s: Site) {
  const { b, w, d, floors, random } = s, x = w / 2, z = d / 2, front = z - 4.2, stone = pick([rgb(0xe6decd), rgb(0xd9cbb0), rgb(0xe9e6df)], random), base = 0.9, top = base + floors * 4, plan = rectangle(-x, -z, x, front), hall = Math.min(x * 0.55, 13), columns = Math.max(4, Math.round(hall * 2 / 3.2)), colTop = base + Math.min(floors, 3) * 4 - 0.8;
  b.box(-x, x, 0, base, -z, front, SURFACE.concrete, STONE, 'flr' + 'k');
  if (s.near) edges(plan).forEach(({ frame, length }) => { wall(b, frame, length, base, floors, { surface: SURFACE.plaster, color: stone, bay: 3.8, width: 1.5, sill: 0.9, head: 3.1, trim: WHITE }, random, 4); for (let k = 1; k <= floors; k++) b.block(frame, -0.15, length + 0.15, base + k * 4 - 0.3, base + k * 4 - 0.05, 0, k === floors ? 0.5 : 0.16, SURFACE.marble, stone); });
  else farWall(s, plan, base, top, SURFACE.farPunched, stone);
  flatRoof(b, plan, top, SURFACE.plaster, stone, 1);
  b.box(-hall, hall, 0, base, front, z, SURFACE.marble, stone); for (let k = 0; k < 5; k++) b.box(-hall + 1, hall - 1, 0, base - (k + 1) * 0.15, z + k * 0.36, z + (k + 1) * 0.36, SURFACE.marble, stone);
  for (let k = 0; k < columns; k++) { const c = -hall + 0.9 + k * (hall * 2 - 1.8) / (columns - 1); if (s.near) { b.box(c - 0.62, c + 0.62, base, base + 0.25, z - 1.4, z - 0.16, SURFACE.marble, stone); b.lathe(c, z - 0.78, [[0.58, base + 0.25], [0.6, base + 0.36], [0.48, base + 0.5], [0.48, base + 3], [0.4, colTop - 0.5], [0.44, colTop - 0.4], [0.58, colTop - 0.2]], 24, SURFACE.marble, stone); b.box(c - 0.62, c + 0.62, colTop - 0.2, colTop, z - 1.4, z - 0.16, SURFACE.marble, stone); } else b.column(c, z - 0.78, base, colTop, 0.48, SURFACE.marble, stone, 6); }
  b.box(-hall - 0.3, hall + 0.3, colTop, colTop + 1.1, front - 0.2, z, SURFACE.marble, stone, 'ftblrk'); b.box(-hall - 0.6, hall + 0.6, colTop + 1.1, colTop + 1.35, front - 0.2, z + 0.3, SURFACE.marble, stone, 'ftblrk');
  const y = colTop + 1.35, rise = hall * 0.3; b.face([[-hall - 0.6, y, z + 0.1], [hall + 0.6, y, z + 0.1], [0, y + rise, z + 0.1]], SURFACE.marble, stone); for (const k of [-1, 1]) { const e = [k * (hall + 0.8), y, z + 0.3] as const, r = [0, y + rise + 0.25, z + 0.3] as const, rb = [0, y + rise + 0.25, front - 0.3] as const, eb = [k * (hall + 0.8), y, front - 0.3] as const; b.face(k > 0 ? [e, eb, rb, r] : [e, r, rb, eb], SURFACE.roofTile, rgb(0x6d4a3c)); b.tube([e, r], [0.16, 0.16], 6, SURFACE.marble, stone); }
  if (s.near) { const f = new Frame(-1.6, front, 1, 0); b.block(f, -0.3, 3.5, base, base + 3.7, 0, 0.18, SURFACE.marble, stone); b.panel(f, 0, 3.2, base, base + 3.3, 0.19, SURFACE.glass, rgb(0x3a3428)); for (const u of [0, 1.56, 3.12]) b.block(f, u, u + 0.09, base, base + 3.3, 0.19, 0.25, SURFACE.wood, rgb(0x7a4a2c)); }
  flagpole(b, x - 1.5, z - 1, 0);
}
function flagpole(b: Builder, x: number, z: number, y: number) {
  b.tube([[x, y, z], [x, y + 9, z]], [0.07, 0.04], 8, SURFACE.metal, rgb(0xd8dbdd)); b.lathe(x, z, [[0.03, y + 9], [0.1, y + 9.08], [0.02, y + 9.18]], 8, SURFACE.metal, rgb(0xd9b45a));
  const red = rgb(0xd0231f), n = 8; for (let k = 0; k < n; k++) { const u = (i: number) => [x + 0.05 + i / n * 2, z + Math.sin(i * 0.9) * 0.1] as const, [ax, az] = u(k), [cx, cz] = u(k + 1); const q = [[ax, y + 7.5, az], [cx, y + 7.45, cz], [cx, y + 8.78, cz], [ax, y + 8.83, az]] as const; b.face(q, SURFACE.plain, red); b.face([...q].reverse(), SURFACE.plain, red); }
  const star = Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 0.13 : 0.34, q = Math.PI / 2 + k * Math.PI / 5; return [x + 1.05 + Math.cos(q) * r, y + 8.15 + Math.sin(q) * r] as const; }); for (const side of [0.13, -0.13]) for (let k = 0; k < 10; k++) { const p = star[k], q = star[(k + 1) % 10], t = [[x + 1.05, y + 8.15, z + side], [p[0], p[1], z + side], [q[0], q[1], z + side]] as const; b.face(side > 0 ? t : [t[0], t[2], t[1]], SURFACE.plain, rgb(0xf6d02f)); }
}

/** Long ribbon-window blocks: hospital, school, shopping centre. */
function ribbon(s: Site, look: { color: Rgb; accent: Rgb; glazed: boolean; canopy: string }) {
  const { b, w, d, floors, random } = s, x = w / 2, z = d / 2, top = GROUND_STOREY + (floors - 1) * STOREY, plan = look.glazed ? rounded(-x, -z, x, z, 6, 8) : rectangle(-x, -z, x, z);
  if (s.near) edges(plan).forEach(({ frame, length }) => {
    if (length > 6) { const n = Math.max(2, Math.round(length / 6)), u = length / n; for (let i = 0; i < n; i++) shopfrontLobby(b, frame, i * u, (i + 1) * u, look.color, random, i === n >> 1); } else { b.panel(frame, 0, length, 0, 0.4, 0, SURFACE.marble, look.color); b.panel(frame, 0, length, 0.4, GROUND_STOREY - 0.25, 0, SURFACE.glass, pane(random)); }
    b.panel(frame, 0, length, GROUND_STOREY - 0.25, GROUND_STOREY, 0, SURFACE.marble, look.color);
    if (look.glazed) curtain(b, frame, length, GROUND_STOREY, floors - 1, mix(look.accent, DARK, 0.3), rgb(0xd5d8da), 0.22, random, rgb(0x46606c));
    else { wall(b, frame, length, GROUND_STOREY, floors - 1, { surface: SURFACE.painted, color: look.color, bay: 3, width: 2.4, sill: 0.95, head: 2.6, trim: WHITE }, random); for (let k = 0; k < floors; k++) b.block(frame, 0, length, GROUND_STOREY + k * STOREY - 0.12, GROUND_STOREY + k * STOREY + 0.16, 0, 0.45, SURFACE.concrete, k % 2 ? WHITE : look.accent); }
  });
  else { farWall(s, plan, 0, GROUND_STOREY, SURFACE.farStrip, look.color); farWall(s, plan, GROUND_STOREY, top, look.glazed ? SURFACE.farCurtain : SURFACE.farPunched, look.glazed ? look.accent : look.color); }
  flatRoof(b, plan, top, SURFACE.painted, look.color, 1.1); roofPlant(b, -x * 0.8, -z * 0.7, 0, z * 0.7, top, random); roofPlant(b, 0, -z * 0.7, x * 0.8, z * 0.7, top, random);
  b.block(FLAT, -6, 6, 3.6, 3.9, z, z + 4, SURFACE.metal, look.accent, 'ftblrk'); for (const c of [-5.6, 5.6]) b.column(c, z + 3.6, 0, 3.6, 0.16, SURFACE.metal, WHITE, 14);
  if (look.canopy === 'cross') for (const [a, c, e, g] of [[-0.45, 0.45, -1.5, 1.5], [-1.5, 1.5, -0.45, 0.45]]) b.block(FLAT, a, c, top + 2.8 + e, top + 2.8 + g, z - 0.4, z - 0.1, SURFACE.plain, rgb(0xd22d2d), 'ftblrk');
  if (look.canopy === 'flag') flagpole(b, x * 0.6, z + 3, 0);
}

function industrial(s: Site) {
  const { b, w, d, floors, random } = s, x = w / 2, z = d / 2, h = 5.5 + floors * 1.8, color = pick([rgb(0xb9c2c6), rgb(0xa9b5a8), rgb(0xc9c0ae), rgb(0x8fa3b0)], random), accent = pick(ACCENT, random), spans = Math.max(1, Math.round(w / 16)), span = w / spans, rise = 2.2;
  const plan = rectangle(-x, -z, x, z); for (const { frame, length } of edges(plan)) { b.panel(frame, 0, length, 0, 1.2, 0, SURFACE.concrete, STONE); b.panel(frame, 0, length, 1.2, h, 0, SURFACE.metal, color); if (s.near) for (let u = 0; u <= length; u += 0.6) b.block(frame, u - 0.05, u + 0.05, 1.2, h, 0, 0.05, SURFACE.metal, color, 'flr'); b.block(frame, 0, length, h - 0.9, h - 0.35, 0.02, 0.09, SURFACE.plain, accent); }
  for (let i = 0; i < spans; i++) { const a = -x + i * span, c = a + span, m = (a + c) / 2, roof = mix(color, WHITE, 0.25);
    b.face([[a, h, z + 0.4], [m, h + rise, z + 0.4], [m, h + rise, -z - 0.4], [a, h, -z - 0.4]], SURFACE.metal, roof); b.face([[m, h + rise, z + 0.4], [c, h, z + 0.4], [c, h, -z - 0.4], [m, h + rise, -z - 0.4]], SURFACE.metal, roof);
    b.face([[a, h, z], [c, h, z], [m, h + rise, z]], SURFACE.metal, color); b.face([[c, h, -z], [a, h, -z], [m, h + rise, -z]], SURFACE.metal, color); b.lathe(m, 0, [[0.5, h + rise - 0.2], [0.5, h + rise + 0.5], [0.8, h + rise + 0.7], [0.2, h + rise + 1.1]], 14, SURFACE.metal, rgb(0xcdd2d4));
    const f = new Frame(a, z, 1, 0), g = Math.min(2.4, span * 0.28); b.block(f, span / 2 - g - 0.2, span / 2 + g + 0.2, 0, 4.7, 0, 0.12, SURFACE.plain, accent); for (let k = 0; k < (s.near ? 22 : 1); k++) { const u = s.near ? 0.2 : 4.4; b.block(f, span / 2 - g, span / 2 + g, k * u, k * u + u - (s.near ? 0.03 : 0), 0.12, s.near ? 0.16 : 0.13, SURFACE.metal, rgb(0xd0d4d6), 'ft'); }
    if (s.near) for (const k of [0.12, 0.88]) { b.panel(f, span * k - 1, span * k + 1, h - 2.4, h - 1.3, 0.03, SURFACE.glass, pane(random)); b.block(f, span * k - 1.06, span * k + 1.06, h - 2.46, h - 2.4, 0, 0.08, SURFACE.plain, WHITE); } }
  // What tells a works from a shed: a chimney, silos and pipes behind the halls of the larger ones.
  if (w < 34) return; const back = -z - 2.6, kind = Math.floor(random() * 3), pipe = rgb(0xc8cdcf);
  if (kind !== 1) { const cx = x * (random() < 0.5 ? -0.55 : 0.55), tall = 19 + random() * 7; b.lathe(cx, back, [[1.5, 0], [1.35, 2], [1.05, tall], [1.15, tall + 0.1], [1.15, tall + 0.5], [0.8, tall + 0.5]], 18, SURFACE.concrete, rgb(0xd9d3c8)); for (let k = 0; k < 3; k++) { const y = tall - 1 - k * 3, r = 1.07 + (tall - y) * 0.012; b.lathe(cx, back, [[r, y - 1.4], [r - 0.01, y]], 18, SURFACE.plain, rgb(0xb8392c)); } }
  if (kind !== 0) for (let k = 0; k < 3; k++) { const cx = (k - 1) * 4.6 + x * 0.1, top = h + 1.5; b.lathe(cx, back, [[1.9, 0], [1.9, top], [1.2, top + 1.1], [0.35, top + 1.6], [0.35, top + 2]], 18, SURFACE.metal, pipe); for (let y = 1.6; y < top; y += 1.6) b.lathe(cx, back, [[1.94, y], [1.94, y + 0.1]], 18, SURFACE.metal, rgb(0x9ba3a6)); }
  for (const y of [h - 1.8, h - 2.4]) b.tube([[-x * 0.85, y, -z - 0.5], [x * 0.85, y, -z - 0.5]], [0.16, 0.16], 8, SURFACE.metal, accent);
}

/** Fences, hedges and planting between the pavement and the building. z runs toward the street. */
function forecourt(s: Site, style: string, whole: { x0: number; x1: number; z1: number }) {
  const { b, w, random } = s, street = whole.z1 - 0.4, left = whole.x0 + 0.5, right = whole.x1 - 0.5;
  if (style === 'house') {
    const gate = Math.max(left + 3, -w * 0.17), f = new Frame(left, street, 1, 0), wallColor = pick([WHITE, rgb(0xe3d8c2)], random);
    for (const [a, c] of [[0, gate - left - 1.5], [gate - left + 1.5, right - left]]) { b.block(f, a, c, 0, 0.65, -0.24, 0, SURFACE.plaster, wallColor, 'ftlrk'); for (let u = a + 0.1; u < c; u += 0.17) b.block(f, u, u + 0.025, 0.65, 1.6, -0.14, -0.115, SURFACE.metal, RAIL, 'flrk'); b.block(f, a, c, 1.52, 1.57, -0.15, -0.1, SURFACE.metal, RAIL, 'ftk'); for (let u = a; u <= c + 0.01; u += Math.max(2.6, (c - a) / Math.max(1, Math.round((c - a) / 3.2)))) { b.block(f, u - 0.17, u + 0.17, 0, 1.75, -0.3, 0.06, SURFACE.plaster, wallColor, 'flrk'); b.block(f, u - 0.23, u + 0.23, 1.75, 1.85, -0.36, 0.12, SURFACE.concrete, STONE, 'ftblrk'); } }
    for (let u = gate - 1.3; u <= gate + 1.3; u += 0.14) b.block(FLAT, u, u + 0.03, 0.1, 1.7, street - 0.14, street - 0.11, SURFACE.metal, DARK, 'flrk'); for (const y of [0.15, 1.05, 1.66]) b.block(FLAT, gate - 1.35, gate + 1.35, y, y + 0.05, street - 0.15, street - 0.1, SURFACE.metal, DARK, 'ftbk');
    for (let u = left + 1; u < right; u += 1.05) if (Math.abs(u - gate) > 2.1) shrub(b, u, street - 0.9, 0, 0.55 + random() * 0.2, random);
  } else if (style !== 'industrial') {
    for (let u = left + 3; u < right - 2; u += 7) if (Math.abs(u) > 5) { const z = street - 0.6; b.box(u - 1.5, u + 1.5, 0, 0.5, z - 0.5, z + 0.5, SURFACE.marble, STONE); for (let k = -1.1; k <= 1.2; k += 0.72) shrub(b, u + k, z, 0.48, 0.42, random, 34); }
  }
}

export function buildLot(lot: Lot, near: boolean, stage?: Stage): Builder {
  if (lot.site) { const b = new Builder(), i = lot.site.plan, whole = localBounds(lot, i); yard(b, whole, i.style, i.footprint.z1 - i.footprint.z0); buildSite(b, i, stage ?? { phase: 'dig', floors: 0 }, near, () => { b.append(buildLot({ ...lot, site: null, made: false, building: i }, false)); }); return b; }
  const b = new Builder(), i = standing(lot)!, f = i.footprint, w = f.x1 - f.x0, d = f.z1 - f.z0, s: Site = { b, w, d, floors: i.floors, random: randomFrom(i.seed), near };
  switch (i.style) {
    case 'tower': tower(s); break; case 'shophouse': shophouses(s); break; case 'house': house(s); break; case 'apartment': apartment(s); break; case 'civic': civic(s); break; case 'industrial': industrial(s); break;
    case 'hospital': ribbon(s, { color: rgb(0xf3f4f2), accent: rgb(0x4aa0a8), glazed: false, canopy: 'cross' }); break; case 'school': ribbon(s, { color: rgb(0xf1dc9a), accent: rgb(0xb8543a), glazed: false, canopy: 'flag' }); break; case 'mall': ribbon(s, { color: rgb(0xe6e2da), accent: rgb(0x8c2f3e), glazed: true, canopy: '' }); break;
    case 'cottage': home(b, i, near, s.random); if (near) cottageYard(b, lot, randomFrom(i.seed + 9)); return b;
    case 'garden': { const whole = localBounds(lot, i); yard(b, whole, i.style, d); garden(b, i, whole.z1, near, s.random); return b; }
    case 'lane': yard(b, { ...localBounds(lot, i) }, i.style, d); lane(b, i, lot.mouth ?? 0, near); return b;
    default: throw new Error(`Unknown building style ${i.style}`);
  }
  if (lot.made) { const whole = localBounds(lot, i); yard(b, whole, i.style, d); if (i.style === 'house') { const c = Math.max(whole.x0 + 3.5, -w * 0.17); b.face([[c - 1.3, 0.115, whole.z1], [c + 1.3, 0.115, whole.z1], [c + 1.3, 0.115, d / 2 - 3], [c - 1.3, 0.115, d / 2 - 3]], SURFACE.plaza, rgb(0xffffff)); } }
  if (near) forecourt({ ...s, random: randomFrom(i.seed + 9) }, i.style, localBounds(lot, i));
  return b;
}

