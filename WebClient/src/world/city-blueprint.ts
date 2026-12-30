import { CAKE, MARSHMALLOW } from './puffy';
import { apertureRow, shiftApertures, wallBays, type Aperture, type BalconyView, type WallSide } from './blueprint';
import { ACCENT, GROUND_STOREY, PAINT, ROOF } from './buildings';
import { pick, STOREY as EXT_STOREY, WHITE } from './facade';
import { SURFACE, type Surface } from './material';
import { mix, randomFrom, rgb, type Rgb } from './types';

export type BigHouseShape = 'winged' | 'manor' | 'castle' | 'stacked' | 'farmhouse' | 'gabledTown';

export interface BuildingInteriorSpec {
  shape?: BigHouseShape;
  /** Exterior footprint dimensions used to build the blueprint (for `mapExtToIntInterval`). */
  extW: number;
  extD: number;
  /** Exact exterior-matched wall & trim palette. */
  wallSurface: Surface;
  wallColor: Rgb;
  lowerColor?: Rgb;
  trimColor: Rgb;
  accentColor: Rgb;
  glassTint: Rgb;
  frameWidth: number;
  revealDepth: number;
  /** Exterior openings on each wall in building-local exterior coordinates. */
  openings: Record<WallSide, Aperture[]>;
  /** Corner turret projection visible inside for `castle` houses. */
  turret?: { side: 'left' | 'right'; radius: number; wallColor: Rgb };
  /** Overhead ceiling beams for farmhouse / rustic / industrial interiors. */
  beams?: { color: Rgb; surface: Surface; spacing: number };
  /** Balcony railing palette matched to exterior building (used on apartment/hotel suites & upper balconies). */
  balcony?: BalconyView;
}

const HOUSE_SHAPES: readonly BigHouseShape[] = ['winged', 'manor', 'castle', 'stacked', 'farmhouse', 'gabledTown'];
const SLATE = rgb(0x59636b), GLASS = rgb(0x9fd3e2), HONEY = rgb(0xe4b87e), COCOA = rgb(0x5b463d), WOOD = mix(HONEY, COCOA, 0.12);
const TOWER_TINTS = [0x9fd3e2, 0xa6dccd, 0xa9c8ec].map(rgb);
const CIVIC_STONES = [rgb(0xffefd0), rgb(0xffe6c8), rgb(0xfff6e4)];
const IND_COLORS = [rgb(0xe58a6c), rgb(0x8fc3c4), rgb(0xf6d48f), rgb(0xb7d39a)];
const HOTEL_BODIES = [0xfff0d6, 0xffe3d2, 0xe9f2ea].map(rgb);

/** Same bay generator as `shopfrontLobby` in `buildings.ts` (ground floor public/tower/apartment/hotel). */
function lobbyBays(length: number, minBays: number, glassTint: Rgb): Aperture[] {
  void glassTint;
  const n = Math.max(minBays, Math.round(length / 6));
  const bay = length / n;
  return Array.from({ length: n }, (_, i) => ({
    u0: i * bay + 0.55,
    u1: (i + 1) * bay - 0.55,
    v0: 0.5,
    v1: 3.45,
    cols: Math.max(2, Math.round((bay - 1.1) / 1.4)),
    rows: 2,
    arch: true,
    kind: 'glassWall' as const,
  }));
}

/** Same bay generator as `curtain()` in `buildings.ts` (upper glass tower / mall / casino). */
function curtainBays(length: number, sill = 0.84, head = 3.05): Aperture[] {
  const n = Math.max(1, Math.round(length / 3.2));
  const bay = length / n;
  return Array.from({ length: n }, (_, i) => ({
    u0: i * bay + 0.16,
    u1: (i + 1) * bay - 0.16,
    v0: sill,
    v1: head,
    cols: 2,
    rows: 1,
    arch: false,
    kind: 'glassWall' as const,
  }));
}

/**
 * Deterministically mirrors `houses.ts` `house()` RNG stream so a detached villa's interior matches
 * its exact exterior shape (`winged`, `manor`, `castle`, `stacked`, `farmhouse`, `gabledTown`),
 * colours, window spacing, modern square glazing, corner turret alcove, and timber/brick surfaces.
 */
