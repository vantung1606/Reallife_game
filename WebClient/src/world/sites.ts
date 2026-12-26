import { Builder, FLAT, type V3 } from './builder';
import { DARK, edges, hipRoof, planter, rectangle, rounded, shrub, slab, STONE, STOREY, WHITE, type Random } from './facade';
import { SURFACE } from './material';
import { mix, randomFrom, rgb, type BuildingInfo, type Lot, type Rect, type Rgb, type SiteInfo } from './types';

/** How far the fence stands from the new building: WorldMap.SiteFence on the server. */
export const SITE_FENCE = 1.5;
const FIRST = 4.2, STEEL = rgb(0xd9b184), YELLOW = rgb(0xffc857), EARTH = rgb(0xf0dcc0), CONCRETE = rgb(0xf3e6d0), RUST = rgb(0xc98a68), PLANK = rgb(0xe0b27c), BOARD = rgb(0x6fb8a8);
/** What the work has come to. dig: earth is moved. frame: floors go up one by one. shell: the house stands and is finished behind scaffolding. */
export interface Stage { phase: 'dig' | 'frame' | 'shell'; /** Floors that already stand. */ floors: number }
export function stageOf(site: SiteInfo, now: number): Stage {
  const part = Math.min(1, Math.max(0, (now - site.start) / Math.max(1, site.end - site.start))), floors = site.plan.floors;
  if (part < 0.12 || site.plan.style === 'garden' || site.plan.style === 'lane') return { phase: 'dig', floors: 0 }; if (part >= 0.72) return { phase: 'shell', floors };
  // At most ten steps, so that a tall building is not drawn anew all the time.
  const step = Math.max(1, Math.ceil(floors / 10)); return { phase: 'frame', floors: Math.min(floors, Math.ceil(Math.max(1, (part - 0.12) / 0.6 * floors) / step) * step) };
}
/** Tall buildings need a tower crane. */
export const craneOf = (i: BuildingInfo) => (i.floors >= 5 ? { x: -(i.footprint.x1 - i.footprint.x0) / 2 + 3, z: 0, y: FIRST + i.floors * STOREY + 7, reach: Math.max(18, (i.footprint.x1 - i.footprint.x0) * 0.85) } : null);
const heightOf = (floors: number) => (floors ? FIRST + (floors - 1) * STOREY : 0);

/** The ground of a plot that was rebuilt; what was painted there at the founding of the city lies under it. */
export function yard(b: Builder, r: Rect, style: string, depth: number) {
  const lay = (z0: number, y: number, surface: 'grass' | 'plaza' | 'concrete') => b.face([[r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, z0], [r.x0, y, z0]], SURFACE[surface], surface === 'grass' ? rgb(0xe6f0d8) : rgb(0xf4f4f4));
  if (style === 'industrial') lay(r.z0, 0.09, 'concrete'); else { lay(r.z0, 0.09, 'grass'); if (style !== 'house' && style !== 'garden' && style !== 'lane') lay(Math.max(r.z0, -depth / 2 - PAVED), 0.1, 'plaza'); }
}
/** How far the paving of a plot reaches behind the building; lawn follows. */
export const PAVED = 3;
/** The plot seen from the middle of the building, with the street toward +z. */
export function localBounds(lot: Lot, i: BuildingInfo): Rect { const f = i.footprint, b = lot.bounds, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2; return i.facing > 0 ? { x0: b.x0 - cx, x1: b.x1 - cx, z0: b.z0 - cz, z1: b.z1 - cz } : { x0: cx - b.x1, x1: cx - b.x0, z0: cz - b.z1, z1: cz - b.z0 }; }

