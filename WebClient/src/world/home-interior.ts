import { lampBall } from './cozy';
import { between, holds, middle, regions, size, type Region, type Span } from '../build/rooms';
import { mapExtToIntInterval, playerHomeBlueprint, type Aperture, type BalconyView, type ChimneyBreast, type WallSide } from './blueprint';
import { Builder, Frame } from './builder';
import { DOORWAY, passage } from './cottage';
import { DARK, WHITE } from './facade';
import { CREAM } from './story';
import type { Kit, Room } from './interior';
import { SURFACE, type Surface } from './material';
import { mix, rgb, type Rgb } from './types';

/** Floors and wall colours an owner can choose; 0 is how the house was handed over. */
export const HOME_FLOORS: { name: string; surface: Surface; color: number }[] = [{ name: 'Gỗ sồi', surface: SURFACE.oak, color: 0xdcae7e }, { name: 'Gỗ óc chó', surface: SURFACE.oak, color: 0xa9744e }, { name: 'Đá sáng', surface: SURFACE.marble, color: 0xf3ebdb }, { name: 'Xi măng mài', surface: SURFACE.concrete, color: 0xcfc9bd }];
export const HOME_PAINTS = [{ name: 'Kem', color: 0xfff4dc }, { name: 'Trắng', color: 0xfbf9f2 }, { name: 'Xanh bạc hà', color: 0xcdebd4 }, { name: 'Xanh biển nhạt', color: 0xcbe4f2 }, { name: 'Đất nung', color: 0xf6cba8 }, { name: 'Tím khói', color: 0xdacfec }] as const;
/** From one floor to the next; the same height as outside. */
export const STOREY = 3.1;
const GROUT = rgb(0xe6efe9), TILES = rgb(0xb4e0da), WET = ['toilet', 'shower', 'basin'], STEPS = 14, SKY = rgb(0x9fd3e2);

/** Glazed wall tiles, 15 cm square. */
function tiled(b: Builder, f: Frame, from: number, to: number, y: number, height: number, color: Rgb) {
  b.block(f, from, to, y, y + height, 0, 0.012, SURFACE.plain, color, 'ftlr'); for (let u = from + 0.15; u < to; u += 0.15) b.panel(f, u - 0.002, u + 0.002, y, y + height, 0.0135, SURFACE.plain, GROUT); for (let v = 0.15; v < height; v += 0.15) b.panel(f, from, to, y + v - 0.002, y + v + 0.002, 0.0135, SURFACE.plain, GROUT);
}
/** The four strips around a hole. */
const around = ([x0, z0, x1, z1]: Span, h: Span): Span[] => ([[x0, z0, x1, h[1]], [x0, h[3], x1, z1], [x0, h[1], h[0], h[3]], [h[2], h[1], x1, h[3]]] as Span[]).filter(([a, c, d, e]) => d - a > 0.01 && e - c > 0.01);

/** Subtract multiple rectangular holes (stairs + skylight) from a slab. */
const aroundAll = (area: Span, holesList: Span[]): Span[] =>
  holesList.reduce<Span[]>((parts, h) => parts.flatMap(p => (h[0] >= p[2] || h[2] <= p[0] || h[1] >= p[3] || h[3] <= p[1]) ? [p] : around(p, [Math.max(p[0], h[0]), Math.max(p[1], h[1]), Math.min(p[2], h[2]), Math.min(p[3], h[3])])), [area]);

/** Style-aware floor blueprint helper shared between `homeShell()` and `interior.ts`. */
export function roomBlueprint(room: Room) {
  const intW = room.x1 - room.x0, intD = room.z1 - room.z0;
  return playerHomeBlueprint({
    level: room.level ?? Math.max(1, room.floors ?? 1),
    floor: room.floor ?? 0,
    floors: room.floors ?? 1,
    build: room.build ?? 0,
    houseModel: room.house ?? 0,
    wallColor: room.wallColor !== undefined ? rgb(room.wallColor) : undefined,
    doorColor: room.doorColor !== undefined ? rgb(room.doorColor) : undefined,
    roofColor: room.roofColor !== undefined ? rgb(room.roofColor) : undefined,
    intW,
    intD,
  });
}

