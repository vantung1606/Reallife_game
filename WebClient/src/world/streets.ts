import { Builder } from './builder';
import { SURFACE } from './material';
import { slab, STONE, type Point } from './facade';
import { cropOf, field, paddy } from './fields';
import { banks, bridge, containers, gantry, lakeLevel, railing } from './river';
import { band, cut, middle, outline } from './water';
import { sportsHeight } from '../football/field';
import { racingHeight } from '../racing/ground';
import { farmHeight } from '../farm/ground';
import { inPark, parkHeight, parkLawns } from '../park/plan';
import { stationHeight } from '../stations/plan';
import { deckAt } from './piers';
import { sandHeight } from './coast';
import { ball } from './story';
import { builtArea, MAIN_WIDTH, mix, randomFrom, rgb, type Lake, type Lot, type Rect, type Ward, type WorldMap } from './types';

export const KERB = 0.15;
const PAINT = rgb(0xfff8e8), YELLOW = rgb(0xffd166);

const CELL = 40, cellOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
/** Metres around a lake where no grass grows: a path, or only the rim of a pond. */
const shoreWidth = (l: Lake) => (l.kind === 'pond' ? 1.5 : 5);
/** Where grass grows. Later areas lie on top of earlier ones. */
export class Lawns {
  private readonly areas: { r: Rect; y: number; lake?: Lake }[] = [];
  grow(r: Rect, y: number) { this.areas.push({ r, y }); }
  cover(r: Rect) { this.areas.push({ r, y: -1 }); }
  pond(lake: Lake) { const e = shoreWidth(lake); this.areas.push({ r: { x0: lake.x - lake.rx - e, x1: lake.x + lake.rx + e, z0: lake.z - lake.rz - e, z1: lake.z + lake.rz + e }, y: -1, lake }); }
  /** Height of the grass at any point near (x, z), or -1 where none grows; null when there is no grass at all. */
  around(x: number, z: number, reach: number): ((x: number, z: number) => number) | null {
    const near = this.areas.filter(({ r }) => r.x1 > x - reach && r.x0 < x + reach && r.z1 > z - reach && r.z0 < z + reach).reverse(); if (!near.some(a => a.y > 0)) return null;
    return (px, pz) => near.find(({ r, lake }) => px > r.x0 && px < r.x1 && pz > r.z0 && pz < r.z1 && (!lake || Math.hypot((px - lake.x) / (lake.rx + shoreWidth(lake)), (pz - lake.z) / (lake.rz + shoreWidth(lake))) < 1))?.y ?? -1;
  }
}