/** A building site: fence, earth, machines, the concrete frame as far as it has come, and scaffolding. shell draws the finished building. */
export function buildSite(b: Builder, i: BuildingInfo, stage: Stage, near: boolean, shell: () => void) {
  const f = i.footprint, x = (f.x1 - f.x0) / 2, z = (f.z1 - f.z0) / 2, random = randomFrom(i.seed + 5), top = heightOf(stage.floors);
  const e = SITE_FENCE; b.face([[-x - e, 0.11, z + e], [x + e, 0.11, z + e], [x + e, 0.11, -z - e], [-x - e, 0.11, -z - e]], SURFACE.ground, EARTH); hoarding(b, x + e, z + e, near);
  if (stage.phase === 'dig') { heaps(b, x, z, random, near); if (near) { excavator(b, x * 0.15, z * 0.1, 0.5); container(b, -x + 3.6, -z + 2); } else b.box(-x + 0.6, -x + 6.6, 0.12, 2.7, -z + 0.8, -z + 3.2, SURFACE.metal, rgb(0x6aa9cf)); return; }
  if (stage.phase === 'shell') { shell(); scaffolding(b, x, z, top + (i.style === 'industrial' ? 2.6 : 0), near, random); } else frame(b, x, z, stage.floors, i.floors, near, random);
  const c = craneOf(i); if (c && stage.phase === 'frame') mast(b, c.x, c.z, c.y, near);
}
function hoarding(b: Builder, x: number, z: number, near: boolean) {
  const gate = Math.min(3, x * 0.4);
  for (const { frame: f, length } of edges(rectangle(-x, -z, x, z))) {
    const front = Math.abs(f.uz) < 0.1 && f.ux > 0, runs: [number, number][] = front ? [[0, length / 2 - gate], [length / 2 + gate, length]] : [[0, length]];
    for (const [a, c] of runs) {
      b.block(f, a, c, 0.1, 2.15, -0.05, 0, SURFACE.metal, BOARD, 'fktlr'); b.block(f, a, c, 1.62, 1.86, -0.055, 0.006, SURFACE.plain, WHITE, 'fk'); if (!near) continue;
      const n = Math.max(1, Math.round((c - a) / 2.4)); for (let k = 0; k <= n; k++) { const u = a + (c - a) * k / n; b.block(f, u - 0.035, u + 0.035, 0, 2.25, -0.13, -0.05, SURFACE.metal, STEEL, 'flrkt'); }
      for (let u = a + 0.3; u < c - 0.1; u += 0.6) b.block(f, u - 0.02, u + 0.02, 0.1, 1.6, 0, 0.02, SURFACE.metal, mix(BOARD, WHITE, 0.12), 'flr');
    }
    if (!front) continue;
    // Two mesh gates and a warning sign.
    for (const [a, c] of [[length / 2 - gate, length / 2], [length / 2, length / 2 + gate]]) { for (const y of [0.15, 1.15, 2.1]) b.block(f, a + 0.03, c - 0.03, y, y + 0.05, -0.05, 0, SURFACE.metal, STEEL, 'ftbk'); for (let u = a + 0.05; u <= c - 0.04; u += near ? 0.16 : 1) b.block(f, u - 0.012, u + 0.012, 0.15, 2.15, -0.035, -0.012, SURFACE.metal, STEEL, 'flrk'); }
    const s = length / 2 + gate + 1.2; b.block(f, s - 0.55, s + 0.55, 0.75, 1.5, 0, 0.04, SURFACE.plain, YELLOW, 'flrtb'); b.block(f, s - 0.45, s + 0.45, 1.2, 1.36, 0.04, 0.045, SURFACE.plain, DARK, 'f'); for (const y of [0.88, 1.03]) b.block(f, s - 0.45, s + 0.25, y, y + 0.06, 0.04, 0.045, SURFACE.plain, DARK, 'f');
  }
}
function heaps(b: Builder, x: number, z: number, random: Random, near: boolean) {
  for (let k = 0; k < 5; k++) { const px = (random() * 1.5 - 0.75) * x, pz = (k % 2 ? 0.62 : -0.55) * z, r = 1.3 + random() * 1.1, h = r * 0.55; b.lathe(px, pz, [[r, 0.1], [r * 0.82, h * 0.4], [r * 0.45, h * 0.82], [r * 0.12, h], [0.02, h * 1.02]], near ? 18 : 9, SURFACE.ground, k % 2 ? rgb(0xb8946a) : rgb(0xd9c08a)); }
  // Strips of foundation.
  for (let k = 0; k < 3; k++) { const pz = -z * 0.7 + k * z * 0.7; b.box(-x * 0.9, x * 0.9, 0.1, 0.3, pz - 0.35, pz + 0.35, SURFACE.concrete, CONCRETE); }
}
function container(b: Builder, cx: number, cz: number) {
  const c = rgb(0x6aa9cf); b.box(cx - 3, cx + 3, 0.2, 2.75, cz - 1.2, cz + 1.2, SURFACE.metal, c, 'ftlrkb'); for (let u = cx - 2.9; u < cx + 3; u += 0.3) for (const s of [-1, 1]) b.box(u, u + 0.12, 0.3, 2.65, s > 0 ? cz + 1.2 : cz - 1.25, s > 0 ? cz + 1.25 : cz - 1.2, SURFACE.metal, mix(c, DARK, 0.15), 'flrk');
  b.block(FLAT, cx - 0.5, cx + 0.45, 0.25, 2.3, cz + 1.2, cz + 1.27, SURFACE.plain, WHITE, 'flrt'); b.block(FLAT, cx + 1, cx + 2.2, 1.2, 2.1, cz + 1.2, cz + 1.27, SURFACE.glass, rgb(0x5d7a83), 'flrtb');
}
/** Tracks, turning body with cab, boom, stick and bucket. */
function excavator(b: Builder, cx: number, cz: number, y: number) {
  for (const s of [-1, 1]) { const px = cx + s * 1.05; b.tube([[px, y, cz - 1.6], [px, y + 0.02, cz + 1.6]], [0.42, 0.42], 16, SURFACE.plain, DARK, true); b.box(px - 0.27, px + 0.27, 0.12, 0.9, cz - 1.6, cz + 1.6, SURFACE.plain, DARK); for (let k = -1.5; k <= 1.5; k += 0.25) b.box(px - 0.3, px + 0.3, 0.1, 0.93, cz + k - 0.05, cz + k + 0.05, SURFACE.metal, rgb(0x4a4f55)); }
  b.box(cx - 0.8, cx + 0.8, 0.5, 1.05, cz - 0.9, cz + 0.9, SURFACE.metal, DARK); b.box(cx - 1.25, cx + 1.25, 1.05, 2, cz - 1.9, cz + 0.9, SURFACE.paint, YELLOW, 'ftblrk'); b.box(cx - 1.25, cx + 1.25, 1.1, 2.15, cz - 2.2, cz - 1.5, SURFACE.paint, mix(YELLOW, DARK, 0.6));
  b.box(cx - 1.2, cx - 0.15, 2, 3.15, cz - 0.4, cz + 1.05, SURFACE.glass, rgb(0x3d5560), 'flrk'); b.box(cx - 1.25, cx - 0.1, 3.15, 3.25, cz - 0.45, cz + 1.12, SURFACE.paint, YELLOW, 'ftblrk'); for (const px of [cx - 1.2, cx - 0.15]) for (const pz of [cz - 0.4, cz + 1.05]) b.box(px - 0.04, px + 0.04, 2, 3.15, pz - 0.04, pz + 0.04, SURFACE.metal, DARK);
  const p = cx + 0.45; b.tube([[p, 1.7, cz + 0.6], [p, 3.6, cz + 2], [p, 4.1, cz + 3.3], [p, 3.7, cz + 4.6]], [0.24, 0.27, 0.24, 0.17], 8, SURFACE.paint, YELLOW, true); b.tube([[p, 4.1, cz + 4.3], [p, 2.6, cz + 5.1], [p, 1.2, cz + 5.2]], [0.17, 0.18, 0.12], 8, SURFACE.paint, YELLOW, true);
  b.tube([[p, 2.1, cz + 1.2], [p, 3.4, cz + 2.6]], [0.09, 0.05], 8, SURFACE.metal, STEEL, true); b.tube([[p, 4.2, cz + 2.7], [p, 4.1, cz + 4.2]], [0.08, 0.05], 8, SURFACE.metal, STEEL, true);
  b.box(p - 0.5, p + 0.5, 0.45, 1.2, cz + 4.75, cz + 4.85, SURFACE.metal, DARK, 'ftblrk'); b.box(p - 0.5, p + 0.5, 0.45, 0.55, cz + 4.75, cz + 5.5, SURFACE.metal, DARK, 'ftblrk'); for (const s of [-0.5, 0.46]) b.box(p + s, p + s + 0.04, 0.45, 1.2, cz + 4.75, cz + 5.4, SURFACE.metal, DARK, 'ftblrk');
}
function frame(b: Builder, x: number, z: number, floors: number, all: number, near: boolean, random: Random) {
  const nx = Math.max(2, Math.round(x / 3)), nz = Math.max(2, Math.round(z / 3)), at = (k: number, n: number, r: number) => (k / n * 2 - 1) * (r - 0.35);
  for (let i = 0; i < floors; i++) {
    const y0 = i ? heightOf(i) : 0.1, y1 = heightOf(i + 1), last = i === floors - 1; b.box(-x, x, y1 - 0.28, y1, -z, z, SURFACE.concrete, CONCRETE, 'ftblrk');
    for (let a = 0; a <= nx; a++) for (let c = 0; c <= nz; c++) { if (!near && a > 0 && a < nx && c > 0 && c < nz) continue; const px = at(a, nx, x), pz = at(c, nz, z); b.box(px - 0.24, px + 0.24, y0, y1 - 0.28, pz - 0.24, pz + 0.24, SURFACE.concrete, mix(CONCRETE, DARK, 0.06)); if (last && floors < all && near) for (const [ox, oz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) b.tube([[px + ox, y1, pz + oz], [px + ox, y1 + 1.1, pz + oz]], [0.016, 0.016], 4, SURFACE.metal, RUST); }
    if (!near) continue;
    // Props under the newest slab, rails along the edge, walls going in below.
    if (last) for (let k = 0; k < 24; k++) { const px = (random() * 2 - 1) * (x - 0.8), pz = (random() * 2 - 1) * (z - 0.8); b.tube([[px, y0, pz], [px, y1 - 0.28, pz]], [0.03, 0.03], 5, SURFACE.metal, rgb(0xc4563a)); }
    if (last || i === floors - 2) for (const { frame: f, length } of edges(rectangle(-x, -z, x, z))) { for (const h of [0.5, 1.05]) b.tube([f.at(0, y1 + h, -0.1), f.at(length, y1 + h, -0.1)], [0.022, 0.022], 5, SURFACE.metal, YELLOW); for (let u = 0; u <= length; u += 2.5) b.tube([f.at(u, y1, -0.1), f.at(u, y1 + 1.1, -0.1)], [0.022, 0.022], 5, SURFACE.metal, YELLOW); }
    if (i < floors - 2) for (const { frame: f, length } of edges(rectangle(-x + 0.3, -z + 0.3, x - 0.3, z - 0.3))) for (let u = 0.6; u < length - 3; u += 5.8) if (random() < 0.65) b.block(f, u, u + 2.6, y0, y0 + 1 + random() * 1.7, -0.2, 0, SURFACE.brick, rgb(0xc98a68), 'ftlrk');
  }
  if (!near) return;
  // On the ground floor: bricks on pallets, sand, bundles of steel.
  for (let k = 0; k < 3; k++) { const px = -x * 0.6 + k * 1.9; b.box(px, px + 1.2, 0.12, 0.26, z * 0.45, z * 0.45 + 1, SURFACE.oak, PLANK); b.box(px + 0.05, px + 1.15, 0.26, 1.05, z * 0.45 + 0.05, z * 0.45 + 0.95, SURFACE.brick, rgb(0xc07050)); }
  b.lathe(x * 0.4, z * 0.4, [[1.3, 0.1], [0.9, 0.45], [0.4, 0.8], [0.02, 0.95]], 16, SURFACE.ground, rgb(0xd9c08a)); for (let k = 0; k < 8; k++) b.tube([[x * 0.1 + k * 0.05, 0.16 + (k % 3) * 0.05, -z * 0.7], [x * 0.1 + k * 0.05, 0.16 + (k % 3) * 0.05, -z * 0.7 + 6]], [0.02, 0.02], 5, SURFACE.metal, RUST);
}
function scaffolding(b: Builder, x: number, z: number, high: number, near: boolean, random: Random) {
  const net = rgb(0xbfe0b4), top = high + 1;
  for (const { frame: f, length } of edges(rectangle(-x, -z, x, z))) {
    const n = Math.max(2, Math.round(length / 2.4)), u = length / n;
    if (near) for (let k = 0; k <= n; k++) for (const d of [0.35, 1.1]) b.tube([f.at(k * u, 0, d), f.at(k * u, top, d)], [0.025, 0.025], 5, SURFACE.metal, STEEL);
    for (let y = 2; y < top; y += 2) {
      b.block(f, 0, length, y, y + 0.05, 0.32, 1.12, SURFACE.oak, PLANK, 'ftb'); if (near) b.tube([f.at(0, y + 1, 1.1), f.at(length, y + 1, 1.1)], [0.022, 0.022], 5, SURFACE.metal, STEEL);
      for (let k = 0; k < n; k++) if (random() < 0.42) { const a = k * u + 0.04, c = (k + 1) * u - 0.04, hang = y + 0.1 + random() * 0.3, tone = mix(net, WHITE, random() * 0.25), q = (d: number): V3[] => [f.at(a, hang, d), f.at(c, hang, d), f.at(c, y + 1.9, d), f.at(a, y + 1.9, d)]; b.face(q(1.15), SURFACE.plain, tone); b.face(q(1.14).reverse(), SURFACE.plain, tone); }
    }
  }
}
const bar = (b: Builder, a: V3, c: V3, r: number, color: Rgb) => b.tube([a, c], [r, r], 4, SURFACE.metal, color);
function lattice(b: Builder, at: (along: number, u: number, v: number) => V3, length: number, half: number, step: number, near: boolean) {
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar(b, at(0, u * half, v * half), at(length, u * half, v * half), near ? 0.07 : 0.12, YELLOW); if (!near) return;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let s = 0, k = 0; s + step <= length; s += step, k++) corners.forEach(([u, v], i) => { const [p, q] = corners[(i + 1) % 4]; bar(b, at(s, u * half, v * half), at(s, p * half, q * half), 0.03, YELLOW); bar(b, at(s + (k % 2 ? step : 0), u * half, v * half), at(s + (k % 2 ? 0 : step), p * half, q * half), 0.03, YELLOW); });
}
function mast(b: Builder, x: number, z: number, high: number, near: boolean) { b.box(x - 1.4, x + 1.4, 0.1, 0.6, z - 1.4, z + 1.4, SURFACE.concrete, CONCRETE); lattice(b, (s, u, v) => [x + u, 0.6 + s, z + v], high - 0.6, 0.8, 1.6, near); }
/** The turning part of a tower crane, standing at the origin: cab, long arm with trolley and hook, short arm with weights. */
export function buildJib(reach: number): Builder {
  const b = new Builder(); b.lathe(0, 0, [[1.1, 0], [1.1, 0.4], [0.9, 0.5]], 14, SURFACE.metal, DARK); lattice(b, (s, u, v) => [u * 0.8, 0.5 + s, v * 0.8], 5, 0.7, 1.25, true); const y = 2.2;
  lattice(b, (s, u, v) => [0.7 + s, y + u, v], reach, 0.5, 1.5, true); lattice(b, (s, u, v) => [-0.7 - s, y + u, v], reach * 0.32, 0.5, 1.5, true);
  for (const e of [reach * 0.7, -reach * 0.32]) bar(b, [0, 5.5, 0], [e, y + 0.5, 0], 0.04, DARK); for (let k = 0; k < 3; k++) b.box(-reach * 0.32 - 0.2 + k * 0.85, -reach * 0.32 + 0.5 + k * 0.85, y - 2, y - 0.4, -0.7, 0.7, SURFACE.concrete, STONE, 'ftblrk');
  b.box(0.9, 2.3, 0.3, 1.65, 0.8, 2, SURFACE.glass, rgb(0x3d5560), 'flrk'); b.box(0.85, 2.35, 1.65, 1.75, 0.75, 2.05, SURFACE.paint, WHITE, 'ftblrk'); b.box(0.85, 2.35, 0.15, 0.3, 0.75, 2.05, SURFACE.paint, WHITE, 'ftblrk');
  const t = reach * 0.62; b.box(t - 0.5, t + 0.5, y - 0.8, y - 0.5, -0.5, 0.5, SURFACE.metal, DARK, 'ftblrk'); for (const s of [-0.2, 0.2]) bar(b, [t + s, y - 0.8, 0], [t + s * 0.4, y - 5.5, 0], 0.02, DARK); b.box(t - 0.2, t + 0.2, y - 6, y - 5.5, -0.15, 0.15, SURFACE.paint, YELLOW, 'ftblrk'); b.tube([[t, y - 6, 0], [t + 0.12, y - 6.25, 0], [t, y - 6.45, 0], [t - 0.14, y - 6.3, 0]], [0.05, 0.05, 0.045, 0.03], 6, SURFACE.metal, DARK);
  return b;
}

