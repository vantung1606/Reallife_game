import { expect, it } from 'vitest';
import { step, type CarState } from '../src/game/driving';
import { careful, postsOf, Standing } from '../src/game/standing';
const tree = { x: 0, z: 5, turn: 0, scale: 1 }, bench = { x: 20, z: 5, turn: Math.PI, scale: 1 }, s = new Standing(); s.fill([...postsOf('tree', tree), ...postsOf('bench', bench)], [bench]);
/** Walks for some seconds towards +z and tells how close the body came to the middle of the thing. */
function walk(x: number, seconds: number, pace: number, near: { x: number; z: number }) {
  const at = { x, z: 0 }, step = [0, 1.5, 3.4, 5.8][pace] * 0.05; let least = 99;
  for (let i = 0; i < seconds * 20; i++) { const go = s.bend(at, { x: 0, z: 1, pace }, step + 0.03), l = Math.hypot(go.x, go.z); if (!go.pace) continue; at.x += go.x / l * step; at.z += go.z / l * step; least = Math.min(least, Math.hypot(at.x - near.x, at.z - near.z)); } return { ...at, least };
}
it('walks around a tree at every pace and stops straight in front of it', () => {
  for (const pace of [1, 2, 3]) for (const x of [0.1, 0.3, -0.4, 0.55]) { const w = walk(x, 12, pace, tree); expect(w.least).toBeGreaterThan(0.58); expect(w.z).toBeGreaterThan(6); }
  expect(walk(0, 10, 3, tree).z).toBeLessThan(4.6);
});
it('does not walk through a bench, and leaves people who stand inside something', () => {
  expect(walk(20, 10, 3, bench).z).toBeLessThan(4.7); expect(s.hits(20.6, 5)).toBe(true); expect(s.hits(22, 5)).toBe(false);
  const at = { x: 0.1, z: 5 }, out = s.bend(at, { x: 1, z: 0, pace: 2 }, 0.2); expect(out).toMatchObject({ x: 1, z: 0, pace: 2 });
});
it('offers the free half of a bench, looking the way the bench looks', () => {
  const seat = s.seat(20.3, 4.2, [])!; expect(seat.x).toBeCloseTo(20.4); expect(seat.yaw).toBe(Math.PI); expect(s.seat(20.3, 4.2, [seat])!.x).toBeCloseTo(19.6); expect(s.seat(25, 5, [])).toBeNull();
});
it('brakes a car before a tree and lets it back away', () => {
  const room = (back: boolean) => s.room({ x: 0, z: 0, yaw: 0, steer: 0 }, 4, 1.8, back); expect(room(false)).toBeGreaterThan(2.3); expect(room(false)).toBeLessThan(2.8); expect(s.room({ x: 0, z: 0, yaw: 0, steer: 0.6 }, 4, 1.8, false)).toBe(1000); expect(room(true)).toBe(1000);
  expect(careful({ steer: 0, pedal: 1, hand: false }, 10, 1, room)).toMatchObject({ pedal: 0, hand: true }); expect(careful({ steer: 0, pedal: 1, hand: false }, 2, 1, room)).toMatchObject({ pedal: 1, hand: false }); expect(careful({ steer: 0, pedal: -1, hand: false }, 0, 1, room)).toMatchObject({ pedal: -1 });
  expect(careful({ steer: 0, pedal: 1, hand: false }, 0, 1, () => 0.2)).toMatchObject({ pedal: 0, hand: false });
});
it('stops a car at full throttle before the trunk, dry and wet, forwards and backwards', () => {
  for (const grip of [1, 0.6]) for (const back of [false, true]) for (const from of [8, 25, 60]) {
    const b = { length: 4.2, width: 1.8, top: 27, pull: 4.5, grip }; let c: CarState = { x: 0.3, z: back ? 5 + from : 5 - from, yaw: 0, speed: 0, steer: 0 }, least = 99;
    for (let i = 0; i < 600; i++) { c = step(c, b, careful({ steer: 0, pedal: back ? -1 : 1, hand: false }, c.speed, grip, (r, far) => s.room(c, b.length, b.width, r, far)), 1000, (x, z) => [x, z]); least = Math.min(least, Math.abs(c.z - 5) - b.length / 2); }
    expect(least, `${grip} ${back} ${from}`).toBeGreaterThan(0.1); expect(least).toBeLessThan(6);
  }
});
it('lets a car overlapping a tree back away instead of getting permanently wedged', () => {
  // Bumper slightly overlapping the tree trunk at z=5 (tree radius 0.3, front at z=4.9).
  const stuck = { x: 0, z: 2.9, yaw: 0, steer: 0 };
  expect(s.room(stuck, 4, 1.8, false)).toBe(0);
  expect(s.room(stuck, 4, 1.8, true)).toBe(1000);
});
