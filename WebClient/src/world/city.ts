import { PUFFY_SIGN } from './puffy';
import { BatchedMesh, BufferGeometry, Color, Group, type Material, Matrix4, Mesh, type MeshBasicMaterial, type MeshStandardMaterial, type PerspectiveCamera, Vector3 } from 'three';
import { buildLot, homeYard } from './buildings';
import { Builder } from './builder';
import { cityMaterial, SURFACE } from './material';
import { nightLight } from './night';
import { Props } from './props';
import { LETTERS, lightSigns, nameBoard, neonBoard, ownerBoard, signMesh } from './signs';
import { breeze } from './weather';
import { Grass } from './grass';
import { Petals } from './petals';
import { footprintAt, HOME_SHAPES } from './homes';
import { treeModels } from './trees';
import { KERB, StreetPlan } from './streets';
import { buildStands } from './taxis';
import { SignalLights } from './traffic';
import { avenue, buildJib, craneOf, laneArea, PAVED, planting, stageOf } from './sites';
import { banks, water, waterMesh } from './river';
import { cut } from './water';
import { NAME_BOARD, yardOf } from './yard';
import { beach, seaMesh } from './coast';
import { Offing } from './offing';
import { Piers } from './piers';
import { ParkPlace } from '../park/place';
import { BusPlace, PetrolPlace } from '../stations/place';
import { stationLawns } from '../stations/plan';
import { sportsLawns, SportsPlace } from '../football/place';
import { RacingPlace } from '../racing/place';
import type { People } from '../people/people';
import { Smith, type Shape } from './smith';
import { builtArea, placeName, rgb, standing, type BuildingInfo, type HomeState, type Lot, type LotState, type WorldMap } from './types';

/** What the drawing code needs to know; made from the player's choices in game/graphics.ts. */
export interface Quality {
  /** Metres beyond which nothing is drawn, or Infinity. */ reach: number; /** Shadows are drawn again every so many pictures. */ shadowEvery: number; /** Surfaces without relief, reflections and rooms behind the glass, for weak machines. */ plain: boolean;
  /** Metres within which buildings are built in detail, and beyond which that detail is freed. */ detail: number; release: number;
  /** Factors for the distances of street furniture and of trees. */ props: number; trees: number; grass: number; /** Drops of rain around the eye. */ rain: number;
  shadows: boolean; shadow: number; shadowRadius: number; pixelRatio: number; /** Factors for the distances of people and cars. */ people: number; cars: number;
  /** Whether close people have relief on skin and cloth. */ fine: boolean; /** Sharpness of pictures seen at a slant. */ anisotropy: number;
}
/** Side of the squares the ground is drawn in, in metres: its large faces, and the many small ones that only show nearby. */
const TILE = { large: 160, small: 80 };
/** Faces of the ground with sides shorter than this are left out beyond so many metres. */
const TRIFLE = 1.6, TRIFLES_REACH = 170;
/** Metres within which buildings exist at all, how much farther for every floor, because towers are seen from afar, and milliseconds a picture may spend on building them. */
const STANDS = { reach: 340, floor: 22, start: 260, time: 3 };
interface Near { mesh: Mesh; /** The garden of a house whose door is in use. */ yard?: Mesh; sign?: Mesh; shops?: Mesh }

