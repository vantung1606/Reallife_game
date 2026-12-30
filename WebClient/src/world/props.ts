import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DynamicDrawUsage, Group, InstancedMesh, type Material, Matrix4, type PerspectiveCamera, Points, PointsMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { Builder, type V3 } from './builder';
import { driveway } from './yard';
import { postsOf, type Post, type Thing } from '../game/standing';
import type { TreeModel } from './trees';
import { DARK, planter } from './facade';
import { SURFACE } from './material';
import { nightLight, paintLamps, type Spill } from './night';
import { KERB, parkGate, type StreetPlan } from './streets';
import type { Planting } from './sites';
import { ball, bush, flower, hatRoof } from './story';
import { inBay } from './taxis';
import { inWater } from './water';
import { beachThings } from './coast';
import { pierGround, pierLanterns } from './piers';
import { sportsGlow, sportsPlanting } from '../football/place';
import { inPark as inThePark, parkGlow, parkPlanting } from '../park/plan';
import { busPlanting, keepClear, petrolPlanting, stationGlow } from '../stations/plan';
import { racingPlanting } from '../racing/ground';
import { farmPlanting } from '../farm/ground';
import { builtArea, MAIN_WIDTH, mix, randomFrom, rgb, type Rect, type BuildingInfo, type WorldMap } from './types';