export function houseBlueprint(
  seed: number,
  extW: number,
  extD: number,
  floors: number,
  floor: number,
  height: number,
): BuildingInteriorSpec {
  const random = randomFrom(seed);
  const shape = HOUSE_SHAPES[Math.floor(random() * HOUSE_SHAPES.length)];
  const clampedFloors = Math.min(shape === 'farmhouse' ? 2 : 3, Math.max(1, floors));
  const head = Math.min(height - 0.25, 2.65);

  if (shape === 'winged') {
    const color = pick(PAINT, random);
    pick(ROOF, random);
    const wing = random() < 0.5 ? -1 : 1;
    const accent = pick(ACCENT, random);
    const isBrick = random() < 0.25;
    const body = isBrick ? rgb(0xf0bfa2) : color;
    const w = extW * 0.86, d = extD * 0.72;
    const sideW = (len: number) => wallBays(len, 3.6, 1.6, 0.85, head, true);
    const doorU = w / 2 - wing * (w / 2) * 0.4;
    const front = floor === 0
      ? [...wallBays(Math.max(0, doorU - 1.05), 3.6, 1.6, 0.85, head, true), ...shiftApertures(wallBays(Math.max(0, w - doorU - 1.05), 3.6, 1.6, 0.85, head, true), doorU + 1.05)]
      : sideW(w);
    return {
      shape,
      extW: w,
      extD: d,
      wallSurface: isBrick ? SURFACE.brick : SURFACE.painted,
      wallColor: mix(body, WHITE, 0.42),
      lowerColor: isBrick ? mix(body, WHITE, 0.2) : undefined,
      trimColor: WHITE,
      accentColor: accent,
      glassTint: GLASS,
      frameWidth: 0.09,
      revealDepth: 0.24,
      openings: { front, right: sideW(d), rear: sideW(w), left: sideW(d) },
    };
  }

  // Remaining 5 shapes share `choose(s, wide, deep)` RNG sequence from `houses.ts`.
  const wide = shape === 'manor' ? 0.88 : shape === 'castle' ? 0.8 : shape === 'stacked' ? 0.86 : shape === 'farmhouse' ? 0.9 : 0.8;
  const deep = shape === 'manor' ? 0.66 : shape === 'castle' ? 0.68 : shape === 'stacked' ? 0.72 : shape === 'farmhouse' ? 0.6 : 0.7;
  const color = pick(PAINT, random);
  const accent = pick(ACCENT, random);
  pick(ROOF, random);
  const w = extW * wide, d = extD * deep;
  const baseBay = 3.4, baseWidth = 1.55;
  const standardSide = (len: number) => wallBays(len, baseBay, baseWidth, 0.85, head, true);

  if (shape === 'stacked') {
    const isTimberFloor = floor % 2 === 1;
    // Matches `stacked()` in `houses.ts` which uses `wall()` (tall arched bays, white frames).
    const sq = (len: number) => wallBays(len, 2.9, 2.1, 0.35, Math.min(height - 0.2, 2.75), true, 'glassWall');
    const wallColor = isTimberFloor ? mix(WOOD, WHITE, 0.3) : (floor ? mix(color, WHITE, 0.55) : mix(color, WHITE, 0.4));
    return {
      shape,
      extW: w,
      extD: d,
      wallSurface: isTimberFloor ? SURFACE.oak : SURFACE.painted,
      wallColor,
      trimColor: WHITE,
      accentColor: accent,
      glassTint: GLASS,
      frameWidth: 0.06,
      revealDepth: 0.22,
      openings: { front: sq(w), right: sq(d), rear: sq(w), left: sq(d) },
      beams: isTimberFloor ? { color: mix(COCOA, WOOD, 0.45), surface: SURFACE.oak, spacing: 2.6 } : undefined,
    };
  }

  if (shape === 'castle') {
    // Discard shutter coin flip (`random() < 0.7`), then read corner side (`random() < 0.5`).
    random();
    const k = random() < 0.5 ? -1 : 1;
    const turretR = Math.min(2.7, (w / 2) * 0.42);
    const doorU = w / 2 - k * (w / 2) * 0.38;
    const front = floor === 0
      ? [...wallBays(Math.max(0, doorU - 1.05), baseBay, baseWidth, 0.85, head, true), ...shiftApertures(wallBays(Math.max(0, w - doorU - 1.05), baseBay, baseWidth, 0.85, head, true), doorU + 1.05)]
      : standardSide(w);
    return {
      shape,
      extW: w,
      extD: d,
      wallSurface: SURFACE.painted,
      wallColor: mix(color, WHITE, 0.45),
      lowerColor: mix(color, rgb(0xe6dcc8), 0.35),
      trimColor: WHITE,
      accentColor: accent,
      glassTint: GLASS,
      frameWidth: 0.1,
      revealDepth: 0.28,
      openings: { front, right: standardSide(d), rear: standardSide(w), left: standardSide(d) },
      turret: { side: k > 0 ? 'right' : 'left', radius: Math.min(1.5, turretR * 0.6), wallColor: mix(color, WHITE, 0.55) },
    };
  }

  const centeredFront = floor === 0
    ? [...wallBays(Math.max(0, w / 2 - 1.05), baseBay, baseWidth, 0.85, head, true), ...shiftApertures(wallBays(Math.max(0, w / 2 - 1.05), baseBay, baseWidth, 0.85, head, true), w / 2 + 1.05)]
    : standardSide(w);

  void clampedFloors;
  return {
    shape,
    extW: w,
    extD: d,
    wallSurface: SURFACE.painted,
    wallColor: mix(color, WHITE, 0.45),
    lowerColor: shape === 'manor' ? mix(color, WHITE, 0.65) : shape === 'gabledTown' ? mix(accent, WHITE, 0.72) : undefined,
    trimColor: WHITE,
    accentColor: accent,
    glassTint: GLASS,
    frameWidth: 0.1,
    revealDepth: 0.24,
    openings: { front: centeredFront, right: standardSide(d), rear: standardSide(w), left: standardSide(d) },
    beams: shape === 'farmhouse' ? { color: mix(HONEY, COCOA, 0.28), surface: SURFACE.oak, spacing: 2.3 } : undefined,
    balcony: shape === 'gabledTown' && floor > 0
      ? { x0: -w * 0.25, x1: w * 0.25, depth: 1.0, rail: 'baluster', railColor: mix(accent, WHITE, 0.35), deckSurface: SURFACE.plain, deckColor: WHITE }
      : undefined,
  };
}

