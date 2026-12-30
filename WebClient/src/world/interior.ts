import { Group, Mesh, type Material, type MeshStandardMaterial } from 'three';
import { nameBoard } from './signs';
import { mapExtToIntInterval, type Aperture, type WallSide } from './blueprint';
import { cornice, dress, flags, lampBall, mobiles, pattern, roundRug, scallops, skirting, sweetOf } from './cozy';
import { cityBlueprint, type BuildingInteriorSpec } from './city-blueprint';
import { Builder, Frame } from './builder';
import { DOORWAY, passage } from './cottage';
import { DARK, WHITE } from './facade';
import { DEEP, NEON, PLUM } from './nightbar';
import { PartyLights } from './party';
import { archCorners, archFrame, ball, CREAM } from './story';
import { HOME_FLOORS, HOME_PAINTS, homeShell, roomBlueprint, softer, STOREY } from './home-interior';
import { addFurniture } from './furniture';
/** What stands on the shelves, where it is not books. */
const SHELVES: Record<string, string> = { hospital: 'medicine', cafe: 'medicine', canteen: 'medicine', ward: 'medicine', mall: 'stock', factory: 'stock' };
import { SURFACE, type Surface } from './material';
import { nightLight } from './night';
import { holes, lift, stairs, terrace, without, type Flight } from './floors';
import { KERB } from './streets';
import { between } from '../build/rooms';
import { mix, rgb, type Rect, type Rgb } from './types';

export interface Station { id: number; action: 'work' | 'eat' | 'rest' | 'sit' | 'light' | 'wardrobe' | 'up' | 'down' | 'lift' | 'register' | 'dance' | 'menu' | 'measure' | 'doctor' | 'unit' | 'out' | 'door' | 'suites' | 'chips' | 'roulette' | 'blackjack' | 'poker' | 'dice' | 'slot' | 'billiard'; x: number; z: number; yaw: number; label: string }
/** The inside of a building exactly as the server describes it. */
export interface Room extends Rect { style: string; name: string; job: string | null; height: number; front: number; doorX: number; items: [kind: string, x: number, z: number, turn: number, color?: number][]; /** Homes: which floor this is, of how many, and what the owner chose. */ floor?: number; floors?: number; level?: number; floorStyle?: number; roomColor?: number; /** Exterior building identity attached from WorldMap so the interior mirrors the exact facade. */ build?: number; house?: number; wallColor?: number; roofColor?: number; doorColor?: number; /** City/villa exterior metadata for Phase 2 consistency. */ extStyle?: string; extSeed?: number; extW?: number; extD?: number; extFloors?: number; /** The number of a flat or hotel room. */ suite?: number; /** Height of the floor when it is not where it would be in the house. */ base?: number; /** Height above the ground floor, the stairs one walks on, and the names of all floors the lift stops at. */ above?: number; flights?: Flight[]; storeys?: string[]; /** The player owns this home. */ mine?: boolean; stations: Station[]; solids: Area[]; /** Inner walls and the openings between them. */ partitions?: Area[]; doorways?: Area[] }
type Area = [x0: number, z0: number, x1: number, z1: number];
export const FLOOR = KERB + 0.1;
/** Height of the floor the player walks on in this room. */
export const floorOf = (r: Room) => r.base ?? FLOOR + (r.above ?? (r.floor ?? 0) * STOREY);
/** Drawing tools for the outer walls of a room. */
export interface Kit {
  back: Frame; far: Frame; left: Frame; right: Frame;
  trimColor?: Rgb;
  /** A wall with windows given as [from, to, sill, height] and optional rich Aperture metadata. */
  pierced: (f: Frame, length: number, windows: readonly (readonly [number, number, number, number])[], meta?: readonly Aperture[]) => void;
}
const SKY_GLASS = rgb(0xbde4f2), OAK_DOOR = rgb(0xa5683f), SLATE_TRIM = rgb(0x59636b);
const citySpecOf = (r: Room): BuildingInteriorSpec | null =>
  r.extStyle && r.extSeed !== undefined && r.extW && r.extD
    ? cityBlueprint(r.extStyle, r.style, r.extSeed, r.extW, r.extD, r.extFloors ?? Math.max(1, (r.floor ?? 0) + 1), r.floor ?? 0, r.height)
    : null;
/** The wainscot under a wall the owner has painted. */
const warmer = (wall: Rgb) => mix(wall, rgb(0xffa996), 0.38);
/** Everything but bars and clubs, which keep their dark walls, and the houses of players, which show what their owner chose. */
const cozyOf = (r: Room) => r.style === 'cottage' ? sweetOf('home') : LOOKS[r.style] ? sweetOf(r.style) : sweetOf('hall');
const lookOf = (r: Room): Look => {
  const sweet = r.style === 'cottage' ? null : cozyOf(r), plain = LOOKS[r.style] ?? LOOKS.hall, look = sweet ? { ...plain, surface: SURFACE.plain, floor: sweet.floor, floorColor: sweet.floorColor, wall: sweet.wall, lower: sweet.lower, trim: CREAM, sill: plain.sill > 2 ? plain.sill : 0.85, head: 0.72 } : plain;
  if (r.style === 'flat') {
    const spec = citySpecOf(r);
    return { ...look, wall: rgb(HOME_PAINTS[r.roomColor ?? 0].color), lower: warmer(rgb(HOME_PAINTS[r.roomColor ?? 0].color)), floor: HOME_FLOORS[r.floorStyle ?? 0].surface, floorColor: softer(rgb(HOME_FLOORS[r.floorStyle ?? 0].color)), trim: spec?.trimColor ?? look.trim, reveal: spec?.revealDepth };
  }
  if (r.style === 'cottage') {
    const hasExt = r.build !== undefined || r.house !== undefined;
    if (hasExt) {
      const bp = roomBlueprint(r);
      const customPaint = (r.roomColor ?? 0) > 0;
      return {
        ...look,
        surface: bp.theme.wallSurface === SURFACE.plaster || bp.theme.wallSurface === SURFACE.painted ? SURFACE.plain : bp.theme.wallSurface,
        wall: customPaint ? rgb(HOME_PAINTS[r.roomColor!].color) : (bp.theme.wallColor ?? rgb(HOME_PAINTS[0].color)),
        lower: bp.theme.lowerColor ?? (bp.theme.wallSurface === SURFACE.plaster || bp.theme.wallSurface === SURFACE.painted ? warmer(customPaint ? rgb(HOME_PAINTS[r.roomColor!].color) : (bp.theme.wallColor ?? rgb(HOME_PAINTS[0].color))) : undefined),
        trim: bp.theme.trimColor,
        frameW: bp.theme.frameWidth,
        reveal: bp.theme.revealDepth,
      };
    }
    return { ...look, surface: SURFACE.plain, wall: rgb(HOME_PAINTS[r.roomColor ?? 0].color), lower: warmer(rgb(HOME_PAINTS[r.roomColor ?? 0].color)) };
  }
  const spec = citySpecOf(r);
  if (spec && !(sweet && r.extStyle !== 'house')) {
    return {
      ...look,
      surface: spec.wallSurface,
      wall: spec.wallColor,
      lower: spec.lowerColor ?? look.lower,
      trim: spec.trimColor,
      frameW: spec.frameWidth,
      reveal: spec.revealDepth,
    };
  }
  return look;
};