/** The owner's wood or stone in the light of a picture book. */
export const softer = (c: Rgb) => mix(c, rgb(0xfff0dc), 0.32);
/** A floor of a player's house: its rooms follow the owner's walls, while outer openings, trim, chimney, skylight and balcony match the exterior 3D model. */
export function homeShell(room: Room, b: Builder, kit: Kit, Y: number, top: number) {
  const all: Span = [room.x0, room.z0, room.x1, room.z1], s = room.front, cx = (room.x0 + room.x1) / 2, cz = (s > 0 ? room.z1 : room.z0) - s * 3.7, floor = room.floor ?? 0, up = floor + 1 < (room.floors ?? 1), down = floor > 0, walls = [...(room.partitions ?? []), ...(room.doorways ?? [])];
  const turned = ([x0, z0, x1, z1]: Span): Span => (s > 0 ? [cx + x0, cz + z0, cx + x1, cz + z1] : [cx - x1, cz - z1, cx - x0, cz - z0]), stairs = turned([0.6, -5, 3.2, -4]), look = HOME_FLOORS[room.floorStyle ?? 0];
  const bp = roomBlueprint(room), midZ = (room.z0 + room.z1) / 2;
  const worldSpan = (x0: number, z0: number, x1: number, z1: number): Span => (s > 0 ? [cx + x0, midZ + z0, cx + x1, midZ + z1] : [cx - x1, midZ - z1, cx - x0, midZ - z0]);
  const ground = ([x0, z0, x1, z1]: Span, y: number, surface: Surface, c: Rgb) => b.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], surface, c);
  for (const part of down ? around(all, stairs) : [all]) ground(part, Y, look.surface, softer(rgb(look.color)));

  const ceilingHoles: Span[] = [];
  if (up) ceilingHoles.push(stairs);
  const showCeilingDetails = room.base === undefined;
  const skylightSpans: Span[] = showCeilingDetails && !up
    ? bp.skylights.map(sk => {
      const sp = worldSpan(sk.x - sk.halfW, sk.z - sk.halfD, sk.x + sk.halfW, sk.z + sk.halfD);
      return [Math.max(room.x0 + 0.2, sp[0]), Math.max(room.z0 + 0.2, sp[1]), Math.min(room.x1 - 0.2, sp[2]), Math.min(room.z1 - 0.2, sp[3])] as Span;
    }).filter(([a, c, d, e]) => d - a > 0.6 && e - c > 0.6)
    : [];
  ceilingHoles.push(...skylightSpans);

  const ceilingTint = bp.theme.wallSurface === SURFACE.oak && bp.theme.wallColor ? mix(bp.theme.wallColor, WHITE, 0.72) : rgb(0xfffaf0);
  for (const [x0, z0, x1, z1] of aroundAll(all, ceilingHoles)) b.face([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], SURFACE.plain, ceilingTint);

  // Overhead light well for glassHouse matching the exterior rooftop lantern.
  for (const [x0, z0, x1, z1] of skylightSpans) {
    const skyH = top + 1.05;
    for (const [f, l] of [[new Frame(x0, z0, 1, 0), x1 - x0], [new Frame(x1, z1, -1, 0), x1 - x0], [new Frame(x0, z1, 0, -1), z1 - z0], [new Frame(x1, z0, 0, 1), z1 - z0]] as const) {
      b.panel(f, 0, l, top, top + 0.18, 0, SURFACE.plain, bp.theme.trimColor);
      b.panel(f, 0, l, top + 0.18, skyH, 0, SURFACE.glass, SKY);
      b.block(f, 0, l, top + 0.14, top + 0.2, -0.02, 0.04, SURFACE.plain, rgb(0x4a4f57), 'ftb');
      for (let u = l / 3; u < l - 0.1; u += l / 3) b.block(f, u - 0.025, u + 0.025, top + 0.18, skyH, -0.02, 0.03, SURFACE.plain, rgb(0x4a4f57), 'flr');
    }
    b.face([[x0, skyH, z0], [x1, skyH, z0], [x1, skyH, z1], [x0, skyH, z1]], SURFACE.glass, SKY);
  }

  // Timber rafters/beams for timber, village, three-bay, cabin, japanese, nordic, tropical, resort, keep, barn.
  if (showCeilingDetails && bp.theme.beams) {
    const { color, surface, spacing } = bp.theme.beams;
    for (let x = room.x0 + spacing * 0.6; x < room.x1 - 0.3; x += spacing) {
      b.box(x - 0.055, x + 0.055, top - 0.12, top, room.z0 + 0.02, room.z1 - 0.02, surface, color, 'fblr');
    }
  }

  // Level-2 rear lean-to sloped ceiling hint behind the original 8m cottage.
  if (showCeilingDetails && bp.theme.leanToRear && floor === 0) {
    const { fromZ, lowY } = bp.theme.leanToRear;
    const zEdge = s > 0 ? midZ + fromZ : midZ - fromZ;
    const zBack = s > 0 ? room.z0 : room.z1;
    if (Math.abs(zBack - zEdge) > 1.2) {
      const yLow = Y + lowY;
      b.face(
        s > 0
          ? [[room.x0, yLow, zBack], [room.x1, yLow, zBack], [room.x1, top, zEdge], [room.x0, top, zEdge]]
          : [[room.x1, yLow, zBack], [room.x0, yLow, zBack], [room.x0, top, zEdge], [room.x1, top, zEdge]],
        SURFACE.plain,
        ceilingTint,
      );
    }
  }

  const found = regions(all, walls), has = (r: Region, kinds: string[]) => room.items.some(([k, x, z]) => kinds.includes(k) && holds(r, x, z)), area = (r: Region) => r.reduce((n, q) => n + size(q), 0);
  const wet = found.filter(r => area(r) < 20 && has(r, WET)), cooking = found.filter(r => !wet.includes(r) && area(r) < 24 && has(r, ['kitchen']));
  for (const part of [...wet, ...cooking].flat()) { const [x0, z0, x1, z1] = part; ground(part, Y + 0.004, SURFACE.marble, rgb(0xe9ece6)); for (let x = x0; x < x1; x += 0.4) b.box(x - 0.003, x + 0.003, Y, Y + 0.006, z0, z1, SURFACE.plain, GROUT, 't'); for (let z = z0; z < z1; z += 0.4) b.box(x0, x1, Y, Y + 0.006, z - 0.003, z + 0.003, SURFACE.plain, GROUT, 't'); }
  for (const r of wet) for (const part of r) tileWalls(room, b, part, Y);
  for (const [kind, x, z, turn] of room.items) if (kind === 'kitchen') { const a = turn * Math.PI / 2, f = new Frame(x, z, Math.round(Math.cos(a)), -Math.round(Math.sin(a))), [px, , pz] = f.at(0, 0, -0.42); if (px < room.x0 + 0.05 || px > room.x1 - 0.05 || pz < room.z0 + 0.05 || pz > room.z1 - 0.05 || (room.partitions ?? []).some(p => px > p[0] && px < p[2] && pz > p[1] && pz < p[3])) { const [ox, , oz] = f.at(0, 0, -0.34); tiled(b, new Frame(ox, oz, f.ux, f.uz), -1.3, 1.3, Y + 0.9, 0.6, rgb(0xf0e6d0)); } }
  // On the drawing board there is no ceiling for lamps to hang from.
  if (showCeilingDetails) for (const r of found) for (const [x, z] of [middle(r), ...r.filter(q => size(q) > 9).map(q => middle([q]))].filter(([x, z], k, l) => l.findIndex(q => Math.hypot(q[0] - x, q[1] - z) < 1) === k)) if (!(up && x > stairs[0] - 0.3 && x < stairs[2] + 0.3 && z > stairs[1] - 0.3 && z < stairs[3] + 0.3) && !skylightSpans.some(([a, c, d, e]) => x > a - 0.25 && x < d + 0.25 && z > c - 0.25 && z < e + 0.25)) lampBall(b, x, z, top, rgb(0xffc3b4), false);

  const useExact = room.build !== undefined || room.house !== undefined || (room.level ?? 0) >= 3;
  outerWalls(room, kit, wet, walls, useExact ? bp.openings : null, bp.xExt, bp.zExt, Y, top, b, bp.doorShape === 'square');
  if (showCeilingDetails) drawChimneys(b, kit, room, bp.chimneys, bp.xExt, bp.zExt, Y, top, bp.theme.trimColor);
  if (floor > 0 && bp.balcony) drawExteriorBalcony(b, kit, room, bp.balcony, Y);
  if (up || down) flight(b, turned, stairs, Y, top, up, down, bp.theme.trimColor);
}

