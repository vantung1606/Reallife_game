import { Builder } from './builder';
import { SURFACE } from './material';
import { rounded, slab, STONE, type Point } from './facade';
import { MAIN_WIDTH, randomFrom, rgb, type Lake, type Lot, type Rect, type WorldMap } from './types';

export const KERB = 0.15;
const PAINT = rgb(0xe8e6de), YELLOW = rgb(0xdcae3c);

/** Where grass grows. Later areas lie on top of earlier ones. */
export class Lawns {
  private readonly areas: { r: Rect; y: number; lake?: Lake }[] = [];
  grow(r: Rect, y: number) { this.areas.push({ r, y }); }
  cover(r: Rect) { this.areas.push({ r, y: -1 }); }
  pond(lake: Lake) { this.areas.push({ r: { x0: lake.x - lake.rx - 5, x1: lake.x + lake.rx + 5, z0: lake.z - lake.rz - 5, z1: lake.z + lake.rz + 5 }, y: -1, lake }); }
  /** Height of the grass at any point near (x, z), or -1 where none grows; null when there is no grass at all. */
  around(x: number, z: number, reach: number): ((x: number, z: number) => number) | null {
    const near = this.areas.filter(({ r }) => r.x1 > x - reach && r.x0 < x + reach && r.z1 > z - reach && r.z0 < z + reach).reverse(); if (!near.some(a => a.y > 0)) return null;
    return (px, pz) => near.find(({ r, lake }) => px > r.x0 && px < r.x1 && pz > r.z0 && pz < r.z1 && (!lake || Math.hypot((px - lake.x) / (lake.rx + 5), (pz - lake.z) / (lake.rz + 5)) < 1))?.y ?? -1;
  }
}

