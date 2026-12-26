import { expect, test } from 'vitest';
import { back, forth, fresh, note, readKept } from '../src/city/drafts';
import { Pace, readCap } from '../src/game/pace';

test('one pull at a slider is one step back', () => {
  let t = fresh<number>(); t = note(t, 1, 'size', 1000); t = note(t, 2, 'size', 1100); t = note(t, 3, 'size', 1300); t = note(t, 4, 'floors', 1350); expect(t.past).toEqual([1, 4]);
  const a = back(t, 5)!; expect(a.plan).toBe(4); const b = back(a.trail, a.plan)!; expect(b.plan).toBe(1); expect(back(b.trail, b.plan)).toBeNull();
  const c = forth(b.trail, b.plan)!; expect(c.plan).toBe(4); expect(forth(c.trail, c.plan)!.plan).toBe(5); expect(note(c.trail, 4, 'size', 9000).future).toEqual([]);
});
test('a kept plan that is damaged is not used', () => {
  const at = { x0: 0, x1: 10, z0: 0, z1: 8 }; expect(readKept(JSON.stringify({ type: 'house', floors: 2, at }))).toEqual({ type: 'house', floors: 2, at });
  for (const bad of [null, '', '{', '[]', '{"type":"house"}', JSON.stringify({ type: 'house', floors: 2.5, at }), JSON.stringify({ type: 'house', floors: 2, at: { ...at, x1: -1 } }), JSON.stringify({ type: 'house', floors: 2, at: { ...at, x1: null } })]) expect(readKept(bad)).toBeNull();
});
test('the pace is held on screens of 60, 90 and 144 pictures a second, and after a pause', () => {
  for (const hz of [60, 90, 144]) { const p = new Pace(30); let n = 0; for (let i = 0; i < hz * 10; i++) if (p.take(5 + i / hz + (i % 3 - 1) * 0.0008)) n++; expect(n / 10, `${hz} Hz`).toBeGreaterThan(28.5); expect(n / 10, `${hz} Hz`).toBeLessThan(31); }
  const p = new Pace(30); p.take(1); expect(p.take(100)).toBe(true); expect(p.take(100.005)).toBe(false); expect(new Pace(0).take(0)).toBe(true);
  expect([readCap(null, true), readCap(null, false), readCap('0', true), readCap('30', false), readCap('x', false)]).toEqual([30, 0, 0, 30, 0]);
});
