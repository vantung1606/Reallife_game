import { expect, test } from 'vitest';
import { findRoute, routeLength, type Ground, type Spot } from '../src/game/route';

const limits = { x0: -100, z0: -100, x1: 100, z1: 100 }, now = async () => {};
/** A wall along x = 0 with a gap, and a street along z = 40. */
const wall = (gap: number): Ground => ({ blocked: (x, z) => Math.abs(x) < 1 && Math.abs(z - gap) > 2, cost: () => 1 });
const free = (way: Spot[], g: Ground) => way.slice(1).every((b, i) => { const a = way[i]; for (let k = 1; k < 100; k++) if (g.blocked(a.x + (b.x - a.x) * k / 100, a.z + (b.z - a.z) * k / 100)) return false; return true; });

test('goes straight where nothing is in the way', async () => { const way = (await findRoute({ x: -30, z: 5 }, { x: 40, z: -12 }, { blocked: () => false, cost: () => 1 }, limits, now))!; expect(routeLength(way)).toBeLessThan(Math.hypot(70, 17) * 1.05); expect(way.length).toBeLessThan(5); });
test('finds the gap in a wall and never touches it', async () => { const g = wall(30), way = (await findRoute({ x: -20, z: 0 }, { x: 20, z: 0 }, g, limits, now))!; expect(free(way, g)).toBe(true); expect(way.at(-1)).toEqual({ x: 20, z: 0 }); expect(routeLength(way)).toBeGreaterThan(70); });
test('there is no way through a closed wall', async () => { expect(await findRoute({ x: -20, z: 0 }, { x: 20, z: 0 }, { blocked: x => Math.abs(x) < 1, cost: () => 1 }, limits, now)).toBeNull(); });
test('crosses a street rather than walking along it', async () => { const g: Ground = { blocked: () => false, cost: (_, z) => (Math.abs(z) < 5 ? 4 : 1) }, way = (await findRoute({ x: -60, z: -8 }, { x: 60, z: 8 }, g, limits, now))!; let on = 0; for (let k = 1; k < way.length; k++) for (let i = 0; i < 100; i++) { const a = way[k - 1], b = way[k]; if (Math.abs(a.z + (b.z - a.z) * i / 100) < 5) on += Math.hypot(b.x - a.x, b.z - a.z) / 100; } expect(on).toBeLessThan(30); });