/** Tiles on every wall of a bathroom, up to the shoulder, leaving the doorways open. */
function tileWalls(room: Room, b: Builder, [x0, z0, x1, z1]: Span, Y: number) {
  const H = 1.5, half = 0.06, sides = [{ along: true, at: z0, edge: room.z0, from: x0, to: x1, frame: (o: number) => new Frame(x0, z0 + o, 1, 0) }, { along: true, at: z1, edge: room.z1, from: x0, to: x1, frame: (o: number) => new Frame(x1, z1 - o, -1, 0), flip: true }, { along: false, at: x0, edge: room.x0, from: z0, to: z1, frame: (o: number) => new Frame(x0 + o, z1, 0, -1), flip: true }, { along: false, at: x1, edge: room.x1, from: z0, to: z1, frame: (o: number) => new Frame(x1 - o, z0, 0, 1) }];
  for (const s of sides) {
    const outer = Math.abs(s.at - s.edge) < 0.01; if (outer && s.along && s.at === (room.front > 0 ? room.z1 : room.z0) && !room.floor) continue;
    const on = (list: Span[] | undefined) => (list ?? []).filter(w => (w[2] - w[0] > w[3] - w[1]) === s.along && Math.abs((s.along ? w[1] + w[3] : w[0] + w[2]) / 2 - s.at) < 0.1).map(w => (s.along ? [w[0], w[2]] : [w[1], w[3]])).filter(([a, e]) => e > s.from + 0.02 && a < s.to - 0.02);
    const standing = outer ? [[s.from, s.to]] : on(room.partitions).map(([a, e]) => [Math.max(a, s.from), Math.min(e, s.to)]), f = s.frame(outer ? 0 : half);
    for (const [a, e] of standing) { const [u0, u1] = s.flip ? [s.to - e, s.to - a] : [a - s.from, e - s.from], l = Math.max(u0, a === s.from ? half : 0), r = Math.min(u1, s.to - s.from - (e === s.to ? half : 0)); if (r - l < 0.05) continue; tiled(b, f, l, r, Y, H, TILES); b.block(f, l, r, Y + H, Y + H + 0.04, 0, 0.02, SURFACE.marble, mix(TILES, DARK, 0.35), 'ftb'); }
  }
}