/** The visible city. A building gets its light form when the player first comes into its part of the city; full detail is built only nearby and freed later. */
export class City {
  readonly object = new Group();
  readonly plan: StreetPlan;
  private far!: BatchedMesh;
  private readonly farIds = new Map<string, number>();
  private readonly near = new Map<string, Near>(); private readonly plans = new Map<number, BuildingInfo>();
  /** Buildings that exist, and those in parts of the city where nobody has been yet. */ private readonly built: Lot[] = []; private readonly waiting = new Set<Lot>(); private next: Lot[] = [];
  get lampPosts() { return this.props.lampPosts; }
  private props!: Props; private grass!: Grass; private rice: Grass[] = []; private signals!: SignalLights; private petals!: Petals; private piers!: Piers; /** Whoever sits on a swing of the park. */ swinging: { body: { since: number }; x: number; z: number }[] = []; /** What of the playground is in use. */ played: ReadonlySet<string> = new Set(); /** The city park. */ park: ParkPlace | null = null; private readonly stations: (PetrolPlace | BusPlace)[] = []; /** The football ground. */ sports: SportsPlace | null = null; /** Racing World, which exists only while somebody is near. */ racing: RacingPlace | null = null; /** For the people who work there. */ people: People | null = null; private offing: Offing | null = null; private lastTime = 0; private raced = 0;
  private material!: Material;
  private readonly last = new Vector3(1e9, 0, 0); private readonly trifles: Mesh[] = [];
  private queue: Lot[] = []; private hidden = ''; private readonly jibs = new Map<string, Mesh>(); private readonly stages = new Map<string, string>(); private ahead = 0; private checked = 0; private tints: ((l: Lot) => Color | null) | null = null;
  /** Takes away the building the player is inside of, so that its rooms can be shown. */
  hide(code: string) { if (code === this.hidden) return; const show = (c: string, on: boolean) => { const n = this.near.get(c); if (n) n.mesh.visible = on; else if (this.farIds.has(c)) this.far.setVisibleAt(this.farIds.get(c)!, on); const j = this.jibs.get(c); if (j) j.visible = on; }; show(this.hidden, true); this.hidden = code; show(code, false); }
  private ajar = '';
  /** Draws this house with an opening in place of its front door, which is then a mesh of its own (see Porch). */
  open(code: string) { if (this.ajar === code) return; const old = this.ajar; this.ajar = code; for (const c of [old, code]) { const n = this.near.get(c), l = this.map.lots.find(q => q.code === c); if (n && l) { this.drop(c, n); this.raise(l); } } }
  /** Whether a house is drawn in full detail, which only happens close by. */
  detailed(code: string) { return this.near.has(code); }
  get surface() { return this.material; }

  private constructor(readonly map: WorldMap, private quality: Quality) {
    // The server describes the house every plot could have; it stands only once the plot has an owner.
    map.lots.forEach((l, i) => { if (l.starter && l.building) { this.plans.set(i, l.building); l.building = null; } }); this.plan = new StreetPlan(map); for (const l of map.lots) if (standing(l)) this.waiting.add(l); }

