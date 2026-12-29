import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { boundsOf, floorsOf } from '../src/build/plan';
import { riseAt } from '../src/world/floors';
import { STOREY } from '../src/world/home-interior';
import { buildRoom, type Room } from '../src/world/interior';
import { Porch } from '../src/world/porch';
import { rgb } from '../src/world/types';

function make4StoryRoom(floor: number, build: number): Room {
  const b = boundsOf(6);
  const floors = floorsOf(6);
  const by = floor === 0 ? 1 : floor + 1 < floors ? 0 : -1;
  return {
    style: 'cottage',
    name: `Tầng ${floor + 1}`,
    job: null,
    ...b,
    height: STOREY,
    front: 1,
    doorX: 0,
    items: [],
    stations: [],
    solids: [],
    partitions: [],
    doorways: [],
    level: 6,
    floor,
    floors,
    build,
    house: 0,
    flights: [[0.6, -5, 3.2, -4, 1, 3.2, 0.6, STOREY, by]],
  };
}

describe('4-storey house stairs & front door leaves', () => {
  it('supports seamless rise/descent on ground, middle (two-way), and top floors', () => {
    const r0 = make4StoryRoom(0, 5);
    const r1 = make4StoryRoom(1, 5);
    const r3 = make4StoryRoom(3, 5);

    expect(riseAt(r0, 3.0, -4.5)).toBeGreaterThan(0);
    expect(riseAt(r0, 0.8, -4.5)).toBeCloseTo(STOREY * (3.2 - 0.8) / 2.6, 5);

    // Middle floor ascending from foot (stairFrom = +1)
    expect(riseAt(r1, 3.0, -4.5, 1)).toBeCloseTo(STOREY * 0.2 / 2.6, 5);
    expect(riseAt(r1, 0.8, -4.5, 1)).toBeCloseTo(STOREY * 2.4 / 2.6, 5);

    // Middle floor descending from head (stairFrom = -1)
    expect(riseAt(r1, 0.8, -4.5, -1)).toBeCloseTo(-STOREY * 0.2 / 2.6, 5);
    expect(riseAt(r1, 3.0, -4.5, -1)).toBeCloseTo(-STOREY * 2.4 / 2.6, 5);

    // Top floor descending
    expect(riseAt(r3, 0.8, -4.5)).toBeLessThan(0);
    expect(riseAt(r3, 3.0, -4.5)).toBeCloseTo(-STOREY * 2.4 / 2.6, 5);
  });

  it('builds valid flush 3D geometry across all 4 floors of modern & villa homes', () => {
    for (const build of [0, 5]) {
      for (let floor = 0; floor < 4; floor++) {
        const room = make4StoryRoom(floor, build);
        const { shell, furniture } = buildRoom(room);
        const g = shell.build();
        const pos = g.getAttribute('position');
        expect(pos.count).toBeGreaterThan(0);
        for (let i = 0; i < pos.count; i++) {
          expect(Number.isFinite(pos.getX(i))).toBe(true);
          expect(Number.isFinite(pos.getY(i))).toBe(true);
          expect(Number.isFinite(pos.getZ(i))).toBe(true);
        }
        g.dispose();
        furniture.build().dispose();
      }
    }
  });

  it('builds ornate arched and square front door leaves cleanly', () => {
    const mat = new MeshStandardMaterial();
    for (const square of [false, true]) {
      const p = new Porch(0, 0, 1, rgb(0x8c5633), mat, 0, square);
      p.open = true;
      p.update(0.2);
      expect(p.swing).toBeGreaterThan(0);
      p.dispose();
    }
    mat.dispose();
  });
});