/** Maps a building-local exterior wall side to the matching interior `Kit` frame key. */
function sideKey(side: WallSide, front: number): 'back' | 'far' | 'left' | 'right' {
  if (side === 'front') return front > 0 ? 'far' : 'back';
  if (side === 'rear') return front > 0 ? 'back' : 'far';
  if (side === 'right') return front > 0 ? 'right' : 'left';
  return front > 0 ? 'left' : 'right';
}

/**
 * Outer walls driven by the exact exterior blueprint openings (`exactOpenings`).
 * Falls back to partition-aware procedural openings only for bare unit-test fixtures with no exterior metadata.
 */
function outerWalls(
  room: Room,
  kit: Kit,
  wet: Region[],
  walls: Span[],
  exactOpenings: Record<WallSide, Aperture[]> | null,
  xExt: number,
  zExt: number,
  Y: number,
  top: number,
  b: Builder,
  squareDoor: boolean,
) {
  const { x0, z0, x1, z1 } = room, w = x1 - x0, d = z1 - z0, maxH = Math.max(0.4, top - Y - 0.14);
  const clipH = (v0: number, v1: number): [number, number] => {
    const low = Math.max(0, Math.min(maxH - 0.35, v0));
    const hi = Math.max(low + 0.35, Math.min(maxH, v1));
    return [low, hi];
  };

  if (exactOpenings) {
    for (const side of ['front', 'right', 'rear', 'left'] as const) {
      const k = sideKey(side, room.front), f = kit[k];
      const extLen = side === 'front' || side === 'rear' ? xExt * 2 : zExt * 2;
      const intLen = side === 'front' || side === 'rear' ? w : d;
      const mapped = exactOpenings[side]
        .map(op => {
          const span = mapExtToIntInterval(extLen, intLen, op.u0, op.u1);
          if (!span) return null;
          const [v0, v1] = clipH(op.v0, op.v1);
          return { ...op, u0: span[0], u1: span[1], v0, v1 };
        })
        .filter((q): q is Aperture => q !== null)
        .sort((a, e) => a.u0 - e.u0);

      if (side === 'front' && !room.floor) {
        // Leave the physical walk-through front doorway open (`passage()`), matching exterior `DOORWAY`.
        const c = room.front > 0 ? x1 - room.doorX : room.doorX - x0;
        const half = DOORWAY.half + 0.06, doorTop = KERB_TOP(Y);
        const leftOpen = mapped.filter(m => m.u1 <= c - half - 0.12);
        const rightOpen = mapped.filter(m => m.u0 >= c + half + 0.12);
        const wallOpenings: Aperture[] = [
          ...leftOpen,
          { u0: c - half, u1: c + half, v0: 0, v1: Math.min(maxH, doorTop - Y), arch: !squareDoor, kind: 'frontDoor' as const },
          ...rightOpen,
        ].sort((a, e) => a.u0 - e.u0);
        drawFrontWithDoor(kit, f, intLen, wallOpenings, c, half, doorTop, Y, b, squareDoor);
        continue;
      }

      // Skip intersecting inner wall strips cleanly by keeping only apertures that don't straddle a partition centreline.
      kit.pierced(
        f,
        intLen,
        mapped.map(m => [m.u0, m.u1, m.v0, Math.max(0.35, m.v1 - m.v0)] as const),
        mapped,
      );
    }
    return;
  }

  // Legacy fallback (bare synthetic test rooms without build/house/level metadata)
  const front = room.front > 0 ? 'far' : 'back';
  for (const side of ['back', 'far', 'left', 'right'] as const) {
    if (side === front && !room.floor) continue;
    const along = side === 'back' || side === 'far', f = kit[side], length = along ? w : d, touches = walls.filter(q => (q[2] - q[0] > q[3] - q[1]) !== along && (side === 'back' ? q[1] < z0 + 0.1 : side === 'far' ? q[3] > z1 - 0.1 : side === 'left' ? q[0] < x0 + 0.1 : q[2] > x1 - 0.1));
    const meets = touches.map(q => { const c = along ? (q[0] + q[2]) / 2 : (q[1] + q[3]) / 2; return side === 'back' ? c - x0 : side === 'far' ? x1 - c : side === 'left' ? z1 - c : c - z0; });
    const windows = between(length, meets).flatMap(([a, e]) => { const l = e - a, n = Math.max(1, Math.round(l / 4.2)); return Array.from({ length: n }, (_, k) => [a + k * l / n, a + (k + 1) * l / n] as const); }).filter(([a, e]) => e - a > 1.3).map(([a, e]) => {
      const c = (a + e) / 2, [px, , pz] = f.at(c, 0, 0.3), bath = wet.some(r => holds(r, px, pz)), half = bath ? 0.4 : Math.min(0.85, (e - a - 0.6) / 2); return [c - half, c + half, bath ? 1.56 : 0.85, bath ? 0.74 : 1.45] as const; });
    kit.pierced(f, length, windows);
  }
}