interface Look { floor: Surface; floorColor: Rgb; wall: Rgb; lower?: Rgb; sill: number; head: number; surface?: Surface; trim?: Rgb; frameW?: number; reveal?: number }
const LOOKS: Record<string, Look> = {
  lobby: { floor: SURFACE.marble, floorColor: rgb(0xf1e6d2), wall: rgb(0xfff5e2), lower: rgb(0x9ccbbf), sill: 0.3, head: 0.6 }, hotel: { floor: SURFACE.marble, floorColor: rgb(0xf6efe3), wall: rgb(0xfbf5eb), lower: rgb(0x7c5840), sill: 0.22, head: 0.48, trim: rgb(0xd8b164) }, corridor: { floor: SURFACE.oak, floorColor: rgb(0xd4b08b), wall: rgb(0xfbf4e8), lower: rgb(0x8ea095), sill: 0.9, head: 0.5, trim: rgb(0xd6b87f) }, flat: { floor: SURFACE.oak, floorColor: rgb(0xdeb183), wall: rgb(0xfff3e0), sill: 0.85, head: 0.45 }, hotelroom: { floor: SURFACE.oak, floorColor: rgb(0xc4946c), wall: rgb(0xf8f0e4), lower: rgb(0x7c6050), sill: 0.82, head: 0.42, trim: rgb(0xd8b882) }, casino: { floor: SURFACE.marble, floorColor: rgb(0xe9d6b4), wall: rgb(0x7a3247), lower: rgb(0x4a2436), sill: 2.4, head: 0.8 },
  office: { floor: SURFACE.oak, floorColor: rgb(0xe6c69c), wall: rgb(0xfff4e0), lower: rgb(0xbcd9e8), sill: 0.25, head: 0.4 }, civic: { floor: SURFACE.marble, floorColor: rgb(0xf3e8d4), wall: rgb(0xfff2d8), lower: rgb(0xd09a6c), sill: 0.9, head: 0.7 }, post: { floor: SURFACE.tile, floorColor: rgb(0xe3d9c4), wall: rgb(0xfff0cc), lower: rgb(0x8dbfde), sill: 0.9, head: 0.7 },
  hospital: { floor: SURFACE.marble, floorColor: rgb(0xdfeceb), wall: rgb(0xfbfaf2), lower: rgb(0xa6ddd6), sill: 0.9, head: 0.6 }, school: { floor: SURFACE.oak, floorColor: rgb(0xe6c493), wall: rgb(0xfff4dc), lower: rgb(0xa9d198), sill: 0.9, head: 0.5 }, mall: { floor: SURFACE.marble, floorColor: rgb(0xf4f0e6), wall: rgb(0xfff6e6), lower: rgb(0xf6a48c), sill: 0.12, head: 1 },
  open: { floor: SURFACE.oak, floorColor: rgb(0xe9cfa8), wall: rgb(0xfff6e6), lower: rgb(0xa9d3c4), sill: 0.9, head: 0.5 }, meeting: { floor: SURFACE.oak, floorColor: rgb(0xd9a878), wall: rgb(0xfdf0da), lower: rgb(0x8fb6d4), sill: 0.9, head: 0.5 }, canteen: { floor: SURFACE.tile, floorColor: rgb(0xf0e2c8), wall: rgb(0xfff3d6), lower: rgb(0xf3a988), sill: 0.9, head: 0.5 }, seats: { floor: SURFACE.oak, floorColor: rgb(0xd9a878), wall: rgb(0xffefd2), lower: rgb(0x92c9b0), sill: 0.9, head: 0.5 }, library: { floor: SURFACE.oak, floorColor: rgb(0xc99468), wall: rgb(0xfbeccb), lower: rgb(0x8fae7c), sill: 0.9, head: 0.5 },
  lounge: { floor: SURFACE.oak, floorColor: rgb(0xe0b98c), wall: rgb(0xfdeadb), lower: rgb(0xd9a5bf), sill: 0.9, head: 0.5 }, class: { floor: SURFACE.oak, floorColor: rgb(0xe6c493), wall: rgb(0xfff4dc), lower: rgb(0xa9d198), sill: 0.9, head: 0.5 }, ward: { floor: SURFACE.marble, floorColor: rgb(0xdfeceb), wall: rgb(0xfbfaf2), lower: rgb(0xa6ddd6), sill: 0.9, head: 0.5 }, furniture: { floor: SURFACE.oak, floorColor: rgb(0xe6c69c), wall: rgb(0xfff6e6), lower: rgb(0xf1b4a4), sill: 0.9, head: 0.5 }, bedrooms: { floor: SURFACE.oak, floorColor: rgb(0xdeb183), wall: rgb(0xeef3ea), sill: 0.85, head: 0.45 }, roof: { floor: SURFACE.oak, floorColor: rgb(0xe2b888), wall: rgb(0xffe9c9), sill: 0.9, head: 0.5 },
  bar: { floor: SURFACE.oak, floorColor: rgb(0x6f5068), wall: PLUM, lower: DEEP, sill: 0.9, head: 0.9 },
  billiards: { floor: SURFACE.oak, floorColor: rgb(0x5e493d), wall: rgb(0x284e4a), lower: rgb(0x183431), sill: 0.9, head: 0.7, trim: rgb(0xd8b164) },
  billiards_vip: { floor: SURFACE.marble, floorColor: rgb(0x473539), wall: rgb(0x4c2432), lower: rgb(0x2b141c), sill: 0.85, head: 0.6, trim: rgb(0xe3bd6f) },
  cafe: { floor: SURFACE.oak, floorColor: rgb(0xd9a878), wall: rgb(0xfff0d6), lower: rgb(0x92c9b0), sill: 0.3, head: 0.6 }, factory: { floor: SURFACE.concrete, floorColor: rgb(0xd6d2c6), wall: rgb(0xeef0e8), lower: rgb(0x9cc2d4), sill: 2.4, head: 1, }, hall: { floor: SURFACE.marble, floorColor: rgb(0xeee6d6), wall: rgb(0xfff4e0), lower: rgb(0x9fbbdc), sill: 0.9, head: 0.7 }, home: { floor: SURFACE.oak, floorColor: rgb(0xdeb183), wall: rgb(0xfff3e0), sill: 0.85, head: 0.45 }, cottage: { floor: SURFACE.oak, floorColor: rgb(HOME_FLOORS[0].color), wall: rgb(0xfff4dc), sill: 0.85, head: 0.5, surface: SURFACE.plaster }
};