/** Where the light of a street lamp hangs: how far out and how high. */
const LAMP_OUT = 0.78, LAMP_HIGH = 4.05;
/** A curled post with a lantern. */
function lamp(): Builder {
  const b = new Builder(), c = rgb(0xfff3e2), blush = rgb(0xffb9b4), y = LAMP_HIGH, path: V3[] = [[0, 0.6, 0], [0, 4.2, 0]]; for (let k = 1; k <= 7; k++) { const q = k / 7 * 2.6; path.push([0, 4.2 + Math.sin(q) * 0.5, (1 - Math.cos(q)) * 0.42]); }
  b.lathe(0, 0, [[0.32, 0], [0.35, 0.12], [0.24, 0.34], [0.2, 0.7], [0.24, 0.84], [0.11, 1.02]], 12, SURFACE.plain, blush); b.tube(path, path.map((_, k) => k < 2 ? 0.1 : 0.09 - k * 0.004), 8, SURFACE.plain, c, true); b.lathe(0, 0, [[0.1, 3.28], [0.2, 3.4], [0.1, 3.52]], 10, SURFACE.plain, blush);
  b.tube([[0, y + 0.52, LAMP_OUT], [0, y + 0.3, LAMP_OUT]], [0.04, 0.04], 6, SURFACE.plain, c); b.lathe(0, LAMP_OUT, [[0.36, y + 0.16], [0.35, y + 0.24], [0.22, y + 0.38], [0.04, y + 0.44]], 12, SURFACE.plain, blush); ball(b, 0, y - 0.04, LAMP_OUT, 0.29, rgb(0xfff0c4), SURFACE.lamp, 12);
  return b;
}
/** A bench of fat boards between two rounded ends. */
function bench(): Builder {
  const b = new Builder(), wood = rgb(0xffd58a), end = rgb(0xfff1d8);
  for (let k = 0; k < 3; k++) b.box(-0.84, 0.84, 0.4, 0.47, -0.2 + k * 0.155, -0.065 + k * 0.155, SURFACE.plain, k % 2 ? mix(wood, end, 0.12) : wood, 'ftblrk'); for (let k = 0; k < 2; k++) { const y = 0.6 + k * 0.17, z = -0.25 - k * 0.035; b.box(-0.84, 0.84, y, y + 0.13, z - 0.05, z, SURFACE.plain, k ? mix(wood, end, 0.12) : wood, 'ftblrk'); }
  for (const x of [-0.84, 0.84]) { b.tube([[x, 0, 0.2], [x, 0.4, 0.22], [x, 0.62, 0.18], [x, 0.64, -0.2]], [0.065, 0.06, 0.06, 0.06], 8, SURFACE.plain, end); b.tube([[x, 0, -0.24], [x, 0.45, -0.22], [x, 0.98, -0.34]], [0.065, 0.06, 0.055], 8, SURFACE.plain, end, true); ball(b, x, 1.02, -0.345, 0.085, end); }
  return b;
}
/** A round bin like a mushroom. */
function bin(): Builder { const b = new Builder(); b.lathe(0, 0, [[0.22, 0], [0.29, 0.1], [0.27, 0.62], [0.25, 0.68]], 14, SURFACE.plain, rgb(0xfff1d8)); b.lathe(0, 0, [[0.285, 0.3], [0.285, 0.42]], 14, SURFACE.plain, rgb(0x7fb86a)); b.lathe(0, 0, [[0.36, 0.7], [0.36, 0.76], [0.29, 0.9], [0.14, 1.0], [0.02, 1.03]], 14, SURFACE.plain, rgb(0x64a65c)); b.lathe(0, 0, [[0.05, 1.02], [0.07, 1.08], [0.02, 1.13]], 8, SURFACE.plain, rgb(0xfff1d8)); return b; }
/** A round bed at the foot of a street tree, full of small cushions and flowers. */
function pit(): Builder { const b = new Builder(); b.lathe(0, 0, [[0.82, 0], [0.84, 0.08], [0.76, 0.14], [0.64, 0.14], [0.62, 0.09]], 16, SURFACE.sidewalk, rgb(0xfff6e4)); b.lathe(0, 0, [[0.63, 0.06], [0.62, 0.08]], 16, SURFACE.ground, rgb(0xd9b48c)); const random = randomFrom(9); for (let k = 0; k < 7; k++) { const q = k / 7 * 6.283; bush(b, Math.sin(q) * 0.55, Math.cos(q) * 0.55, 0.08, 0.2 + (k % 3) * 0.03, random, 0.8, false); flower(b, Math.sin(q + 0.1) * 0.6, 0.38 + (k % 2) * 0.05, Math.cos(q + 0.1) * 0.6, 0.085, [rgb(0xffa3ba), rgb(0xffffff), rgb(0xffd257)][k % 3]); flower(b, Math.sin(q + 0.5) * 0.7, 0.26, Math.cos(q + 0.5) * 0.7, 0.07, [rgb(0xffffff), rgb(0xffb9d0), rgb(0xd9c1ff)][k % 3]); } return b; }
/** Traffic lights on a round-shouldered post. SignalLights puts the burning lamp in front of these lenses. */
function signal(): Builder {
  const b = new Builder(), c = rgb(0x4f7f86); b.lathe(0, 0, [[0.24, 0], [0.25, 0.14], [0.12, 0.34], [0.09, 5.5]], 12, SURFACE.plain, c); b.tube([[0, 5.3, 0], [0, 5.62, 0.7], [0, 5.72, 2.4], [0, 5.68, 4.5]], [0.09, 0.08, 0.07, 0.06], 8, SURFACE.plain, c, true); ball(b, 0, 5.6, 0, 0.14, c);
  for (const [y, z] of [[4.6, 4.3], [2.6, 0.22]]) { b.box(-0.09, 0.09, y - 0.04, y + 0.99, z - 0.2, z + 0.2, SURFACE.plain, rgb(0x5f4f48), 'ftblrk'); b.box(-0.12, 0.12, y + 0.99, y + 1.06, z - 0.25, z + 0.25, SURFACE.plain, rgb(0xffc857), 'ftblrk'); [0xd8332a, 0xe0a92a, 0x2fae5a].forEach((h, k) => { for (const s of [-1, 1]) b.tube([[s * 0.09, y + 0.79 - k * 0.3, z], [s * 0.12, y + 0.79 - k * 0.3, z]], [0.12, 0.12], 14, SURFACE.plain, mix(rgb(h), DARK, 0.7), true); }); }
  return b;
}
/** A shelter with a hat of tiles on four posts. */
function busStop(): Builder {
  const b = new Builder(), wood = rgb(0xdca06a), cream = rgb(0xfff1d8); hatRoof(b, -2.35, 2.35, -0.95, 1.1, 2.4, 0.85, rgb(0x5f9fa8), cream); for (const x of [-1.85, 1.85]) for (const z of [-0.58, 0.72]) b.lathe(x, z, [[0.12, 0], [0.12, 0.2], [0.075, 0.32], [0.07, 2.15], [0.13, 2.42]], 10, SURFACE.plain, cream);
  b.box(-1.8, 1.8, 0.3, 0.95, -0.64, -0.56, SURFACE.oak, wood, 'ftblrk'); b.box(-1.8, 1.8, 0.95, 2.1, -0.61, -0.59, SURFACE.glass, rgb(0xb6dfe6), 'fk'); b.box(-1.85, 1.85, 0.93, 1.02, -0.67, -0.53, SURFACE.plain, cream, 'ftblrk'); b.box(-1.4, 1.4, 0.42, 0.52, -0.5, -0.05, SURFACE.plain, wood, 'ftblrk'); for (const x of [-1.15, 1.15]) b.box(x - 0.07, x + 0.07, 0, 0.42, -0.45, -0.1, SURFACE.plain, cream); return b;
}