const KERB_TOP = (Y: number) => Y + DOORWAY.top - 0.1;

function drawFrontWithDoor(
  kit: Kit,
  f: Frame,
  length: number,
  openings: Aperture[],
  c: number,
  half: number,
  doorTop: number,
  Y: number,
  b: Builder,
  squareDoor: boolean,
) {
  const trim = kit.trimColor ?? CREAM;
  // Pass only windows to `pierced()` while carving the real front door hole (`kind: 'frontDoor'`).
  kit.pierced(
    f,
    length,
    openings.map(m => [m.u0, m.u1, m.v0, Math.max(0.35, m.v1 - m.v0)] as const),
    openings,
  );
  b.block(f, c - half - 0.1, c - half, Y, doorTop + 0.1, -0.02, 0.06, SURFACE.plain, trim, 'flr');
  b.block(f, c + half, c + half + 0.1, Y, doorTop + 0.1, -0.02, 0.06, SURFACE.plain, trim, 'flr');
  b.block(f, c - half, c + half, doorTop, doorTop + 0.1, -0.02, 0.06, SURFACE.plain, trim, 'ftb');
  if (squareDoor) b.block(f, c - half - 0.04, c + half + 0.04, doorTop - 0.04, doorTop + 0.06, -0.22, 0.05, SURFACE.plain, trim, 'ftb');
  passage(b, f, c, 0, -DOORWAY.wall, Y - 0.1);
}

