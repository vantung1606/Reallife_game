import { expect, test } from 'vitest';
import { Autopilot, type Going } from '../src/game/autopilot';
import type { Spot } from '../src/game/route';

const limits = { x0: -100, z0: -100, x1: 100, z1: 100 };
/** Walks with the pilot at jogging speed; wall says where one cannot stand. */
async function walk(pilot: Autopilot, at: Spot, wall: (x: number, z: number) => boolean, seconds: number) { for (let t = 0; t < seconds && pilot.active; t += 0.05) { const d = pilot.steer(0.05, at); if (d) { const x = at.x + d.x * 0.17, z = at.z + d.z * 0.17; if (!wall(x, z)) { at.x = x; at.z = z; } } if (!(Math.round(t * 20) % 10)) await new Promise(r => setTimeout(r)); } return at; }

test('arrives, says so once, and counts the metres down', async () => {
  const told: (Going | null)[] = [], pilot = new Autopilot({ blocked: (x, z) => Math.abs(x) < 1 && z < 10, cost: () => 1 }, limits, g => told.push(g), () => {}); let there = 0;
  await pilot.go({ x: -20, z: 0 }, { x: 20, z: 0 }, 'Nhà', 0.8, () => there++); const at = await walk(pilot, { x: -20, z: 0 }, (x, z) => Math.abs(x) < 1 && z < 10, 60);
  expect(Math.hypot(at.x - 20, at.z)).toBeLessThan(0.9); expect(there).toBe(1); expect(told.at(-1)).toBeNull(); const left = told.filter(g => g).map(g => g!.left); expect(left.at(-1)).toBeLessThan(3);
});
test('gives up when the way stays shut, and stops when told to', async () => {
  let lost = ''; const pilot = new Autopilot({ blocked: () => false, cost: () => 1 }, limits, () => {}, l => { lost = l; }); await pilot.go({ x: 0, z: 0 }, { x: 30, z: 0 }, 'Chợ'); await walk(pilot, { x: 0, z: 0 }, x => x > 5, 40); expect(lost).toBe('Chợ'); expect(pilot.active).toBe(false);
  await pilot.go({ x: 0, z: 0 }, { x: 30, z: 0 }, 'Chợ'); pilot.stop(); expect(pilot.steer(0.05, { x: 0, z: 0 })).toBeNull();
});
