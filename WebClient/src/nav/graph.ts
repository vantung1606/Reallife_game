import { MAIN_WIDTH, type WorldMap } from '../world/types';

export type RoadKind = 'avenue' | 'street' | 'lane' | 'path' | 'round';
export type Mode = 'foot' | 'car';
export interface RoadNode { id: number; x: number; z: number; /** The roads that meet here. */ roads: number[] }
/** A stretch of road between two junctions. */
export interface RoadEdge { id: number; name: string; a: number; b: number; length: number; kind: RoadKind; width: number; lanes: number; /** Metres a second a car may drive. */ speed: number; /** 1: only from a to b, -1: only from b to a, 0: both ways. */ oneWay: 0 | 1 | -1; /** false while nobody gets through. */ open: boolean }
/** A stretch in the direction it is travelled. */
export interface Leg { edge: RoadEdge; forward: boolean }
/** A place on a road: metres from the node a. */
export interface OnRoad { edge: RoadEdge; at: number; x: number; z: number; /** From the place asked about to the middle of the road. */ away: number }
const SPEED: Record<RoadKind, number> = { avenue: 13.9, street: 11.1, lane: 5.6, path: 2, round: 8.3 };

/** The streets of the city as junctions and the stretches between them, from the same roads the server's traffic drives on. */
export class RoadGraph {
  constructor(readonly nodes: RoadNode[], readonly edges: RoadEdge[]) {}
  static build(): Builder { return new Builder(); }

  /** Streets run from avenue to avenue; lanes that players opened between two streets are for walking. */
  static of(map: Pick<WorldMap, 'roads' | 'lots' | 'farm'>): RoadGraph {
    const g = new Builder(), avenues = map.roads.filter(r => r.x0 === r.x1).sort((a, b) => a.x0 - b.x0), across = map.roads.filter(r => r.z0 === r.z1), rows = avenues.map(() => new Set<number>());
    const halves = map.lots.filter(l => l.grounds?.style === 'lane'), row = (street: string) => across.find(r => r.name === street)?.z0, lanes = halves.flatMap(a => halves.filter(b => a !== b && a.grounds!.footprint.x0 === b.grounds!.footprint.x0 && a.grounds!.footprint.z1 === b.grounds!.footprint.z0).map(b => ({ x: (a.grounds!.footprint.x0 + a.grounds!.footprint.x1) / 2, z0: row(a.street)!, z1: row(b.street)! })));
    for (let c = 0; c + 1 < avenues.length; c++) {
      const x0 = avenues[c].x0, x1 = avenues[c + 1].x0, middle = (x0 + x1) / 2;
      for (const r of across.filter((q, i) => q.x0 < middle && q.x1 > middle && across.findIndex(o => o.z0 === q.z0 && o.x0 < middle && o.x1 > middle) === i)) {
        rows[c].add(r.z0); rows[c + 1].add(r.z0); const stops = [x0, ...lanes.filter(l => l.x > x0 && l.x < x1 && (l.z0 === r.z0 || l.z1 === r.z0)).map(l => l.x).sort((a, b) => a - b), x1];
        for (let k = 1; k < stops.length; k++) g.road(r.name, stops[k - 1], r.z0, stops[k], r.z0, r.width >= MAIN_WIDTH ? 'street' : 'lane', r.width);
      }
    }
    // The lanes of the farm land. The widest leads through the gate to the first avenue. The name boards stand beside them, so for people the lanes count as narrower than they are.
    if (map.farm && avenues.length) {
      const flat = map.farm.lanes.filter(l => l.x1 - l.x0 > l.z1 - l.z0), up = map.farm.lanes.filter(l => !flat.includes(l)), mid = (a: number, b: number) => (a + b) / 2, wide = (w: number) => Math.min(9.9, w - 4), main = flat.reduce((a, b) => (b.z1 - b.z0 > a.z1 - a.z0 ? b : a)), door = mid(main.z0, main.z1); rows[0].add(door);
      for (const l of flat) { const z = mid(l.z0, l.z1), stops = [...new Set([...up.map(u => mid(u.x0, u.x1)), ...(l === main ? [avenues[0].x0] : [])])].sort((a, b) => a - b); for (let k = 1; k < stops.length; k++) g.road(l === main ? 'Đường Nông Trại' : 'Lối nông trại', stops[k - 1], z, stops[k], z, l === main ? 'street' : 'lane', wide(l.z1 - l.z0)); }
      for (const u of up) { const x = mid(u.x0, u.x1), stops = flat.map(l => mid(l.z0, l.z1)).sort((a, b) => a - b); for (let k = 1; k < stops.length; k++) g.road('Lối nông trại', x, stops[k - 1], x, stops[k], 'lane', wide(u.x1 - u.x0)); }
    }
    avenues.forEach((r, c) => { const stops = [...new Set([Math.min(r.z0, r.z1), ...rows[c], Math.max(r.z0, r.z1)])].sort((a, b) => a - b); for (let k = 1; k < stops.length; k++) g.road(r.name, r.x0, stops[k - 1], r.x0, stops[k], 'avenue', r.width); });
    for (const l of lanes) g.road('Lối đi bộ', l.x, l.z0, l.x, l.z1, 'path', 3); return g.done();
  }

