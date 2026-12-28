import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Collision } from '../src/game/collision';
import { walkingGround } from '../src/game/pick';
import type { Spot } from '../src/game/route';
import { RoadGraph } from '../src/nav/graph';
import { Navigator, say, type NavState } from '../src/nav/navigator';
import { PlaceRegistry } from '../src/nav/places';
import { RoutePlanner, type Goal, type Way } from '../src/nav/planner';
import type { WorldMap } from '../src/world/types';

/** The city as the server sends it, with the entrances and stops it found. */
const city = JSON.parse(gunzipSync(readFileSync(new URL('./city.json.gz', import.meta.url))).toString()) as { map: WorldMap; places: { id: string }[] }, map = city.map, solid = new Collision(map), ground = walkingGround(map, (x, z, r) => solid.resolve(x, z, r)), now = async () => {};
const places = new PlaceRegistry(map, async () => city.places as never), planner = new RoutePlanner(map, ground, l => places.find(l.parcelId), now); await places.ready(); const all = [...places.all], goal = (p: (typeof all)[number]): Goal => ({ ...p.entrance, place: p });
/** Where a line goes through something, every 30 cm. */
const hits = (w: Way) => { const out: string[] = []; for (let k = 1; k < w.points.length; k++) { const a = w.points[k - 1], b = w.points[k], n = Math.ceil((w.along[k] - w.along[k - 1]) / 0.3); for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, [rx, rz] = solid.resolve(x, z, 0.3); if (Math.abs(rx - x) + Math.abs(rz - z) > 1e-6) out.push(`${x.toFixed(1)},${z.toFixed(1)}`); } } return out; };
const strange = (w: Way, own: (string | undefined)[]) => { for (let d = 0; d < w.length; d += 1) { const k = Math.max(1, w.along.findIndex(q => q >= d)), a = w.points[k - 1], b = w.points[k], t = (d - w.along[k - 1]) / (w.along[k] - w.along[k - 1]), l = planner.lotAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t); if (l && l.kind !== 'park' && !l.grounds && !own.includes(l.parcelId)) return `${l.number} ${l.street}`; } return ''; };
const random = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(7);

describe('ways through the real city', () => {
  it('lead on foot to every entrance, through no wall and over nobody\'s land', async () => {
    const bad: string[] = []; for (const to of all) { const from = all[Math.floor(random() * all.length)], w = await planner.plan(from.drop, goal(to), 'foot'); if (!w) { bad.push(`${places.name(to)}: none`); continue; } const h = hits(w), s = strange(w, [from.id, to.id]), end = w.points.at(-1)!; if (h.length) bad.push(`${places.name(from)} > ${places.name(to)}: ${h.length} at ${h[0]}`); if (s) bad.push(`${places.name(to)}: over ${s}`); if (Math.hypot(end.x - to.entrance.x, end.z - to.entrance.z) > 0.1) bad.push(`${places.name(to)}: ends elsewhere`); } expect(bad).toEqual([]);
  }, 60000);
  it('lead cars along the roads to the stop of the taxis', async () => {
    const bad: string[] = []; for (const to of all.filter(p => p.access === 'road')) { const from = all[Math.floor(random() * all.length)], road = planner.graph.near(from.drop.x, from.drop.z, 'car', 1)[0], w = await planner.plan(road, goal(to), 'car', 0); if (!w) { bad.push(`${places.name(to)}: none`); continue; } if (hits(w).length) bad.push(`${places.name(to)}: ${hits(w)[0]}`); if (strange(w, [])) bad.push(`${places.name(to)}: over ${strange(w, [])}`); const end = w.points.at(-1)!; if (Math.hypot(end.x - to.drop.x, end.z - to.drop.z) > 0.1) bad.push(`${places.name(to)}: not at the stop`);
      for (const p of w.points.slice(1, -1)) if (!map.roads.some(r => r.x0 === r.x1 ? Math.abs(p.x - r.x0) <= r.width / 2 && p.z >= r.z0 - 1 && p.z <= r.z1 + 1 : Math.abs(p.z - r.z0) <= r.width / 2 && p.x >= r.x0 - 1 && p.x <= r.x1 + 1) && !map.farm?.lanes.some(l => p.x >= l.x0 - 20 && p.x <= l.x1 + 20 && p.z >= l.z0 && p.z <= l.z1)) bad.push(`${places.name(to)}: off the road`); } expect(bad).toEqual([]);
  }, 60000);
  it('come out of a yard behind a house', async () => { const l = map.lots.find(q => q.building?.style === 'cottage' && !q.starter)!, b = l.bounds, back = { x: (b.x0 + b.x1) / 2, z: l.building!.facing > 0 ? b.z0 + 2.6 : b.z1 - 2.6 }, w = await planner.plan(back, goal(places.find(all.find(p => p.kind === 'hospital')!.id)!), 'foot'); expect(w).not.toBeNull(); expect(hits(w!)).toEqual([]); });
  it('names the turn at the corner one stands near, and does not cut it', async () => { const to = all.find(p => places.address(p).includes('Kỹ Sư'))!, w = (await planner.plan({ x: 26, z: 100 }, goal(to), 'foot'))!; expect(w.turns.length).toBeGreaterThan(2); expect(w.turns[0].kind).toBe('left'); expect(w.turns[0].at).toBeLessThan(70); });
  it('all streets hang together', () => { const g = planner.graph, seen = new Set([0]), next = [0]; while (next.length) for (const e of g.nodes[next.pop()!].roads.map(i => g.edges[i])) for (const n of [e.a, e.b]) if (!seen.has(n)) { seen.add(n); next.push(n); } expect(seen.size).toBe(g.nodes.length); });
  it('are found fast enough to look again while walking', async () => { const from = all[0].drop, far = [...all].sort((a, b) => Math.hypot(b.drop.x - from.x, b.drop.z - from.z) - Math.hypot(a.drop.x - from.x, a.drop.z - from.z))[0], t = performance.now(); for (let k = 0; k < 50; k++) await planner.plan(from, goal(far), 'foot'); const each = (performance.now() - t) / 50; console.log(`     one search ${each.toFixed(2)} ms`); expect(each).toBeLessThan(20); });
});