/** Streets are the gaps between raised blocks; both are derived from the server's road list. */
export class StreetPlan {
  readonly blocks: Rect[] = []; readonly lawns = new Lawns();
  readonly northSouth: { x: number; half: number }[];
  constructor(readonly map: WorldMap) {
    this.northSouth = map.roads.filter(r => r.x0 === r.x1).map(r => ({ x: r.x0, half: r.width / 2 })).sort((a, b) => a.x - b.x);
    for (let c = 0; c + 1 < this.northSouth.length; c++) {
      const x0 = this.northSouth[c].x + this.northSouth[c].half, x1 = this.northSouth[c + 1].x - this.northSouth[c + 1].half, middle = (x0 + x1) / 2;
      const across = map.roads.filter(r => r.z0 === r.z1 && r.x0 < middle && r.x1 > middle).sort((a, b) => a.z0 - b.z0); let z = map.limits.z0;
      for (const r of across) { this.blocks.push({ x0, x1, z0: z, z1: r.z0 - r.width / 2 }); z = r.z0 + r.width / 2; }
      this.blocks.push({ x0, x1, z0: z, z1: map.limits.z1 });
    }
  }
  /** Height of the ground a foot stands on. */
  height(x: number, z: number) { return this.blocks.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) ? KERB : 0; }

  /** One builder per column of the city, so distant ground can be skipped. */
  build(): Builder[] {
    const { map } = this, { z0: north, z1: south } = map.limits, out: Builder[] = [];
    for (let c = 0; c + 1 < this.northSouth.length; c++) {
      const b = new Builder(), left = this.northSouth[c], right = this.northSouth[c + 1], x0 = left.x + left.half, x1 = right.x - right.half, last = c + 2 === this.northSouth.length, middle = (x0 + x1) / 2;
      const road = (r: Rect) => { for (let x = r.x0; x < r.x1; x += 80) for (let z = r.z0; z < r.z1; z += 80) flat(b, { x0: x, x1: Math.min(r.x1, x + 80), z0: z, z1: Math.min(r.z1, z + 80) }, 0, SURFACE.asphalt, rgb(0xd8d8d8)); };
      road({ x0: left.x - left.half, x1: x0, z0: north, z1: south }); if (last) road({ x0: x1, x1: right.x + right.half, z0: north, z1: south });
      const across = map.roads.filter(r => r.z0 === r.z1 && r.x0 < middle && r.x1 > middle);
      for (const r of across) {
        const h = r.width / 2; road({ x0, x1, z0: r.z0 - h, z1: r.z0 + h });
        if (r.width < MAIN_WIDTH) continue;   // lanes have no markings
        const lanes = r.width > 20 ? [-h / 2, h / 2] : []; for (const k of lanes) dashes(b, x0 + 14, x1 - 14, r.z0 + k, true); for (const k of [-0.12, 0.12]) line(b, x0 + 9, x1 - 9, r.z0 + k - 0.05, r.z0 + k + 0.05, YELLOW);
        for (const s of [-1, 1]) { const edge = r.z0 + s * h; line(b, x0 + 4, x1 - 4, Math.min(edge, edge - s * 0.42), Math.max(edge, edge - s * 0.42), rgb(0x8f8e8a), SURFACE.concrete, 0.012); for (let x = x0 + 18; x < x1 - 10; x += 32) grate(b, x, edge - s * 0.22); } for (let x = x0 + 27, k = 0; x < x1 - 12; x += 46, k++) cover(b, x, r.z0 + (k % 2 ? 1 : -1) * h * 0.42);
        for (const [e, s] of [[x0, 1], [x1, -1]]) { for (let z = r.z0 - h + 0.7; z < r.z0 + h - 0.6; z += 1.1) line(b, Math.min(e + s * 2, e + s * 5.5), Math.max(e + s * 2, e + s * 5.5), z, z + 0.55, PAINT); line(b, Math.min(e + s * 7, e + s * 7.4), Math.max(e + s * 7, e + s * 7.4), s > 0 ? r.z0 - h + 0.3 : r.z0 + 0.4, s > 0 ? r.z0 - 0.4 : r.z0 + h - 0.3, PAINT); }
      }
      for (const n of last ? [left, right] : [left]) { let z = north + 6; for (const r of [...new Set(across.filter(a => a.width >= MAIN_WIDTH).map(a => a.z0))].sort((a, q) => a - q)) { dashes(b, z, r - 22, n.x, false); for (const s of [-1, 1]) for (let x = n.x - n.half + 0.7; x < n.x + n.half - 0.6; x += 1.1) line(b, x, x + 0.55, r + s * 14.5 - 1.7, r + s * 14.5 + 1.7, PAINT); z = r + 22; } dashes(b, z, south - 6, n.x, false); }
      const half = (edge: number) => across.reduce((best, r) => Math.abs(Math.abs(r.z0 - edge) - r.width / 2) < 0.01 ? r.width / 2 : best, 8);
      for (const k of this.blocks.filter(q => q.x0 === x0)) {
        const plan = rounded(k.x0, k.z0, k.x1, k.z1, 4, 6), inner = rounded(k.x0 + 0.3, k.z0 + 0.3, k.x1 - 0.3, k.z1 - 0.3, 3.7, 6);
        for (let i = 0; i < plan.length; i++) { const j = (i + 1) % plan.length, a = plan[i], q = plan[j], ai = inner[i], qi = inner[j], at = (p: Point, y: number) => [p[0], y, p[1]] as const; b.face([at(a, 0), at(q, 0), at(q, KERB), at(a, KERB)], SURFACE.concrete, STONE); b.face([at(a, KERB), at(q, KERB), at(qi, KERB), at(ai, KERB)], SURFACE.concrete, STONE); }
        slab(b, inner, KERB, SURFACE.sidewalk, rgb(0xf0f0f0));
        const paved = (h: number) => (h * 2 < MAIN_WIDTH ? 7 : 16) - h, top = k.z0 <= north ? 4 : paved(half(k.z0)), low = k.z1 >= south ? 4 : paved(half(k.z1)); const green = { x0: k.x0 + 11.5, x1: k.x1 - 11.5, z0: k.z0 + top, z1: k.z1 - low }; flat(b, green, KERB + 0.025, SURFACE.grass, rgb(0xeef5e2)); this.lawns.grow(green, KERB + 0.025);
      }
      const wards = map.wards.map((w, i) => ({ ...w, i })).filter(w => w.bounds.x0 >= x0 && w.bounds.x1 <= x1);
      for (const w of wards) {
        const lots = map.lots.filter(l => l.ward === w.i);
        for (const l of lots) { const surface = l.kind === 'park' ? SURFACE.grass : l.kind === 'parking' ? SURFACE.asphalt : l.zone === 'I1' ? SURFACE.concrete : ['house', 'cottage'].includes(l.building?.style ?? 'house') ? SURFACE.grass : SURFACE.plaza; flat(b, l.bounds, KERB + 0.05, surface, surface === SURFACE.grass ? rgb(0xe6f0d8) : rgb(0xf4f4f4)); if (surface === SURFACE.grass) this.lawns.grow(l.bounds, KERB + 0.05); else this.lawns.cover(l.bounds); if (l.building) this.lawns.cover(l.building.footprint); if (l.kind === 'park') { const way = parkGate(map, l), path = { x0: way.x - 0.95, x1: way.x + 0.95, z0: way.z0, z1: way.z1 + 1 }; flat(b, path, KERB + 0.07, SURFACE.sidewalk, rgb(0xf5efe4)); this.lawns.cover(path); const lake = map.lakes.find(w => w.x > l.bounds.x0 && w.x < l.bounds.x1 && w.z > l.bounds.z0 && w.z < l.bounds.z1); if (lake) { water(b, lake); this.lawns.pond(lake); } else { paths(b, l.bounds); const r = l.bounds, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, R = Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.2; this.lawns.cover({ ...r, z0: cz - 1.35, z1: cz + 1.35 }); this.lawns.cover({ ...r, x0: cx - 1.35, x1: cx + 1.35 }); this.lawns.pond({ name: '', x: cx, z: cz, rx: R - 5, rz: R - 5 }); } } if (l.starter) stakes(b, l.bounds); if (l.building?.style === 'house') this.lawns.cover(drive(b, l.bounds, l.building.footprint, l.building.facing)); }
      }
      out.push(b);
    }
    return out;
  }
}
/** Where the path from the street reaches a park: in the middle, or through the gap between the houses in front of it. The same rule as WorldMap.ParkGate on the server. */
export function parkGate(map: WorldMap, park: Lot): { x: number; z0: number; z1: number } {
  const b = park.bounds, middle = (b.x0 + b.x1) / 2, road = map.roads.find(r => r.name === park.street)!, z0 = Math.min(road.z0, b.z0), z1 = Math.max(road.z0, b.z0), front = map.lots.filter(l => l !== park && l.bounds.z1 > z0 && l.bounds.z0 < z1 && l.bounds.x1 > b.x0 && l.bounds.x0 < b.x1);
  const free = (x: number) => front.every(({ bounds: r }) => x < r.x0 - 0.9 || x > r.x1 + 0.9), out = (x: number) => ({ x, z0: road.z0 + road.width / 2 + 1.8, z1: b.z0 });
  for (let k = 0; k < b.x1 - b.x0; k++) for (const s of [0.5, -0.5]) if (free(middle + s * k)) return out(middle + s * k);
  return out(middle);
}
/** Marks an empty plot: a red-topped boundary stone in each corner. */
function stakes(b: Builder, r: Rect) { for (const x of [r.x0 + 0.3, r.x1 - 0.3]) for (const z of [r.z0 + 0.3, r.z1 - 0.3]) { b.box(x - 0.07, x + 0.07, KERB, KERB + 0.42, z - 0.07, z + 0.07, SURFACE.concrete, STONE, 'flrk'); b.box(x - 0.075, x + 0.075, KERB + 0.42, KERB + 0.55, z - 0.075, z + 0.075, SURFACE.plain, rgb(0xb8432a)); } }
/** A lake with a stone edge, a path around it, and lotus. */
function water(b: Builder, l: Lake) {
  const n = 72, ring = (grow: number, y: number) => Array.from({ length: n }, (_, k) => { const q = k / n * Math.PI * 2; return [l.x + Math.sin(q) * (l.rx + grow), y, l.z + Math.cos(q) * (l.rz + grow)] as const; });
  const outer = ring(5, KERB + 0.08), inner = ring(1.6, KERB + 0.08); for (let k = 0; k < n; k++) { const j = (k + 1) % n; b.face([outer[k], outer[j], inner[j], inner[k]], SURFACE.sidewalk, rgb(0xf5efe4)); }
  const rim = [ring(0.55, KERB), ring(0.55, KERB + 0.34), ring(0.1, KERB + 0.34), ring(0.1, KERB + 0.02)]; for (let i = 0; i < 3; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n; b.face([rim[i][k], rim[i][j], rim[i + 1][j], rim[i + 1][k]], SURFACE.concrete, STONE); }
  b.face(ring(0.12, KERB + 0.09), SURFACE.carGlass, rgb(0x3d6b66));
  const random = randomFrom(77); for (let k = 0; k < 150; k++) {
    const q = random() * 6.283, out = 0.55 + random() * 0.4, x = l.x + Math.sin(q) * l.rx * out, z = l.z + Math.cos(q) * l.rz * out, r = 0.35 + random() * 0.45, y = KERB + 0.1 + random() * 0.12, turn = random() * 6;
    b.face(Array.from({ length: 9 }, (_, i) => { const a = turn + i / 9 * 5.8; return [x + Math.sin(a) * r, y + (i % 2) * 0.02, z + Math.cos(a) * r] as const; }), SURFACE.plain, rgb([0x4f7d43, 0x5f8f4d, 0x3f6d3d][k % 3]));
    if (k % 4 === 0) for (let i = 0; i < 6; i++) { const a = turn + i * 1.047, s = Math.sin(a), c = Math.cos(a), w = 0.09, h = y + 0.3, petal = [[x, h, z], [x + s * 0.14 + c * w, h + 0.1, z + c * 0.14 - s * w], [x + s * 0.2, h + 0.3, z + c * 0.2], [x + s * 0.14 - c * w, h + 0.1, z + c * 0.14 + s * w]] as const; b.face(petal, SURFACE.plain, rgb(0xe79ab0)); b.face([...petal].reverse(), SURFACE.plain, rgb(0xf0b6c4)); }
  }
}
function flat(b: Builder, r: Rect, y: number, surface: Parameters<Builder['face']>[1], color: Parameters<Builder['face']>[2]) { b.face([[r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, r.z0], [r.x0, y, r.z0]], surface, color); }
function line(b: Builder, x0: number, x1: number, z0: number, z1: number, color: Parameters<Builder['face']>[2], surface: Parameters<Builder['face']>[1] = SURFACE.plain, y = 0.02) { flat(b, { x0, x1, z0, z1 }, y, surface, color); }
/** A rain grate in the gutter. */
function grate(b: Builder, x: number, z: number) { line(b, x - 0.42, x + 0.42, z - 0.17, z + 0.17, rgb(0x24272a), SURFACE.plain, 0.018); for (let k = -6; k <= 6; k++) line(b, x + k * 0.063 - 0.014, x + k * 0.063 + 0.014, z - 0.16, z + 0.16, rgb(0x6c7073), SURFACE.metal, 0.024); }
/** An iron cover in its collar of newer asphalt. */
function cover(b: Builder, x: number, z: number) { const ring = (r: number, y: number) => Array.from({ length: 20 }, (_, k) => { const q = k / 20 * Math.PI * 2; return [x + Math.sin(q) * r, y, z + Math.cos(q) * r] as const; }); b.face(ring(0.52, 0.014), SURFACE.plain, rgb(0x3a3b3b)); b.face(ring(0.36, 0.02), SURFACE.metal, rgb(0x55585a)); for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) if (k * k + j * j < 7) line(b, x + k * 0.12 - 0.035, x + k * 0.12 + 0.035, z + j * 0.12 - 0.035, z + j * 0.12 + 0.035, rgb(0x777b7d), SURFACE.metal, 0.026); }
function dashes(b: Builder, from: number, to: number, at: number, alongX: boolean) { for (let k = from; k + 3 < to; k += 9) alongX ? line(b, k, k + 3, at - 0.07, at + 0.07, PAINT) : line(b, at - 0.07, at + 0.07, k, k + 3, PAINT); }
function paths(b: Builder, r: Rect) { const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, y = KERB + 0.075; flat(b, { x0: r.x0, x1: r.x1, z0: cz - 1.3, z1: cz + 1.3 }, y, SURFACE.sidewalk, rgb(0xf5efe4)); flat(b, { x0: cx - 1.3, x1: cx + 1.3, z0: r.z0, z1: r.z1 }, y + 0.01, SURFACE.sidewalk, rgb(0xf5efe4)); const ring = Array.from({ length: 28 }, (_, k) => { const q = k / 28 * Math.PI * 2, R = Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.2; return [cx + Math.sin(q) * R, cz + Math.cos(q) * R] as Point; }); slab(b, ring, y + 0.02, SURFACE.plaza, rgb(0xffffff)); }
function drive(b: Builder, lot: Rect, f: Rect, facing: number) { const cx = (f.x0 + f.x1) / 2, w = f.x1 - f.x0, off = Math.min((lot.x1 - lot.x0) / 2 - 3.5, w * 0.17) * -facing, r = { x0: cx + off - 1.3, x1: cx + off + 1.3, z0: facing > 0 ? f.z1 - 3 : lot.z0, z1: facing > 0 ? lot.z1 : f.z0 + 3 }; flat(b, r, KERB + 0.075, SURFACE.plaza, rgb(0xffffff)); return r; }
