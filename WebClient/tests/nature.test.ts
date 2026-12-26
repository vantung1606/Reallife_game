import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { Lawns } from '../src/world/streets';
import { TREES, treeModels } from '../src/world/trees';

test('trees: every kind has a trunk, a full crown and cheaper distant shapes', async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public${url}`))); const models = await treeModels({ value: 0 }); vi.unstubAllGlobals(); expect(models).toHaveLength(TREES.length);
  models.forEach(({ levels }, kind) => {
    const name = TREES[kind], count = levels.map(g => g.index!.count / 3);
    for (const g of levels) {
      const p = g.attributes.position, leafy = g.attributes.leafy, quarters = new Set<number>(); let lowest = Infinity;
      for (let i = 0; i < p.count; i++) { expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i)), name).toBe(true); if (leafy.getX(i) > 0) { lowest = Math.min(lowest, p.getY(i)); quarters.add((p.getX(i) > 0 ? 1 : 0) + (p.getZ(i) > 0 ? 2 : 0)); } }
      // The trunk stands in the ground, people walk under the crown, and leaves surround the trunk on all sides.
      expect(g.boundingBox!.min.y, name).toBeLessThan(0.01); expect(lowest, name).toBeGreaterThan(1.9); expect(quarters.size, name).toBe(4); expect(g.boundingBox!.max.y, name).toBeLessThan(14);
    }
    expect(count[0], name).toBeLessThan(8000); expect(count[1], name).toBeLessThan(count[0] / 2); expect(count[2], name).toBeLessThan(count[1] / 2);
  });
});

test('lawns: later areas lie on top, and round ponds stay clear', () => {
  const lawns = new Lawns(); lawns.grow({ x0: 0, x1: 100, z0: 0, z1: 100 }, 0.2); lawns.cover({ x0: 10, x1: 20, z0: 10, z1: 20 }); lawns.pond({ name: '', x: 60, z: 60, rx: 5, rz: 5 });
  const at = lawns.around(50, 50, 80)!; expect(at(5, 5)).toBe(0.2); expect(at(15, 15)).toBe(-1); expect(at(60, 60)).toBe(-1); expect(at(69, 69)).toBe(0.2); expect(at(-1, 50)).toBe(-1);
  expect(lawns.around(500, 500, 20)).toBeNull();
});