/** Four streets round a square with a roundabout in the east, and a street for one direction only. */
const small = () => RoadGraph.build().road('Bắc', 0, 0, 100, 0).road('Đông', 100, 0, 100, 100).road('Nam', 0, 100, 100, 100).road('Tây', 0, 0, 0, 100, 'street', 10, 1).done();
const on = (g: RoadGraph, x: number, z: number) => g.near(x, z, 'car', 1)[0];
describe('the road graph', () => {
  it('respects one-way streets with a car but not on foot', () => { const g = small(), down = g.route([{ on: on(g, 0, 20), extra: 0 }], on(g, 0, 80), 'car')!, up = g.route([{ on: on(g, 0, 80), extra: 0 }], on(g, 0, 20), 'car')!; expect(down.legs.map(l => l.edge.name)).toEqual(['Tây']); expect(up.legs.map(l => l.edge.name)).toEqual(['Tây', 'Nam', 'Đông', 'Bắc', 'Tây']); expect(g.route([{ on: on(g, 0, 80), extra: 0 }], on(g, 0, 20), 'foot')!.legs).toHaveLength(1); });
  it('goes round a closed road, and says when there is no way', () => { const g = small(), a = on(g, 50, 0), b = on(g, 50, 100); g.edges[1].open = false; expect(g.route([{ on: a, extra: 0 }], b, 'foot')!.legs.map(l => l.edge.name)).toEqual(['Bắc', 'Tây', 'Nam']); expect(g.route([{ on: a, extra: 0 }], b, 'car')).not.toBeNull(); g.edges[3].open = false; expect(g.route([{ on: a, extra: 0 }], b, 'foot')).toBeNull(); });
  it('takes the fast road when it is only a little longer', () => { const g = RoadGraph.build().road('Ngõ', 0, 0, 200, 0, 'lane', 7).road('Lên', 0, 0, 0, 30, 'avenue', 16).road('Đại lộ', 0, 30, 200, 30, 'avenue', 16).road('Xuống', 200, 0, 200, 30, 'avenue', 16).done(), way = (m: 'car' | 'foot') => g.route([{ on: g.near(1, 0, m, 1)[0], extra: 0 }], g.near(199, 0, m, 1)[0], m)!.legs.length; expect(way('foot')).toBe(1); expect(way('car')).toBeGreaterThan(1); });
});

const open = { blocked: () => false, cost: () => 1 }, bare = (roads: WorldMap['roads']) => new RoutePlanner({ roads, lots: [], limits: { x0: -500, z0: -500, x1: 500, z1: 500 } } as unknown as WorldMap, open, undefined, now);
describe('turns', () => {
  const grid = bare([{ name: 'A', x0: 0, z0: -200, x1: 0, z1: 200, width: 16 }, { name: 'B', x0: 200, z0: -200, x1: 200, z1: 200, width: 16 }, { name: 'Phố Trên', x0: -20, z0: -100, x1: 220, z1: -100, width: 14 }, { name: 'Phố Dưới', x0: -20, z0: 100, x1: 220, z1: 100, width: 14 }]);
  it('right and left as a driver sees them', async () => { const w = (await grid.plan({ x: 4, z: 180 }, { x: 196, z: 180, place: null }, 'car', Math.PI))!; expect(w.turns.map(t => t.kind)).toEqual(['right', 'right', 'arrive']); const back = (await grid.plan({ x: 204, z: 180 }, { x: 4, z: 180, place: null }, 'car', Math.PI))!; expect(back.turns.map(t => t.kind)).toEqual(['left', 'left', 'arrive']); expect(w.turns[0].onto).toBe('Phố Dưới'); });
  it('drives on the right side of the road', async () => { const w = (await grid.plan({ x: 4, z: 180 }, { x: 196, z: 180, place: null }, 'car', Math.PI))!, up = w.points.filter(p => p.z < 170 && p.z > 110 || p.x < 20 && p.x > 1); for (const p of up) expect(p.x).toBeGreaterThan(0); expect(w.points.filter(p => p.x > 20 && p.x < 180).every(p => p.z > 100)).toBe(true); });
  it('are announced only when they are near, and by their distance', () => { const t = { kind: 'right' as const, at: 0, x: 0, z: 0, onto: 'Phố Dưới' }; expect(say(t, 230, 'Chợ')).toEqual({ text: 'Đi thẳng 230 m', sign: 'straight' }); expect(say(t, 98, 'Chợ').text).toBe('Còn 100 m: chuẩn bị rẽ phải'); expect(say(t, 50, 'Chợ').text).toBe('Còn 50 m: rẽ phải vào Phố Dưới'); expect(say(t, 9, 'Chợ').text).toBe('Đến giao lộ: rẽ phải vào Phố Dưới'); });
  it('into a roundabout and out of it', async () => { const p = bare([]); p.graph = RoadGraph.build().road('Vào', -100, 0, -20, 0).road('Vòng', -20, 0, 0, 20, 'round', 8, 1).road('Vòng', 0, 20, 20, 0, 'round', 8, 1).road('Vòng', 20, 0, 0, -20, 'round', 8, 1).road('Vòng', 0, -20, -20, 0, 'round', 8, 1).road('Ra', 20, 0, 100, 0).done(); const w = (await p.plan({ x: -90, z: 2 }, { x: 90, z: 2, place: null }, 'car', Math.PI / 2))!; expect(w.turns.map(t => t.kind)).toEqual(['round-in', 'round-out', 'arrive']); expect(w.points.some(q => q.z > 10)).toBe(true); });
});