  /** The roads nearest to a place, counted from their kerbs. */
  near(x: number, z: number, mode: Mode, most = 4, reach = Infinity): OnRoad[] {
    const list: (OnRoad & { kerb: number })[] = [];
    for (const edge of this.edges) {
      if (!edge.open || mode === 'car' && edge.kind === 'path') continue; const a = this.nodes[edge.a], b = this.nodes[edge.b], t = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (edge.length * edge.length || 1))), px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t, away = Math.hypot(x - px, z - pz);
      if (away <= reach) list.push({ edge, at: t * edge.length, x: px, z: pz, away, kerb: Math.max(0, away - edge.width / 2) });
    }
    return list.sort((a, b) => a.kerb - b.kerb || a.away - b.away).slice(0, most);
  }

  /** What a stretch costs, in seconds: the way itself, and for cars how fast it can be driven. */
  private static price(e: RoadEdge, metres: number, mode: Mode) { return mode === 'car' ? metres / e.speed : metres / WALK; }

  /**
   * The cheapest way from one of the starts to the goal, stretch by stretch (A*). extra: seconds to reach each start.
   * heading: the direction a car stands in; to turn round costs time, and so does every corner.
   */
  route(starts: readonly { on: OnRoad; extra: number }[], goal: OnRoad, mode: Mode, heading: number | null = null): { from: OnRoad; legs: Leg[]; seconds: number } | null {
    const top = mode === 'car' ? SPEED.avenue : WALK, end = (e: RoadEdge, forward: boolean) => this.nodes[forward ? e.b : e.a], guess = (n: RoadNode) => Math.hypot(goal.x - n.x, goal.z - n.z) / top;
    const may = (e: RoadEdge, forward: boolean) => e.open && (mode === 'foot' || e.kind !== 'path' && (e.oneWay === 0 || (e.oneWay === 1) === forward));
    const best = new Map<number, number>(), back = new Map<number, number>(), first = new Map<number, OnRoad>(), heap = new Heap(), key = (e: RoadEdge, forward: boolean) => e.id * 2 + (forward ? 1 : 0); let done: { cost: number; last: number | null; leg: Leg; from: OnRoad } | null = null;
    const turned = (e: RoadEdge, forward: boolean) => { if (heading === null || mode === 'foot') return 0; const a = this.nodes[e.a], b = this.nodes[e.b], s = forward ? 1 : -1; return (Math.sin(heading) * (b.x - a.x) + Math.cos(heading) * (b.z - a.z)) * s < -0.3 * e.length ? 9 : 0; };
    const finish = (cost: number, last: number | null, leg: Leg, from: OnRoad) => { if (!done || cost < done.cost) done = { cost, last, leg, from }; };
    for (const { on, extra } of starts) for (const forward of [true, false]) {
      const e = on.edge; if (!may(e, forward)) continue; const cost = extra + turned(e, forward);
      if (e === goal.edge && (forward ? goal.at >= on.at : goal.at <= on.at)) finish(cost + RoadGraph.price(e, Math.abs(goal.at - on.at), mode), null, { edge: e, forward }, on);
      const k = key(e, forward), c = cost + RoadGraph.price(e, forward ? e.length - on.at : on.at, mode); if (c < (best.get(k) ?? Infinity)) { best.set(k, c); first.set(k, on); back.delete(k); heap.put(k, c + guess(end(e, forward))); }
    }
    const closed = new Set<number>();
    for (let k = heap.take(); k !== undefined; k = heap.take()) {
      if (closed.has(k)) continue; closed.add(k); const e = this.edges[k >> 1], forward = (k & 1) === 1, node = end(e, forward), cost = best.get(k)!; if (done && cost + guess(node) >= (done as { cost: number }).cost) break; const from = this.nodes[forward ? e.a : e.b], ux = (node.x - from.x) / e.length, uz = (node.z - from.z) / e.length;
      for (const id of node.roads) {
        const n = this.edges[id], on = n.a === node.id; if (n === e || !may(n, on)) continue; const to = end(n, on), straight = (ux * (to.x - node.x) + uz * (to.z - node.z)) / n.length, corner = straight > 0.9 ? 0.5 : mode === 'car' ? 4 : 2, c = cost + corner;
        if (n === goal.edge) { let first = k; while (back.has(first)) first = back.get(first)!; finish(c + RoadGraph.price(n, on ? goal.at : n.length - goal.at, mode), k, { edge: n, forward: on }, this.edges[first >> 1] && first !== undefined ? firstOf(first) : goal); }
        const j = key(n, on), v = c + RoadGraph.price(n, n.length, mode); if (v < (best.get(j) ?? Infinity) && !closed.has(j)) { best.set(j, v); back.set(j, k); heap.put(j, v + guess(to)); }
      }
    }
    function firstOf(k: number) { return first.get(k)!; }
    if (!done) return null; const { cost, last, leg, from } = done as { cost: number; last: number | null; leg: Leg; from: OnRoad }, legs = [leg]; for (let k = last ?? undefined; k !== undefined; k = back.get(k)) legs.push({ edge: this.edges[k >> 1], forward: (k & 1) === 1 }); return { from, legs: legs.reverse(), seconds: cost };
  }
}
/** Metres a second somebody walks who has somewhere to go. */
export const WALK = 3.4;