/** Room for trees and benches of gardens that are laid out while the game is open. */
const PALM = 3, SPARE = 400;
/** Things closer than this stay even behind the viewer, for their shadows. The picture may turn by half the spare angle before the choice is made again. */
const CLOSE = 60, SPARE_ANGLE = 0.45, FORWARD = new Vector3();
interface Kind { /** Shapes from the closest view to the most distant one, and how far each is used. */ levels: [BufferGeometry, Material][][]; reach: number[]; places: { x: number; z: number; turn: number; scale: number; /** The garden it was planted for. */ of?: string; /** Where it is drawn; worked out when first needed. */ at?: Matrix4 }[]; shadow: boolean }
/** Street furniture and trees: each kind is drawn with instancing, only near the viewer, simpler when distant. */
export class Props {
  readonly object = new Group(); readonly signals: { x: number; z: number; turn: number; node: { x: number; z: number }; eastWest: boolean }[] = [];
  private readonly kinds: (Kind & { meshes: InstancedMesh[][] })[] = [];
  private halo!: Points<BufferGeometry, PointsMaterial>;

  constructor(map: WorldMap, plan: StreetPlan, city: Material, density: number, wood: number, models: TreeModel[], private readonly time: { value: number }, houses: ReadonlyMap<number, BuildingInfo> = new Map()) {
    this.density = density; this.wood = wood;
    const add = (k: Omit<Kind, 'places'>) => { const kind = { ...k, places: [] as Kind['places'], meshes: [] as InstancedMesh[][] }; this.kinds.push(kind); return kind.places; };
    const simple = (b: Builder, distance: number) => add({ levels: [[[b.build(), city]]], reach: [distance], shadow: true });
    const trees = models.map(t => add({ levels: t.levels.map(g => [[g, t.material]] as [BufferGeometry, Material][]), reach: [15, 50, 700], shadow: true }));
    const pits = simple(pit(), 120), lamps = simple(lamp(), 260), benches = simple(bench(), 90), bins = simple(bin(), 90), signals = simple(signal(), 180), stops = simple(busStop(), 160); const pots = simple((() => { const b = new Builder(); planter(b, 0, 0, 0, 0.42, randomFrom(4)); return b; })(), 90);
    // Nothing stands where cars drive onto a plot, or will once somebody lives there. houses: what will stand on the plots of newcomers. free: metres to each side, enough for a player to turn into the street.
    const drives = map.lots.map((l, i) => ({ ...l, building: l.building ?? houses.get(i) ?? null })).filter(l => l.setting && l.building).map(l => ({ x: driveway(l), z: l.building!.facing > 0 ? l.bounds.z1 : l.bounds.z0, free: l.starter ? 4.4 : 2.3 })), gates = map.lots.filter(l => l.kind === 'park').map(l => parkGate(map, l)), quays = [...pierGround(map), ...keepClear(map.petrol, map.bus), ...(map.sports ? [{ x0: map.sports.bounds.x0 - 13, z0: map.sports.west[0] - 1.5, x1: 0, z1: map.sports.west[1] + 1.5 }, { x0: map.sports.south[0], z0: map.sports.bounds.z1 - 1, x1: map.sports.south[1], z1: 101 }, { x0: map.sports.bounds.x0 - 0.6, z0: map.sports.bounds.z0 - 0.6, x1: map.sports.bounds.x1 + 0.6, z1: map.sports.bounds.z1 + 0.6 }] : [])], blocked = (x: number, z: number) => quays.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || inBay(map.taxiStands, x, z) || inWater(map, x, z, 1.5) || gates.some(g => Math.abs(g.x - x) < 1.6 && z > g.z0 - 2 && z < g.z1 + 6) || drives.some(d => Math.abs(d.x - x) < d.free && Math.abs(d.z - z) < 12);
    const onDeck = (x: number, z: number) => (map.bridges ?? []).some(g => x > g.deck.x0 && x < g.deck.x1 && z > g.deck.z0 && z < g.deck.z1); const random = randomFrom(2024), put = (list: Kind['places'], x: number, z: number, turn: number, scale = 1) => { if (list === lamps && inWater(map, x, z) ? onDeck(x, z) : !blocked(x, z)) list.push({ x, z, turn, scale }); };
    const plant = (kind: number, x: number, z: number, street: boolean) => { put(trees[kind], x, z, random() * 6.283, 0.85 + random() * 0.35); if (street) put(pits, x, z, 0); };
    const verticals = plan.northSouth, clear = (x: number) => verticals.every(v => Math.abs(x - v.x) > v.half + 9);
    for (const r of map.roads.filter(q => q.z0 === q.z1)) for (const s of [-1, 1]) { /* On the widest streets parked cars stand half on the pavement: lamps and trees leave them room to pull out. */ const kerb = r.z0 + s * (r.width / 2 + (r.width > 20 ? 1.6 : 0.95)), kind = r.x0 >= 1100 && r.x0 < 1700 && r.width >= MAIN_WIDTH ? PALM : Math.abs(Math.round(r.z0 / 100 + r.x0 / 600)) % 3; let n = 0; for (let x = r.x0 + 46; x < r.x1 - 44; x += 9.5, n++) { if (plan.rural(x, r.z0)) { if (n % 5 === 1) put(lamps, x, kerb - s * 0.35, s > 0 ? Math.PI : 0); else if (n % 2) plant(PALM, x, kerb + s * 1.6, false); continue; } if (!clear(x) || (Math.abs(x - map.spawn.x) < 5 && Math.abs(kerb - map.spawn.z) < 4)) continue; if (n % 3 === 1) put(lamps, x, kerb - s * 0.35, s > 0 ? Math.PI : 0); else plant(kind, x, kerb, true); if (n % 6 === 4) { put(benches, x + 4.5, kerb + s * 0.2, s > 0 ? 0 : Math.PI); put(bins, x + 6.3, kerb, 0); } if (n === 24 && r.width >= MAIN_WIDTH) put(stops, x + 4, kerb + s * 0.6, s > 0 ? Math.PI : 0); } }
    for (const v of verticals) for (const s of [-1, 1]) for (let z = builtArea(map).z0 + 10, n = 0; z < builtArea(map).z1 - 6; z += 10, n++) { if (map.roads.some(r => r.z0 === r.z1 && Math.abs(r.z0 - z) < r.width / 2 + 9)) continue; const x = v.x + s * (v.half + 1.1); if (n % 3 === 0) put(lamps, x - s * 0.4, z, s > 0 ? -Math.PI / 2 : Math.PI / 2); else if (plan.rural(x, z)) { if (n % 2) plant(PALM, x + s * 1.4, z, false); } else plant((n >> 3) % 3, x, z, true); }
    for (const v of verticals) for (const z of new Set(map.roads.filter(r => r.z0 === r.z1 && r.width >= MAIN_WIDTH).map(r => r.z0))) { const half = Math.max(...map.roads.filter(r => r.z0 === z).map(r => r.width / 2)); for (const [sx, sz, turn, eastWest] of [[1, 1, Math.PI, true], [-1, -1, 0, true], [1, -1, -Math.PI / 2, false], [-1, 1, Math.PI / 2, false]] as const) { const px = v.x + sx * (v.half + 1), pz = z + sz * (half + 1); put(signals, px, pz, turn); this.signals.push({ x: px, z: pz, turn, node: { x: v.x, z }, eastWest }); } }
    for (const l of map.lots) { const b = l.bounds, w = b.x1 - b.x0, d = b.z1 - b.z0, inPark = l.kind === 'park', f = l.building?.footprint, lake = inPark ? map.lakes.find(q => q.x > b.x0 && q.x < b.x1 && q.z > b.z0 && q.z < b.z1) : undefined; const country = map.wards[l.ward]?.look === 'village', laid = inPark && inThePark(map.park, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), count = laid ? 0 : l.kind === 'farm' || l.kind === 'yard' ? 0 : l.setting ? (country ? 5 : 0) : inPark ? Math.round(w * d / 75) : l.zone === 'R1' ? 3 : l.building ? 0 : 5;
      for (let k = 0; k < count; k++) { const x = b.x0 + 2.5 + random() * (w - 5), z = b.z0 + 2.5 + random() * (d - 5); if (f && x > f.x0 - 3 && x < f.x1 + 3 && z > f.z0 - 3 && z < f.z1 + 3) continue; if (lake ? Math.hypot((x - lake.x) / (lake.rx + 7), (z - lake.z) / (lake.rz + 7)) < 1 : inPark && (Math.abs(x - (b.x0 + b.x1) / 2) < 2.6 || Math.abs(z - (b.z0 + b.z1) / 2) < 2.6)) continue; if (l.setting && l.building && (Math.abs(x - driveway(l)) < 3.2 || (l.building.facing > 0 ? z > b.z1 - 6 : z < b.z0 + 6))) continue; plant(country && k % 2 ? PALM : Math.floor(random() * 3), x, z, false); }
      if (lake) for (let k = 0; k < 14; k++) { const q = k / 14 * 6.283, x = lake.x + Math.sin(q) * (lake.rx + 5.6), z = lake.z + Math.cos(q) * (lake.rz + 5.6); put(k % 2 ? benches : lamps, x, z, Math.atan2(lake.x - x, lake.z - z)); }
      else if (inPark && !laid) for (let k = 0; k < 6; k++) put(k % 2 ? benches : pots, (b.x0 + b.x1) / 2 + (k - 2.5) * 5, (b.z0 + b.z1) / 2 + 2.1, Math.PI); }
    // A roof for those who wait for a taxi, open towards the cars.
    for (const s of map.taxiStands) { stops.push({ x: s.x + 3.5, z: s.z, turn: -Math.PI / 2, scale: 1 }); bins.push({ x: s.x + 2.2, z: s.z + 4.6, turn: 0, scale: 1 }); }
    // Gardens between the rows of lots.
    for (const k of plan.blocks) for (let x = k.x0 + 16; x < k.x1 - 14; x += 13) for (let z = k.z0 + 20; z < k.z1 - 18; z += 13) { const px = x + (random() - 0.5) * 9, pz = z + (random() - 0.5) * 9; if (random() < 0.42 && !map.lots.some(l => px > l.bounds.x0 - 2.5 && px < l.bounds.x1 + 2.5 && pz > l.bounds.z0 - 2.5 && pz < l.bounds.z1 + 2.5)) plant(Math.floor(random() * 3), px, pz, false); }
    if (map.sea) { const { things, palms } = beachThings(map, (x, z) => !blocked(x, z)); for (const t of things) simple(t.shape, t.reach).push(...t.places); for (const p of palms) plant(PALM, p.x, p.z, false); }
    this.light(map, lamps);
    const matrixCount = (k: Kind) => k.places.length + SPARE; [this.trees, this.benches, this.lamps] = [trees, benches, lamps]; this.solid = [...trees.map(t => ['tree', t] as const), ['lamp', lamps], ['bench', benches], ['bin', bins], ['pot', pots], ['signal', signals], ['shelter', stops]]; if (map.sports) this.plant('sports', sportsPlanting(map.sports)); if (map.park) this.plant('park', parkPlanting(map.park)); if (map.petrol) this.plant('petrol', petrolPlanting(map.petrol)); if (map.bus) this.plant('bus', busPlanting(map.bus)); if (map.racing) this.plant('racing', racingPlanting(map.racing)); if (map.farm) this.plant('farm', farmPlanting(map.farm));
    for (const k of this.kinds) for (const [i, set] of k.levels.entries()) k.meshes[i] = set.map(([g, m]) => { const mesh = new InstancedMesh(g, m, Math.max(1, matrixCount(k))); mesh.count = 0; mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.castShadow = k.shadow && i < 2; mesh.receiveShadow = true; mesh.frustumCulled = false; this.object.add(mesh); return mesh; });
  }
  /** Light pools on the ground, shop light on the pavement, and a soft halo around every bulb. */
  private light(map: WorldMap, lamps: Kind['places']) {
    const bulbs = lamps.map(l => ({ x: l.x + Math.sin(l.turn) * LAMP_OUT, z: l.z + Math.cos(l.turn) * LAMP_OUT }));
    const POWER: Record<string, number> = { shophouse: 0.55, mall: 0.6, tower: 0.4, apartment: 0.4, hotel: 0.55, casino: 0.9, hospital: 0.45, civic: 0.2, school: 0.15 }, spills: Spill[] = [];
    for (const l of map.lots) { const b = l.building; if (b && POWER[b.style]) spills.push({ x0: b.footprint.x0, x1: b.footprint.x1, z: b.facing > 0 ? b.footprint.z1 : b.footprint.z0, toward: b.facing, power: POWER[b.style] }); }
    const area = map.limits; paintLamps({ x0: area.x0 - 36, z0: area.z0 - 36, x1: area.x1 + 36, z1: area.z1 + 36 }, [...[...bulbs, ...pierLanterns(map)].map(b => ({ ...b, radius: 20, power: 0.46 })), ...(map.sports ? sportsGlow(map.sports) : []), ...(map.park ? parkGlow(map.park) : []), ...stationGlow(map.petrol, map.bus)], spills);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,225,170,1)'); f.addColorStop(0.12, 'rgba(255,205,135,.55)'); f.addColorStop(0.4, 'rgba(255,180,95,.13)'); f.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    const map2 = new CanvasTexture(c); map2.colorSpace = SRGBColorSpace; const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(new Float32Array(bulbs.flatMap(b => [b.x, LAMP_HIGH + KERB, b.z])), 3));
    this.halo = new Points(shape, new PointsMaterial({ map: map2, size: 2.4, transparent: true, depthWrite: false, blending: AdditiveBlending })); this.halo.frustumCulled = false; this.object.add(this.halo);
  }
  private readonly trees: Kind['places'][]; private readonly benches: Kind['places']; private readonly lamps: Kind['places'];
  /** Where the street lamps stand. */ get lampPosts(): Kind['places'] { return this.solid.filter(s => s[0] === 'lamp').flatMap(s => s[1]); }
  private readonly solid: (readonly [Thing, Kind['places']])[];
  /** Garden trees that are not drawn at the simplest quality. */
  private bare(p: { x: number; z: number }) { return this.wood < 1 && Math.abs(Math.round(p.x * 7 + p.z * 3)) % 5 < 2; }
  /** What stands in the way, and the benches to sit on. */
  get posts(): Post[] { return this.solid.flatMap(([kind, list]) => list.filter(p => kind !== 'tree' || !this.bare(p)).flatMap(p => postsOf(kind, p))); }
  get seats() { return this.benches; }
  plant(of: string, p: Planting) { for (const t of p.trees) this.trees[t.kind].push({ x: t.x, z: t.z, turn: (t.x * 7 + t.z) % 6, scale: 0.7 + (t.x * 13 + t.z * 7) % 1 * 0.3, of }); for (const q of p.benches) this.benches.push({ ...q, scale: 1, of }); for (const q of p.lamps) this.lamps.push({ ...q, scale: 0.62, of }); }
  /** Takes away what was planted for a garden, or everything that stands inside an area. */
  clear(of: string, area?: Rect) { for (const k of this.kinds) for (let i = k.places.length - 1; i >= 0; i--) { const p = k.places[i]; if (p.of === of || (area && p.x > area.x0 && p.x < area.x1 && p.z > area.z0 && p.z < area.z1)) k.places.splice(i, 1); } }
  tick(time: number) { this.time.value = time; const n = nightLight.night.value; this.halo.visible = n > 0.02; this.halo.material.opacity = n * 0.8; }
  /** Factor for all distances; takes effect with the next select. */
  density = 1; /** The same for trees. Below 1 some garden trees are left out. */ wood = 1; private readonly chosen: Matrix4[][][] = []; private stale = true; private seen: { yaw: number; half: number } | null = null;
  /** Chooses what is drawn around a point. wide = looking at the city from above; fresh = the ground may have changed. */
  select(x: number, z: number, height: (x: number, z: number) => number, wide: boolean, fresh: boolean, sight = Infinity) {
    const q = new Quaternion(), up = new Vector3(0, 1, 0), at = new Vector3(), size = new Vector3(); this.stale = true;
    this.kinds.forEach((k, i) => {
      const sets: Matrix4[][] = this.chosen[i] = k.levels.map(() => []), last = sets.length - 1, tree = this.trees.includes(k.places), reach = k.reach.map(r => r * (tree ? this.wood : this.density));
      for (const p of k.places) { if (tree && this.bare(p)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d > sight) continue; const level = wide ? (last || d < reach[0] ? last : -1) : reach.findIndex(r => d < r); if (level < 0) continue; if (fresh || !p.at) p.at = new Matrix4().compose(at.set(p.x, height(p.x, p.z), p.z), q.setFromAxisAngle(up, p.turn), size.setScalar(p.scale)); sets[level].push(p.at); }
    });
  }
  /** Writes what was chosen for drawing, without what is far away and out of the picture. Does nothing until the view has turned. */
  aim(eye?: PerspectiveCamera) {
    let cone: { yaw: number; half: number } | null = null;
    if (eye) { eye.getWorldDirection(FORWARD); if (Math.abs(FORWARD.y) < 0.6) cone = { yaw: Math.atan2(FORWARD.x, FORWARD.z), half: Math.atan(Math.tan(eye.fov * Math.PI / 360) * eye.aspect / Math.sqrt(1 - FORWARD.y ** 2)) + SPARE_ANGLE }; }
    const was = this.seen; if (!this.stale && (cone && was ? Math.abs(Math.atan2(Math.sin(cone.yaw - was.yaw), Math.cos(cone.yaw - was.yaw))) < SPARE_ANGLE * 0.5 && Math.abs(cone.half - was.half) < 0.1 : !was && !cone)) return;
    this.stale = false; this.seen = cone; const fx = cone ? Math.sin(cone.yaw) : 0, fz = cone ? Math.cos(cone.yaw) : 0, least = cone && cone.half < Math.PI / 2 ? Math.cos(cone.half) : -1, x = eye?.position.x ?? 0, z = eye?.position.z ?? 0;
    this.kinds.forEach((k, i) => k.meshes.forEach((set, level) => {
      const list = this.chosen[i]?.[level] ?? [], [first] = set, out = first.instanceMatrix.array as Float32Array; let n = 0;
      for (const m of list) { const e = m.elements, dx = e[12] - x, dz = e[14] - z, d = Math.hypot(dx, dz); if (d > CLOSE && dx * fx + dz * fz < least * d) continue; out.set(e, n++ * 16); }
      for (const mesh of set) { if (mesh !== first) (mesh.instanceMatrix.array as Float32Array).set(out.subarray(0, n * 16)); mesh.count = n; mesh.visible = n > 0; const a = mesh.instanceMatrix; if (!n) continue; a.clearUpdateRanges(); a.addUpdateRange(0, n * 16); a.needsUpdate = true; }
    }));
  }
}
