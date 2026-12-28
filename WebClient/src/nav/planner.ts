import { findRoute, routeLength, type Ground, type Spot } from '../game/route';
import type { Lot, Rect, WorldMap } from '../world/types';
import { RoadGraph, WALK, type Leg, type Mode, type OnRoad } from './graph';
import type { Place } from './places';

export type Turn = 'left' | 'right' | 'slight-left' | 'slight-right' | 'uturn' | 'round-in' | 'round-out' | 'arrive';
export interface Maneuver { kind: Turn; /** Metres from the start of the way. */ at: number; x: number; z: number; /** The road that follows. */ onto: string }
export interface Way { mode: Mode; points: Spot[]; /** Metres from the start to every point. */ along: number[]; length: number; seconds: number; turns: Maneuver[]; /** The junctions passed, for looking at. */ roads: string[] }
export interface Goal { x: number; z: number; place: Place | null }

/** Metres from the kerb where people walk: the same lines as Footways and the stops of the taxis on the server. */
const FROM_KERB = 3, FROM_LANE_KERB = 2, MAIN = 10, NEARBY = 45;
const aside = (l: Leg, mode: Mode) => l.edge.kind === 'path' ? 0 : mode === 'car' ? l.edge.width / 4 : l.edge.width / 2 + (l.edge.width >= MAIN ? FROM_KERB : FROM_LANE_KERB);
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Finds ways through the city on its roads. Never answers with a line across the plots: when there is no way it says null. */
export class RoutePlanner {
  graph: RoadGraph; private readonly plots = new Map<string, Lot[]>(); /** How often a way was looked for. */ solved = 0;
  constructor(private readonly map: WorldMap, private readonly ground: Ground, /** The entrance of a plot. */ private readonly door: (l: Lot) => Place | null = () => null, private readonly pause?: () => Promise<void>) {
    this.graph = RoadGraph.of(map); for (const l of map.lots) for (let x = Math.floor(l.bounds.x0 / 40); x <= Math.floor(l.bounds.x1 / 40); x++) for (let z = Math.floor(l.bounds.z0 / 40); z <= Math.floor(l.bounds.z1 / 40); z++) { const k = `${x},${z}`; this.plots.set(k, [...this.plots.get(k) ?? [], l]); }
  }
  /** Lanes may have been opened. */ rebuild() { const shut = new Set(this.graph.edges.filter(e => !e.open).map(e => `${e.name} ${e.a} ${e.b}`)); this.graph = RoadGraph.of(this.map); for (const e of this.graph.edges) if (shut.has(`${e.name} ${e.a} ${e.b}`)) e.open = false; }
  lotAt(x: number, z: number): Lot | null { return this.plots.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`)?.find(({ bounds: b }) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) ?? null; }
  /** Between a road and a door: over open ground, a park, and the plots one comes from or goes to, but over nobody else's. */
  private offRoad(...own: (Lot | null)[]): Ground { return { blocked: (x, z) => { if (this.ground.blocked(x, z)) return true; const l = this.lotAt(x, z); return !!l && l.kind !== 'park' && !l.grounds && !own.includes(l); }, cost: this.ground.cost }; }
  private clear(a: Spot, b: Spot, g: Ground) { const n = Math.ceil(gap(a, b) / 0.4); for (let k = 1; k < n; k++) if (g.blocked(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n)) return false; return true; }
  private walk(a: Spot, b: Spot, g: Ground): Promise<Spot[] | null> { return this.clear(a, b, g) ? Promise.resolve([a, b]) : findRoute(a, b, g, this.reach, this.pause); }
  private get reach(): Rect { const l = this.map.limits; return { ...l, x0: Math.min(l.x0, this.map.racing?.bounds.x0 ?? l.x0, this.map.farm?.bounds.x0 ?? l.x0) }; }

  /** heading: the direction a car stands in. */
  async plan(from: Spot, goal: Goal, mode: Mode, heading: number | null = null): Promise<Way | null> {
    this.solved++; const target: Spot = { x: goal.x, z: goal.z }, place = goal.place, g = this.offRoad(this.lotAt(from.x, from.z), place ? this.lotAt(place.center.x, place.center.z) : this.lotAt(target.x, target.z)), stop = place?.drop ?? target;
    // Next door: no road is needed for that.
    let direct: Spot[] | null = null; if (mode === 'foot' && gap(from, target) < NEARBY) { direct = await this.walk(from, target, g); if (direct && routeLength(direct) < gap(from, target) * 1.25 + 4) return this.way(mode, direct, [], ''); }
    const starts: { on: OnRoad; extra: number; leg: Spot[] }[] = [], roads = this.graph.near(from.x, from.z, mode, 4), pace = mode === 'car' ? 5 : WALK;
    // From a yard or an open field the way to the road is looked for, too.
    const join = (on: OnRoad): Spot => { const l = { edge: on.edge, forward: true }, d = aside(l, mode), a = this.graph.nodes[on.edge.a], b = this.graph.nodes[on.edge.b], nx = -(b.z - a.z) / on.edge.length, nz = (b.x - a.x) / on.edge.length, side = (from.x - on.x) * nx + (from.z - on.z) * nz >= 0 ? 1 : -1; return mode === 'car' ? { x: on.x, z: on.z } : { x: on.x + nx * d * side, z: on.z + nz * d * side }; };
    // One begins on the road one stands at, and does not cut the corner to the next.
    const kerb = (on: OnRoad) => Math.max(0, on.away - on.edge.width / 2), least = roads.length ? kerb(roads[0]) : 0; for (const on of roads) { if (starts.length && kerb(on) > least + 4) break; const p = join(on); if (this.clear(from, p, g)) starts.push({ on, extra: gap(from, p) / pace, leg: [from] }); }
    // Out of a yard through its own gate.
    const home = this.lotAt(from.x, from.z), out = home && this.door(home); if (!starts.length && out?.access === 'road') { const leg = await this.walk(from, out.entrance, g), path = leg && [...leg, ...this.toDoor(out).reverse().slice(1), out.drop], on = path && this.graph.near(out.drop.x, out.drop.z, mode, 1)[0]; if (path && on) starts.push({ on, extra: routeLength(path) / pace, leg: path }); }
    if (!starts.length) for (const on of roads.slice(0, 2)) { const p = join(on), leg = await findRoute(from, p, g, this.reach, this.pause); if (leg) { starts.push({ on, extra: routeLength(leg) / pace, leg: leg.slice(0, -1) }); break; } }
    if (!starts.length) return direct && this.way(mode, direct, [], '');
    let end: OnRoad | null = null, last: Spot[] = []; const inside = place ? null : this.lotAt(target.x, target.z), yard = inside && this.door(inside);
    if (place?.access === 'road') { end = this.graph.near(stop.x, stop.z, mode, 1)[0] ?? null; last = mode === 'car' ? [stop] : [stop, ...this.toDoor(place)]; }
    else if (mode === 'foot' && yard?.access === 'road') { const leg = await this.walk(yard.entrance, target, g); if (leg) { end = this.graph.near(yard.drop.x, yard.drop.z, mode, 1)[0] ?? null; last = [yard.drop, ...this.toDoor(yard), ...leg.slice(1)]; } }
    if (!end) for (const on of this.graph.near(target.x, target.z, mode, 3)) { const p = this.beside(on, target, mode), leg = mode === 'car' ? [p, target] : await this.walk(p, target, g); if (leg) { end = on; last = mode === 'car' ? [] : leg.slice(1); break; } }
    if (!end) return direct && this.way(mode, direct, [], ''); const found = this.graph.route(starts, end, mode, heading); if (!found) return direct && this.way(mode, direct, [], '');
    const start = starts.find(s => s.on === found.from)!, { points, turns } = this.trace(start.leg.at(-1)!, found.from, found.legs, end, last[0] ?? target, mode), all = [...start.leg.slice(0, -1), ...points, ...last], way = this.way(mode, all, found.legs, found.legs.at(-1)!.edge.name, turns.map(t => ({ ...t, point: t.point + start.leg.length - 1 })));
    return direct && routeLength(direct) < way.length ? this.way(mode, direct, [], '') : way;
  }
  /** From the stop to the entrance, the way DropoffResolver has checked. */
  private toDoor(p: Place): Spot[] { const { drop: d, entrance: e } = p; if (gap(d, e) < 0.3) return []; const corner = { x: e.x, z: d.z }; return gap(corner, d) > 0.3 && gap(corner, e) > 0.3 ? [corner, e] : [e]; }
  private beside(on: OnRoad, to: Spot, mode: Mode): Spot { if (mode === 'car') return { x: on.x, z: on.z }; const away = on.away || 1, d = Math.min(on.away, aside({ edge: on.edge, forward: true }, mode)); return { x: on.x + (to.x - on.x) / away * d, z: on.z + (to.z - on.z) / away * d }; }

  /** The line one follows: cars in their right lane, people on the pavement of the side they are on, over to the other side at the last corner. */
  private trace(from: Spot, start: OnRoad, legs: readonly Leg[], end: OnRoad, to: Spot, mode: Mode): { points: Spot[]; turns: { kind: Turn; point: number; onto: string }[] } {
    const nodes = this.graph.nodes, line = legs.map((l, i) => { const a = nodes[l.forward ? l.edge.a : l.edge.b], b = nodes[l.forward ? l.edge.b : l.edge.a], p: Spot = i ? a : start, q: Spot = i === legs.length - 1 ? end : b, ux = (b.x - a.x) / l.edge.length, uz = (b.z - a.z) / l.edge.length; return { l, p, q, ux, uz }; });
    const sideOf = (k: number, p: Spot) => (p.x - line[k].p.x) * -line[k].uz + (p.z - line[k].p.z) * line[k].ux >= 0 ? 1 : -1, n = line.length - 1, first = mode === 'car' ? 1 : sideOf(0, from), last = mode === 'car' ? 1 : sideOf(n, to), off = line.map((s, k) => aside(s.l, mode) * (k === n && n > 0 ? last : first));
    const shift = (k: number, p: Spot): Spot => ({ x: p.x - line[k].uz * off[k], z: p.z + line[k].ux * off[k] }), points: Spot[] = [from, shift(0, start)], turns: { kind: Turn; point: number; onto: string }[] = [];
    for (let k = 0; k < n; k++) {
      const a = line[k], b = line[k + 1], cross = a.ux * b.uz - a.uz * b.ux, dot = a.ux * b.ux + a.uz * b.uz, node = b.p, angle = Math.atan2(cross, dot) * 180 / Math.PI, size = Math.abs(angle);
      if (Math.abs(cross) > 0.2) { // where the two shifted lines meet
        const s = (off[k + 1] - off[k] * dot) / cross; points.push({ x: node.x - a.uz * off[k] - a.ux * s, z: node.z + a.ux * off[k] - a.uz * s });
      } else { points.push(shift(k, node)); if (Math.abs(off[k] - off[k + 1]) > 0.05) points.push(shift(k + 1, node)); }
      const into = b.l.edge.kind === 'round', out = a.l.edge.kind === 'round', kind: Turn | null = into && out ? null : into ? 'round-in' : out ? 'round-out' : size > 150 ? 'uturn' : size > 60 ? angle > 0 ? 'right' : 'left' : size > 25 ? angle > 0 ? 'slight-right' : 'slight-left' : null; if (kind) turns.push({ kind, point: points.length - 1, onto: b.l.edge.name });
    }
    points.push(shift(n, end)); return { points, turns };
  }
  private way(mode: Mode, raw: Spot[], legs: readonly Leg[], onto: string, turns: { kind: Turn; point: number; onto: string }[] = []): Way {
    // Points that lie on one another would give the line no direction.
    const points: Spot[] = [], moved: number[] = []; for (const p of raw) { if (!points.length || gap(points.at(-1)!, p) > 0.05) points.push({ x: p.x, z: p.z }); moved.push(points.length - 1); } if (points.length === 1) points.push({ ...points[0], x: points[0].x + 0.06 });
    const along = [0]; for (let k = 1; k < points.length; k++) along.push(along[k - 1] + gap(points[k - 1], points[k])); const length = along.at(-1)!, end = points.at(-1)!, seconds = mode === 'foot' ? length / WALK : legs.reduce((s, l) => s + l.edge.length / l.edge.speed, 0) * Math.min(1, length / Math.max(1, legs.reduce((s, l) => s + l.edge.length, 0))) + turns.length * 4 + 5;
    return { mode, points, along, length, seconds, turns: [...turns.map(t => { const k = moved[t.point]; return { kind: t.kind, at: along[k], ...points[k], onto: t.onto }; }), { kind: 'arrive', at: length, ...end, onto }], roads: legs.map(l => l.edge.name).filter((r, i, all) => r !== all[i - 1]) };
  }
}
