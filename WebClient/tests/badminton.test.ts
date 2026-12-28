import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Flight, groundOf } from '../src/badminton/flight';
import { offTrack, openLawn, PARK, parkPlanting, trackLine, type ParkPlan } from '../src/park/plan';
import { gunzipSync } from 'node:zlib';

interface Sample { p: [number, number, number]; v: [number, number, number]; netted: boolean; lasts: number; at: number[][] }
describe('badminton', () => {
  it('works out the same flights as the server', () => { for (const s of JSON.parse(readFileSync(new URL('./badminton.json', import.meta.url), 'utf8')) as Sample[]) { const f = new Flight(s.p, s.v); expect(f.netted).toBe(s.netted); expect(f.lasts).toBeCloseTo(s.lasts, 3); [0.1, 0.3, f.lasts].forEach((t, i) => f.at(t).forEach((v, k) => expect(v).toBeCloseTo(s.at[i][k], 3))); } });
  it('keeps everybody on their own half, and for a service in the right court', () => { for (const side of [0, 1] as const) { const r = groundOf(side, 'rally', 0, 1); expect(Math.sign(r.z0 + r.z1)).toBe(side ? 1 : -1); expect(r.z0 * r.z1).toBeGreaterThan(0); } const a = groundOf(0, 'serve', 0, -1), b = groundOf(1, 'serve', 0, -1); expect(a.x1).toBeLessThan(0); expect(b.x0).toBeGreaterThan(0); expect(Math.abs(a.z1)).toBeGreaterThan(PARK.short); });
});
describe('the park', () => {
  const raw = JSON.parse(gunzipSync(readFileSync(new URL('./city.json.gz', import.meta.url))).toString()), park = (raw.map ?? raw).park as ParkPlan;
  it('has the size of a court by the laws', () => { expect(PARK.courtX * 2).toBeCloseTo(6.1); expect(PARK.courtZ * 2).toBeCloseTo(13.4); expect(PARK.single * 2).toBeCloseTo(5.18); });
  it('plants trees only where there is room', () => { const trees = parkPlanting(park).trees; expect(trees.length).toBeGreaterThan(40); for (const t of trees) { expect(openLawn(park, t.x, t.z, 0.2)).toBe(true); expect(offTrack(park, t.x, t.z)).toBeGreaterThan(PARK.track); } });
  it('knows its track', () => { const line = trackLine(park); let long = 0; line.forEach(([x, z], i) => { expect(offTrack(park, x, z)).toBeLessThan(0.05); const [a, b] = line[(i + 1) % line.length]; long += Math.hypot(a - x, b - z); }); expect(long).toBeCloseTo(park.lap, -1); });
});