/** Fieldstone chimney breast projecting slightly inside where the exterior chimney rises along the wall. */
function drawChimneys(
  b: Builder,
  kit: Kit,
  room: Room,
  chimneys: ChimneyBreast[],
  xExt: number,
  zExt: number,
  Y: number,
  top: number,
  trim: Rgb,
) {
  const w = room.x1 - room.x0, d = room.z1 - room.z0;
  for (const ch of chimneys) {
    const extLen = ch.side === 'front' || ch.side === 'rear' ? xExt * 2 : zExt * 2;
    const intLen = ch.side === 'front' || ch.side === 'rear' ? w : d;
    const span = mapExtToIntInterval(extLen, intLen, ch.u0, ch.u1);
    if (!span) continue;
    const [a, e] = span, f = kit[sideKey(ch.side, room.front)];
    b.block(f, a, e, Y, top, 0, ch.depth, ch.surface, ch.color, 'ftlr');
    // Cozy recessed hearth + oak mantel shelf.
    const c = (a + e) / 2, hw = Math.min(0.36, (e - a) * 0.3);
    b.block(f, c - hw, c + hw, Y + 0.08, Y + 0.72, ch.depth - 0.06, ch.depth + 0.005, SURFACE.plain, rgb(0x3a3230), 'f');
    b.block(f, a - 0.08, e + 0.08, Y + 0.96, Y + 1.05, 0, ch.depth + 0.08, SURFACE.oak, trim, 'ftblrk');
  }
}

/** Exterior balcony deck + railing rendered right outside the upper-floor front wall so balcony doors look onto the real balcony. */
function drawExteriorBalcony(b: Builder, kit: Kit, room: Room, bal: BalconyView, Y: number) {
  const frontFrame = kit[sideKey('front', room.front)];
  const intW = room.x1 - room.x0;
  const cx = intW / 2;
  const a = Math.max(0.05, Math.min(intW - 0.05, cx - bal.x1));
  const e = Math.max(0.05, Math.min(intW - 0.05, cx - bal.x0));
  if (e - a < 0.6) return;
  const d0 = -0.24, d1 = -0.24 - bal.depth;
  // Deck slab (seen from inside looking out through glass or open balcony doors).
  b.block(frontFrame, a, e, Y - 0.14, Y + 0.01, d1, d0, bal.deckSurface, bal.deckColor, 'ftlr');
  // Front railing and side returns.
  const railH = Y + 0.92;
  if (bal.rail === 'glass') {
    b.panel(frontFrame, a, e, Y + 0.04, railH - 0.06, d1 + 0.04, SURFACE.glass, SKY);
    b.block(frontFrame, a, e, railH - 0.06, railH + 0.02, d1, d1 + 0.08, SURFACE.metal, bal.railColor, 'ftb');
  } else {
    b.block(frontFrame, a, e, railH - 0.08, railH + 0.02, d1, d1 + 0.09, SURFACE.plain, bal.railColor, 'ftb');
    const step = bal.rail === 'baluster' ? 0.28 : 0.24;
    for (let u = a + 0.12; u < e - 0.08; u += step) {
      b.block(frontFrame, u, u + 0.08, Y + 0.02, railH - 0.08, d1 + 0.02, d1 + 0.07, SURFACE.plain, bal.railColor, 'flr');
    }
  }
  for (const u of [a, e - 0.08]) {
    b.block(frontFrame, u, u + 0.08, railH - 0.08, railH + 0.02, d1, d0, SURFACE.plain, bal.railColor, 'ftlr');
  }
  if (bal.planters) {
    for (const u of [a + 0.4, e - 0.4]) {
      const p = frontFrame.at(u, 0, d1 + 0.32);
      b.lathe(p[0], p[2], [[0.14, Y + 0.01], [0.2, Y + 0.3], [0.18, Y + 0.34]], 8, SURFACE.plain, rgb(0xd97f58));
      b.lathe(p[0], p[2], [[0.04, Y + 0.32], [0.24, Y + 0.46], [0.06, Y + 0.62]], 7, SURFACE.plain, rgb(0x74aa56));
    }
  }
}

