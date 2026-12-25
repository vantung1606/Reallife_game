import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { begin, changedFloors, costOf, doorAt, draftOf, isChanged, move, moveWall, now, problemIn, putAway, removeWall, requestsFor, step, takeOut, withFloor, withPiece } from '../src/build/draft';
import { boundsOf, cut, problemOf, settle, spaceOf, type Placed, type Walls } from '../src/build/plan';
import { regions } from '../src/build/rooms';
import type { Catalogue, Home } from '../src/net/api';

const GROUND: Walls = { walls: [[-4.2, -0.2, 4.2, -0.2], [0.7, -3.7, 0.7, -0.26]], doors: [[-0.85, -0.2], [2.15, -0.2]] };
const home = { parcelId: 'p', level: 1, look: { wall: 0, roof: 0, door: 0, fence: 0, floorStyle: 0, roomColor: 0 }, plans: [GROUND], furniture: [{ id: 'a', code: 'chair', name: 'Ghế', referencePrice: 4000, parcelId: 'p', x: -3, z: 2, turn: 0, floor: 0, color: 1 }, { id: 'b', code: 'plant', name: 'Cây', referencePrice: 3000, parcelId: null, x: null, z: null, turn: null, floor: 0, color: 0 }] } as unknown as Home;
const catalogue: Catalogue = { levels: [], items: [{ code: 'chair', price: 4001 }, { code: 'plant', price: 3000 }, { code: 'sofa', price: 26000 }].map(i => ({ ...i, name: '', description: '', category: 'living' })), resalePercent: 50, prices: { wall: 1500, doorway: 3000, wallPaint: 4000, roofPaint: 6000, doorPaint: 2000, fence: 12000, floorCover: 10000, roomPaint: 5000 } };

test('drawings are judged as on the server', () => { const cases = JSON.parse(readFileSync(new URL('./plan.json', import.meta.url), 'utf8')) as (Walls & { level: number; floor: number; items: Placed[]; problem: string | null })[]; for (const c of cases) expect(problemOf(c.level, c.floor, c, c.items), JSON.stringify(c)).toBe(c.problem); });
test('a dragged piece stands flush with the wall it is close to and never leaves the house', () => {
  const sofa = settle(1, GROUND, { kind: 'sofa', x: -3.62, z: 1.33, turn: 1 }); expect(spaceOf(sofa).x0).toBeCloseTo(-4.2); const out = spaceOf(settle(1, GROUND, { kind: 'sofa', x: 50, z: -50, turn: 0 })), b = boundsOf(1); expect(out.x1).toBeCloseTo(b.x1); expect(out.z0).toBeCloseTo(b.z0);
  const inner = settle(1, GROUND, { kind: 'cabinet', x: -3, z: 0.2, turn: 0 }); expect(spaceOf(inner).z0).toBeCloseTo(-0.14); const picture = settle(1, GROUND, { kind: 'picture', x: -3, z: 0.4, turn: 3 }); expect(picture.turn).toBe(0); expect(problemOf(1, 0, GROUND, [picture])).toBeNull();
});
test('walls divide a floor into rooms, with or without doorways', () => { const b = boundsOf(1), rooms = (w: Walls) => { const c = cut(w); return regions([b.x0, b.z0, b.x1, b.z1], [...c.solid, ...c.open].map(q => [q.x0, q.z0, q.x1, q.z1] as const)); }; expect(rooms(GROUND)).toHaveLength(3); expect(rooms({ walls: [], doors: [] })).toHaveLength(1); expect(rooms({ walls: [[-1, -1, 1, -1]], doors: [] })).toHaveLength(1); });
test('a wall takes its doorways along, and they go with it', () => { const moved = moveWall(GROUND, 0, 0.5); expect(moved.walls[0]).toEqual([-4.2, 0.5, 4.2, 0.5]); expect(moved.doors).toEqual([[-0.85, 0.5], [2.15, 0.5]]); expect(removeWall(GROUND, 0).doors).toEqual([]); expect(removeWall(GROUND, 1).doors).toHaveLength(2); expect(doorAt([0, 0, 0.8, 0], 0.4, 0)).toBeNull(); expect(doorAt([0, 0, 3, 0], -5, 1)).toEqual([0.5, 0]); });
test('a drawing costs what the server will ask, and steps can be taken back', () => {
  const base = draftOf(home); expect(isChanged(base, base)).toBe(false); expect(base.stored.map(i => i.id)).toEqual(['b']);
  let s = begin(base); const chair = base.floors[0].items[0]; s = step(s, putAway(now(s), 0, chair, true)); s = step(s, withPiece(now(s), 0, { key: 'n', kind: 'sofa', x: -3, z: 2, turn: 0, color: 2 })); s = step(s, takeOut(now(s), 0, base.stored[0])); s = step(s, { ...now(s), look: { ...now(s).look, roof: 2 } }); s = step(s, withFloor(now(s), 0, { walls: [...GROUND.walls, [-4.2, 2, -2.2, 2]] }));
  expect(costOf(catalogue, base, now(s))).toEqual({ bought: 26000, walls: 3000, paint: 6000, sold: 2000, total: 33000 }); const [body] = requestsFor(catalogue, base, now(s)); expect(body.expectedCost).toBe(33000); expect(body.sell).toEqual(['a']); expect(body.items.map(i => i.id ?? i.code)).toEqual(['sofa', 'b']);
  expect(changedFloors(base, now(move(s, -1)))).toEqual([0]); for (let k = 0; k < 9; k++) s = move(s, -1); expect(now(s)).toBe(base); expect(now(move(s, 1)).sold).toHaveLength(1); expect(problemIn(1, base)).toBeNull();
});