  static async create(map: WorldMap, quality: Quality, anisotropy: number, progress: (part: number) => void = () => {}): Promise<City> {
    const city = new City(map, quality), pause = () => new Promise(r => setTimeout(r)); const time = { value: 0 }, [material, trees] = await Promise.all([cityMaterial(anisotropy, quality.plain), treeModels(time), document.fonts.load(`700 72px ${LETTERS}`, 'Cà phê ở phố')]); city.material = material; progress(0.2);
    for (const b of city.plan.build()) { for (const trifles of [false, true]) for (const g of b.tiles(trifles ? TILE.small : TILE.large, side => side < TRIFLE === trifles)) { const m = new Mesh(g, city.material); m.receiveShadow = true; m.matrixAutoUpdate = false; city.object.add(m); if (trifles) city.trifles.push(m); } await pause(); }
    // Land beyond the built area.
    const land = new Builder(), S = 5000, l = builtArea(map), around = cut({ x0: -S, x1: S, z0: -S, z1: map.sea ? l.z1 : S }, map), earth = (p: readonly (readonly [number, number])[]) => land.face(p.map(([x, z]) => [x, -0.06, z] as const), SURFACE.grass, rgb(0xc4d0b0));
    for (const { r } of around.whole) earth([[r.x0, r.z1], [r.x1, r.z1], [r.x1, r.z0], [r.x0, r.z0]]); for (const { quad } of around.strips) earth(quad); const [river, stream] = map.waters ?? [];
    if (river) { banks(land, river, -S, l.x0 + 8, 0, -0.06); banks(land, river, l.x1 - 8, S, 0, -0.06); } if (stream && !map.sea) banks(land, stream, l.z1, S, 0, -0.06); if (map.sea) { for (const b of beach(map)) { const m = new Mesh(b.build(), city.material); m.receiveShadow = true; city.object.add(m); } city.offing = new Offing(map, city.material); city.object.add(seaMesh(map), city.offing.object); } city.piers = new Piers(map, city.material, (x, z) => city.height(x, z)); city.object.add(city.piers.object); if (map.park) { city.park = new ParkPlace(map.park, city.material, KERB); city.park.shade = quality.shadowRadius > 30; city.object.add(city.park.object); } for (const s of [map.petrol, map.bus]) if (s) stationLawns(s, city.plan.lawns); if (map.petrol) city.stations.push(new PetrolPlace(map.petrol, city.material, KERB)); if (map.bus) { const bus = new BusPlace(map.bus, city.material, KERB, (x, z) => city.height(x, z)); city.stations.push(bus); city.object.add(bus.stops); } for (const s of city.stations) city.object.add(s.object); if (map.sports) { sportsLawns(map.sports, city.plan.lawns, KERB); city.sports = new SportsPlace(map.sports, city.material, KERB, quality.grass); city.sports.shade = quality.shadowRadius > 30; city.object.add(city.sports.object, city.sports.grass); } if (map.racing) { city.racing = new RacingPlace(map.racing, city.material, () => city.people); city.racing.shade = quality.shadowRadius > 30; city.object.add(city.racing.object); } city.object.add(new Mesh(land.build(), city.material), ...waterMesh(map));
    progress(0.35);
    const first = [...city.waiting].filter(l => city.away(l, LOBBY.x, LOBBY.z) < STANDS.start), shapes: BufferGeometry[] = []; let vertices = 0, indices = 0;
    for (const [i, l] of first.entries()) { const g = buildLot(l, false).build(); shapes.push(g); vertices += g.attributes.position.count; indices += g.index!.count; if (i % 24 === 0) { progress(0.35 + 0.45 * i / first.length); await pause(); } }
    city.far = new BatchedMesh(shapes.length + SPARE, Math.ceil(vertices * 1.3) + 4000, Math.ceil(indices * 1.3) + 12000, city.material); city.far.receiveShadow = true; city.far.sortObjects = false;
    shapes.forEach((g, i) => { city.waiting.delete(first[i]); city.built.push(first[i]); city.place(first[i], g); });
    city.object.add(city.far); progress(0.85); await pause();
    city.props = new Props(map, city.plan, city.material, quality.props, quality.trees, trees, time, city.plans); city.grass = new Grass(city.plan.lawns, quality.grass); city.rice = (['green', 'ripe'] as const).map(k => new Grass(city.plan.rice[k], quality.grass, RICE[k])); for (const r of city.rice) city.object.add(r.object); city.petals = new Petals(90, 28); city.object.add(city.props.object, city.grass.object, city.petals.points); city.signals = new SignalLights(city.props.signals); city.object.add(city.signals.object, buildStands(map.taxiStands, city.material)); progress(1);
    return city;
  }
  private place(l: Lot, shape: BufferGeometry) {
    // Houses grow while the game is open: tidy up first, and take more memory only when that is not enough, and then a good deal of it.
    const vertices = shape.attributes.position.count, indices = shape.index!.count, short = () => this.far.unusedVertexCount < vertices || this.far.unusedIndexCount < indices; if (short()) this.far.optimize(); if (short()) { const g = this.far.geometry; this.far.setGeometrySize(Math.ceil(g.attributes.position.count * 1.35) + vertices, Math.ceil(g.index!.count * 1.35) + indices); }
    if (this.far.instanceCount >= this.far.maxInstanceCount) this.far.setInstanceCount(this.far.maxInstanceCount + SPARE);
    const id = this.far.addInstance(this.far.addGeometry(shape)); this.far.setMatrixAt(id, this.matrix(l)); this.farIds.set(l.code, id); shape.dispose(); if (this.tints) this.far.setColorAt(id, this.tints(l) ?? PLAIN); if (l.code === this.hidden) this.far.setVisibleAt(id, false); }
  /** Metres from the building to a place. */
  private away(l: Lot, x: number, z: number) { const f = standing(l)!.footprint; return Math.hypot(Math.max(f.x0 - x, 0, x - f.x1), Math.max(f.z0 - z, 0, z - f.z1)); }
  /** Builds the light form of a building. */
  private lay(l: Lot) { if (!this.waiting.delete(l)) return; this.built.push(l); this.place(l, this.shape(l, false).build()); if (l.site) this.crane(l); }
  /** Which buildings are due from here, the nearest first; with a wide view all of them. */
  private sight = Infinity;
  private due(x: number, z: number, wide: boolean) { this.next = this.waiting.size ? [...this.waiting].map(l => ({ l, far: this.away(l, x, z) })).filter(q => q.far < Math.min(this.sight + 40, wide ? Infinity : STANDS.reach + standing(q.l)!.floors * STANDS.floor)).sort((a, b) => a.far - b.far).map(q => q.l) : []; }
  /** Builds what is due for a few milliseconds. True when something new stands. */
  private raiseCity() { if (!this.next.length) return false; const until = performance.now() + STANDS.time; do this.lay(this.next.shift()!); while (this.next.length && performance.now() < until); return true; }
  private shape(l: Lot, near: boolean) { if (near && l.code === this.ajar && l.building) l = { ...l, building: { ...l.building, open: true } }; return buildLot(l, near, l.site ? stageOf(l.site, this.now) : undefined); }
  /** The server's clock, which decides how far a building site has come. */
  get now() { return Date.now() + this.ahead; }
  set clock(now: number) { this.ahead = now - Date.now(); }
  /** Something else stands on a plot, or nothing does. True when anything changed. */
  showLot({ i, ...next }: LotState): boolean {
    const l = this.map.lots[i], key = JSON.stringify([next.kind, next.zone, next.building, next.grounds, next.site]); if (this.stages.get(`lot ${l.code}`) === key) return false; this.stages.set(`lot ${l.code}`, key);
    const same = JSON.stringify(standing(l)) === JSON.stringify(standing({ ...l, ...next })) && !l.site === !next.site; Object.assign(l, next); if (same) return true; l.made = true; if (l.grounds?.style === 'lane') { const r = this.map.roads.find(q => q.name === l.street)!; l.mouth = Math.abs(r.z0 - (l.grounds.facing > 0 ? l.bounds.z1 : l.bounds.z0)) - r.width / 2; }
    const now = standing(l), id = this.farIds.get(l.code), n = this.near.get(l.code); if (n) this.drop(l.code, n); if (id !== undefined) { const old = this.far.getGeometryIdAt(id); this.far.deleteInstance(id); this.far.deleteGeometry(old); this.farIds.delete(l.code); } this.queue = this.queue.filter(q => q !== l); this.props.clear(l.code);
    const at = this.built.indexOf(l); if (at >= 0) this.built.splice(at, 1); this.waiting.delete(l); this.next = this.next.filter(q => q !== l); if (now) { this.waiting.add(l); if (at >= 0) this.lay(l); }
    this.turnGround(l, now); if (at >= 0 || !now) this.crane(l); this.last.set(1e9, 0, 0); return true;
  }
  /** Another shop is on the ground floor, or none is. */
  showShop(l: Lot, shop: Lot['shop']) { if (l.shop?.name === shop?.name && l.shop?.style === shop?.style) return false; l.shop = shop; const n = this.near.get(l.code); if (n) { this.drop(l.code, n); this.raise(l); } return true; }
  /** Grass, paths and trees of a plot that was rebuilt. */
  private turnGround(l: Lot, now: BuildingInfo | null) {
    const { lawns } = this.plan, f = now?.footprint; if (!now || !f) return; const b = l.bounds, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2; this.props.clear(l.code, l.site ? { x0: f.x0 - 3, x1: f.x1 + 3, z0: f.z0 - 3, z1: f.z1 + 3 } : l.building ? { x0: f.x0 - 2, x1: f.x1 + 2, z0: f.z0 - 2, z1: f.z1 + 2 } : b);
    if (now.style === 'industrial') lawns.cover(b); else { lawns.grow(b, KERB + 0.09); if (now.style !== 'garden' && now.style !== 'house' && now.style !== 'lane') lawns.cover(now.facing > 0 ? { ...b, z0: f.z0 - PAVED } : { ...b, z1: f.z1 + PAVED }); } lawns.cover(l.site ? { x0: f.x0 - 1.6, x1: f.x1 + 1.6, z0: f.z0 - 1.6, z1: f.z1 + 1.6 } : l.building ? f : { x0: cx - 1.5, x1: cx + 1.5, z0: b.z0, z1: b.z1 });
    if (l.grounds?.style === 'lane' && !l.site) { const a = laneArea(l, l.grounds); lawns.cover(a); this.props.clear(l.code, a); this.props.plant(l.code, avenue(l.grounds)); } else if (l.grounds && !l.site) { const r = Math.min(f.x1 - f.x0, f.z1 - f.z0) * 0.24; lawns.cover({ x0: f.x0, x1: f.x1, z0: cz - 1.3, z1: cz + 1.3 }); lawns.cover({ x0: cx - r, x1: cx + r, z0: cz - r, z1: cz + r }); this.props.plant(l.code, planting(l.grounds)); } this.grass.renew();
  }
  /** The arm of the tower crane turns, so it is a thing of its own. */
  private crane(l: Lot) {
    const old = this.jibs.get(l.code); if (old) { old.removeFromParent(); old.geometry.dispose(); this.jibs.delete(l.code); } const c = l.site && stageOf(l.site, this.now).phase === 'frame' ? craneOf(l.site.plan) : null; if (!c) return;
    const m = new Mesh(buildJib(c.reach).build(), this.material); m.position.set(c.x, c.y, c.z).applyMatrix4(this.matrix(l)); m.castShadow = true; m.visible = l.code !== this.hidden; this.object.add(m); this.jibs.set(l.code, m);
  }
  /** Draws building sites again when the work has moved on. */
  private progress(time: number) {
    for (const [code, m] of this.jibs) m.rotation.y = Math.sin(time * 0.05 + code.charCodeAt(code.length - 1)) * 2.6; if (time - this.checked < 1) return; this.checked = time;
    for (const l of this.built) if (l.site) { const s = stageOf(l.site, this.now), key = `${s.phase} ${s.floors}`, had = this.stages.get(l.code); this.stages.set(l.code, key); if (had !== undefined && had !== key) { this.redraw(l); this.crane(l); } }
  }
  /** Colours every plot for a map layer, or null for the city as it is. Coloured buildings are shown in their light form. */
  tint(of: ((l: Lot) => Color | null) | null) { this.tints = of; if (of) for (const [code, n] of [...this.near]) this.drop(code, n); if (of || this.coloured) for (const l of this.built) this.far.setColorAt(this.farIds.get(l.code)!, of?.(l) ?? PLAIN); this.coloured = !!of; this.last.set(1e9, 0, 0); }
  private coloured = false;
  /** Draws a house as its owner has it now, or as it would look. Returns the lot when a house is new there. */
  showHome([index, level, wall, roof, door, fence, target, owner, house = 0, build = 0]: HomeState): Lot | null {
    const l = this.map.lots[index], plan = this.plans.get(index), now = l.building; if (!plan) return null; const next = { ...plan, level, wall, roof, door, fence, target, owner, house, build, floors: HOME_SHAPES[level - 1].floors, footprint: footprintAt(plan, level) };
    if (now) { if ((['level', 'wall', 'roof', 'door', 'fence', 'target', 'owner', 'house', 'build'] as const).some(k => now[k] !== next[k])) { l.building = next; this.redraw(l); } return null; }
    l.building = next; this.waiting.add(l); const f = l.building.footprint, middle = (f.x0 + f.x1) / 2; this.plan.lawns.cover({ ...f, z0: f.z0 - 2.2, z1: f.z1 + 2.2 }); this.plan.lawns.cover({ x0: middle - 0.6, x1: middle + 0.6, z0: l.bounds.z0, z1: l.bounds.z1 }); this.grass.renew(); this.last.set(1e9, 0, 0); return l;
  }
  private redraw(l: Lot) {
    const id = this.farIds.get(l.code), n = this.near.get(l.code); if (id !== undefined) { const old = this.far.getGeometryIdAt(id); this.far.deleteInstance(id); this.far.deleteGeometry(old); this.place(l, this.shape(l, false).build()); }
    if (l.building) { const f = l.building.footprint; this.plan.lawns.cover({ ...f, z0: f.z0 - 2.2, z1: f.z1 + 2.2 }); this.grass.renew(); } if (n) { this.drop(l.code, n); this.raise(l); }
  }
  private matrix(l: Lot) { const i = standing(l)!, f = i.footprint, m = new Matrix4(); if (i.facing < 0) m.makeRotationY(Math.PI); return m.setPosition((f.x0 + f.x1) / 2, KERB, (f.z0 + f.z1) / 2); }
  /** Trees, lamps and benches: what stands in the way, and where one can sit. */
  get things() { return { posts: this.props.posts, seats: this.props.seats }; }
  /** The nearest roofs, with their eaves. */
  roofs(x: number, z: number) { return this.built.filter(l => l.building && !l.site).map(l => ({ l, far: this.away(l, x, z) })).filter(q => q.far < 20).sort((a, b) => a.far - b.far).map(({ l }) => { const f = l.building!.footprint, e = 0.45; return { x0: f.x0 - e, z0: f.z0 - e, x1: f.x1 + e, z1: f.z1 + e, top: l.building!.floors * 3 + 0.4 }; }); }
  /** Traffic lights follow the server's clock, not the shown hour. */
  setSignals(minute: number, x: number, z: number) { this.signals.update(minute, x, z, KERB); }
  height(x: number, z: number) { return this.plan.height(x, z); }
  get stats() { return { detailed: this.near.size, waiting: this.queue.length, standing: this.built.length, unseen: this.waiting.size }; }

