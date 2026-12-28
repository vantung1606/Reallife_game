import { Mesh, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Pace } from '../src/game/pace';
import { byCover } from '../src/world/order';
import { Smith } from '../src/world/smith';

const drawn = (p: Pace, hz: number, seconds = 4) => { let n = 0; for (let k = 0; k < hz * (seconds + 2); k++) if (p.take(k / hz) && k >= hz * 2) n++; return n / seconds; };
describe('pictures a second', () => {
  it('are sixty on a phone with a fast screen', () => { expect(drawn(new Pace(0, true), 120)).toBeCloseTo(60, 0); expect(drawn(new Pace(0, true), 60)).toBeCloseTo(60, 0); expect(drawn(new Pace(0, true), 90)).toBeCloseTo(90, 0); });
  it('are as many as the screen shows elsewhere, and thirty when asked for', () => { expect(drawn(new Pace(0, false), 144)).toBeCloseTo(144, 0); expect(drawn(new Pace(30, true), 120)).toBeCloseTo(30, 0); });
});
describe('the order of drawing', () => {
  it('puts people first, then what stands up, then the ground, and near before far', () => {
    const item = (object: Mesh, renderOrder: number, z: number, id: number, shadow = false) => { object.castShadow = shadow; return { id, groupOrder: 0, renderOrder, z, material: { id: 1 }, object }; };
    const list = [item(new Mesh(), 8, 0, 1), item(new Mesh(), 0, 1, 2), item(new Mesh(), 0, 9, 3, true), item(new Mesh(), 0, 4, 4, true), item(new SkinnedMesh() as unknown as Mesh, 0, 20, 5, true)]; expect(list.sort(byCover as never).map(i => i.id)).toEqual([5, 4, 3, 2, 1]);
  });
});
describe('the smith', () => { it('says so when there are no workers, so that the house is built at once', () => { const s = new Smith(), lot = { code: 'x' } as never; expect(s.order(lot, 'k', lot)).toBe(false); expect(s.busy).toBe(false); expect(s.take()).toBeNull(); }); });