/** Where trees, benches and lamps go in a public garden, in city coordinates. */
export interface Planting { trees: { x: number; z: number; kind: number }[]; benches: { x: number; z: number; turn: number }[]; lamps: { x: number; z: number; turn: number }[] }
const SPOT = (f: Rect) => Math.min(f.x1 - f.x0, f.z1 - f.z0) * 0.24;
export function planting(i: BuildingInfo): Planting {
  const f = i.footprint, random = randomFrom(i.seed + 3), cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2, r = SPOT(f), out: Planting = { trees: [], benches: [], lamps: [] };
  for (let k = 0; k < 4; k++) { const q = Math.PI / 4 + k * Math.PI / 2, s = Math.sin(q), c = Math.cos(q); out.benches.push({ x: cx + s * (r - 0.75), z: cz + c * (r - 0.75), turn: q + Math.PI }); if (k % 2) out.lamps.push({ x: cx + s * (r + 1.1), z: cz + c * (r + 1.1), turn: q + Math.PI }); }
  for (let k = 0; k < 400 && out.trees.length < (f.x1 - f.x0) * (f.z1 - f.z0) / 55; k++) { const x = f.x0 + 2 + random() * (f.x1 - f.x0 - 4), z = f.z0 + 2 + random() * (f.z1 - f.z0 - 4); if (Math.hypot(x - cx, z - cz) < r + 2.6 || Math.abs(x - cx) < 3 || Math.abs(z - cz) < 2.8 || out.trees.some(t => Math.hypot(t.x - x, t.z - z) < 4.6)) continue; out.trees.push({ x, z, kind: Math.floor(random() * 3) }); }
  return out;
}
/** Paths that meet in a paved round with flower beds; hedges along the edge. The street is toward +z. */
export function garden(b: Builder, i: BuildingInfo, front: number, near: boolean, random: Random) {
  const f = i.footprint, x = (f.x1 - f.x0) / 2, z = (f.z1 - f.z0) / 2, r = SPOT(f), way = (x0: number, x1: number, z0: number, z1: number, y: number) => b.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], SURFACE.sidewalk, rgb(0xf5efe4));
  way(-1.4, 1.4, -z, front, 0.115); way(-x, x, -1.2, 1.2, 0.12); slab(b, Array.from({ length: 36 }, (_, k) => { const q = k / 36 * Math.PI * 2; return [Math.sin(q) * r, Math.cos(q) * r] as const; }), 0.13, SURFACE.plaza, rgb(0xffffff));
  if (near) { const n = 48; for (let k = 0; k < n; k++) { const q0 = k / n * 6.2832, q1 = (k + 1) / n * 6.2832, m = (q0 + q1) / 2; if (Math.abs(Math.sin(m) * r) < 1.6 || Math.abs(Math.cos(m) * r) < 1.4) continue; const p = (q: number, d: number, y: number): V3 => [Math.sin(q) * (r + d), y, Math.cos(q) * (r + d)]; b.face([p(q0, 0.14, 0.1), p(q1, 0.14, 0.1), p(q1, 0.14, 0.24), p(q0, 0.14, 0.24)], SURFACE.concrete, STONE); b.face([p(q0, 0, 0.24), p(q0, 0.14, 0.24), p(q1, 0.14, 0.24), p(q1, 0, 0.24)], SURFACE.concrete, STONE); } }
  // A raised bed in the middle, and a pavilion when there is room at the back.
  const bed = Math.min(2.2, r * 0.32), ring = (d: number, y: number) => rounded(-d, -d, d, d, d * 0.999, 8).map(p => [p[0], y, p[1]] as V3); b.lathe(0, 0, [[bed, 0.12], [bed, 0.55], [bed - 0.22, 0.55]], 28, SURFACE.sidewalk, WHITE); b.face(ring(bed - 0.2, 0.5), SURFACE.ground, rgb(0x9a7d5c));
  for (let k = 0; k < (near ? 13 : 5); k++) { const q = k * 2.4, d = Math.sqrt(k / 13) * (bed - 0.5); shrub(b, Math.sin(q) * d, Math.cos(q) * d, 0.45, 0.42, random, near ? 7 : 0); } if (near) blooms(b, 0, 0, bed - 0.35, 0.95, random, 60);
  const hedge = (x0: number, x1: number, z0: number, z1: number) => { b.box(x0, x1, 0.1, 0.62, z0, z1, SURFACE.plain, rgb(0x86bd62)); if (!near) return; const l = Math.max(x1 - x0, z1 - z0), wide = x1 - x0 > z1 - z0; for (let u = 0.3; u < l; u += 0.62) shrub(b, wide ? x0 + u : (x0 + x1) / 2, wide ? (z0 + z1) / 2 : z0 + u, 0.18, 0.36, random, 4); };
  for (const [a, c] of [[-x, -1.9], [1.9, x]]) { hedge(a, c, z - 0.6, z); hedge(a, c, -z, -z + 0.6); } for (const s of [-1, 1]) for (const [a, c] of [[-z + 0.6, -1.7], [1.7, z - 0.6]]) hedge(s > 0 ? x - 0.6 : -x, s > 0 ? x : -x + 0.6, a, c);
  if (near) for (const s of [-1, 1]) for (const u of [-1, 1]) planter(b, s * 2.1, u * (r + 0.9), 0.1, 0.36, random);
  if (z - r > 7 && x > 11) { const px = x * 0.55, pz = -z + 4.4; b.box(px - 2.6, px + 2.6, 0.1, 0.4, pz - 2.1, pz + 2.1, SURFACE.tile, STONE); for (const u of [-2.3, 2.3]) for (const v of [-1.8, 1.8]) { b.column(px + u, pz + v, 0.4, 2.9, 0.11, SURFACE.oak, rgb(0xdca06a), 10); } b.box(px - 2.5, px + 2.5, 2.9, 3.05, pz - 2, pz + 2, SURFACE.oak, rgb(0xdca06a), 'ftblrk'); hipRoof(b, px - 3, px + 3, pz - 2.5, pz + 2.5, 3.05, 1.7, rgb(0xe0704c), near); if (near) b.box(px - 1.9, px + 1.9, 0.75, 0.82, pz - 1.6, pz - 1.1, SURFACE.oak, rgb(0xdca06a), 'ftblrk'); }
}
/** Half of the width of a lane: roadway, gutter, pavement. */
const LANE = { road: 3.7, gutter: 4, walk: 5.9 };
/** What a lane covers in city coordinates, from the middle of the block to the kerb. */
export function laneArea(lot: Lot, i: BuildingInfo): Rect { const f = i.footprint, m = lot.mouth ?? 0; return i.facing > 0 ? { ...f, z1: f.z1 + m } : { ...f, z0: f.z0 - m }; }
/** Trees, lamps and benches along a lane. */
export function avenue(i: BuildingInfo): Planting {
  const f = i.footprint, cx = (f.x0 + f.x1) / 2, out: Planting = { trees: [], benches: [], lamps: [] }, length = f.z1 - f.z0, n = Math.max(1, Math.floor(length / 10));
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const z = f.z0 + (k + 0.5) * length / n, x = cx + s * 7.6; out.trees.push({ x, z, kind: i.seed % 3 }); if ((k + (s > 0 ? 1 : 0)) % 3 === 0) out.lamps.push({ x: cx + s * 6.4, z: z + length / n / 2 - 0.4, turn: s > 0 ? -Math.PI / 2 : Math.PI / 2 }); if ((k + (s > 0 ? 2 : 0)) % 4 === 1) out.benches.push({ x: cx + s * 6.5, z: z - 2.6, turn: s > 0 ? -Math.PI / 2 : Math.PI / 2 }); }
  return out;
}
/** Half of a shared street: asphalt between paved gutters, pavements at the same height, and a ramp down to the street at +z. */
export function lane(b: Builder, i: BuildingInfo, mouth: number, near: boolean) {
  const z = (i.footprint.z1 - i.footprint.z0) / 2, Y = 0.1, low = 0.02, end = z + mouth, { road, gutter, walk } = LANE;
  const strip = (x0: number, x1: number, up: number, surface: 'asphalt' | 'concrete' | 'sidewalk' | 'plaza', color: Rgb, from = -z, to = z) => { for (let a = from; a < to - 0.01; a += 12) { const c = Math.min(to, a + 12); b.face([[x0, Y + up, c], [x1, Y + up, c], [x1, Y + up, a], [x0, Y + up, a]], SURFACE[surface], color); } if (to === z && mouth > 0) b.face([[x0, low + up, end], [x1, low + up, end], [x1, Y + up, z], [x0, Y + up, z]], SURFACE[surface], color); };
  const grey = rgb(0xffffff), light = rgb(0xf5efe4); strip(-road, road, 0.012, 'asphalt', grey); for (const s of [-1, 1]) { const [g0, g1] = s > 0 ? [road, gutter] : [-gutter, -road], [w0, w1] = s > 0 ? [gutter, walk] : [-walk, -gutter]; strip(g0, g1, 0.014, 'concrete', STONE); strip(w0, w1, 0.014, 'sidewalk', light); }
  // The edges, so that the paving does not float over the lawn, and the ramp over the kerb.
  for (const s of [-1, 1]) { const x = s * walk, a = s > 0 ? z : -z, c = -a; b.face([[x, 0, a], [x, 0, c], [x, Y + 0.014, c], [x, Y + 0.014, a]], SURFACE.concrete, STONE); } if (mouth > 0) b.face([[-road, -0.14, end + 0.8], [road, -0.14, end + 0.8], [road, low + 0.012, end], [-road, low + 0.012, end]], SURFACE.concrete, STONE);
  // Where the lane begins: a band of setts, and a table that slows cars down in the middle.
  strip(-road, road, 0.02, 'plaza', rgb(0xf6dcbc), z - 2.6, z - 0.01); strip(-road, road, 0.02, 'plaza', rgb(0xf6dcbc), -2.2, 2.2);
  if (!near) return; for (let u = -z + 3; u < z - 1; u += 5) for (const s of [-1, 1]) { const x = s * (gutter + 0.22); b.column(x, u, Y, Y + 0.82, 0.075, SURFACE.metal, DARK, 10); b.lathe(x, u, [[0.09, Y + 0.7], [0.09, Y + 0.76], [0.05, Y + 0.86], [0.001, Y + 0.88]], 10, SURFACE.metal, STEEL); }
  // The sign at the entrance: a shared street, 20 km/h.
  const sx = walk - 0.25; b.column(sx, z - 1, Y, 2.9, 0.04, SURFACE.metal, STEEL, 10); b.box(sx - 0.36, sx + 0.36, 2, 2.75, z - 0.96, z - 0.93, SURFACE.plain, rgb(0x5b8fd0), 'ftblr'); b.box(sx - 0.3, sx + 0.3, 2.06, 2.69, z - 0.93, z - 0.925, SURFACE.plain, WHITE, 'f'); b.box(sx - 0.27, sx + 0.27, 2.09, 2.66, z - 0.925, z - 0.92, SURFACE.plain, rgb(0x5b8fd0), 'f'); b.box(sx - 0.17, sx - 0.09, 2.17, 2.45, z - 0.92, z - 0.915, SURFACE.plain, WHITE, 'f'); b.box(sx - 0.16, sx - 0.1, 2.48, 2.55, z - 0.92, z - 0.915, SURFACE.plain, WHITE, 'f'); b.box(sx - 0.02, sx + 0.22, 2.17, 2.3, z - 0.92, z - 0.915, SURFACE.plain, WHITE, 'f'); b.box(sx + 0.03, sx + 0.16, 2.3, 2.39, z - 0.92, z - 0.915, SURFACE.plain, WHITE, 'f');
}
/** Small flowers of one colour family over a bed. */
function blooms(b: Builder, x: number, z: number, r: number, y: number, random: Random, count: number) {
  const tone = [0xff8fa8, 0xffc857, 0xfffaf0, 0xc9a0ec].map(rgb); for (let k = 0; k < count; k++) { const q = random() * 6.283, d = Math.sqrt(random()) * r, px = x + Math.sin(q) * d, pz = z + Math.cos(q) * d, h = y + random() * 0.14, c = tone[k % 4], turn = random() * 6; b.face(Array.from({ length: 6 }, (_, i) => { const a = turn + i / 6 * 6.283; return [px + Math.sin(a) * 0.055, h + (i % 2) * 0.012, pz + Math.cos(a) * 0.055] as const; }), SURFACE.plain, c); }
}