  /** Other distances from now on. */
  setQuality(q: Quality) { this.quality = q; this.props.density = q.props; this.props.wood = q.trees; this.grass.density = q.grass; for (const r of this.rice) r.density = q.grass; if (this.park) this.park.shade = q.shadowRadius > 30; if (this.sports) { this.sports.density = q.grass; this.sports.shade = q.shadowRadius > 30; } this.last.set(1e9, 0, 0); }

  /** Call every frame; builds at most one building per call so walking stays smooth. eye: leaves out what is behind it. all: the whole city is looked at, so every building is needed. */
  /* sight: metres from the focus beyond which nothing is drawn. */
  update(focus: Vector3, time: number, wide: boolean, eye?: PerspectiveCamera, all = wide, sight = Infinity) {
    this.progress(time); this.props.tick(breeze.sway); this.grass.update(focus, breeze.sway, !wide); for (const r of this.rice) r.update(focus, breeze.sway, !wide); water.tick(time); lightSigns(nightLight.night.value); this.piers.tick(nightLight.night.value); for (const s of this.stations) s.update(focus, wide, sight, time, Math.min(0.1, Math.max(0, time - this.raced)), this.people); this.park?.update(focus, time, wide, sight, innerHeight, this.swinging, this.played); if (this.sports) { const b = this.map.sports!.bounds; this.sports.object.visible = Math.hypot(Math.max(b.x0 - focus.x, 0, focus.x - b.x1), Math.max(b.z0 - focus.z, 0, focus.z - b.z1)) < sight; if (this.sports.object.visible) this.sports.update(focus, time, breeze.sway, wide, sight); else this.sports.grass.visible = false; } this.racing?.update(focus.x, focus.z, time, Math.min(0.1, Math.max(0, time - this.raced)), wide, sight); if (this.offing) this.offing.object.visible = sight > 500; this.raced = time; this.offing?.tick(time, focus.z, wide); for (const n of this.near.values()) if (n.sign) (n.sign.material as MeshStandardMaterial).emissiveIntensity = nightLight.night.value * 0.85;
    if (this.petals) { const dt = this.lastTime > 0 ? Math.min(0.1, Math.max(0, time - this.lastTime)) : 0.016; this.lastTime = time; this.petals.points.position.set(focus.x, 0, focus.z); this.petals.points.visible = !wide; this.petals.update(dt, time); }
    if (Math.hypot(focus.x - this.last.x, focus.z - this.last.z) > 8 || wide !== (this.last.y > 0) || Math.abs(sight - this.sight) > 12) {
      const fresh = this.last.x > 1e8; this.sight = sight; this.last.set(focus.x, wide ? 1 : 0, focus.z); this.props.select(focus.x, focus.z, (x, z) => this.height(x, z), wide, fresh, sight + 12);
      for (const m of this.trifles) { const b = m.geometry.boundingBox!; m.visible = wide || Math.hypot(Math.max(b.min.x - focus.x, 0, focus.x - b.max.x), Math.max(b.min.z - focus.z, 0, focus.z - b.max.z)) < Math.min(TRIFLES_REACH, sight + 12); }
      this.due(focus.x, focus.z, all); this.sharpen(focus);
    }
    if (this.raiseCity() && !this.queue.length) this.sharpen(focus);
    this.props.aim(wide ? undefined : eye); this.detail(focus);
  }
  /** Chooses the buildings that are close enough for full detail, and frees those that no longer are. */
  private sharpen(focus: Vector3) {
    const away = (l: Lot) => this.away(l, focus.x, focus.z); for (const [code, n] of this.near) { const l = this.built.find(b => b.code === code)!; if (away(l) > this.quality.release) this.drop(code, n); }
    this.queue = this.tints ? [] : this.built.filter(l => !this.near.has(l.code) && !this.smith.works(l) && away(l) < this.quality.detail).sort((a, b) => away(a) - away(b));
  }
  /** Finishes everything nearby at once, for loading screens. */
  settle(focus: Vector3) { this.last.set(1e9, 0, 0); this.update(focus, 0, false); while (this.next.length && this.away(this.next[0], focus.x, focus.z) < STANDS.start) this.lay(this.next.shift()!); this.sharpen(focus); while (this.queue.length) this.raise(this.queue.shift()!); }

