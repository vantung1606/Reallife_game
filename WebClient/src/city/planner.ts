import { BufferAttribute, BufferGeometry, type Camera, Color, DoubleSide, Group, LineBasicMaterial, LineLoop, LineSegments, type Material, Mesh, MeshBasicMaterial, Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { CityView, LotRow, Stretch } from '../net/api';
import { buildLot } from '../world/buildings';
import { KERB } from '../world/streets';
import { standing, type BuildingInfo, type Lot, type Rect, type WorldMap } from '../world/types';
import { back, forth, fresh, keep, kept, note, type Trail } from './drafts';
import { BACK, BUILDING_TYPES, costOf, FRONT, jobsOf, minutesOf, peopleOf, problemOf, SIDE, typeOf, type BuildingType, type Plot, type Problem, type ZoneRule } from './rules';

export type Layer = 'none' | 'zone' | 'owner' | 'price' | 'quality' | 'service' | 'work' | 'traffic';
/** One colour per zone; neighbours on the list are easy to tell apart. */
export const ZONE_COLORS: Record<string, string> = { R1: '#a8d08d', RM: '#5fae62', R2: '#2d7d4f', C1: '#3d7fd0', O1: '#8f6bd1', I1: '#a08a55', S1: '#35b3b8', E1: '#e26fae', G1: '#d2ea6b', P1: '#f0f0ee', A1: '#e8c84a' };
export const OWNER_COLORS = ['#e9ecee', '#e58b3a', '#1f9e8a', '#b9c7cf'], OWNER_NAMES = ['Đất thành phố', 'Đất tư nhân', 'Đất của bạn', 'Dành cho cư dân mới'];
/** From low (light) to high (dark), for prices, quality of life and networks. */
export const RAMP = ['#f3ead2', '#c5d6a8', '#84b68c', '#3f8a78', '#17545c'];
const mixed = (p: number, ramp = RAMP) => { const v = Math.min(0.9999, Math.max(0, p)) * (ramp.length - 1), i = Math.floor(v); return new Color(ramp[i]).lerp(new Color(ramp[i + 1]), v - i); };
/** Free roads are green, jams are dark red. */
export const FLOW = ['#8c1d18', '#d2452b', '#eda63a', '#9cc46a', '#2f9e6e'], FREE = 9.5;
export const flowOf = ([, , , , vehicles, speed]: Stretch) => (vehicles < 0.05 ? 1 : Math.min(1, speed / FREE));
export interface Plan { type: BuildingType; floors: number; at: Rect }
const STEP = 0.5, round = (v: number) => Math.round(v * 10) / 10, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), GOOD = 0x2fae8a, BAD = 0xd2452b;