/** Puts a road network together, stretch by stretch; stretches that end at the same place meet there. */
export class Builder {
  private readonly nodes: RoadNode[] = []; private readonly edges: RoadEdge[] = []; private readonly known = new Map<string, number>();
  private node(x: number, z: number) { const k = `${x.toFixed(1)},${z.toFixed(1)}`; let id = this.known.get(k); if (id === undefined) { id = this.nodes.length; this.nodes.push({ id, x, z, roads: [] }); this.known.set(k, id); } return id; }
  road(name: string, x0: number, z0: number, x1: number, z1: number, kind: RoadKind = 'street', width = 10, oneWay: 0 | 1 | -1 = 0) {
    const length = Math.hypot(x1 - x0, z1 - z0); if (length < 0.5) return this; const a = this.node(x0, z0), b = this.node(x1, z1), id = this.edges.length;
    this.edges.push({ id, name, a, b, length, kind, width, lanes: kind === 'avenue' ? 4 : kind === 'street' ? 2 : 1, speed: SPEED[kind], oneWay, open: true }); this.nodes[a].roads.push(id); this.nodes[b].roads.push(id); return this;
  }
  done() { return new RoadGraph(this.nodes, this.edges); }
}
class Heap {
  private readonly keys: number[] = []; private readonly ranks: number[] = [];
  put(key: number, rank: number) { let k = this.keys.length; this.keys.push(key); this.ranks.push(rank); while (k) { const up = (k - 1) >> 1; if (this.ranks[up] <= rank) break; this.keys[k] = this.keys[up]; this.ranks[k] = this.ranks[up]; k = up; } this.keys[k] = key; this.ranks[k] = rank; }
  take(): number | undefined { const { keys, ranks } = this, top = keys[0]; if (!keys.length) return undefined; const key = keys.pop()!, rank = ranks.pop()!; if (keys.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= keys.length) break; if (c + 1 < keys.length && ranks[c + 1] < ranks[c]) c++; if (ranks[c] >= rank) break; keys[k] = keys[c]; ranks[k] = ranks[c]; k = c; } keys[k] = key; ranks[k] = rank; } return top; }
}