  private readonly smith = new Smith();
  /** What the detail of a plot depends on. */
  private look(l: Lot) { return JSON.stringify([standing(l), l.grounds, l.made, l.shop, l.site && stageOf(l.site, this.now), l.code === this.ajar]); }
  /** Puts up the building that has been finished beside the picture, if it is still wanted, and orders the next one. */
  private detail(focus: Vector3) {
    const d = this.smith.take(); if (d && !this.near.has(d.lot.code) && !this.tints && this.built.includes(d.lot) && this.away(d.lot, focus.x, focus.z) < this.quality.release) { if (d.key === this.look(d.lot)) this.raise(d.lot, d.shape); else this.queue.unshift(d.lot); }
    while (!this.smith.busy && this.queue.length) { const l = this.queue.shift()!; if (this.near.has(l.code)) continue; const drawn = l.code === this.ajar && l.building ? { ...l, building: { ...l.building, open: true } } : l; if (!this.smith.order(l, this.look(l), drawn, l.site ? stageOf(l.site, this.now) : undefined)) this.raise(l); break; }
  }
  private raise(l: Lot, made?: Shape) {
    const shape: Shape = made ?? this.shape(l, true), mesh = new Mesh(shape.build(), this.material); mesh.applyMatrix4(this.matrix(l)); mesh.castShadow = mesh.receiveShadow = true; this.object.add(mesh);
    const garden = l.code === this.ajar && l.building ? new Mesh(homeYard({ ...l, building: { ...l.building, open: true } }).build(), this.material) : undefined; if (garden) { garden.applyMatrix4(this.matrix(l)); garden.castShadow = garden.receiveShadow = true; this.object.add(garden); }
    const entry: Near = { mesh, yard: garden }, middle = l.shop && shape.boards.length ? shape.boards.reduce((a, b) => Math.hypot(b.at[0], b.at[2] - front(l)) < Math.hypot(a.at[0], a.at[2] - front(l)) ? b : a) : null, boards = shape.boards.filter(b => b !== middle);
    // The shop of a player hangs its own board over the door, in place of the painted one.
    if (boards.length) { entry.shops = signMesh(boards); mesh.add(entry.shops); } if (placeName(l) && l.building) { entry.sign = sign(l); if (middle) { const k = Math.min(1.35, middle.width / entry.sign.geometry.boundingBox!.max.x / 2); entry.sign.position.set(middle.at[0], middle.at[1], middle.at[2] + 0.02); entry.sign.scale.set(k, k, 1); } mesh.add(entry.sign); }
    if (l.building?.owner) { entry.sign = ownerBoard(l.building.owner, `Số ${l.number} · ${l.street}`, NAME_BOARD.wide, NAME_BOARD.high); entry.sign.position.set(0, NAME_BOARD.y, yardOf(l).front - 0.08 + NAME_BOARD.out); mesh.add(entry.sign); }
    mesh.visible = l.code !== this.hidden; this.near.set(l.code, entry); this.far.setVisibleAt(this.farIds.get(l.code)!, false);
  }
  private drop(code: string, n: Near) { n.mesh.removeFromParent(); n.mesh.geometry.dispose(); n.yard?.removeFromParent(); n.yard?.geometry.dispose(); n.shops?.geometry.dispose(); if (n.sign) { n.sign.geometry.dispose(); const m = n.sign.material as MeshBasicMaterial; m.map?.dispose(); m.dispose(); } this.near.delete(code); this.far.setVisibleAt(this.farIds.get(code)!, code !== this.hidden); }
}

