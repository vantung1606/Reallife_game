import { expect, test } from 'vitest';
import { buildLot } from '../src/world/buildings';
import type { Lot } from '../src/world/types';

const SIZES: Record<string, [number, number, number[]][]> = { tower: [[36, 22, [8, 15, 22]]], shophouse: [[43, 24, [4, 6]], [36, 42, [6]], [27, 25, [2]]], house: [[21, 17, [1, 2, 4]], [10, 8, [1]]], apartment: [[38, 17, [9, 18]], [16, 12, [3, 5]]], hotel: [[30, 20, [5, 8]], [18, 13, [1, 2, 3]]], civic: [[41, 24, [3, 4]]], hospital: [[42, 24, [7]]], school: [[43, 18, [4]], [53, 24, [4]]], mall: [[45, 29, [4]], [45, 50, [4]]], casino: [[35, 25, [4]], [39, 38, [3]]], industrial: [[41, 26, [1, 2]]], cottage: [[9, 8, [1]]] };
const lot = (style: string, w: number, d: number, floors: number, seed: number, facing: number): Lot => ({ parcelId: '', code: 't', kind: 'private', name: null, number: '1', street: '', zone: '', ward: 0, bounds: { x0: -4, z0: -8, x1: w + 4, z1: d + 8 }, building: { style, footprint: { x0: 0, z0: 0, x1: w, z1: d }, floors, seed, facing } });

for (const [style, sizes] of Object.entries(SIZES)) test(`${style}: valid geometry in both levels of detail`, () => {
  for (const [w, d, floors] of sizes) for (const f of floors) for (let seed = 1; seed < 25; seed++) for (const near of [true, false]) {
    const b = buildLot(lot(style, w, d, f, seed * 7919, seed % 2 ? 1 : -1), near), g = b.build(), p = g.attributes.position.array;
    let sum = 0; for (let i = 0; i < p.length; i++) sum += p[i];   // one bad number makes the sum bad
    expect(Number.isFinite(sum), `${style} ${w}x${d} floors ${f} seed ${seed} near ${near}`).toBe(true);
    expect(g.boundingBox!.min.y).toBeGreaterThan(-0.2);
    expect(b.triangles).toBeLessThan(near ? 130_000 : 6_000);
    // Porches and balconies may overhang a little; walls may not leave the plot the server uses for collision.
    expect(g.boundingBox!.max.x).toBeLessThan(w / 2 + 4.6); expect(g.boundingBox!.max.z).toBeLessThan(d / 2 + 8.5);
  }
}, 20_000);
