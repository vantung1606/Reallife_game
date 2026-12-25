import { expect, test } from 'vitest';
import { Lawns } from '../src/world/streets';
import { growTree, SPECIES } from '../src/world/trees';

test('trees: every kind has a trunk, a full crown and cheaper distant shapes', () => {
  for (const s of SPECIES) {
    const t = growTree(s), g = t.near.build(), p = g.attributes.position.array; let sum = 0; for (let i = 0; i < p.length; i++) sum += p[i];
    expect(Number.isFinite(sum)).toBe(true); expect(g.boundingBox!.min.y).toBeLessThan(0);
    // People walk under the crown, and leaves surround the trunk on all sides.
    expect(Math.min(...t.twigs.map(l => l.at[1]))).toBeGreaterThan(2); const quarters = new Set(t.twigs.map(l => (l.at[0] > 0 ? 1 : 0) + (l.at[2] > 0 ? 2 : 0))); expect(quarters.size).toBe(4); expect(t.twigs.length).toBeGreaterThan(120);
    expect(t.near.triangles).toBeLessThan(12_000); expect(t.mid.triangles).toBeLessThan(t.near.triangles / 3); expect(t.far.triangles).toBeLessThan(60);
  }
});

test('lawns: later areas lie on top, and round ponds stay clear', () => {
  const lawns = new Lawns(); lawns.grow({ x0: 0, x1: 100, z0: 0, z1: 100 }, 0.2); lawns.cover({ x0: 10, x1: 20, z0: 10, z1: 20 }); lawns.pond({ name: '', x: 60, z: 60, rx: 5, rz: 5 });
  const at = lawns.around(50, 50, 80)!; expect(at(5, 5)).toBe(0.2); expect(at(15, 15)).toBe(-1); expect(at(60, 60)).toBe(-1); expect(at(69, 69)).toBe(0.2); expect(at(-1, 50)).toBe(-1);
  expect(lawns.around(500, 500, 20)).toBeNull();
});
