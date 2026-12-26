import { describe, expect, it } from 'vitest';
import type { Rect, Waterway } from '../src/world/types';
import { band, cut, inWater, middle, outline, type Quad } from '../src/world/water';

const wave = (from: number, to: number, at: number, bend: number): [number, number][] => Array.from({ length: 61 }, (_, k) => [from + (to - from) * k / 60, at + bend * Math.sin(Math.PI * Math.max(0, k - 6) / 54) ** 2]);
const river: Waterway = { name: 'Sông', eastWest: true, line: wave(0, 600, 1040, 10), half: 28 }, stream: Waterway = { name: 'Suối', eastWest: false, line: wave(1040, 1600, 300, 12), half: 4 }, map = { waters: [river, stream] };
const area = (r: Rect) => (r.x1 - r.x0) * (r.z1 - r.z0), size = (q: Quad) => { let s = 0; q.forEach((p, i) => { const n = q[(i + 1) % 4]; s += p[0] * n[1] - n[0] * p[1]; }); return -s / 2; };
const inside = (q: Quad, x: number, z: number) => q.every((p, i) => { const n = q[(i + 1) % 4]; return (n[0] - p[0]) * (z - p[1]) - (n[1] - p[1]) * (x - p[0]) <= 1e-9; });

describe('water cut out of the ground', () => {
  const r = { x0: 8, x1: 592, z0: 852, z1: 1580 }, c = cut(r, map);
  it('leaves ground everywhere except in the water, once', () => {
    let wrong = 0; for (let x = 9.317; x < 591; x += 3.713) for (let z = 853.129; z < 1579; z += 3.307) { const n = c.whole.filter(({ r }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1).length + c.strips.filter(s => inside(s.quad, x, z)).length; if (n !== (inWater(map, x, z) ? 0 : 1)) wrong++; }
    expect(wrong).toBe(0);
  });
  it('faces up and covers the right area', () => { for (const s of c.strips) expect(size(s.quad)).toBeGreaterThan(0); const dry = c.whole.reduce((n, w) => n + area(w.r), 0) + c.strips.reduce((n, s) => n + size(s.quad), 0), wet = 584 * 56 + (1580 - 1068) * 8; expect(Math.abs(area(r) - dry - wet)).toBeLessThan(area(r) * 0.001); });
  it('does nothing far from the water', () => { const far = { x0: 8, x1: 592, z0: 100, z1: 400 }; expect(cut(far, map)).toEqual({ whole: [{ r: far, wet: {} }], strips: [] }); expect(cut(far, {})).toEqual({ whole: [{ r: far, wet: {} }], strips: [] }); });
  it('keeps square corners at the water', () => { const o = outline({ x0: 0, x1: 10, z0: 0, z1: 10 }, { s: true }, 4, 6); expect(o).toContainEqual([10, 10]); expect(o).toContainEqual([0, 10]); expect(o).not.toContainEqual([0, 0]); });
  it('knows the middle between and beyond its points', () => { expect(middle(river, -50)).toBe(1040); expect(middle(river, 5)).toBeCloseTo(1040); const [a, b] = band(river); expect(a).toBeCloseTo(1009); expect(b).toBeCloseTo(1081, 0); });
});
