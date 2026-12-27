import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { Driving, roomFor, step, type CarState } from '../src/game/driving';

const SUV = { length: 4.6, width: 1.88, top: 16, pull: 2.8 }, start: CarState = { x: 0, z: 0, yaw: 0, speed: 0, steer: 0 }, round = (n: number) => Math.round(n * 1000) / 1000;
const walls = (x: number, z: number, r: number): [number, number] => [Math.min(x, 30 - r), Math.min(40 - r, Math.max(-20 + r, z))];
test('client and server calculate the same drive', () => {
  // Written by DrivenCarScript in the server's tests, which checks its own result against the same file.
  const wanted: number[][] = JSON.parse(readFileSync(new URL('./drive.json', import.meta.url), 'utf8')); let c = start; const path: number[][] = [];
  for (let i = 0; i < 1200; i++) { const phase = Math.floor(i / 60) % 6; c = step(c, i < 600 ? SUV : { ...SUV, grip: 0.75 }, { steer: round(Math.sin(i * 0.031)), pedal: [1, 1, 0.4, -1, -0.6, 0][phase], hand: phase === 5 && i % 60 > 40 }, i % 400 > 380 ? 0.5 : 1000, walls); if (i % 50 === 49) path.push([c.x, c.z, c.yaw, c.speed, c.steer]); }
  path.forEach((p, i) => p.forEach((v, k) => expect(v).toBeCloseTo(wanted[i][k], 4)));
});
test('the car stops before somebody in the way', () => { let c = start; const people = [{ x: 0.5, z: 30 }]; for (let i = 0; i < 400; i++) c = step(c, SUV, { steer: 0, pedal: 1, hand: false }, roomFor(c, SUV, people, false), (x, z) => [x, z]); expect(30 - c.z - SUV.length / 2).toBeGreaterThan(0.3); expect(c.speed).toBeLessThan(0.05); });
test('answers that agree change nothing; a different one is corrected smoothly', () => {
  const open = (x: number, z: number): [number, number] => [x, z], d = new Driving(start, SUV, open, () => []), sent: { q: number; x: number; z: number; p: number }[] = []; let q = 0; let server = start; const answers = new Map<number, CarState>();
  for (let f = 0; f < 300; f++) { d.update(1 / 60, () => ({ steer: 0.3, pedal: 1, hand: false }), () => ++q, i => { sent.push(i); server = step(server, SUV, { steer: i.x, pedal: i.z, hand: i.p === 2 }, 1000, open); answers.set(i.q, server); }); const late = q - 4; if (late > 0 && f % 6 === 0) d.confirm(late, answers.get(late)!); }
  expect(d.corrections).toBe(0); expect(d.view.speed).toBeGreaterThan(5);
  const seen = d.view; d.confirm(q, { ...server, x: server.x + 1 }); expect(d.corrections).toBe(1); expect(Math.abs(d.view.x - seen.x)).toBeLessThan(0.05); for (let f = 0; f < 60; f++) d.update(1 / 60, () => ({ steer: 0, pedal: 0, hand: true }), () => ++q, () => {}); expect(Math.hypot(d.view.x - d.state.x, d.view.z - d.state.z)).toBeLessThan(0.35);
});
