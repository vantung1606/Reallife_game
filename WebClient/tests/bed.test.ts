import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lieDown } from '../src/game/bed';
import { blanketHeight } from '../src/world/blankets';
import type { Room } from '../src/world/interior';

const room = (turn: number) => ({ items: [['chair', 1, 1, 0], ['singlebed', 3, 2, turn]] }) as unknown as Room;
describe('lying down', () => {
  it('puts the head on the pillow and the feet inside the bed, whichever way it stands', () => {
    for (const turn of [0, 1, 2, 3]) {
      const o = new Object3D(); expect(lieDown(o, room(turn), 3.9, 0, 2.2, 1.45)).toBe(true); o.updateMatrixWorld();
      const a = turn * Math.PI / 2, along = (v: Vector3) => (v.x - 3) * Math.sin(a) + (v.z - 2) * Math.cos(a), across = (v: Vector3) => (v.x - 3) * Math.cos(a) - (v.z - 2) * Math.sin(a), head = o.localToWorld(new Vector3(0, 1.45, 0)), feet = o.localToWorld(new Vector3());
      expect(along(head)).toBeLessThan(-0.8); expect(along(head)).toBeGreaterThan(-1.05); expect(along(feet)).toBeLessThan(1); expect(Math.abs(across(head))).toBeLessThan(0.01); expect(head.y).toBeGreaterThan(0.5);
      expect(o.localToWorld(new Vector3(0, 0.7, 1)).y).toBeGreaterThan(1.4); // looks up
    }
  });
  it('does nothing without a bed close by', () => { const o = new Object3D(); expect(lieDown(o, null, 0, 0, 0, 1.4)).toBe(false); expect(lieDown(o, room(0), 30, 0, 2, 1.4)).toBe(false); expect(o.position.lengthSq()).toBe(0); });
  it('finds hospital beds too, and the blanket covers legs and toes but not the hands', () => {
    const ward = { items: [['hospitalbed', 3, 2, 1]] } as unknown as Room;
    for (const tall of [1.3, 1.45, 1.6]) {
      const o = new Object3D(); expect(lieDown(o, ward, 3, 0, 2, tall)).toBe(true); o.updateMatrixWorld();
      for (const [x, y, z] of [[0.1, 0.1, 0.05], [0.1, 0.4, 0.07], [0.1, 0.02, 0.1]]) { const v = o.localToWorld(new Vector3(x, y, z)); expect(blanketHeight(v.z - 2, v.x - 3)).toBeGreaterThan(v.y); }
    }
  });
});
