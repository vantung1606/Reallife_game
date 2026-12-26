import { expect, test } from 'vitest';
import { DEFAULT_CONTROLS, inStickZone, readControls, RING, stickAt } from '../src/game/controls';

test('damaged or strange settings fall back or are pulled into range', () => {
  expect(readControls('{')).toEqual(DEFAULT_CONTROLS); expect(readControls(null)).toEqual(DEFAULT_CONTROLS);
  expect(readControls('{"stick":99,"size":"big","mirror":true,"solid":-1}')).toEqual({ ...DEFAULT_CONTROLS, stick: 1.8, mirror: true, solid: 0.4 });
});
test('a resting thumb does not move the player; further away means faster', () => {
  expect(stickAt(3, 4, 1, 1).pace).toBe(0); expect(stickAt(RING * 0.4, 0, 1, 1).pace).toBe(1); expect(stickAt(0, -RING, 1, 1).pace).toBe(2); expect(stickAt(0, -RING * 2, 1, 1).pace).toBe(3);
});
test('the knob never leaves the ring and keeps its direction', () => { const s = stickAt(300, 400, 1.2, 1); expect(Math.hypot(s.dx, s.dy)).toBeCloseTo(RING * 1.2); expect(s.dx / s.dy).toBeCloseTo(0.75); expect(Math.hypot(s.x, s.z)).toBeCloseTo(1); });
test('a sensitive stick needs less travel', () => { expect(stickAt(RING * 0.4, 0, 1, 1.8).pace).toBe(2); });
test('the stick lives in the lower corner on the chosen side', () => {
  expect(inStickZone(60, 700, 390, 844, false)).toBe(true); expect(inStickZone(60, 200, 390, 844, false)).toBe(false); expect(inStickZone(330, 700, 390, 844, false)).toBe(false); expect(inStickZone(330, 700, 390, 844, true)).toBe(true); expect(inStickZone(400, 300, 844, 390, false)).toBe(false);
});
