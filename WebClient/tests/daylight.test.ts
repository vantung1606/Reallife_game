import { expect, test } from 'vitest';
import { cityMinute, clockText, daylight } from '../src/world/daylight';

test('a city day lasts 48 real minutes', () => { const t = 1_800_000_000_000; expect(cityMinute(t + 48 * 60_000)).toBeCloseTo(cityMinute(t), 6); expect((cityMinute(t + 1000) - cityMinute(t) + 1440) % 1440).toBeCloseTo(0.5, 6); expect(clockText(605.9)).toBe('10:05'); expect(clockText(1439.99)).toBe('23:59'); });
test('lamps burn at night only, and light never jumps', () => {
  expect(daylight(12 * 60).night).toBe(0); expect(daylight(0).night).toBe(1); expect(daylight(12 * 60).lightPower).toBeCloseTo(3.4);
  const flat = (m: number) => { const d = daylight(m % 1440); return [...d.sun, ...d.zenith, ...d.haze, ...d.skyFill, d.lightPower / 3.4, d.night, d.lit, d.fillPower]; };
  for (let m = 0; m < 1440; m++) { const a = flat(m), b = flat(m + 1); a.forEach((v, i) => { expect(Number.isFinite(v)).toBe(true); expect(Math.abs(v - b[i]), `value ${i} at minute ${m}`).toBeLessThan(0.06); }); }
});
test('the shadow light changes direction only while it is dark', () => { for (let m = 0; m < 1440; m++) { const a = daylight(m), b = daylight((m + 1) % 1440), turn = a.light.reduce((s, v, i) => s + v * b.light[i], 0); if (turn < 0.99) expect(Math.max(a.lightPower, b.lightPower)).toBeLessThan(0.05); } });