/**
 * Deterministically mirrors `buildings.ts` palettes, window bays, glazing, and balcony trims
 * for commercial, civic, residential apartment, hotel, and industrial buildings.
 */
export function cityBlueprint(
  extStyle: string,
  roomStyle: string,
  seed: number,
  extW: number,
  extD: number,
  floors: number,
  floor: number,
  height: number,
): BuildingInteriorSpec | null {
  if (extStyle === 'house') return houseBlueprint(seed, extW, extD, floors, floor, height);
  if (roomStyle === 'roof' || roomStyle === 'corridor' || roomStyle === 'bar') return null;

  const random = randomFrom(seed);
  const head = Math.min(height - 0.25, 2.75);
  const empty: Record<WallSide, Aperture[]> = { front: [], right: [], rear: [], left: [] };

  switch (extStyle) {
    case 'tower': {
      Math.floor(random() * 4);
      const body = pick(PAINT, random);
      const accent = pick(ACCENT, random);
      pick(ROOF, random);
      const tint = pick(TOWER_TINTS, random);
      const stone = mix(body, WHITE, 0.45);
      const isPodium = floor < 2;
      const front = floor === 0 ? lobbyBays(extW, 2, tint) : isPodium ? wallBays(extW, 3, 1.7, 0.8, Math.min(height - 0.2, 2.7), true) : curtainBays(extW, 0.45, Math.min(height - 0.2, 2.9));
      const side = floor === 0 ? lobbyBays(extD, 2, tint) : isPodium ? wallBays(extD, 3, 1.7, 0.8, Math.min(height - 0.2, 2.7), true) : curtainBays(extD, 0.45, Math.min(height - 0.2, 2.9));
      return {
        extW, extD,
        wallSurface: SURFACE.painted,
        wallColor: mix(isPodium ? stone : body, WHITE, 0.55),
        lowerColor: mix(accent, WHITE, 0.65),
        trimColor: isPodium ? WHITE : SLATE,
        accentColor: accent,
        glassTint: tint,
        frameWidth: isPodium ? 0.08 : 0.045,
        revealDepth: 0.22,
        openings: { front, right: side, rear: front, left: side },
      };
    }

    case 'apartment': {
      const first = Math.floor(random() * PAINT.length);
      const colors = [0, 1, 2].map(k => PAINT[(first + k * 2) % PAINT.length]);
      const tiles = pick(ROOF, random);
      const accent = colors[1];
      const suiteFront = roomStyle === 'flat' ? [] : floor === 0 ? lobbyBays(extW, 3, GLASS) : wallBays(extW, 3.6, 1.7, 0.9, Math.min(height - 0.2, 2.65), true);
      const suiteSide = roomStyle === 'flat' ? [] : floor === 0 ? wallBays(extD, 4, 1.7, 1.0, Math.min(height - 0.2, 3.0), true) : wallBays(extD, 3.6, 1.7, 0.9, Math.min(height - 0.2, 2.65), true);
      const suiteRear = roomStyle === 'flat' ? [] : floor === 0 ? wallBays(extW, 4, 1.7, 1.0, Math.min(height - 0.2, 3.0), true) : wallBays(extW, 3.6, 1.7, 0.9, Math.min(height - 0.2, 2.65), true);
      return {
        extW, extD,
        wallSurface: SURFACE.painted,
        wallColor: mix(colors[0], WHITE, 0.45),
        lowerColor: roomStyle === 'flat' ? undefined : mix(accent, WHITE, 0.4),
        trimColor: WHITE,
        accentColor: tiles,
        glassTint: GLASS,
        frameWidth: 0.09,
        revealDepth: 0.22,
        openings: roomStyle === 'flat' ? empty : { front: suiteFront, right: suiteSide, rear: suiteRear, left: suiteSide },
        balcony: roomStyle === 'flat' ? { x0: -extW / 2, x1: extW / 2, depth: 1.05, rail: 'baluster', railColor: mix(pick(MARSHMALLOW, randomFrom(seed)).accent, WHITE, 0.4), deckSurface: SURFACE.tile, deckColor: rgb(0xe7dfd0), planters: true } : undefined,
      };
    }

    case 'hotel': {
      const body = pick(HOTEL_BODIES, random);
      const accent = pick(CAKE, randomFrom(seed)).accent;
      const front = roomStyle === 'hotelroom' ? [] : floor === 0 ? lobbyBays(extW, 2, GLASS) : wallBays(extW, 3, 1.8, 0.9, Math.min(height - 0.2, 2.65), true);
      const side = roomStyle === 'hotelroom' ? [] : floor === 0 ? lobbyBays(extD, 2, GLASS) : wallBays(extD, 3, 1.8, 0.9, Math.min(height - 0.2, 2.65), true);
      return {
        extW, extD,
        wallSurface: SURFACE.painted,
        wallColor: mix(body, WHITE, 0.35),
        lowerColor: mix(accent, WHITE, 0.35),
        trimColor: WHITE,
        accentColor: accent,
        glassTint: GLASS,
        frameWidth: 0.09,
        revealDepth: 0.24,
        openings: roomStyle === 'hotelroom' ? empty : { front, right: side, rear: front, left: side },
        balcony: roomStyle === 'hotelroom' ? { x0: -extW / 2, x1: extW / 2, depth: 1.05, rail: 'glass', railColor: accent, deckSurface: SURFACE.tile, deckColor: rgb(0xe7dfd0), planters: true } : undefined,
      };
    }

    case 'civic': {
      const stone = pick(CIVIC_STONES, random);
      const tiles = pick(ROOF, random);
      const dMain = Math.max(8, extD - 4.2);
      const hWin = Math.min(height - 0.25, 3.1);
      return {
        extW, extD: dMain,
        wallSurface: SURFACE.painted,
        wallColor: mix(stone, WHITE, 0.25),
        lowerColor: rgb(0xd09a6c),
        trimColor: WHITE,
        accentColor: tiles,
        glassTint: GLASS,
        frameWidth: 0.1,
        revealDepth: 0.28,
        openings: {
          front: wallBays(extW, 3.8, 1.6, 0.9, hWin, true),
          right: wallBays(dMain, 3.8, 1.6, 0.9, hWin, true),
          rear: wallBays(extW, 3.8, 1.6, 0.9, hWin, true),
          left: wallBays(dMain, 3.8, 1.6, 0.9, hWin, true),
        },
      };
    }

    case 'hospital': {
      const color = rgb(0xf3fbf2), accent = rgb(0x55aeb0);
      const front = floor === 0 ? lobbyBays(extW, 2, GLASS) : wallBays(extW, 3, 1.8, 0.9, Math.min(height - 0.2, 2.65), true);
      const side = floor === 0 ? lobbyBays(extD, 2, GLASS) : wallBays(extD, 3, 1.8, 0.9, Math.min(height - 0.2, 2.65), true);
      return {
        extW, extD,
        wallSurface: SURFACE.painted,
        wallColor: color,
        lowerColor: mix(accent, WHITE, 0.5),
        trimColor: WHITE,
        accentColor: accent,
        glassTint: GLASS,
        frameWidth: 0.08,
        revealDepth: 0.22,
        openings: { front, right: side, rear: front, left: side },
      };
    }

    case 'school': {
      const color = rgb(0xffe6a0), accent = rgb(0xdd6a4c);
      const front = floor === 0 ? lobbyBays(extW, 2, GLASS) : wallBays(extW, 3, 1.8, 0.9, Math.min(height - 0.2, 2.65), true);
      const side = floor === 0 ? lobbyBays(extD, 2, GLASS) : wallBays(extD, 3, 1.8, 0.9, Math.min(height - 0.2, 2.65), true);
      return {
        extW, extD,
        wallSurface: SURFACE.painted,
        wallColor: mix(color, WHITE, 0.55),
        lowerColor: rgb(0xa9d198),
        trimColor: WHITE,
        accentColor: accent,
        glassTint: GLASS,
        frameWidth: 0.09,
        revealDepth: 0.22,
        openings: { front, right: side, rear: front, left: side },
      };
    }

    case 'mall':
    case 'casino': {
      const isCasino = extStyle === 'casino';
      const body = isCasino ? rgb(0xf7dfc0) : rgb(0xfff0dc);
      const accent = isCasino ? rgb(0x9c4a70) : rgb(0xdf7f95);
      const front = floor === 0 ? lobbyBays(extW, 2, GLASS) : curtainBays(extW, isCasino ? 1.8 : 0.4, Math.min(height - 0.2, isCasino ? 3.4 : 3.2));
      const side = floor === 0 ? lobbyBays(extD, 2, GLASS) : curtainBays(extD, isCasino ? 1.8 : 0.4, Math.min(height - 0.2, isCasino ? 3.4 : 3.2));
      return {
        extW, extD,
        wallSurface: SURFACE.painted,
        wallColor: isCasino ? rgb(0x7a3247) : mix(body, WHITE, 0.35),
        lowerColor: isCasino ? rgb(0x4a2436) : mix(accent, WHITE, 0.35),
        trimColor: WHITE,
        accentColor: accent,
        glassTint: GLASS,
        frameWidth: 0.06,
        revealDepth: 0.22,
        openings: { front, right: side, rear: front, left: side },
      };
    }

    case 'shophouse': {
      const units = Math.max(2, Math.round(extW / 5.4));
      const unitW = extW / units;
      const front: Aperture[] = [];
      for (let i = 0; i < units; i++) {
        front.push({
          u0: i * unitW + 0.55,
          u1: (i + 1) * unitW - 0.55,
          v0: floor === 0 ? 0.55 : 0.85,
          v1: Math.min(height - 0.25, floor === 0 ? 2.9 : 2.65),
          cols: floor === 0 ? 2 : 1,
          arch: true,
          kind: floor === 0 ? 'glassWall' : 'window',
        });
      }
      // Side party walls of row shophouses have ZERO windows on the exterior (`buildings.ts` line 62)!
      return {
        extW, extD,
        wallSurface: SURFACE.painted,
        wallColor: rgb(0xfff0d6),
        lowerColor: rgb(0x92c9b0),
        trimColor: WHITE,
        accentColor: rgb(0xe2604a),
        glassTint: GLASS,
        frameWidth: 0.08,
        revealDepth: 0.22,
        openings: { front, right: [], rear: apertureRow(0, extW, units, 1.4, 0.85, head, 2, 1, true), left: [] },
      };
    }

    case 'industrial': {
      const color = pick(IND_COLORS, random);
      const accent = pick(ACCENT, random);
      const spans = Math.max(1, Math.round(extW / 13));
      const span = extW / spans;
      const clerestory = (len: number, count: number) =>
        Array.from({ length: count }, (_, i) => {
          const base = i * (len / count), seg = len / count;
          return [
            { u0: base + seg * 0.12 - 0.55, u1: base + seg * 0.12 + 0.55, v0: Math.max(1.8, height - 2.2), v1: Math.min(height - 0.45, height - 0.7), cols: 2, arch: true },
            { u0: base + seg * 0.88 - 0.55, u1: base + seg * 0.88 + 0.55, v0: Math.max(1.8, height - 2.2), v1: Math.min(height - 0.45, height - 0.7), cols: 2, arch: true },
          ];
        }).flat().filter(h => h.u0 > 0.2 && h.u1 < len - 0.2);
      void span;
      return {
        extW, extD,
        wallSurface: SURFACE.concrete,
        wallColor: mix(color, WHITE, 0.65),
        lowerColor: mix(color, rgb(0xd6d2c6), 0.3),
        trimColor: WHITE,
        accentColor: accent,
        glassTint: GLASS,
        frameWidth: 0.08,
        revealDepth: 0.22,
        openings: { front: clerestory(extW, spans), right: [], rear: clerestory(extW, spans), left: [] },
      };
    }

    default:
      return null;
  }
}

export { EXT_STOREY, GROUND_STOREY };