/** Streets are the gaps between raised blocks; both are derived from the server's road list. */
export class StreetPlan {
  readonly blocks: Rect[] = []; readonly lawns = new Lawns(); /** Where green and ripe rice stands. */ readonly rice = { green: new Lawns(), ripe: new Lawns() };
  readonly northSouth: { x: number; half: number }[];
  constructor(readonly map: WorldMap) {
    for (const l of map.lots) for (let x = Math.floor(l.bounds.x0 / CELL); x <= Math.floor(l.bounds.x1 / CELL); x++) for (let z = Math.floor(l.bounds.z0 / CELL); z <= Math.floor(l.bounds.z1 / CELL); z++) { const k = `${x},${z}`; this.lotsAt.set(k, [...this.lotsAt.get(k) ?? [], l]); }
    this.northSouth = map.roads.filter(r => r.x0 === r.x1).map(r => ({ x: r.x0, half: r.width / 2 })).sort((a, b) => a.x - b.x);
    for (let c = 0; c + 1 < this.northSouth.length; c++) {
      const x0 = this.northSouth[c].x + this.northSouth[c].half, x1 = this.northSouth[c + 1].x - this.northSouth[c + 1].half, middle = (x0 + x1) / 2;
      const across = map.roads.filter(r => r.z0 === r.z1 && r.x0 < middle && r.x1 > middle).sort((a, b) => a.z0 - b.z0); let z = builtArea(map).z0;
      for (const r of across) { this.blocks.push({ x0, x1, z0: z, z1: r.z0 - r.width / 2 }); z = r.z0 + r.width / 2; }
      this.blocks.push({ x0, x1, z0: z, z1: builtArea(map).z1 });
    }
  }
  /** The ward a block belongs to, which decides how its ground looks. The strip between the old city and the river belongs to the city. */
  wardOf(k: Rect): Ward | undefined { const x = (k.x0 + k.x1) / 2, z = Math.max(k.z0, Math.min(k.z1, (k.z0 + k.z1) / 2)), over = this.map.wards.filter(w => x > w.bounds.x0 && x < w.bounds.x1); return over.find(w => z > w.bounds.z0 && z < w.bounds.z1) ?? over.sort((a, b) => Math.abs((a.bounds.z0 + a.bounds.z1) / 2 - z) - Math.abs((b.bounds.z0 + b.bounds.z1) / 2 - z))[0]; }
  /** Whether a place lies among houses with gardens and fields rather than pavements. */
  rural(x: number, z: number) { return this.map.wards.some(w => (w.look === 'village' || w.look === 'fields') && x > w.bounds.x0 - 11 && x < w.bounds.x1 + 11 && z > w.bounds.z0 - 20 && z < w.bounds.z1 + 20); }
  /** Height of the ground a foot stands on. */
  height(x: number, z: number) {
    const deck = deckAt(this.map, x, z); if (deck !== null) return deck; const green = parkHeight(this.map.park, x, z); if (green !== null) return KERB + green; const paved = stationHeight([this.map.petrol, this.map.bus], x, z); if (paved !== null) return KERB + paved; const pitch = sportsHeight(this.map.sports, x, z); if (pitch !== null) return KERB + pitch; if (this.map.farm && x < this.map.farm.bounds.x1 && z > this.map.farm.bounds.z0 - 2) return farmHeight(this.map.farm, x); if (this.map.racing && x < this.map.racing.bounds.x1) return racingHeight(this.map.racing, x, z); if (this.map.sea && z > builtArea(this.map).z1) return sandHeight(this.map, x, z);
    const inside = (r: Rect) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1; if (!this.blocks.some(inside)) return 0;
    const lot = this.lotsAt.get(cellOf(x, z))?.find(l => inside(l.bounds)); if (lot) return KERB + (lot.kind === 'farm' ? 0 : lot.grounds ? 0.09 : lot.kind === 'park' ? 0.075 : 0.05);
    return KERB + (this.greens.some(inside) ? 0.025 : 0);
  }
  /** Grass between the pavements, a little higher than they are. */ private readonly greens: Rect[] = [];
  /** Lots by squares of the city, because people ask for the ground under them in every picture. */
  private readonly lotsAt = new Map<string, Lot[]>();

