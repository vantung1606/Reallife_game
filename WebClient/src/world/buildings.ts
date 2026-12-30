import { Builder, FLAT, Frame } from './builder';
import { HOME_ROOFS, PORCH } from './cottage';
import { home } from './homes';
import { nightbar } from './nightbar';
import { cakeHotel, cottonHouse } from './puffy';
import { breadWorks, crayonSchool, giftMall, heartHospital, jellyHall, loafRow, partyCasino, sundaeTower } from './sweets';
import { cottageYard } from './yard';
import { house } from './houses';
import { SURFACE, type Surface } from './material';
import { edges, pick, shrub, WHITE, type Point, type Random } from './facade';
import { ball, COCOA, HONEY } from './story';
import { buildSite, garden, lane, localBounds, yard, type Stage } from './sites';
import { mix, placeName, randomFrom, rgb, standing, type Lot, type Rgb } from './types';

/** near = full detail, built only around the player; far = the same shape with windows computed in the shader. */
export interface Site { b: Builder; w: number; d: number; floors: number; random: Random; near: boolean }
export const GROUND_STOREY = 4.2;
export const PAINT = [0xffeec4, 0xffd9ba, 0xd3edd0, 0xfff7e6, 0xc8e5f0, 0xfbcfc6, 0xe2d5f0, 0xe0ecb8, 0xffe0a6].map(rgb), ACCENT = [0xe2604a, 0x3f9d9d, 0x64a65c, 0xf0a63c, 0x5b86c7, 0xc75f86, 0x9a6a45].map(rgb), ROOF = [0xe0704c, 0xc9584a, 0x5d9aa8, 0xe8964c, 0x8f79b0].map(rgb);

export const farWall = (s: Site, plan: readonly Point[], y0: number, y1: number, surface: Surface, color: Rgb) => { for (const { frame, length } of edges(plan)) s.b.panel(frame, 0, length, y0, y1, 0, surface, color); };


/** Parking bays on both sides of the way to the door, where Garage.Bays puts cars. False where the yard is too shallow. */
function bays(b: Builder, front: number, whole: { x0: number; x1: number; z1: number }, near: boolean) {
  const W = 2.9, D = 5.2, F = 5.2, z0 = front + 1, z1 = z0 + D; if (whole.z1 - front < D + 1.2) return false; const line = (u0: number, u1: number, a: number, c: number) => b.face([[u0, 0.135, c], [u1, 0.135, c], [u1, 0.135, a], [u0, 0.135, a]], SURFACE.plain, WHITE);
  for (const s of [1, -1]) { let n = 0; while (s > 0 ? F + n * W + W / 2 <= whole.x1 - 0.6 : -F - n * W - W / 2 >= whole.x0 + 0.6) n++; if (!n) continue; const a = s > 0 ? F - W / 2 : -F - (n - 1) * W - W / 2, e = a + n * W; b.face([[a, 0.125, z1], [e, 0.125, z1], [e, 0.125, z0], [a, 0.125, z0]], SURFACE.asphalt, rgb(0xf4ecf2)); for (let k = 0; k <= n; k++) line(a + k * W - 0.05, a + k * W + 0.05, z0, z1); line(a, e, z0, z0 + 0.1); if (!near) continue;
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
  const b = new Builder(), i = standing(lot)!, f = i.footprint, w = f.x1 - f.x0, d = f.z1 - f.z0, s: Site = { b, w, d, floors: i.floors, random: randomFrom(i.seed), near }, named = !!placeName(lot);
  switch (i.style) {
    case 'tower': sundaeTower({ ...s, named }); break; case 'shophouse': if (lot.kind === 'bar') nightbar(s); else loafRow(s); break; case 'house': house(s); break; case 'apartment': cottonHouse({ ...s, named }); break; case 'civic': jellyHall(s); break; case 'industrial': breadWorks(s); break;
    case 'hospital': heartHospital({ ...s, named }); break; case 'school': crayonSchool({ ...s, named }); break; case 'mall': giftMall({ ...s, named }); break; case 'hotel': cakeHotel({ ...s, named }); break; case 'casino': partyCasino({ ...s, named }); break;
    case 'cottage': home(b, i, near, s.random); if (near && !i.open) b.append(homeYard(lot)); return b;
    case 'garden': { const whole = localBounds(lot, i); yard(b, whole, i.style, d); garden(b, i, whole.z1, near, s.random); return b; }
    case 'lane': yard(b, { ...localBounds(lot, i) }, i.style, d); lane(b, i, lot.mouth ?? 0, near); return b;
    default: throw new Error(`Unknown building style ${i.style}`);
  }
  if (lot.made) { const whole = localBounds(lot, i); yard(b, whole, i.style, d); if (i.style === 'house') { const c = Math.max(whole.x0 + 3.5, -w * 0.17); b.face([[c - 1.3, 0.115, whole.z1], [c + 1.3, 0.115, whole.z1], [c + 1.3, 0.115, d / 2 - 3], [c - 1.3, 0.115, d / 2 - 3]], SURFACE.plaza, rgb(0xffffff)); } }
  const parks = (i.style === 'apartment' || i.style === 'hotel') && bays(b, d / 2, localBounds(lot, i), near); if (near && !parks) forecourt({ ...s, random: randomFrom(i.seed + 9) }, i.style, localBounds(lot, i));
  return b;
}