/** The planning table over the real city: coloured layers, a chosen plot, and a building that is moved about on it before anything is paid. The server judges every order again. */
export class PlanSession {
  readonly object = new Group(); layer: Layer = 'none'; service = 'power'; city: CityView | null = null; rows: LotRow[] = []; flow: Stretch[] = []; lot: Lot | null = null; plan: Plan | null = null; onChange: () => void = () => {};
  private ghost: Mesh | null = null; private readonly frame = new LineLoop(new BufferGeometry(), new LineBasicMaterial({ color: '#ffb238', depthTest: false })); private readonly grid = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false })); private readonly plate = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide }));
  private readonly ray = new Raycaster(); private readonly ground = new Plane(new Vector3(0, 1, 0), -KERB); private hold: { dx: number; dz: number } | null = null; private made = '';
  constructor(readonly map: WorldMap, private readonly material: Material, private readonly tools: { camera: Camera; tint: (of: ((l: Lot) => Color | null) | null) => void; hide: (code: string) => void; look: (l: Lot, at: Rect, close: boolean) => void; pick: (x: number, y: number) => Lot | null; /** Milliseconds by the server's clock. */ clock: () => number }) { this.frame.renderOrder = 9; this.frame.frustumCulled = this.grid.frustumCulled = this.plate.frustumCulled = false; this.strip.visible = this.strip.frustumCulled = false; this.strip.renderOrder = 3; this.object.add(this.frame, this.grid, this.plate, this.strip); this.draw(); }

  // --- what the city says
  clock() { return this.tools.clock(); }
  receive(city: CityView, rows: LotRow[]) { this.city = city; this.rows = rows; this.paint(); this.onChange(); }
  row(l: Lot): LotRow | undefined { return this.rows[this.map.lots.indexOf(l)]; }
  zone(code: string): ZoneRule { return this.city?.zones.find(z => z.code === code) ?? { code, maxFloors: 0, coverage: 0 }; }
  plot(l: Lot): Plot { const road = this.map.roads.find(r => r.name === l.street)!; return { bounds: l.bounds, facing: road.z0 > l.bounds.z0 ? 1 : -1, street: road.width }; }

  // --- layers
  measure(flow: Stretch[]) { this.flow = flow; if (this.layer === 'traffic') this.paint(); this.onChange(); }
  /** The lane somebody thinks about, drawn over the plots and the lawn between them. */
  lane(at: { x: number; z0: number; z1: number } | null) { this.strip.visible = !!at; if (!at) return; const y = KERB + 0.35, w = 6; this.strip.geometry.dispose(); this.strip.geometry = lines([[at.x - w, y, at.z1], [at.x + w, y, at.z1], [at.x + w, y, at.z0], [at.x - w, y, at.z0]]); this.strip.geometry.setIndex([0, 1, 2, 0, 2, 3]); }
  private readonly strip = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: '#ffb238', transparent: true, opacity: 0.75, depthWrite: false }));
  show(layer: Layer, service = this.service) { this.layer = layer; this.service = service; this.paint(); this.onChange(); }
  /** What the colour of a layer means for one plot, from 0 to 1. */
  private part(l: Lot, i: number): number {
    const w = this.city!.wards[l.ward]; if (this.layer === 'quality') return clamp((w.quality - 0.4) / 0.6, 0, 1); if (this.layer === 'service') return w.coverage[this.service] ?? 0;
    const b = l.bounds, perMetre = (this.rows[i]?.[1] ?? 0) / ((b.x1 - b.x0) * (b.z1 - b.z0)); return clamp(Math.log(Math.max(1, perMetre) / this.cheap) / Math.log(this.dear / this.cheap), 0, 1);
  }
  private cheap = 1; private dear = 2;
  /** Prices per square metre at both ends of the colour scale. */
  get prices(): [number, number] { return [this.cheap, this.dear]; }
  private paint() {
    if (this.layer === 'none' || !this.city) { this.colors = null; this.tools.tint(null); this.fields(); return; }
    if (this.layer === 'traffic') { const pale = new Color('#dfe3e4'); this.colors = null; this.tools.tint(() => pale); this.fields(); return; }
    if (this.layer === 'price') { const all = this.map.lots.map((l, i) => (this.rows[i]?.[1] ?? 0) / ((l.bounds.x1 - l.bounds.x0) * (l.bounds.z1 - l.bounds.z0))).sort((a, b) => a - b); this.cheap = Math.max(1, all[Math.floor(all.length * 0.03)]); this.dear = Math.max(this.cheap * 1.5, all[Math.floor(all.length * 0.97)]); }
    const colors = new Map(this.map.lots.map((l, i) => [l, this.layer === 'zone' ? new Color(ZONE_COLORS[l.zone] ?? '#fff') : this.layer === 'owner' ? new Color(OWNER_COLORS[this.rows[i]?.[0] ?? 0]) : this.layer === 'work' ? new Color(l.site ? '#ffb238' : l.made ? '#1f9e8a' : '#e9ecee') : mixed(this.part(l, i))]));
    this.colors = colors; this.tools.tint(l => colors.get(l) ?? null); this.fields();
  }
  private colors: Map<Lot, Color> | null = null; private field: Mesh | null = null;
  /** The ground of every plot in the colour of the layer. */
  private fields() {
    this.field?.removeFromParent(); this.field?.geometry.dispose(); if (this.field) (this.field.material as Material).dispose(); this.field = null; if (this.layer === 'none' || (!this.colors && this.layer !== 'traffic')) return; const p: number[] = [], c: number[] = [], index: number[] = [], lay = (b: Rect, k: Color) => { const i = p.length / 3; for (const [x, z] of [[b.x0, b.z1], [b.x1, b.z1], [b.x1, b.z0], [b.x0, b.z0]]) { p.push(x, KERB + 0.2, z); c.push(k.r, k.g, k.b); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    if (this.layer === 'traffic') for (const s of this.flow) lay({ x0: s[0] - 1.5, z0: s[1] - 1.5, x1: s[2] + 1.5, z1: s[3] + 1.5 }, mixed(flowOf(s), FLOW)); else this.map.lots.forEach(l => lay(l.bounds, this.colors!.get(l)!));
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); g.setIndex(index); this.field = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false })); this.field.renderOrder = 2; this.object.add(this.field);
  }

  // --- the chosen plot and its new building
  choose(l: Lot | null) { this.leave(); this.lane(null); this.lot = l; if (l) this.tools.look(l, standing(l)?.footprint ?? l.bounds, false); this.draw(); this.onChange(); }
  /** What the zone allows here. */
  options(isPublic: boolean) { return this.lot ? BUILDING_TYPES.filter(t => !!t.public === isPublic && t.zones.includes(this.lot!.zone)) : []; }
  start(code: string) { const l = this.lot, t = typeOf(code); if (l && t) this.open(l, suggest(this.plot(l), this.zone(l.zone), t)); }
  /** The plan somebody left unfinished on the chosen plot, if its kind of building is still allowed there. */
  get unfinished(): Plan | null { const l = this.lot, k = l && kept(l.parcelId), type = k && typeOf(k.type); return l && k && type && type.zones.includes(l.zone) ? { type, floors: k.floors, at: k.at } : null; }
  resume() { const l = this.lot, p = this.unfinished; if (l && p) this.open(l, { ...p, at: this.within(p.at) }); }
  private open(l: Lot, plan: Plan) { this.plan = plan; this.trail = fresh(); this.save(); this.tools.hide(l.code); this.tools.look(l, this.plan.at, true); this.draw(); this.onChange(); }
  /** Throws the plan away. */
  cancel() { if (this.lot && this.plan) keep(this.lot.parcelId, null); this.leave(); this.onChange(); }
  /** Puts the plan aside; it stays on this device. */
  private leave() { if (this.plan) { this.plan = null; this.tools.hide(''); } this.hold = null; this.draw(); }
  private trail: Trail<Plan> = fresh();
  private save() { const p = this.plan; if (this.lot && p) keep(this.lot.parcelId, { type: p.type.code, floors: p.floors, at: p.at }); }
  get canUndo() { return !this.hold && !!this.plan && this.trail.past.length > 0; }
  get canRedo() { return !this.hold && !!this.plan && this.trail.future.length > 0; }
  undo() { this.travel(back); } redo() { this.travel(forth); }
  private travel(way: typeof back) { const next = this.plan && !this.hold && way(this.trail, this.plan); if (!next) return; this.trail = next.trail; this.plan = next.plan; this.save(); this.draw(); this.onChange(); }
  get problem(): Problem | null { return this.plan && this.lot ? problemOf(this.plot(this.lot), this.zone(this.lot.zone), this.plan.type, this.plan.at, this.plan.floors) : null; }
  get figures() { const p = this.plan; return p ? { cost: costOf(p.type, p.at, p.floors), minutes: minutesOf(p.at, p.floors), people: peopleOf(p.type, p.at, p.floors), jobs: jobsOf(p.type, p.at, p.floors) } : null; }
  get dragging() { return !!this.hold; }
  setFloors(floors: number) { if (this.plan) this.change({ ...this.plan, floors }, 'floors'); }
  /** Width along the street and depth. The front stays where it is, so a smaller building does not slip away from the street. */
  setSize(width: number, depth: number, kind = 'size') { const p = this.plan; if (!p) return; const cx = (p.at.x0 + p.at.x1) / 2, up = this.plot(this.lot!).facing > 0; this.change({ ...p, at: this.within({ x0: cx - width / 2, x1: cx + width / 2, z0: up ? p.at.z1 - depth : p.at.z0, z1: up ? p.at.z1 : p.at.z0 + depth }) }, kind); }
  /** A quarter turn: the long side goes where the short one was. The entrance always looks at the street. */
  turn() { const p = this.plan; if (p) this.setSize(p.at.z1 - p.at.z0, p.at.x1 - p.at.x0, ''); }
  private change(next: Plan, kind: string) { if (this.plan) this.trail = note(this.trail, this.plan, kind, performance.now()); this.plan = next; this.save(); this.draw(); this.onChange(); }
  /** Keeps a building inside the lines that every plot must leave free. */
  private within(f: Rect): Rect {
    const { bounds: b, facing } = this.plot(this.lot!), w = f.x1 - f.x0, d = f.z1 - f.z0, z0 = b.z0 + (facing > 0 ? BACK : FRONT), z1 = b.z1 - (facing > 0 ? FRONT : BACK), snap = (v: number) => Math.round(v / STEP) * STEP;
    const x = w > b.x1 - b.x0 - 2 * SIDE ? (b.x0 + b.x1 - w) / 2 : clamp(b.x0 + snap(f.x0 - b.x0), b.x0 + SIDE, b.x1 - SIDE - w), z = d > z1 - z0 ? (z0 + z1 - d) / 2 : clamp(b.z0 + snap(f.z0 - b.z0), z0, z1 - d); return { x0: round(x), x1: round(x + w), z0: round(z), z1: round(z + d) };
  }

  // --- fingers and mouse
  private spot(x: number, y: number): Vector3 | null { this.ray.setFromCamera(new Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.tools.camera); return this.ray.ray.intersectPlane(this.ground, new Vector3()); }
  grab(x: number, y: number, finger: boolean) { const p = this.plan, at = p && this.spot(x, y), more = finger ? 2 : 0.5; if (!p || !at) return false; const hit = this.ghost && this.ray.intersectObject(this.ghost, false).length > 0; if (!hit && (at.x < p.at.x0 - more || at.x > p.at.x1 + more || at.z < p.at.z0 - more || at.z > p.at.z1 + more)) return false; this.hold = { dx: at.x - p.at.x0, dz: at.z - p.at.z0 }; this.from = p; this.onChange(); return true; }
  dragTo(x: number, y: number) { const p = this.plan, at = this.spot(x, y); if (!this.hold || !p || !at) return; const x0 = at.x - this.hold.dx, z0 = at.z - this.hold.dz; this.plan = { ...p, at: this.within({ x0, z0, x1: x0 + p.at.x1 - p.at.x0, z1: z0 + p.at.z1 - p.at.z0 }) }; this.draw(); this.onChange(); }
  /** The plan as it was when the finger took hold: a whole pull is one step. */
  private from: Plan | null = null;
  drop() { const p = this.plan, was = this.from; this.hold = this.from = null; if (p && was && (p.at.x0 !== was.at.x0 || p.at.z0 !== was.at.z0)) { this.trail = note(this.trail, was, '', 0); this.save(); } this.draw(); this.onChange(); }
  tap(x: number, y: number) { if (this.plan) return; const l = this.tools.pick(x, y); if (l) this.choose(l); }

  /** The building as it will stand, the lines it must keep to, and a plate that is red while a rule is broken. */
  private draw() {
    const l = this.lot, p = this.plan; this.frame.visible = !!l; this.grid.visible = this.plate.visible = !!p; if (l) { const b = l.bounds, y = KERB + 0.3; this.frame.geometry.dispose(); this.frame.geometry = lines([[b.x0, y, b.z0], [b.x1, y, b.z0], [b.x1, y, b.z1], [b.x0, y, b.z1]]); }
    if (!l || !p) { this.made = ''; if (this.ghost) { this.ghost.removeFromParent(); this.ghost.geometry.dispose(); this.ghost = null; } return; }
    const { bounds: b, facing } = this.plot(l), y = KERB + 0.22, dots: [number, number, number][] = [], x0 = b.x0 + SIDE, x1 = b.x1 - SIDE, z0 = b.z0 + (facing > 0 ? BACK : FRONT), z1 = b.z1 - (facing > 0 ? FRONT : BACK);
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.round((x1 - x0) / 2)) dots.push([x, y, z0], [x, y, z1]); for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / Math.round((z1 - z0) / 2)) dots.push([x0, y, z], [x1, y, z]); this.grid.geometry.dispose(); this.grid.geometry = lines(dots);
    const f = p.at, e = 0.8; this.plate.geometry.dispose(); this.plate.geometry = lines([[f.x0 - e, y + 0.04, f.z1 + e], [f.x1 + e, y + 0.04, f.z1 + e], [f.x1 + e, y + 0.04, f.z0 - e], [f.x0 - e, y + 0.04, f.z0 - e]]); this.plate.geometry.setIndex([0, 1, 2, 0, 2, 3]); (this.plate.material as MeshBasicMaterial).color.set(this.problem ? BAD : GOOD);
    const w = f.x1 - f.x0, d = f.z1 - f.z0, key = `${p.type.code} ${p.floors} ${w.toFixed(1)} ${d.toFixed(1)} ${l.code}`;
    if (key !== this.made && !(this.hold && this.ghost)) {
      this.made = key; this.ghost?.removeFromParent(); this.ghost?.geometry.dispose(); const building: BuildingInfo = { style: p.type.style, footprint: f, floors: p.floors, seed: 7, facing }, garden = p.type.style === 'garden';
      this.ghost = new Mesh(buildLot({ ...l, site: null, made: false, building: garden ? null : building, grounds: garden ? building : null }, p.floors <= 8).build(), this.material); this.ghost.castShadow = this.ghost.receiveShadow = true; if (facing < 0) this.ghost.rotation.y = Math.PI; this.object.add(this.ghost);
    }
    this.ghost!.position.set((f.x0 + f.x1) / 2, KERB + 0.1, (f.z0 + f.z1) / 2);
  }
  dispose() { this.tools.tint(null); this.tools.hide(''); this.object.removeFromParent(); this.object.traverse(o => { const m = o as Mesh; if (m.geometry) m.geometry.dispose(); if (m.material && m.material !== this.material) (m.material as Material).dispose(); }); }
}
const lines = (points: number[][]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(points.flat()), 3)); return g; };
/** A first proposal: in the middle of the plot near the street, as large as the rules allow but never enormous. */
export function suggest(plot: Plot, zone: ZoneRule, t: BuildingType): Plan {
  const b = plot.bounds, wide = b.x1 - b.x0, deep = b.z1 - b.z0, garden = t.style === 'garden'; let first: Plan | null = null;
  for (let part = 1; part > 0.3; part -= 0.1) {
    const w = garden ? wide - 6 : Math.max(t.minWidth, Math.floor(Math.min(wide - 6, t.code === 'house' ? 22 : 60) * part)), d = garden ? deep - 6 : Math.max(t.minDepth, Math.floor(Math.min(deep - 10, t.code === 'house' ? 16 : 26) * part)), x = round((b.x0 + b.x1 - w) / 2), front = garden ? 3 : 6, z0 = plot.facing > 0 ? b.z1 - front - d : b.z0 + front, at = { x0: x, x1: round(x + w), z0: round(z0), z1: round(z0 + d) };
    for (let floors = Math.min(t.maxFloors, zone.maxFloors, 12); floors >= t.minFloors; floors--) { const plan = { type: t, floors, at }; first ??= plan; if (!problemOf(plot, zone, t, at, floors)) return plan; }
  }
  return first ?? { type: t, floors: t.minFloors, at: { x0: b.x0 + SIDE, x1: b.x0 + SIDE + t.minWidth, z0: b.z0 + FRONT, z1: b.z0 + FRONT + t.minDepth } };
}
