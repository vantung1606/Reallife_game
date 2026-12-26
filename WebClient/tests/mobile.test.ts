import { expect, test } from 'vitest';
import { applyFilter, FILTERS } from '../src/game/filters';
import { readMix } from '../src/game/audio';
import { DEFAULT_CONTROLS, readControls } from '../src/game/controls';
import { DEFAULT_SCREEN, readScreen, tapFills } from '../src/game/screen-choice';
import { frontOf } from '../src/game/pick';
import type { Lot } from '../src/world/types';

test('filters leave white white and black dark, and mono takes all colour', () => {
  for (const f of FILTERS) { if (!f.matrix) continue; expect(f.matrix).toHaveLength(20); const d = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]); applyFilter(d, f.matrix); expect(Math.min(d[0], d[1], d[2]), f.id).toBeGreaterThan(210); expect(Math.max(d[4], d[5], d[6]), f.id).toBeLessThan(20); expect(d[3]).toBe(255); }
  const d = new Uint8ClampedArray([200, 40, 90, 255]); applyFilter(d, FILTERS.find(f => f.id === 'mono')!.matrix!); expect(d[0]).toBe(d[1]); expect(d[1]).toBe(d[2]);
});
test('damaged sound settings are repaired', () => { expect(readMix('nonsense')).toEqual({ music: 1, ambience: 1, effects: 1 }); expect(readMix('{"music":0.3,"ambience":9,"effects":"loud"}')).toEqual({ music: 0.3, ambience: 1, effects: 1 }); });
test('moved buttons are kept for each way of holding the phone, and nonsense is dropped', () => {
  expect(readControls(null).moved).toEqual({ upright: {}, lying: {} }); const c = readControls('{"moved":{"upright":{"stick":[0.1,-0.2],"dock":[5,0],"x":[0,0]},"lying":3}}'); expect(c.moved).toEqual({ upright: { stick: [0.1, -0.2] }, lying: {} }); expect({ ...c, moved: DEFAULT_CONTROLS.moved }).toEqual(DEFAULT_CONTROLS);
});
test('a walk to a building ends before its door', () => { const lot = (facing: number) => ({ bounds: { x0: 0, x1: 20, z0: 0, z1: 30 }, building: { footprint: { x0: 4, x1: 16, z0: 8, z1: 20 }, facing } }) as unknown as Lot; expect(frontOf(lot(1))).toEqual({ x: 10, z: 21.6 }); expect(frontOf(lot(-1))).toEqual({ x: 10, z: 6.4 }); expect(frontOf({ ...lot(1), building: null })).toEqual({ x: 10, z: 15 }); });
const TAP = { choice: DEFAULT_SCREEN, finger: true, able: true, full: false, left: false, typing: false };
test('a tap on a phone brings the whole screen', () => expect(tapFills(TAP)).toBe(true));
test.each([['a mouse', { finger: false }], ['a browser without it', { able: false }], ['being there already', { full: true }], ['a player who closed it', { left: true }], ['a field being filled in', { typing: true }], ['a player who switched it off', { choice: { full: false, lying: true } }]])('the whole screen stays away for %s', (_, change) => expect(tapFills({ ...TAP, ...change })).toBe(false));
test('damaged screen settings are repaired', () => { for (const bad of ['{', null, '7']) expect(readScreen(bad)).toEqual(DEFAULT_SCREEN); expect(readScreen('{"full":false}')).toEqual({ full: false, lying: true }); });
