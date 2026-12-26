import { expect, test } from 'vitest';
import { suggest } from '../src/city/planner';
import { BUILDING_TYPES, problemOf } from '../src/city/rules';
import { Collision } from '../src/game/collision';
import { buildLot } from '../src/world/buildings';
import { avenue, craneOf, laneArea, planting, SITE_FENCE, stageOf } from '../src/world/sites';
import type { BuildingInfo, Lot, SiteInfo, WorldMap } from '../src/world/types';

const plan = (style: string, floors: number, facing = 1): BuildingInfo => ({ style, floors, seed: 5, facing, footprint: { x0: 108, x1: 132, z0: 115, z1: 135 } });
const lot = (more: Partial<Lot>): Lot => ({ parcelId: 'a', code: 'A', kind: 'lot', name: null, number: '1', street: 'S', zone: 'C1', ward: 0, bounds: { x0: 100, x1: 140, z0: 95, z1: 141 }, building: null, ...more }), site = (p: BuildingInfo): SiteInfo => ({ type: 'office', plan: p, start: 1000, end: 2000 });
const map = (l: Lot) => ({ lots: [l], lakes: [], taxiStands: [], walls: [], limits: { x0: 0, x1: 300, z0: 0, z1: 300 } }) as unknown as WorldMap;

test('work goes from earth to frame to a finished shell and never backwards', () => {
  const s = site(plan('tower', 24)), order = ['dig', 'frame', 'shell']; let last = -1, floors = 0; for (let t = 900; t <= 2100; t += 10) { const q = stageOf(s, t), n = order.indexOf(q.phase); expect(n).toBeGreaterThanOrEqual(last); expect(q.floors).toBeGreaterThanOrEqual(floors); last = n; floors = q.floors; } expect([last, floors]).toEqual([2, 24]);
  expect(new Set(Array.from({ length: 1000 }, (_, k) => JSON.stringify(stageOf(s, 1000 + k)))).size).toBeLessThanOrEqual(12); expect(stageOf(site(plan('garden', 0)), 1990).phase).toBe('dig'); expect(craneOf(plan('house', 3))).toBeNull(); expect(craneOf(plan('tower', 12))).not.toBeNull();
});
test("every kind of building site and garden can be drawn, near and far", { timeout: 20000 }, () => {
  for (const t of BUILDING_TYPES) for (const near of [true, false]) for (const facing of [1, -1]) {
    const p = plan(t.style, t.minFloors, facing); for (const at of [1050, 1500, 1900]) { const b = buildLot(lot({ site: site(p), made: true }), near, stageOf(site(p), at)); expect(b.triangles).toBeGreaterThan(20); expect(b.triangles).toBeLessThan(260000); }
    expect(buildLot(lot(t.style === 'garden' ? { grounds: p, made: true } : { building: p, made: true }), near).triangles).toBeGreaterThan(20);
  }
});
test('the fence of the work is solid, and gone when the building stands', () => {
  const p = plan('house', 3), l = lot({ site: site(p) }), c = new Collision(map(l)), at = p.footprint, [x] = c.resolve(at.x0 - SITE_FENCE + 0.05, 125); expect(x).toBeCloseTo(at.x0 - SITE_FENCE - 0.35, 5);
  Object.assign(l, { site: null, building: p }); c.house(l); expect(c.resolve(at.x0 - SITE_FENCE + 0.05, 125)[0]).toBeCloseTo(at.x0 - SITE_FENCE + 0.05, 5); expect(c.resolve(at.x0 + 0.1, 125)[0]).toBeCloseTo(at.x0 - 0.35, 5); Object.assign(l, { building: null, grounds: plan('garden', 0) }); c.house(l); expect(c.resolve(120, 125)).toEqual([120, 125]);
});
test('a garden keeps its paths free of trees', () => { const p = planting(plan('garden', 0)); expect(p.benches).toHaveLength(4); expect(p.trees.length).toBeGreaterThan(3); for (const t of p.trees) expect(Math.min(Math.abs(t.x - 120), Math.abs(t.z - 125))).toBeGreaterThan(2.7); });
test('a lane reaches the kerb, can be walked and driven on, and its trees stand beside it', () => {
  for (const facing of [1, -1]) {
    const p: BuildingInfo = { style: 'lane', floors: 0, seed: 4, facing, footprint: facing > 0 ? { x0: 114, x1: 126, z0: 40, z1: 141 } : { x0: 114, x1: 126, z0: 95, z1: 200 } }, l = lot({ grounds: p, made: true, mouth: 9 }), a = laneArea(l, p); expect(facing > 0 ? a.z1 : a.z0).toBe(facing > 0 ? 150 : 86);
    for (const near of [true, false]) { const g = buildLot(l, near).build(), q = g.attributes.position; let low = 9, high = -9, far = -9; for (let k = 0; k < q.count; k++) { const x = q.getX(k), y = q.getY(k); if (Math.abs(x) < 3.71) { low = Math.min(low, y); high = Math.max(high, y); } far = Math.max(far, q.getZ(k)); } expect(high).toBeLessThan(0.16); expect(low).toBeCloseTo(-0.14, 5); expect(far).toBeCloseTo((p.footprint.z1 - p.footprint.z0) / 2 + 9.8, 3); }
    const s = avenue(p); expect(s.trees.length).toBeGreaterThan(12); for (const t of [...s.trees, ...s.lamps, ...s.benches]) expect(Math.abs(t.x - 120)).toBeGreaterThan(5.9); const c = new Collision(map(l)); expect(c.resolve(120, 120)).toEqual([120, 120]);
  }
});
test('the first plan the table offers keeps the rules whenever the plot is large enough', () => {
  for (const t of BUILDING_TYPES) for (const code of t.zones) for (const facing of [1, -1]) { const plot = { bounds: { x0: 0, z0: 0, x1: 50, z1: 60 }, facing, street: 14 }, zone = { code, maxFloors: Math.max(4, t.minFloors), coverage: 60 }, p = suggest(plot, zone, t); expect(problemOf(plot, zone, t, p.at, p.floors), `${t.code} ${code}`).toBeNull(); }
});