  /** One builder per column of the city, so distant ground can be skipped. */
  build(): Builder[] {
    const { map } = this, { z0: north, z1: south } = builtArea(map), out: Builder[] = [];
    for (let c = 0; c + 1 < this.northSouth.length; c++) {
      const b = new Builder(), left = this.northSouth[c], right = this.northSouth[c + 1], x0 = left.x + left.half, x1 = right.x - right.half, last = c + 2 === this.northSouth.length, middle = (x0 + x1) / 2;
      const road = (r: Rect, village = false) => { for (let x = r.x0; x < r.x1; x += 80) for (let z = r.z0; z < r.z1; z += 80) flat(b, { x0: x, x1: Math.min(r.x1, x + 80), z0: z, z1: Math.min(r.z1, z + 80) }, 0, village ? SURFACE.ground : SURFACE.asphalt, village ? rgb(0xf0dcb8) : rgb(0xffffff)); };
      road({ x0: left.x - left.half, x1: x0, z0: north, z1: south }); if (last) road({ x0: x1, x1: right.x + right.half, z0: north, z1: south });
      const across = map.roads.filter(r => r.z0 === r.z1 && r.x0 < middle && r.x1 > middle);
      for (const r of across) {
        const h = r.width / 2, country = this.rural((x0 + x1) / 2, r.z0); road({ x0, x1, z0: r.z0 - h, z1: r.z0 + h }, country);
        if (r.width < MAIN_WIDTH || country) continue;   // lanes and village roads have no markings
        const lanes = r.width > 20 ? [-h / 2, h / 2] : []; for (const k of lanes) dashes(b, x0 + 14, x1 - 14, r.z0 + k, true); for (const k of [-0.12, 0.12]) line(b, x0 + 9, x1 - 9, r.z0 + k - 0.05, r.z0 + k + 0.05, YELLOW);
        for (const s of [-1, 1]) { const edge = r.z0 + s * h; line(b, x0 + 4, x1 - 4, Math.min(edge, edge - s * 0.42), Math.max(edge, edge - s * 0.42), rgb(0xe6d6bf), SURFACE.concrete, 0.012); for (let x = x0 + 18; x < x1 - 10; x += 32) grate(b, x, edge - s * 0.22); } for (let x = x0 + 27, k = 0; x < x1 - 12; x += 46, k++) cover(b, x, r.z0 + (k % 2 ? 1 : -1) * h * 0.42);
        for (const [e, s] of [[x0, 1], [x1, -1]]) { for (let z = r.z0 - h + 0.7; z < r.z0 + h - 0.6; z += 1.1) line(b, Math.min(e + s * 2, e + s * 5.5), Math.max(e + s * 2, e + s * 5.5), z, z + 0.55, PAINT); line(b, Math.min(e + s * 7, e + s * 7.4), Math.max(e + s * 7, e + s * 7.4), s > 0 ? r.z0 - h + 0.3 : r.z0 + 0.4, s > 0 ? r.z0 - 0.4 : r.z0 + h - 0.3, PAINT); }
      }
      for (const n of last ? [left, right] : [left]) { let z = north + 6; for (const r of [...new Set(across.filter(a => a.width >= MAIN_WIDTH).map(a => a.z0))].sort((a, q) => a - q)) { dashes(b, z, r - 22, n.x, false); for (const s of [-1, 1]) for (let x = n.x - n.half + 0.7; x < n.x + n.half - 0.6; x += 1.1) line(b, x, x + 0.55, r + s * 14.5 - 1.7, r + s * 14.5 + 1.7, PAINT); z = r + 22; } dashes(b, z, south - 6, n.x, false); }
      const half = (edge: number) => across.reduce((best, r) => Math.abs(Math.abs(r.z0 - edge) - r.width / 2) < 0.01 ? r.width / 2 : best, 8);
      for (const k of this.blocks.filter(q => q.x0 === x0)) this.block(b, k, half);
      this.crossings(b, x0, x1, last);
      const wards = map.wards.map((w, i) => ({ ...w, i })).filter(w => w.bounds.x0 >= x0 && w.bounds.x1 <= x1);
      for (const w of wards) {
        const lots = map.lots.filter(l => l.ward === w.i);
        for (const l of lots) { if (l.kind === 'farm') { field(b, l, KERB); this.lawns.cover(l.bounds); const crop = cropOf(l); if (crop === 'green' || crop === 'ripe') this.rice[crop].grow(paddy(l.bounds), KERB); continue; } const surface = l.kind === 'park' || (l.kind === 'plot' && l.zone !== 'I1') ? SURFACE.grass : l.kind === 'yard' ? SURFACE.concrete : l.kind === 'parking' ? SURFACE.asphalt : l.zone === 'I1' ? SURFACE.concrete : ['house', 'cottage'].includes(l.building?.style ?? 'house') ? SURFACE.grass : SURFACE.plaza; flat(b, l.bounds, KERB + 0.05, surface, surface === SURFACE.grass ? rgb(0xe6f0d8) : surface === SURFACE.concrete ? rgb(0xe6d8c2) : rgb(0xffffff)); if (surface === SURFACE.grass) this.lawns.grow(l.bounds, KERB + 0.05); else this.lawns.cover(l.bounds); if (l.building) this.lawns.cover(l.building.footprint); if (l.kind === 'park') { const way = parkGate(map, l), path = { x0: way.x - 0.95, x1: way.x + 0.95, z0: way.z0, z1: way.z1 + 1 }; flat(b, path, KERB + 0.07, SURFACE.sidewalk, rgb(0xf5efe4)); this.lawns.cover(path); const lake = map.lakes.find(w => w.x > l.bounds.x0 && w.x < l.bounds.x1 && w.z > l.bounds.z0 && w.z < l.bounds.z1); if (lake) { const over = (map.piers ?? []).flatMap(p => p.decks), free = (x: number, z: number) => !over.some(d => x > d.x0 - 0.9 && x < d.x1 + 0.9 && z > d.z0 - 1 && z < d.z1 + 5); (lake.kind === 'pond' ? pond : water)(b, lake, free); this.lawns.pond(lake); } else if (inPark(map.park, (l.bounds.x0 + l.bounds.x1) / 2, (l.bounds.z0 + l.bounds.z1) / 2)) parkLawns(map.park, this.lawns); else { paths(b, l.bounds); const r = l.bounds, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, R = Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.2; this.lawns.cover({ ...r, z0: cz - 1.35, z1: cz + 1.35 }); this.lawns.cover({ ...r, x0: cx - 1.35, x1: cx + 1.35 }); this.lawns.pond({ name: '', x: cx, z: cz, rx: R - 5, rz: R - 5 }); } } if (l.starter) stakes(b, l.bounds); if (l.building?.style === 'house') this.lawns.cover(drive(b, l.bounds, l.building.footprint, l.building.facing)); }
      }
      out.push(b);
    }
    return out;
  }
  /** One raised block: kerb and pavement along the streets, a quay or an earth bank at the water, grass inside. */
  private block(b: Builder, k: Rect, half: (edge: number) => number) {
    const { z0: north, z1: south } = builtArea(this.map), { whole, strips } = cut(k, this.map);
    const paved = (h: number) => (h * 2 < MAIN_WIDTH ? 7 : 16) - h;
    for (const { r, wet } of whole) {
      const look = this.wardOf(r)?.look, country = look === 'village' || look === 'fields', walk = country ? SURFACE.ground : SURFACE.sidewalk, tone = country ? rgb(0xd9c7a6) : rgb(0xf0f0f0), wide = country ? 4.4 : 11.5;
      const plan = outline(r, wet, 4, 6), inner = outline(r, wet, 4, 6, 0.3);
      for (let i = 0; i < plan.length; i++) {
        const j = (i + 1) % plan.length, a = plan[i], q = plan[j], ai = inner[i], qi = inner[j], at = (p: Point, y: number) => [p[0], y, p[1]] as const, flush = (n: 0 | 1, v: number) => Math.abs(a[n] - v) < 1e-6 && Math.abs(q[n] - v) < 1e-6;
        if (wet.s && flush(1, r.z1) || wet.n && flush(1, r.z0) || wet.e && flush(0, r.x1) || wet.w && flush(0, r.x0)) continue; b.face([at(a, 0), at(q, 0), at(q, KERB), at(a, KERB)], SURFACE.concrete, STONE); b.face([at(a, KERB), at(q, KERB), at(qi, KERB), at(ai, KERB)], SURFACE.concrete, STONE);
      }
      slab(b, inner, KERB, walk, tone);
      const quay = wet.s ? 7 : 0, top = wet.n ? 0 : r.z0 <= north ? 4 : country ? 4.4 : paved(half(r.z0)), low = wet.s ? quay : r.z1 >= south ? 4 : country ? 4.4 : paved(half(r.z1)), green = { x0: r.x0 + (wet.w ? 0 : wide), x1: r.x1 - (wet.e ? 0 : wide), z0: r.z0 + top, z1: r.z1 - low };
      flat(b, green, KERB + 0.025, SURFACE.grass, rgb(0xeef5e2)); this.lawns.grow(green, KERB + 0.025); this.greens.push(green);
    }
    for (const { quad, north: city } of strips) b.face(quad.map(p => [p[0], KERB, p[1]] as const), city ? SURFACE.sidewalk : SURFACE.grass, city ? rgb(0xf5efe4) : rgb(0xe6f0d8));
  }
  /** Banks, bridges and railings of the running water in one column of the city. */
  private crossings(b: Builder, x0: number, x1: number, last: boolean) {
    const [river, stream] = this.map.waters ?? [], { bridges = [] } = this.map, south = builtArea(this.map).z1; if (!river) return;
    const mouth: [number, number][] = stream ? [[middle(stream, band(river)[1]) - stream.half, middle(stream, band(river)[1]) + stream.half]] : []; banks(b, river, x0, x1, -1, KERB, mouth);
    const at: number[] = []; for (let x = x0 + 4.7; x < x1 - 4; x += 10) at.push(x); at.push(x1 - 4.7); const gates = (this.map.piers ?? []).filter(p => p.kind === 'river').map(p => p.decks[0]), rail = (from: number, to: number) => { if (to - from > 0.3) railing(b, [from, middle(river, from) - river.half - 0.35], [to, middle(river, to) - river.half - 0.35], KERB, rgb(0xfff1d8)); }; for (let k = 1; k < at.length; k++) { const g = gates.find(d => d.x1 > at[k - 1] && d.x0 < at[k]); if (g) { rail(at[k - 1], g.x0 - 0.1); rail(g.x1 + 0.1, at[k]); } else rail(at[k - 1], at[k]); }
    if (stream && band(stream)[0] > x0 && band(stream)[1] < x1) { banks(b, stream, band(river)[1] - 20, south, 0, KERB); if (this.map.sea) { const m = middle(stream, south), [l, r] = band(stream); for (const [p, q] of [[l, m - stream.half], [m + stream.half, r]]) b.face([[p, -0.1, south], [q, -0.1, south], [q, KERB, south], [p, KERB, south]], SURFACE.concrete, STONE); } }
    for (const g of bridges) { const m = (g.deck.x0 + g.deck.x1) / 2; if (g.eastWest ? m > x0 && m < x1 : Math.abs(m - (x0 - 8)) < 0.1 || (last && Math.abs(m - (x1 + 8)) < 0.1)) bridge(b, g, g.eastWest ? 7 : 8); }
    for (const l of this.map.lots) if (l.kind === 'yard' && l.bounds.x0 >= x0 && l.bounds.x1 <= x1) { containers(b, (this.map.stacks ?? []).filter(s => s.ground.x0 >= l.bounds.x0 && s.ground.x1 <= l.bounds.x1 && s.ground.z0 >= l.bounds.z0 && s.ground.z1 <= l.bounds.z1), KERB + 0.05); gantry(b, l.bounds, KERB + 0.05); }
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
/** A village pond: a soft rim of earth with round stones, reeds and a few lotus leaves. free: where nothing may stand in the way of the planks. */
export function pond(b: Builder, l: Lake, free: (x: number, z: number) => boolean) {
  const n = 60, random = randomFrom(41), wobble = Array.from({ length: n }, (_, k) => 0.16 * Math.sin(k * 0.73) + 0.12 * Math.sin(k * 1.9 + 1)), ring = (grow: number, y: number, k: number) => { const q = k % n / n * 6.283, g = grow + wobble[k % n] * Math.min(1, Math.max(0, grow + 0.5)); return [l.x + Math.sin(q) * (l.rx + g), y, l.z + Math.cos(q) * (l.rz + g)] as const; };
  const rim = [[2.1, KERB + 0.045], [1.3, KERB + 0.15], [0.65, KERB + 0.21], [0.2, KERB + 0.15], [-0.35, KERB + 0.02]], tones = [0xe6f0d8, 0xd9e8b8, 0xe9d6a6, 0xd8b98a, 0x9fae84].map(rgb); b.patch(rim.map(([g, y]) => Array.from({ length: n + 1 }, (_, k) => ring(g, y, k))), SURFACE.grass, i => tones[i], (i, j) => [j / n * 90, i * 0.6]);
  for (let k = 0; k < 46; k++) { const q = (k + random() * 0.7) / 46 * 6.283, g = 0.25 + random() * 0.45, x = l.x + Math.sin(q) * (l.rx + g), z = l.z + Math.cos(q) * (l.rz + g), r = 0.16 + random() * 0.24; if (free(x, z)) ball(b, x, KERB + 0.12 + r * 0.25, z, r, mix(rgb(0xcfc0a8), rgb(0xfff3dd), random()), SURFACE.concrete, 9); }
  for (let k = 0; k < 13; k++) { const q = (k + random() * 0.6) / 13 * 6.283, cx = l.x + Math.sin(q) * (l.rx - 0.7), cz = l.z + Math.cos(q) * (l.rz - 0.7); if (!free(cx, cz)) continue; for (let i = 0; i < 9; i++) { const x = cx + (random() - 0.5) * 1.1, z = cz + (random() - 0.5) * 0.9, h = 0.8 + random() * 0.75, lean = (random() - 0.5) * 0.35, w = 0.035, a = random() * 6.283, sx = Math.cos(a) * w, sz = Math.sin(a) * w, y = KERB, tip = [x + lean, y + h, z + lean * 0.6] as const; if (i % 3) { b.face([[x - sx, y, z - sz], [x + sx, y, z + sz], tip], SURFACE.plain, mix(rgb(0x5f9f4c), rgb(0xa9cf62), random())); b.face([[x + sx, y, z + sz], [x - sx, y, z - sz], tip], SURFACE.plain, rgb(0x6fae52)); } else { b.tube([[x, y, z], tip], [0.014, 0.01], 5, SURFACE.plain, rgb(0x7fae58)); b.tube([[x + lean * 0.78, y + h * 0.78, z + lean * 0.47], tip], [0.045, 0.04], 7, SURFACE.plain, rgb(0x9a6240), true); } } }
  lotus(b, l, 34, lakeLevel(l), free);
}
/** Leaves and flowers that float on the water, more of them near its edge. */
export function lotus(b: Builder, l: Lake, count: number, level: number, free: (x: number, z: number) => boolean) {
  const random = randomFrom(77); for (let k = 0; k < count; k++) {
    const q = random() * 6.283, out = 0.55 + random() * 0.4, x = l.x + Math.sin(q) * l.rx * out, z = l.z + Math.cos(q) * l.rz * out, r = 0.35 + random() * 0.45, y = level + 0.012 + random() * 0.03, turn = random() * 6; if (!free(x, z)) continue;
    b.face(Array.from({ length: 9 }, (_, i) => { const a = turn + i / 9 * 5.8; return [x + Math.sin(a) * r, y + (i % 2) * 0.02, z + Math.cos(a) * r] as const; }), SURFACE.plain, rgb([0x7fc06a, 0x93cf72, 0x6db26a][k % 3]));
    if (k % 4 === 0) for (let i = 0; i < 6; i++) { const a = turn + i * 1.047, s = Math.sin(a), c = Math.cos(a), w = 0.09, h = y + 0.3, petal = [[x, h, z], [x + s * 0.14 + c * w, h + 0.1, z + c * 0.14 - s * w], [x + s * 0.2, h + 0.3, z + c * 0.2], [x + s * 0.14 - c * w, h + 0.1, z + c * 0.14 + s * w]] as const; b.face(petal, SURFACE.plain, rgb(0xff9dbb)); b.face([...petal].reverse(), SURFACE.plain, rgb(0xffc4d4)); }
  }
}
/** A lake with a stone edge, a path around it, and lotus. free: where the planks of a pier lead over the edge. */
function water(b: Builder, l: Lake, free: (x: number, z: number) => boolean) {
  const n = 72, ring = (grow: number, y: number) => Array.from({ length: n }, (_, k) => { const q = k / n * Math.PI * 2; return [l.x + Math.sin(q) * (l.rx + grow), y, l.z + Math.cos(q) * (l.rz + grow)] as const; });
  const outer = ring(5, KERB + 0.08), inner = ring(1.6, KERB + 0.08); for (let k = 0; k < n; k++) { const j = (k + 1) % n; b.face([outer[k], outer[j], inner[j], inner[k]], SURFACE.sidewalk, rgb(0xf5efe4)); }
  const rim = [ring(0.55, KERB), ring(0.55, KERB + 0.34), ring(0.1, KERB + 0.34), ring(0.1, KERB + 0.02)]; for (let i = 0; i < 3; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n; b.face([rim[i][k], rim[i][j], rim[i + 1][j], rim[i + 1][k]], SURFACE.concrete, STONE); }
  lotus(b, l, 150, lakeLevel(l), free);
}
function flat(b: Builder, r: Rect, y: number, surface: Parameters<Builder['face']>[1], color: Parameters<Builder['face']>[2]) { b.face([[r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, r.z0], [r.x0, y, r.z0]], surface, color); }
function line(b: Builder, x0: number, x1: number, z0: number, z1: number, color: Parameters<Builder['face']>[2], surface: Parameters<Builder['face']>[1] = SURFACE.plain, y = 0.02) { flat(b, { x0, x1, z0, z1 }, y, surface, color); }
/** A rain grate in the gutter. */
function grate(b: Builder, x: number, z: number) { line(b, x - 0.42, x + 0.42, z - 0.17, z + 0.17, rgb(0x7d6a5f), SURFACE.plain, 0.018); for (let k = -6; k <= 6; k++) line(b, x + k * 0.063 - 0.014, x + k * 0.063 + 0.014, z - 0.16, z + 0.16, rgb(0xb39d8b), SURFACE.plain, 0.024); }
/** An iron cover in its collar of newer asphalt. */
function cover(b: Builder, x: number, z: number) { const ring = (r: number, y: number) => Array.from({ length: 20 }, (_, k) => { const q = k / 20 * Math.PI * 2; return [x + Math.sin(q) * r, y, z + Math.cos(q) * r] as const; }); b.face(ring(0.52, 0.014), SURFACE.plain, rgb(0x8d7a70)); b.face(ring(0.42, 0.02), SURFACE.plain, rgb(0xa8958a)); for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) if (k * k + j * j < 7) line(b, x + k * 0.12 - 0.035, x + k * 0.12 + 0.035, z + j * 0.12 - 0.035, z + j * 0.12 + 0.035, rgb(0x8d7a70), SURFACE.plain, 0.026); }
function dashes(b: Builder, from: number, to: number, at: number, alongX: boolean) { for (let k = from; k + 3 < to; k += 9) alongX ? line(b, k, k + 3, at - 0.07, at + 0.07, PAINT) : line(b, at - 0.07, at + 0.07, k, k + 3, PAINT); }
function paths(b: Builder, r: Rect) { const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, y = KERB + 0.075; flat(b, { x0: r.x0, x1: r.x1, z0: cz - 1.3, z1: cz + 1.3 }, y, SURFACE.sidewalk, rgb(0xf5efe4)); flat(b, { x0: cx - 1.3, x1: cx + 1.3, z0: r.z0, z1: r.z1 }, y + 0.01, SURFACE.sidewalk, rgb(0xf5efe4)); const ring = Array.from({ length: 28 }, (_, k) => { const q = k / 28 * Math.PI * 2, R = Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.2; return [cx + Math.sin(q) * R, cz + Math.cos(q) * R] as Point; }); slab(b, ring, y + 0.02, SURFACE.plaza, rgb(0xffffff)); }
function drive(b: Builder, lot: Rect, f: Rect, facing: number) { const cx = (f.x0 + f.x1) / 2, w = f.x1 - f.x0, off = Math.min((lot.x1 - lot.x0) / 2 - 3.5, w * 0.17) * -facing, r = { x0: cx + off - 1.3, x1: cx + off + 1.3, z0: facing > 0 ? f.z1 - 3 : lot.z0, z1: facing > 0 ? lot.z1 : f.z0 + 3 }; flat(b, r, KERB + 0.075, SURFACE.plaza, rgb(0xffffff)); return r; }
