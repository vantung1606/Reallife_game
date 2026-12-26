import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Builder } from '../src/world/builder';
import { bedAt, bedRow, bedsOf, beforeBed } from '../src/world/beds';
import { CROPS, hasCrop, plants, produce } from '../src/world/crops';
import { lookAt, type BedState } from '../src/world/gardens';
import { fences } from '../src/world/yard';
import { randomFrom, type Lot } from '../src/world/types';
import { lasting, wants } from '../src/ui/garden';

interface Sample { code: string; bounds: Lot['bounds']; facing: number; footprint: Lot['bounds']; middle: number; z: number; at: [number, number, number | null][] }
const samples = JSON.parse(readFileSync(new URL('./beds.json', import.meta.url), 'utf8')) as Sample[], lotOf = (s: Sample) => ({ code: s.code, bounds: s.bounds, building: { style: 'cottage', facing: s.facing, footprint: s.footprint, seed: 7 } }) as unknown as Lot;
const carrot = { code: 'ca_rot', name: 'Cà rốt', seconds: 720, moist: 480 }, bed = (grown: number, since: number, wet: number): BedState => [3, 0, 'ca_rot', grown, since, wet];

describe('the beds behind a house', () => {
  it('lie where the server says', () => {
    expect(samples.length).toBeGreaterThan(20); for (const s of samples) { const lot = lotOf(s), row = bedsOf(lot); expect(row.middle).toBeCloseTo(s.middle, 6); expect(row.z).toBeCloseTo(s.z, 6); for (const [x, z, k] of s.at) expect(bedAt(lot, x, z), `${s.code} ${x} ${z}`).toBe(k); }
  });
  it('are closed like a fence, and one can stand in front of each', () => {
    for (const s of samples) { const lot = lotOf(s); expect(fences(lot).at(-1)).toEqual(bedRow(lot)); for (let k = 0; k < 6; k++) { const at = beforeBed(lot, k); expect(bedAt(lot, at.x, at.z)).toBe(k); } }
  });
});

describe('a plant', () => {
  it('grows in moist soil only, by the same rule as on the server', () => {
    const dry = lookAt(bed(0, 0, 0), carrot, 9e6); expect(dry).toMatchObject({ part: 0, moist: 0, thirsty: true, ripe: false, stage: 0 }); const wet = bed(0, 0, 480_000);
    expect(lookAt(wet, carrot, 100_000)).toMatchObject({ left: 620, moist: 380, thirsty: false, stage: 0 }); expect(lookAt(wet, carrot, 241_000).thirsty).toBe(true); expect(lookAt(wet, carrot, 9e6)).toMatchObject({ left: 240, moist: 0, ripe: false, stage: 2 });
    expect(lookAt(bed(600, 0, 130_000), carrot, 0).thirsty).toBe(false); expect(lookAt(bed(600, 0, 130_000), carrot, 130_000)).toMatchObject({ ripe: true, stage: 3, part: 1, thirsty: false });
  });
  it('says in words what it needs', () => {
    expect(wants(null)).toBe('Đang trống'); expect(wants(lookAt(bed(0, 0, 0), carrot, 1))).toBe('Đất khô, cần tưới'); expect(wants(lookAt(bed(0, 0, 480_000), carrot, 0))).toBe('Còn 12 phút'); expect(wants(lookAt(bed(0, 0, 480_000), carrot, 300_000))).toBe('Nên tưới thêm'); expect(wants(lookAt(bed(720, 0, 0), carrot, 0))).toBe('Chín rồi');
    expect(lasting(20)).toBe('1 phút'); expect(lasting(3600)).toBe('1 giờ'); expect(lasting(5400)).toBe('1 giờ 30 phút');
  });
  it('has a model for every kind and stage that is not too heavy', () => {
    expect(CROPS).toHaveLength(10); expect(hasCrop('vang')).toBe(false);
    for (const code of CROPS) {
      const sizes = [0, 1, 2, 3].map(stage => { const b = new Builder(); plants({ b, random: randomFrom(3), s: 1, fine: true }, code, stage, 0, 0); const g = b.build(); expect(g.boundingBox!.min.y, code).toBeGreaterThan(-0.05); expect(Math.max(-g.boundingBox!.min.x, g.boundingBox!.max.x), code).toBeLessThan(1.5); return [b.triangles, g.boundingBox!.max.y] as const; });
      expect(sizes[3][0], code).toBeLessThan(6000); expect(sizes[3][1], code).toBeGreaterThan(sizes[0][1]); const light = new Builder(); plants({ b: light, random: randomFrom(3), s: 1, fine: false }, code, 3, 0, 0); expect(light.triangles, code).toBeLessThan(sizes[3][0]); const one = new Builder(); produce({ b: one, random: randomFrom(3), s: 1, fine: true }, code); expect(one.triangles, code).toBeGreaterThan(40);
    }
  });
});
