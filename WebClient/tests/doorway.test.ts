import { describe, expect, it } from 'vitest';
import { Doorway } from '../src/world/doorway';
import type { Room } from '../src/world/interior';

const room = (front: number) => ({ x0: 6, x1: 14, z0: front > 0 ? 12 : 20.3, z1: front > 0 ? 19.7 : 28, front, doorX: 10 }) as unknown as Room;
const street = { resolve: (): [number, number] => [-1, -1] }, inside = { resolve: (): [number, number] => [1, 1] }, door = new Doorway(room(1), street, inside), back = new Doorway(room(-1), street, inside);

describe('the open front door', () => {
  // The same table as in DoorwayTests.cs.
  it.each([[10, 20.2, 10, 20.4, 10, 20.2], [10.7, 20.2, 10.6, 20.4, 10.585, 20.2], [10.55, 19.8, 10.36, 19.8, 10.36, 19.8], [9.2, 19.5, 9.4, 19.6, 9.34, 19.5]])('keeps steps between its sides: %d %d', (x, z, fx, fz, wx, wz) => {
    const a = door.through(x, z, fx, fz)!; expect(a[0]).toBeCloseTo(wx, 6); expect(a[1]).toBeCloseTo(wz, 6); const b = back.through(x, 40 - z, fx, 40 - fz)!; expect(b[0]).toBeCloseTo(wx, 6); expect(b[1]).toBeCloseTo(40 - wz, 6);
  });
  it('leaves everything else to the walls', () => { for (const [x, z, fx, fz] of [[12, 20.2, 12, 20.4], [10, 20.36, 10, 20.5], [10, 19.39, 10, 19.5], [11.2, 20.1, 11.2, 20.36]]) expect(door.through(x, z, fx, fz)).toBeNull(); expect(door.resolve(10, 15)).toEqual([1, 1]); expect(door.resolve(10, 22)).toEqual([-1, -1]); expect(door.step(12, 20.1, 12, 20.3)).toEqual([-1, -1]); });
  it('blocks crossing while shut and lets steps through only once opened', () => {
    door.open = false;
    expect(door.step(10, 20.2, 10, 20.4)).toEqual([-1, -1]);
    expect(door.step(10, 19.5, 10, 19.4)).toEqual([1, 1]);
    door.open = true;
    expect(door.step(10, 20.2, 10, 20.4)).toEqual([10, 20.2]);
    door.open = false;
  });
});