describe('leading the player', () => {
  const setup = () => { const told: (NavState | null)[] = []; let there = 0, plans = 0; const p = bare([{ name: 'A', x0: 0, z0: -200, x1: 0, z1: 200, width: 16 }, { name: 'B', x0: 200, z0: -200, x1: 200, z1: 200, width: 16 }, { name: 'T', x0: -20, z0: -100, x1: 220, z1: -100, width: 14 }, { name: 'D', x0: -20, z0: 100, x1: 220, z1: 100, width: 14 }]), n = new Navigator({ plan: (...a) => { plans++; return p.plan(...a); } }, s => told.push(s), () => {}, () => there++); return { n, told, get there() { return there; }, get plans() { return plans; } }; };
  const go = async (n: Navigator, at: Spot, t: number, mode: 'foot' | 'car' = 'foot') => { n.update(t, at, mode, 0); for (let k = 0; k < 6; k++) await new Promise(r => setTimeout(r)); };
  it('looks once, counts down, and arrives', async () => { const s = setup(); s.n.aim({ label: 'Chợ', x: 211, z: 0, place: null }); let t = 0; await go(s.n, { x: 11, z: 0 }, t); const w = s.n.way!; expect(w).not.toBeNull(); let last = Infinity; for (let d = 0; d <= w.length && s.n.way; d += 1.5) { await go(s.n, s.n.point(d), t += 0.3); if (s.n.state) { expect(s.n.state.left).toBeLessThanOrEqual(last); last = s.n.state.left; } } expect(s.plans).toBe(1); expect(s.there).toBe(1); expect(s.n.goal).toBeNull(); });
  it('looks again after leaving the way, but not in every picture', async () => { const s = setup(); s.n.aim({ label: 'Chợ', x: 211, z: 0, place: null }); await go(s.n, { x: 11, z: 0 }, 0); const before = s.n.way, wrong = before!.points[1].z < 0 || before!.points[2].z < 0 ? 1 : -1; let t = 0; for (let k = 0; k < 40; k++) await go(s.n, { x: 11, z: wrong * k * 2 }, t += 0.1); expect(s.n.way).not.toBe(before); expect(s.plans).toBeGreaterThan(1); expect(s.plans).toBeLessThanOrEqual(3); });
  it('begins anew after a taxi ride and in a car', async () => { const s = setup(); s.n.aim({ label: 'Chợ', x: 211, z: 0, place: null }); await go(s.n, { x: 11, z: 0 }, 0); const long = s.n.way!.length; await go(s.n, { x: 211, z: 80 }, 1); expect(s.n.way!.length).toBeLessThan(long / 2); await go(s.n, { x: 204, z: 80 }, 2, 'car'); expect(s.n.way!.mode).toBe('car'); });
});

describe('places', () => {
  it('a taxi and the way finder mean the same door', () => { for (const l of map.lots) { const p = places.at((l.bounds.x0 + l.bounds.x1) / 2, (l.bounds.z0 + l.bounds.z1) / 2)!; expect(p.id).toBe(l.parcelId); const b = l.building; if (b && !l.starter) expect(b.facing > 0 ? p.drop.z > b.footprint.z1 : p.drop.z < b.footprint.z0).toBe(true); } });
  it('are asked for once, and again when something was built', async () => { let asked = 0; const r = new PlaceRegistry(map, async () => { asked++; return []; }); await Promise.all([r.ready(), r.ready()]); await r.ready(); expect(asked).toBe(1); r.outdate(); await r.ready(); expect(asked).toBe(2); });
});