/** The way up & down: continuous multi-floor stairwell core with flush stringers, open sloped waist on middle floors, oak/brass portals, and seamless ceiling/floor cutouts. */
function flight(b: Builder, turned: (s: Span) => Span, hole: Span, Y: number, top: number, up: boolean, down: boolean, trimColor: Rgb) {
  const tread = rgb(0xb87e52), brass = rgb(0xd9b366), rawLuma = trimColor[0] * 0.299 + trimColor[1] * 0.587 + trimColor[2] * 0.114;
  const trim = rawLuma < 0.42 ? mix(trimColor, rgb(0xf6ede0), 0.55) : trimColor;
  const white = mix(trim, rgb(0xfff8ee), 0.72), skirt = mix(tread, rgb(0x523929), 0.42), run = 2.6 / STEPS;
  const box = (r: Span, y0: number, y1: number, s: Surface, c: Rgb, sides = 'ftblrk') => { const [x0, z0, x1, z1] = turned(r); b.box(x0, x1, y0, y1, z0, z1, s, c, sides); };
  const steps = (y: number, openUnder = false) => {
    const pt = (x: number, yy: number, z: number) => { const [px, pz] = turned([x, z, x, z]); return [px, yy, pz] as const; };
    const soffitY = (x: number) => Math.max(y, y + (3.2 - x) / 2.6 * STOREY - 0.24);
    for (let k = 0; k < STEPS; k++) {
      const x1 = 3.2 - k * run, h = y + (k + 1) * STOREY / STEPS;
      const base = openUnder ? Math.min(h - 0.045, soffitY(x1 - run) + 0.01) : y;
      box([x1 - run, -4.96, x1, -4.04], base, h - 0.04, SURFACE.painted, white);
      box([x1 - run, -4.985, x1 + 0.024, -4.015], h - 0.04, h, SURFACE.oak, tread);
      box([x1 - 0.008, -4.95, x1 + 0.022, -4.05], h - 0.002, h + 0.003, SURFACE.metal, brass, 't');
    }
    if (openUnder) {
      // Smooth continuous sloped stringers + clean plaster soffit beneath the treads (zero sawtooth overhang).
      for (const z of [-5.0, -4.0]) {
        b.tube([pt(3.22, y + 0.02, z), pt(0.58, y + STOREY - 0.24, z)], [0.068, 0.068], 8, SURFACE.oak, skirt, true);
        b.tube([pt(3.22, y + 0.16, z), pt(0.58, y + STOREY + 0.02, z)], [0.052, 0.052], 8, SURFACE.oak, skirt, true);
      }
      const p0 = pt(3.0, y, -4.98), p1 = pt(3.0, y, -4.02), p2 = pt(0.58, y + STOREY - 0.24, -4.02), p3 = pt(0.58, y + STOREY - 0.24, -4.98);
      b.face([p0, p1, p2, p3], SURFACE.painted, white);
      b.face([p3, p2, p1, p0], SURFACE.painted, white);
    } else {
      // Smooth sloped oak stringers hugging the solid stair spandrel walls cleanly from floor to landing.
      for (const z of [-4.99, -4.01]) {
        b.tube([pt(3.22, y + 0.14, z), pt(0.58, y + STOREY + 0.02, z)], [0.062, 0.062], 8, SURFACE.oak, skirt, true);
        b.tube([pt(3.22, y + 0.01, z), pt(0.58, y + STOREY - 0.11, z)], [0.048, 0.048], 8, SURFACE.oak, skirt, true);
      }
    }
  };
  const post = (x: number, y: number, z: number, thick: boolean) => {
    const [px, pz] = turned([x, z, x, z]);
    if (thick) {
      b.lathe(px, pz, [[0.052, y], [0.056, y + 0.1], [0.04, y + 0.18], [0.04, y + 0.92], [0.058, y + 0.98]], 10, SURFACE.oak, skirt);
      b.lathe(px, pz, [[0.02, y + 0.98], [0.052, y + 1.03], [0.032, y + 1.08]], 10, SURFACE.metal, brass);
    } else {
      b.tube([[px, y, pz], [px, y + 0.9, pz]], [0.016, 0.016], 6, SURFACE.metal, brass);
    }
  };
  const rail = (y0: number, y1: number, z: number) => {
    const n = 9;
    for (let k = 0; k <= n; k++) {
      const x = 3.16 - k * 2.52 / n, y = y0 + (y1 - y0) * (3.2 - x) / 2.6;
      post(x, y, z, k === 0 || k === n);
    }
    const at = (x: number) => { const [px, pz] = turned([x, z, x, z]); return [px, y0 + (y1 - y0) * (3.2 - x) / 2.6 + 0.92, pz] as const; };
    b.tube([at(3.18), at(0.62)], [0.04, 0.04], 10, SURFACE.oak, tread);
  };
  const [x0, z0, x1, z1] = hole;
  const shaft = (y0: number, y1: number, c: Rgb) => {
    for (const [f, l] of [[new Frame(x0, z0, 1, 0), x1 - x0], [new Frame(x1, z1, -1, 0), x1 - x0], [new Frame(x0, z1, 0, -1), z1 - z0], [new Frame(x1, z0, 0, 1), z1 - z0]] as const) {
      b.panel(f, 0, l, y0, y1, 0, SURFACE.painted, c);
      b.block(f, 0, l, y0, Math.min(y1, y0 + 0.13), 0, 0.02, SURFACE.plain, trim, 'ft');
      if (y1 - y0 > 0.6) b.block(f, 0, l, y1 - 0.09, y1, 0, 0.025, SURFACE.plain, trim, 'fb');
    }
  };
  if (up) {
    // On middle floors (`up && down`), keep the underside of the upper flight open above the descending steps so the stairwell reads as one continuous core.
    steps(Y, down);
    rail(Y + 0.08, Y + STOREY + 0.02, -4.0);
    rail(Y + 0.08, Y + STOREY + 0.02, -5.0);
    shaft(top, top + 2.4, white);
    b.face([[x0, top + 2.4, z0], [x1, top + 2.4, z0], [x1, top + 2.4, z1], [x0, top + 2.4, z1]], SURFACE.plaster, white);
    for (const r of [[0.56, -5.05, 3.24, -4.97], [0.56, -4.03, 3.24, -3.95], [3.18, -5.05, 3.24, -3.95]] as Span[]) box(r, top - 0.04, top + 0.06, SURFACE.oak, skirt);
    if (down) {
      // Lower descending flight + clean framed portal at the top landing (`x = 0.6`) so going down is visually unmistakable and unblocked.
      steps(Y - STOREY, false);
      shaft(Y - STOREY, Y, white);
      for (const r of [[0.56, -5.06, 3.26, -4.97], [0.56, -4.03, 3.26, -3.94], [3.18, -5.06, 3.26, -3.94]] as Span[]) box(r, Y - 0.03, Y + 0.04, SURFACE.oak, tread);
      // Warm oak & brass portal frame framing the open entrance to descend at x = 0.6.
      for (const z of [-5.03, -3.97]) box([0.55, z - 0.035, 0.64, z + 0.035], Y, Y + 2.45, SURFACE.oak, skirt);
      box([0.55, -5.065, 0.64, -3.935], Y + 2.38, Y + 2.48, SURFACE.oak, skirt);
      box([0.56, -4.98, 0.66, -4.02], Y, Y + 0.025, SURFACE.metal, brass, 't');
    }
  } else if (down) {
    steps(Y - STOREY, false);
    shaft(Y - STOREY, Y, white);
    for (const r of [[0.56, -5.06, 3.26, -4.97], [0.56, -4.03, 3.26, -3.94], [3.18, -5.06, 3.26, -3.94]] as Span[]) box(r, Y - 0.03, Y + 0.04, SURFACE.oak, tread);
    rail(Y + 0.02, Y + 0.02, -4.0);
    rail(Y + 0.02, Y + 0.02, -5.0);
    for (const z of [-4.75, -4.5, -4.25]) post(3.2, Y + 0.02, z, false);
    box([3.16, -5.02, 3.24, -3.98], Y + 0.9, Y + 0.955, SURFACE.oak, tread, 'ftblrk');
  }
}