/** Exterior-matched window bay pitch per commercial building style. */
const BAY_OF: Record<string, number> = {
  civic: 3.8, post: 3.8, hospital: 3.0, school: 3.0, ward: 3.0, class: 3.0,
  office: 2.4, open: 3.2, meeting: 3.2, lobby: 3.6, hotel: 3.4, cafe: 2.8, mall: 3.2, casino: 3.4,
};

/** Walls, floor, ceiling with lamps, windows to the street and the door. */
function shell(room: Room, b: Builder) {
  const { x0, z0, x1, z1, height: h } = room, look = lookOf(room), w = x1 - x0, d = z1 - z0, Y = floorOf(room), top = Y + h, paint = look.surface ?? SURFACE.painted, lower = look.lower, rail = 1.05, trim = look.trim ?? CREAM;
  const small = room.style === 'cottage', open = holes(room, 1), citySpec = small ? null : citySpecOf(room), exact = !!citySpec && (room.extStyle === 'house' || !cozyOf(room)), cozy = cozyOf(room);
  const glassCol = citySpec?.glassTint ?? SKY_GLASS;
  if (!small) {
    for (const [p, q, r, s] of without([x0, z0, x1, z1], holes(room, -1))) b.face([[p, Y, s], [r, Y, s], [r, Y, q], [p, Y, q]], look.floor, look.floorColor);
    for (const [p, q, r, s] of without([x0, z0, x1, z1], open)) b.face([[p, top, q], [r, top, q], [r, top, s], [p, top, s]], SURFACE.plain, room.style === 'bar' ? DEEP : cozy?.ceiling ?? rgb(0xfffaf0));
    if (cozy?.check) pattern(b, without([x0, z0, x1, z1], holes(room, -1)), Y + 0.004, mix(cozy.check, cozy.floorColor, 0.3), 1.3);
    // Tiled balcony floor strip for apartments & hotel suites (`Suites.cs` places the balcony partition at g = Z - 1.7).
    if (room.suite) {
      const bz0 = room.front > 0 ? z1 - 1.64 : z0, bz1 = room.front > 0 ? z1 : z0 + 1.64;
      b.face([[x0, Y + 0.008, bz1], [x1, Y + 0.008, bz1], [x1, Y + 0.008, bz0], [x0, Y + 0.008, bz0]], SURFACE.tile, rgb(0xe7dfd0));
    }
    stairs(b, room, Y, top, look.wall, look.lower, trim); lift(b, room, Y, trim);
  }
  const wall = (f: Frame, u0: number, u1: number, y0: number, y1: number) => {
    if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
    if (lower && y0 < Y + rail) {
      b.panel(f, u0, u1, y0, Math.min(y1, Y + rail), 0, paint, lower);
      if (y1 > Y + rail) { b.panel(f, u0, u1, Y + rail, y1, 0, paint, look.wall); if (cozy) { if (y1 > Y + rail + 0.4 && u1 - u0 > 0.2) scallops(b, f, u0, u1, Y + rail, lower); } else b.block(f, u0, u1, Y + rail - 0.045, Y + rail + 0.045, 0, 0.035, SURFACE.plain, trim, 'ftb'); }
    } else b.panel(f, u0, u1, y0, y1, 0, paint, look.wall);
    if (y0 <= Y) { if (cozy) skirting(b, f, u0, u1, Y, trim); else b.block(f, u0, u1, Y, Y + 0.14, 0, 0.03, SURFACE.plain, trim, 'ft'); }
  };
  const back = new Frame(x0, z0, 1, 0), far = new Frame(x1, z1, -1, 0), left = new Frame(x0, z1, 0, -1), right = new Frame(x1, z0, 0, 1), front = room.front > 0 ? far : back;
  const T = look.reveal ?? 0.22, fw = look.frameW ?? 0.07;

  const opening = (f: Frame, l: number, r: number, sill: number, head: number, ap?: Aperture) => {
    if (ap?.kind === 'frontDoor') return; // Actual open walk-through door handled by `drawFrontWithDoor`.
    const arch = ap ? !!ap.arch : true;
    const cols = ap?.cols ?? 2;
    const rows = ap?.rows ?? 1;
    // Wall reveal depth (jambs face INTO the opening so they catch interior light cleanly).
    const revealCol = mix(look.wall, WHITE, 0.25);
    b.face([f.at(l, sill, 0), f.at(l, sill, -T), f.at(l, head, -T), f.at(l, head, 0)], paint, revealCol);
    b.face([f.at(r, sill, -T), f.at(r, sill, 0), f.at(r, head, 0), f.at(r, head, -T)], paint, revealCol);
    b.face([f.at(l, head, 0), f.at(r, head, 0), f.at(r, head, -T), f.at(l, head, -T)].reverse(), paint, revealCol);
    if (ap?.kind === 'gardenDoor') {
      const doorCol = room.doorColor !== undefined ? rgb(room.doorColor) : OAK_DOOR;
      b.block(f, l, r, sill - 0.02, sill, -T, 0.05, SURFACE.oak, trim, 'ftlr');
      b.panel(f, l, r, sill, head, -T + 0.04, SURFACE.oak, doorCol);
      b.block(f, l + 0.12, r - 0.12, sill + 0.18, sill + (head - sill) * 0.48, -T + 0.04, -T + 0.065, SURFACE.oak, mix(doorCol, WHITE, 0.2), 'ftblr');
      b.panel(f, l + 0.14, r - 0.14, sill + (head - sill) * 0.56, head - 0.18, -T + 0.06, SURFACE.glass, SKY_GLASS);
      const q = f.at(r - 0.14, sill + 0.95, -T + 0.09); ball(b, q[0], q[1], q[2], 0.036, rgb(0xf0bd55));
      b.block(f, l - fw, l, sill, head + fw, -0.02, 0.04, SURFACE.plain, trim, 'flr');
      b.block(f, r, r + fw, sill, head + fw, -0.02, 0.04, SURFACE.plain, trim, 'flr');
      b.block(f, l, r, head, head + fw, -0.02, 0.04, SURFACE.plain, trim, 'ftb');
      if (arch) archCorners(b, f, l, r, head, Math.min(0.42, (r - l) * 0.3), 0, paint, look.wall);
      return;
    }

    if (ap?.kind !== 'balconyDoor' && ap?.kind !== 'glassWall') {
      b.block(f, l, r, sill - 0.03, sill, -T, 0.07, SURFACE.marble, WHITE, 'ftlr');
    } else {
      b.block(f, l, r, sill - 0.02, sill + 0.02, -T, 0.04, SURFACE.plain, trim, 'ftb');
    }

    // Exterior daylight sky glass behind every window so rooms feel bright and connected to the world outside.
    b.panel(f, l, r, sill, head, -T + 0.02, SURFACE.glass, glassCol);

    // Outer casing frame inside the reveal.
    b.block(f, l, l + fw, sill, head, -T, -T + 0.065, SURFACE.plain, trim, 'flr');
    b.block(f, r - fw, r, sill, head, -T, -T + 0.065, SURFACE.plain, trim, 'flr');
    b.block(f, l, r, sill, sill + fw, -T, -T + 0.065, SURFACE.plain, trim, 'ftb');
    b.block(f, l, r, head - fw, head, -T, -T + 0.065, SURFACE.plain, trim, 'ftb');

    // Interior mullions & transoms matching exterior `cols` / `rows`.
    const barW = Math.min(0.055, Math.max(0.032, fw * 0.65));
    for (let k = 1; k < cols; k++) {
      const u = l + (r - l) * k / cols;
      b.block(f, u - barW / 2, u + barW / 2, sill, head, -T, -T + 0.055, SURFACE.plain, trim, 'flr');
    }
    if (rows > 1) {
      for (let k = 1; k < rows; k++) {
        const y = sill + (head - sill) * k / rows;
        b.block(f, l, r, y - barW / 2, y + barW / 2, -T, -T + 0.055, SURFACE.plain, trim, 'ftb');
      }
    } else if (!ap && head - sill > 1.0) {
      const y = sill + (head - sill) * 0.66;
      b.block(f, l, r, y, y + 0.065, -T, -T + 0.055, SURFACE.plain, trim, 'ftb');
    }
    if (arch) archCorners(b, f, l, r, head, Math.min(0.42, (r - l) * 0.3), 0, paint, look.wall);
    if (cozy && ap?.kind !== 'balconyDoor' && ap?.kind !== 'glassWall' && r - l > 0.7 && head - sill > 0.8) dress(b, f, l, r, sill, head, arch ? Math.min(0.42, (r - l) * 0.3) : 0, room.style === 'cottage' && look.lower ? look.lower : cozy.curtain, trim, Math.round(Math.abs(f.x * 3 + f.z * 5 + l * 7)));
  };

  const pierced = (f: Frame, length: number, windows: readonly (readonly [number, number, number, number])[], meta?: readonly Aperture[]) => {
    let u = 0;
    windows.forEach(([l, r, s, wh], idx) => {
      const ap = meta?.[idx];
      if (l < u - 0.001) return;
      wall(f, u, l, Y, top);
      wall(f, l, r, Y, Y + s);
      wall(f, l, r, Y + s + wh, top);
      opening(f, l, r, Y + s, Y + s + wh, ap);
      u = r;
    });
    wall(f, u, length, Y, top);
  };

  if (small) {
    if (room.base === undefined) for (const [f, l] of [[back, w], [far, w], [left, d], [right, d]] as const) cornice(b, f, l, top, trim, false);
    homeShell(room, b, { back, far, left, right, pierced, trimColor: trim }, Y, top);
    if (room.floor || room.build !== undefined || room.house !== undefined || (room.level ?? 0) >= 3) return;
  } else if (exact && citySpec && !room.suite) {
    // Phase 2 exact exterior-matched apertures for villas (`houses.ts`) and city buildings (`buildings.ts`).
    const sideFrame = (side: WallSide): Frame => {
      if (side === 'front') return room.front > 0 ? far : back;
      if (side === 'rear') return room.front > 0 ? back : far;
      if (side === 'right') return room.front > 0 ? right : left;
      return room.front > 0 ? left : right;
    };
    const clipAp = (side: WallSide): Aperture[] => {
      const extLen = side === 'front' || side === 'rear' ? citySpec.extW : citySpec.extD;
      const intLen = side === 'front' || side === 'rear' ? w : d;
      const inset = Math.max(0.15, (extLen - intLen) / 2);
      const maxH = Math.max(0.4, h - 0.16);
      const tPad = citySpec.turret ? Math.min(1.05, citySpec.turret.radius * 0.72) + 0.18 : 0;
      const tRight = citySpec.turret ? citySpec.turret.side === 'right' : false;
      const mapped = citySpec.openings[side]
        .map(op => {
          const span = mapExtToIntInterval(extLen, intLen, op.u0, op.u1, inset, 0.18);
          if (!span) return null;
          let [u0, u1] = span;
          // Keep openings clear of the castle corner turret drum on the front and turret-side walls.
          if (tPad > 0) {
            if (side === 'front') {
              const onHigh = !tRight; // front Frame runs right->left, so exterior right sits near u=0
              if (onHigh) u1 = Math.min(u1, intLen - tPad); else u0 = Math.max(u0, tPad);
            } else if ((side === 'right' && tRight) || (side === 'left' && !tRight)) {
              if (side === 'right') u1 = Math.min(u1, intLen - tPad); else u0 = Math.max(u0, tPad);
            }
          }
          if (u1 - u0 < 0.45) return null;
          const v0 = Math.max(0, Math.min(maxH - 0.35, op.v0));
          const v1 = Math.max(v0 + 0.35, Math.min(maxH, op.v1));
          return { ...op, u0, u1, v0, v1 };
        })
        .filter((q): q is Aperture => q !== null)
        .sort((a, e) => a.u0 - e.u0);
      return mapped;
    };
    for (const side of ['rear', 'left', 'right'] as const) {
      const list = clipAp(side);
      pierced(sideFrame(side), side === 'rear' ? w : d, list.map(m => [m.u0, m.u1, m.v0, Math.max(0.35, m.v1 - m.v0)] as const), list);
    }
    if (citySpec.beams) {
      const { color, surface, spacing } = citySpec.beams;
      for (let x = x0 + spacing * 0.6; x < x1 - 0.3; x += spacing) {
        b.box(x - 0.06, x + 0.06, top - 0.14, top, z0 + 0.02, z1 - 0.02, surface, color, 'fblr');
      }
    }
    if (citySpec.turret) {
      // Corner turret bay alcove reflecting the exterior round corner tower of `castle` villas.
      // Normals face inward toward the room center (+cos a, 0, +sin a).
      const onRight = (citySpec.turret.side === 'right') === (room.front > 0);
      const tx = onRight ? x1 - 0.08 : x0 + 0.08, tz = room.front > 0 ? z1 - 0.08 : z0 + 0.08;
      const rT = Math.min(1.05, citySpec.turret.radius * 0.72);
      const steps = 10, startA = onRight ? (room.front > 0 ? Math.PI : Math.PI * 0.5) : (room.front > 0 ? Math.PI * 1.5 : 0);
      for (let k = 0; k < steps; k++) {
        const a0 = startA + k / steps * (Math.PI / 2), a1 = startA + (k + 1) / steps * (Math.PI / 2);
        const p0: [number, number, number] = [tx + Math.cos(a0) * rT, Y, tz + Math.sin(a0) * rT];
        const p1: [number, number, number] = [tx + Math.cos(a1) * rT, Y, tz + Math.sin(a1) * rT];
        b.face([p1, p0, [p0[0], top, p0[2]], [p1[0], top, p1[2]]], SURFACE.painted, citySpec.turret.wallColor);
        // Baseboard & subtle cornice ring sealing the curved turret drum into the room.
        const rB = rT + 0.025;
        const b0: [number, number, number] = [tx + Math.cos(a0) * rB, Y, tz + Math.sin(a0) * rB];
        const b1: [number, number, number] = [tx + Math.cos(a1) * rB, Y, tz + Math.sin(a1) * rB];
        b.face([b1, b0, [b0[0], Y + 0.14, b0[2]], [b1[0], Y + 0.14, b1[2]]], SURFACE.plain, trim);
        b.face([[b1[0], top - 0.12, b1[2]], [b0[0], top - 0.12, b0[2]], [b0[0], top, b0[2]], [b1[0], top, b1[2]]], SURFACE.plain, trim);
      }
    }
    if (room.floor) {
      const frontList = clipAp('front');
      pierced(front, w, frontList.map(m => [m.u0, m.u1, m.v0, Math.max(0.35, m.v1 - m.v0)] as const), frontList);
      lamps();
      return;
    }
  } else {
    // Daylight from every side; bay pitch and glazing proportions mirror the exterior facade style.
    const pitch = cozy ? 3.9 : BAY_OF[room.style] ?? 3.6;
    const isGlazed = !cozy && room.style === 'office';
    const row = (l: number) => {
      if (room.style === 'bar') return [];
      const n = Math.max(1, Math.round(l / pitch)), half = Math.min(isGlazed ? 1.05 : 1.15, l / n / 2 - (isGlazed ? 0.22 : 0.4)), s = look.sill > 2 ? look.sill : (isGlazed ? 0.45 : 0.95);
      return Array.from({ length: n }, (_, k) => [(k + 0.5) * l / n - half, (k + 0.5) * l / n + half, s, h - s - 0.55] as const);
    };
    const rowMeta = (list: ReturnType<typeof row>): Aperture[] => list.map(([l, r, s, wh]) => ({ u0: l, u1: r, v0: s, v1: s + wh, arch: !isGlazed, cols: isGlazed ? 3 : 2, rows: 2 }));
    const alone = !!room.suite || room.style === 'corridor';
    const rearW = alone ? [] : row(w), sideW = alone ? [] : row(d);
    pierced(room.front > 0 ? back : far, w, rearW, rowMeta(rearW));
    pierced(left, d, sideW, rowMeta(sideW));
    pierced(right, d, sideW, rowMeta(sideW));
    if (room.floor) {
      if (room.suite) balcony();
      else { const fwList = row(w); pierced(front, w, fwList, rowMeta(fwList)); }
      lamps();
      return;
    }
  }
  // Street side: the door in the middle, windows on both sides, open to the real street outside.
  const c = room.front > 0 ? x1 - room.doorX : room.doorX - x0, half = small ? DOORWAY.half + 0.06 : 0.85, doorTop = small ? KERB + DOORWAY.top : Y + 2.35, sill = Y + look.sill, head = top - look.head;
  wall(front, c - half - 0.08, c + half + 0.08, doorTop, top); b.block(front, c - half - 0.1, c - half, Y, doorTop + 0.1, -0.02, 0.06, SURFACE.plain, trim, 'flr'); b.block(front, c + half, c + half + 0.1, Y, doorTop + 0.1, -0.02, 0.06, SURFACE.plain, trim, 'flr'); b.block(front, c - half, c + half, doorTop, doorTop + 0.1, -0.02, 0.06, SURFACE.plain, trim, 'ftb');
  if (small) passage(b, front, c, 0, -DOORWAY.wall, KERB); else for (const s of [-1, 1]) { const a = s < 0 ? c - half : c + 0.01, e = s < 0 ? c - 0.01 : c + half, wood = small || room.style === 'home' ? rgb(0xc58a5c) : cozy ? cozy.accent : mix(look.lower ?? rgb(0xc58a5c), rgb(0xb57a50), 0.35); b.block(front, a, e, Y, doorTop, -0.05, 0, SURFACE.oak, wood); b.block(front, a + 0.14, e - 0.14, Y + 0.2, Y + 0.95, 0, 0.025, SURFACE.oak, mix(wood, WHITE, 0.25), 'ftblr'); b.block(front, a + 0.14, e - 0.14, Y + 1.2, Y + 2.12, 0, 0.012, SURFACE.plain, rgb(0xbfe3ef), 'f'); archCorners(b, front, a + 0.14, e - 0.14, Y + 2.12, 0.26, 0.014, SURFACE.oak, wood); archFrame(b, front, a + 0.14, e - 0.14, Y + 1.2, Y + 2.12, 0.26, 0.05, 0.035, 0, trim); b.block(front, a + 0.09, e - 0.09, Y + 1.15, Y + 1.21, 0, 0.035, SURFACE.plain, trim, 'ftblr'); const q = front.at(s < 0 ? e - 0.08 : a + 0.08, Y + 1.05, 0.05); ball(b, q[0], q[1], q[2], 0.045, rgb(0xf0bd55)); }
  // Inner walls that meet the front must not run into a window.
  const meets = small ? [...(room.partitions ?? []), ...(room.doorways ?? [])].filter(q => q[2] - q[0] < q[3] - q[1] && (room.front > 0 ? q[3] > z1 - 0.1 : q[1] < z0 + 0.1)).map(q => (room.front > 0 ? x1 - (q[0] + q[2]) / 2 : (q[0] + q[2]) / 2 - x0)) : [];
  if (exact && citySpec && !room.suite) {
    const extLen = citySpec.extW, inset = Math.max(0.15, (extLen - w) / 2), maxH = Math.max(0.4, h - 0.16);
    const tPad = citySpec.turret ? Math.min(1.05, citySpec.turret.radius * 0.72) + 0.18 : 0;
    const tHigh = citySpec.turret ? citySpec.turret.side !== 'right' : false;
    const frontOps = citySpec.openings.front
      .map(op => {
        const span = mapExtToIntInterval(extLen, w, op.u0, op.u1, inset, 0.18);
        if (!span) return null;
        let [u0, u1] = span;
        if (tPad > 0) { if (tHigh) u1 = Math.min(u1, w - tPad); else u0 = Math.max(u0, tPad); }
        if (u1 - u0 < 0.45) return null;
        const v0 = Math.max(0, Math.min(maxH - 0.35, op.v0));
        const v1 = Math.max(v0 + 0.35, Math.min(maxH, op.v1));
        return { ...op, u0, u1, v0, v1 };
      })
      .filter((q): q is Aperture => q !== null)
      .sort((a, e) => a.u0 - e.u0);
    for (const [a, e] of ([[0, c - half - 0.08], [c + half + 0.08, w]] as const)) {
      if (e - a < 0.1) continue;
      const clipped = frontOps
        .map(op => {
          const l = Math.max(a + 0.16, op.u0), r = Math.min(e - 0.16, op.u1);
          return r - l >= 0.85 ? { ...op, u0: l, u1: r } : null;
        })
        .filter((q): q is Aperture => q !== null);
      let u = a;
      for (const op of clipped) {
        if (op.u0 < u - 0.001) continue;
        wall(front, u, op.u0, Y, top);
        wall(front, op.u0, op.u1, Y, Y + op.v0);
        wall(front, op.u0, op.u1, Y + op.v1, top);
        opening(front, op.u0, op.u1, Y + op.v0, Y + op.v1, op);
        u = op.u1;
      }
      wall(front, u, e, Y, top);
    }
  } else for (const [a, e] of ([[0, c - half - 0.08], [c + half + 0.08, w]] as const).flatMap(([a, e]) => between(e - a, meets.map(m => m - a)).map(([p, q]) => [a + p, a + q]))) {
    if (e - a < 0.9) { wall(front, a, e, Y, top); continue; }
    const n = Math.max(1, Math.round((e - a) / (cozy ? 3.6 : 2.6))), bay = (e - a) / n, pier = cozy ? Math.max(0.3, (bay - 2.1) / 2) : 0.22; wall(front, a, e, Y, sill); wall(front, a, e, head, top);
    for (let k = 0; k < n; k++) { const l = a + k * bay + pier, r = a + (k + 1) * bay - pier; wall(front, a + k * bay, l, sill, head); wall(front, r, a + (k + 1) * bay, sill, head); opening(front, l, r, sill, head); }
  }
  if (room.style === 'bar') for (const [f, l] of [[back, w], [far, w], [left, d], [right, d]] as const) { b.block(f, 0, l, top - 0.42, top - 0.34, 0, 0.05, SURFACE.screen, NEON[0], 'ftb'); if (f !== front) b.block(f, 0, l, Y + 1.16, Y + 1.2, 0, 0.04, SURFACE.screen, NEON[1], 'ftb'); }
  if (!small) lamps();
  /** Icing, small flags, paper clouds and a round rug: what makes a hall friendly. */
  function trimmings() {
    if (!cozy) return; for (const [f, l] of [[back, w], [far, w], [left, d], [right, d]] as const) if (!(room.suite && f === front)) { cornice(b, f, l, top, trim, h > 2.75 && w * d < 900); if (h > 3 && !room.suite && room.style !== 'corridor' && f !== front) flags(b, f, l, top - 0.34); }
    if (room.suite || room.style === 'corridor') return; mobiles(b, room, top, cozy, (x, z) => open.some(o => x > o[0] - 0.7 && x < o[2] + 0.7 && z > o[1] - 0.7 && z < o[3] + 0.7)); const r = Math.min(2.9, w * 0.13, d * 0.16), z = (z0 + z1) / 2 + room.front * d * 0.2, x = room.doorX; if (r > 1 && !holes(room, -1).some(o => x > o[0] - r && x < o[2] + r && z > o[1] - r && z < o[3] + r) && !room.items.some(i => (i[0] === 'rug' || i[0] === 'carpet') && Math.hypot(i[1] - x, i[2] - z) < r + 1)) roundRug(b, x, z, Y + 0.008, r, cozy);
  }
  // The balcony of a flat/hotel suite: glass rail for hotel rooms, cream/accent balusters for apartments matched to exterior.
  function balcony() {
    const railH = 1.02, hotel = room.style === 'hotelroom', railCol = citySpec?.balcony?.railColor ?? (hotel ? SLATE_TRIM : CREAM);
    wall(front, 0, 0.12, Y, top); wall(front, w - 0.12, w, Y, top); wall(front, 0.12, w - 0.12, top - 0.28, top);
    b.block(front, 0.12, w - 0.12, Y, Y + 0.12, -0.12, 0, SURFACE.plain, hotel ? railCol : CREAM, 'ftk');
    if (hotel) {
      b.panel(front, 0.12, w - 0.12, Y + 0.12, Y + railH - 0.04, -0.06, SURFACE.glass, glassCol);
      b.tube([front.at(0.1, Y + railH, -0.06), front.at(w - 0.1, Y + railH, -0.06)], [0.036, 0.036], 8, SURFACE.metal, railCol);
    } else {
      const n = Math.round((w - 0.24) / 0.16);
      for (let k = 0; k <= n; k++) { const u = 0.12 + (w - 0.24) * k / n, a = front.at(u, Y + 0.1, -0.06), e = front.at(u, Y + railH, -0.06); b.tube([a, e], k % 8 ? [0.012, 0.012] : [0.03, 0.03], 6, SURFACE.plain, k % 8 ? mix(railCol, rgb(0x6f8f8a), 0.5) : CREAM); }
      b.tube([front.at(0.1, Y + railH, -0.06), front.at(w - 0.1, Y + railH, -0.06)], [0.04, 0.04], 10, SURFACE.oak, rgb(0xb57a50));
    }
  }
  // Ceiling lamps, but not where the stairs go up.
  function lamps() { if (cozy) trimmings(); const far = w * d > 260 ? 4.6 : 3.4, nx = Math.max(1, Math.round(w / far)), nz = Math.max(1, Math.round(d / far)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + 0.5) * w / nx, z = z0 + (j + 0.5) * d / nz; if (open.some(o => x > o[0] - 0.5 && x < o[2] + 0.5 && z > o[1] - 0.5 && z < o[3] + 0.5)) continue;
    if (cozy) { /* In small rooms a hanging lamp would fill the picture. */ const hang = h > 2.75 && w * d > 150 && !room.suite && room.style !== 'corridor'; if ((i + j) % 2 && (hang || h > 2.75)) continue; lampBall(b, x, z, top, (i + j) % 4 ? mix(cozy.accent, WHITE, 0.35) : cozy.curtain, hang); continue; }
    if (['cafe', 'bar', 'home', 'flat', 'hotelroom', 'lobby', 'hotel', 'casino', 'seats', 'library', 'lounge', 'bedrooms', 'canteen'].includes(room.style)) { if ((i + j) % 2) continue; const isLuxe = room.style === 'hotel' || room.style === 'hotelroom'; b.tube([[x, top, z], [x, top - 0.5, z]], [0.014, 0.014], 6, isLuxe ? SURFACE.metal : SURFACE.plain, isLuxe ? rgb(0xd8b164) : DARK); b.lathe(x, z, [[0.29, top - 0.86], [0.28, top - 0.76], [0.2, top - 0.62], [0.08, top - 0.53], [0.03, top - 0.47]], 20, isLuxe ? SURFACE.metal : SURFACE.plain, room.style === 'bar' ? NEON[(i + j) % 4] : room.style === 'cafe' ? rgb(0xf3a07a) : room.style === 'casino' ? rgb(0xf0bd55) : isLuxe ? rgb(0xd8b164) : rgb(0xffe2ae)); b.lathe(x, z, [[0.03, top - 0.93], [0.1, top - 0.88], [0.09, top - 0.78]], 12, SURFACE.lamp, isLuxe ? rgb(0xfff4d6) : WHITE); }
    else { b.lathe(x, z, [[0.06, top - 0.13], [0.26, top - 0.11], [0.35, top - 0.05], [0.35, top - 0.02]], 20, SURFACE.lamp, WHITE); b.lathe(x, z, [[0.39, top - 0.05], [0.39, top]], 20, SURFACE.plain, rgb(0xf7d9a0)); } }
  if (room.style === 'factory') for (let x = x0 + 2.5; x < x1; x += 5) { b.box(x - 0.08, x + 0.08, top - 0.45, top, z0, z1, SURFACE.plain, rgb(0x9cc2d4), 'ftblrk'); for (const z of [z0 + 0.1, z1 - 0.1]) b.box(x - 0.1, x + 0.1, Y, top - 0.45, z - 0.1, z + 0.1, SURFACE.plain, rgb(0x9cc2d4), 'flrk'); } }
}

