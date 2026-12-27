import { expect, it } from 'vitest';
import { waitAtLight } from '../src/game/crossing';
import { signalAt } from '../src/world/traffic';
const roads = [{ name: 'a', x0: 580, z0: -250, x1: 580, z1: 1580, width: 16 }, { name: 'b', x0: -40, z0: 115, x1: 600, z1: 115, width: 14 }];
it('waits at the kerb while cars may drive, and goes when they stand', () => {
  const kerb = { x: 580 - 9, z: 115 + 9 }, east = { x: 1, z: 0 }; let waits = 0, longest = 0, run = 0;
  for (let s = 0; s < 80; s += 0.5) { const w = waitAtLight(roads, s / 2, kerb, east); if (signalAt(s / 2, 580, 115, false) !== 2) expect(w).toBe(true); run = w ? run + 0.5 : 0; longest = Math.max(longest, run); waits += w ? 1 : 0; }
  expect(waits).toBeGreaterThan(0); expect(waits).toBeLessThan(160); expect(longest).toBeLessThan(26);
});
it('lets people leave the road, walk beside it, and cross where there are no lights', () => {
  for (let s = 0; s < 40; s++) { const m = s / 2; expect(waitAtLight(roads, m, { x: 571, z: 124 }, { x: -1, z: 0 })).toBe(false); expect(waitAtLight(roads, m, { x: 571, z: 124 }, { x: 0, z: 1 })).toBe(false); expect(waitAtLight(roads, m, { x: 580, z: 124 }, { x: 1, z: 0 })).toBe(false); expect(waitAtLight(roads, m, { x: 571, z: 300 }, { x: 1, z: 0 })).toBe(false); }
});