const PLAIN = new Color(1, 1, 1);
/** The place the opening screen flies around, and room for so many more buildings at a time. */
const LOBBY = { x: 330, z: 200 }, SPARE = 32;
/** Rice as tall as a knee or a hip, in close rows. */
const RICE = { green: { cell: 0.31, reach: 13, wide: 3.1, tall: 6.4, color: '#6eb03d' }, ripe: { cell: 0.31, reach: 13, wide: 3.2, tall: 7.2, color: '#e3b53c' } };
const front = (l: Lot) => { const f = l.building!.footprint; return (f.z1 - f.z0) / 2; };
/** Name over the entrance of public places, taken from the address register. */
function sign(l: Lot): Mesh {
  if (l.kind === 'bar') { const f = l.building!.footprint, board = neonBoard(placeName(l)!, 1.5); board.position.set(0, 5.85, (f.z1 - f.z0) / 2 + 0.16); return board; }
  const f = l.building!.footprint, style = l.building!.style, puffy = style === 'hotel' || style === 'apartment', name = placeName(l)!, mesh = nameBoard(name, puffy ? Math.min(1.15, 13 / Math.max(8, name.length)) : 0.85, puffy ? { rim: '#ffffff', plate: '#fffaf1', ink: '#8a5a50' } : undefined), front = (f.z1 - f.z0) / 2, canopy = ['hospital', 'school', 'mall', 'casino'].includes(style);
  if (puffy) mesh.position.set(0, PUFFY_SIGN.y, front + PUFFY_SIGN.out); else if (style === 'civic') mesh.position.set(0, 0.9 + Math.min(l.building!.floors, 3) * 4 - 0.25, front + 0.03); else if (canopy) mesh.position.set(0, 4.36, front + 4.02); else mesh.position.set(0, 4.45, front + 0.6); return mesh;
}