/** One inner wall, or a layered molded doorway casing, drawn on its own so it can step aside for the camera. */
export function buildPartition([x0, z0, x1, z1]: Area, room: Room, opening: boolean, low = false): Builder {
  const b = new Builder(), Y = floorOf(room), top = Y + (low ? 1.1 : room.height), look = lookOf(room), color = look.wall, rawTrim = look.trim ?? WHITE;
  // Keep doorway casings & baseboards warm and harmonious against light walls (never harsh black outlines).
  const luma = rawTrim[0] * 0.299 + rawTrim[1] * 0.587 + rawTrim[2] * 0.114;
  const trim = luma < 0.42 ? mix(rawTrim, rgb(0xf4ead8), 0.52) : rawTrim;
  const stopCol = mix(trim, rgb(0x9a7b58), 0.18), head = Y + 2.16, along = x1 - x0 > z1 - z0;
  if (low) { if (opening) b.box(x0, x1, Y, Y + 0.012, z0, z1, SURFACE.oak, rgb(0x8a5a38), 'ftlrk'); else { b.box(x0, x1, Y, top, z0, z1, SURFACE.painted, color, 'flrk'); b.box(x0 - 0.012, x1 + 0.012, top, top + 0.03, z0 - 0.012, z1 + 0.012, SURFACE.plain, trim, 'ftlrk'); } return b; }
  b.box(x0, x1, opening ? head : Y, top, z0, z1, look.surface ?? SURFACE.painted, color, 'ftblrk');
  // Subtle crown shadow-line & baseboard molding unifying partitions with exterior walls.
  if (!opening) {
    // The same scalloped wainscot as on the outer walls, on both sides.
    if (look.lower && cozyOf(room)) { const l = along ? x1 - x0 : z1 - z0; for (const f of along ? [new Frame(x0, z1, 1, 0), new Frame(x1, z0, -1, 0)] : [new Frame(x1, z1, 0, -1), new Frame(x0, z0, 0, 1)]) { b.panel(f, 0, l, Y, Y + 1.05, 0.003, SURFACE.plain, look.lower); if (l > 0.3 && top - Y > 1.6) scallops(b, f, 0, l, Y + 1.05, look.lower); } }
    b.box(x0 - 0.018, x1 + 0.018, Y, Y + 0.12, z0 - 0.018, z1 + 0.018, SURFACE.plain, trim, 'ftblrk');
    b.box(x0 - 0.012, x1 + 0.012, Y + 0.12, Y + 0.135, z0 - 0.012, z1 + 0.012, SURFACE.plain, stopCol, 't');
    b.box(x0 - 0.014, x1 + 0.014, top - 0.075, top, z0 - 0.014, z1 + 0.014, SURFACE.plain, trim, 'fblrk');
    return b;
  }
  const t = 0.068, e = 0.026, lip = 0.014, suiteBalcony = !!room.suite && along && Math.abs(((z0 + z1) / 2) - (room.front > 0 ? room.z1 - 1.7 : room.z0 + 1.7)) < 0.2;
  const frameCol = suiteBalcony ? rgb(0x8e867c) : trim;
  for (const side of [0, 1]) {
    if (along) {
      b.box(side ? x1 - t : x0, side ? x1 : x0 + t, Y, head, z0 - e, z1 + e, SURFACE.plain, frameCol, 'ftblrk');
      b.box(side ? x1 - t - 0.015 : x0 + t, side ? x1 - t : x0 + t + 0.015, Y + 0.01, head - 0.02, z0 - lip, z1 + lip, SURFACE.plain, stopCol, 'flr');
    } else {
      b.box(x0 - e, x1 + e, Y, head, side ? z1 - t : z0, side ? z1 : z0 + t, SURFACE.plain, frameCol, 'ftblrk');
      b.box(x0 - lip, x1 + lip, Y + 0.01, head - 0.02, side ? z1 - t - 0.015 : z0 + t, side ? z1 - t : z0 + t + 0.015, SURFACE.plain, stopCol, 'fb');
    }
  }
  if (along) {
    b.box(x0 - 0.015, x1 + 0.015, head - t, head + 0.028, z0 - e, z1 + e, SURFACE.plain, frameCol, 'ftblrk');
    b.box(x0 - 0.03, x1 + 0.03, head + 0.028, head + 0.062, z0 - e - 0.01, z1 + e + 0.01, SURFACE.plain, stopCol, 'ftblrk');
    if (!suiteBalcony) b.box(x0 + t, x1 - t, Y, Y + 0.014, z0 - 0.01, z1 + 0.01, SURFACE.oak, rgb(0xc49568), 't');
  } else {
    b.box(x0 - e, x1 + e, head - t, head + 0.028, z0 - 0.015, z1 + 0.015, SURFACE.plain, frameCol, 'ftblrk');
    b.box(x0 - e - 0.01, x1 + e + 0.01, head + 0.028, head + 0.062, z0 - 0.03, z1 + 0.03, SURFACE.plain, stopCol, 'ftblrk');
    if (!suiteBalcony) b.box(x0 - 0.01, x1 + 0.01, Y, Y + 0.014, z0 + t, z1 - t, SURFACE.oak, rgb(0xc49568), 't');
  }
  if (suiteBalcony) {
    // Sleek open sliding-door glass sidelight rail indicating the threshold out to the balcony.
    b.box(x0, x1, Y, Y + 0.025, z0 - 0.015, z1 + 0.015, SURFACE.metal, rgb(0x8e867c), 'ftb');
    b.box(x0 + 0.02, x0 + 0.18, Y + 0.03, head - 0.04, z0 - 0.01, z1 + 0.01, SURFACE.glass, SKY_GLASS, 'fk');
  }
  return b;
}
export function buildRoom(room: Room): { shell: Builder; furniture: Builder } {
  const walls = new Builder(), furniture = new Builder(), shelf = SHELVES[room.style] ?? 'shelf', Y = floorOf(room), look = lookOf(room); if (room.style === 'roof') { terrace(walls, room); stairs(walls, room, Y, Y + room.height, look.wall, look.lower, look.trim ?? CREAM); lift(walls, room, Y, look.trim ?? CREAM); } else shell(room, walls);
  for (const [kind, x, z, turn, color] of room.items) if (!hung(room, kind, x, z)) {
    addFurniture(furniture, kind === 'shelf' ? shelf : kind, x, z, turn, Y, room.style === 'cottage' || kind === 'unitdoor' || kind === 'pooltable' ? color : undefined);
    // Extend chandelier brass drop rod to true ceiling height for lofty lobbies (`4.4m+`).
    if (kind === 'chandelier' && room.height > 3.22) {
      furniture.tube([[x, Y + 3.12, z], [x, Y + room.height, z]], [0.02, 0.02], 8, SURFACE.metal, rgb(0xd8b164));
      furniture.lathe(x, z, [[0.14, Y + room.height - 0.08], [0.16, Y + room.height]], 14, SURFACE.metal, rgb(0xd8b164));
    }
  }
  return { shell: walls, furniture };
}

