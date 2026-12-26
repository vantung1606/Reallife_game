import { expect, test } from 'vitest';
import { Collision, rayBox } from '../src/game/collision';
import { Prediction, STEP } from '../src/game/prediction';
import type { WorldMap } from '../src/world/types';

const house = { x0: 10, z0: -5, x1: 20, z1: 5 }, map = { lots: [{ building: { footprint: house } }, { starter: true, building: { footprint: { x0: 100, z0: 0, x1: 109, z1: 8 } } }], lakes: [], taxiStands: [], walls: [], limits: { x0: -36, z0: -400, x1: 2396, z1: 996 } } as unknown as WorldMap, speeds = [0, 1.5, 3.4, 5.8];
test('a body cannot enter a building from any side and leaves by the nearest one', () => {
  const c = new Collision(map); for (let a = 0; a < 6.28; a += 0.1) { const [x, z] = c.resolve(15 + Math.cos(a) * 4.9, Math.sin(a) * 4.9); expect(x > house.x0 && x < house.x1 && z > house.z0 && z < house.z1).toBe(false); }
  expect(c.resolve(10.1, 0)).toEqual([expect.closeTo(9.65), 0]); expect(c.resolve(-999, 5000)).toEqual([-36, 996]); expect(c.resolve(0, -999)[1]).toBe(-400);
});
test('an empty plot is open ground until its house stands', () => { const c = new Collision(map); expect(c.resolve(101, 4)).toEqual([101, 4]); c.add({ x0: 100, z0: 0, x1: 109, z1: 8 }); expect(c.resolve(101, 4)[0]).toBeCloseTo(99.65); });
test('a fence stops people, the gate and the drive let them in', () => {
  const lot = { bounds: { x0: 0, z0: 40, x1: 19, z1: 62 }, building: { style: 'cottage', facing: 1, footprint: { x0: 1.6, z0: 48.5, x1: 10.6, z1: 56.5 } } }, c = new Collision({ ...map, lots: [lot] } as unknown as WorldMap), enter = (x: number) => { let z = 63; for (let k = 0; k < 70; k++) [x, z] = c.resolve(x, z - 0.05); return z; };
  expect(enter(3)).toBeCloseTo(62); expect(enter(6.1)).toBeLessThan(60); expect(enter(14.8)).toBeLessThan(60); expect(enter(8.5)).toBeCloseTo(62);
});
test('nobody walks on the lake, but along the deck of a pier', () => {
  // The server sends water as walls in strips and leaves out what lies under a deck.
  const strips = Array.from({ length: 10 }, (_, k) => ({ x0: k === 5 ? 262 : 240, z0: -20 + k * 4, x1: 360, z1: -16 + k * 4 })), c = new Collision({ ...map, walls: strips } as WorldMap), reach = (z: number) => { let x = 230; for (let k = 0; k < 400; k++) [x] = c.resolve(x + 0.3, z); return x; };
  for (let z = -17; z < 17; z += 1.3) if (z < -0.5 || z > 4.5) expect(reach(z)).toBeCloseTo(239.65); expect(reach(2)).toBeCloseTo(261.65); let [x, z] = [255, 2]; for (let k = 0; k < 100; k++) [x, z] = c.resolve(x, z + 0.1); expect(x).toBe(255); expect(z).toBeCloseTo(3.65);
});
test('prediction needs no correction when the server applies the same inputs', () => {
  const c = new Collision(map), client = new Prediction(c, speeds), sent: { q: number; x: number; z: number; p: number }[] = []; client.place(0, 0); let sx = 0, sz = 0, applied = 0;
  for (let frame = 0; frame < 600; frame++) { client.update(1 / 60, { x: 0.8, z: 0.6 }, 3, i => sent.push(i)); if (frame % 6 === 5) { while (applied < sent.length - 3) { const i = sent[applied++], l = Math.hypot(i.x, i.z), s = speeds[i.p] * STEP / l; [sx, sz] = c.resolve(sx + i.x * s, sz + i.z * s); } if (applied) client.confirm(sent[applied - 1].q, sx, sz); } }
  expect(client.corrections).toBe(0); expect(Math.hypot(client.x, client.z)).toBeGreaterThan(20);
});
test('the server position wins, and the drawn position gets there smoothly', () => {
  const p = new Prediction(new Collision(map), speeds); p.place(0, 0); p.confirm(0, 1, 0); expect(p.x).toBe(1); expect(p.view.x).toBeLessThan(0.05); for (let i = 0; i < 60; i++) p.update(1 / 60, { x: 0, z: 0 }, 0, () => {}); expect(p.view.x).toBeCloseTo(1, 2);
  p.confirm(0, 50, 0); expect(p.view.x).toBeCloseTo(50, 1);   // too far to slide: jump
});
test('rays meet boxes only in front', () => { expect(rayBox({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, house, 0, 10)).toBeCloseTo(10); expect(rayBox({ x: 0, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, house, 0, 10)).toBe(Infinity); expect(rayBox({ x: 0, y: 11, z: 0 }, { x: 1, y: 0, z: 0 }, house, 0, 10)).toBe(Infinity); });