/** The inner wall something hangs on; it goes when that wall gives way to the camera. */
const HANGS = new Set(['unitdoor', 'picture', 'mailbox', 'camera']);
const hung = (room: Room, kind: string, x: number, z: number): Area | undefined => (HANGS.has(kind) ? room.partitions?.find(([x0, z0, x1, z1]) => x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3) : undefined);
/** The room on screen. Only one exists at a time. */
export class InteriorView {
  readonly object = new Group();
  private readonly plates: Mesh[] = []; private readonly walls: { mesh: Mesh; area: Area }[] = []; private readonly party: PartyLights | null = null;
  constructor(readonly room: Room, material: Material) {
    for (const [list, open] of [[room.partitions, false], [room.doorways, true]] as const) for (const area of list ?? []) { const b = buildPartition(area, room, open); if (!open) for (const [kind, x, z, turn, color] of room.items) if (hung(room, kind, x, z) === area) addFurniture(b, kind, x, z, turn, floorOf(room), kind === 'unitdoor' ? color : undefined); const mesh = new Mesh(b.build(), material); mesh.receiveShadow = true; this.walls.push({ mesh, area }); this.object.add(mesh); }
    for (const s of room.stations) if (s.action === 'unit') { const plate = nameBoard(s.label.slice(-4), 0.17); plate.position.set(s.x + Math.sin(s.yaw) * 0.475, floorOf(room) + 2.36, s.z + Math.cos(s.yaw) * 0.475); plate.rotation.y = s.yaw + Math.PI; const wall = hung(room, 'unitdoor', s.x + Math.sin(s.yaw) * 0.5, s.z + Math.cos(s.yaw) * 0.5); (this.walls.find(w => w.area === wall)?.mesh ?? this.object).add(plate); this.plates.push(plate); }
    const parts = buildRoom(room), walls = new Mesh(parts.shell.build(), material), things = new Mesh(parts.furniture.build(), material); walls.receiveShadow = things.receiveShadow = things.castShadow = true; this.object.add(walls, things);
    nightLight.room.value.set(room.x0, room.z0, room.x1, room.z1); nightLight.roomShape.value.set(floorOf(room) + room.height, room.front > 0 ? room.z1 : room.z0); nightLight.indoors.value = room.style === 'roof' ? 0 : 1;
    const floor = room.items.find(i => i[0] === 'dancefloor'), dj = room.items.find(i => i[0] === 'djbooth'); if (floor && dj) { this.party = new PartyLights(floor[1], floor[2], floorOf(room), floorOf(room) + room.height, { x: dj[1], wall: room.front > 0 ? room.z0 : room.z1, front: room.front }); this.object.add(this.party.object); }
  }
  /** Once a frame: what moves in a bar. */
  tick(party: boolean, lit: boolean) { this.party?.update(party, lit); }
  lights(on: boolean) { nightLight.roomLamp.value = on ? 1 : 0; }
  /** Inner walls between the camera and the player are not drawn. */
  clear(cx: number, cz: number, x: number, z: number) {
    for (const { mesh, area: [x0, z0, x1, z1] } of this.walls) {
      let from = 0, to = 1; for (const [p, d, a, b] of [[x, cx - x, x0 - 0.12, x1 + 0.12], [z, cz - z, z0 - 0.12, z1 + 0.12]]) { if (Math.abs(d) < 1e-6) { if (p < a || p > b) to = -1; continue; } const s = (a - p) / d, e = (b - p) / d; from = Math.max(from, Math.min(s, e)); to = Math.min(to, Math.max(s, e)); }
      mesh.visible = from > to;
    }
  }
  dispose() { if (this.party) this.party.dispose(); nightLight.roomLamp.value = 1; nightLight.indoors.value = 0; this.object.removeFromParent(); for (const m of this.object.children) (m as Mesh).geometry.dispose(); for (const p of this.plates) { p.geometry.dispose(); const m = p.material as MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }
}
/** Slides out of furniture, then stays within the walls: the same rules as Interior.Resolve on the server. */
export class RoomCollision {
  constructor(private readonly room: Room) {}
  resolve(x: number, z: number, radius = 0.3): [number, number] {
    for (const [x0, z0, x1, z1] of this.room.solids) { const left = x - (x0 - radius), right = x1 + radius - x, top = z - (z0 - radius), bottom = z1 + radius - z; if (left <= 0 || right <= 0 || top <= 0 || bottom <= 0) continue; const least = Math.min(left, right, top, bottom); if (least === left) x -= left; else if (least === right) x += right; else if (least === top) z -= top; else z += bottom; }
    const r = this.room; return [Math.min(r.x1 - radius, Math.max(r.x0 + radius, x)), Math.min(r.z1 - radius, Math.max(r.z0 + radius, z))];
  }
}
