import { expect, test } from 'vitest';
import { FollowCamera, type Subject } from '../src/game/camera';
import { DEFAULT_CAMERA, readCamera } from '../src/game/camera-settings';
import type { WorldMap } from '../src/world/types';

const house = { x0: -5, z0: 2, x1: 5, z1: 12 }, map = { lots: [{ building: { footprint: house, floors: 2 } }], lakes: [], taxiStands: [], walls: [], limits: { x0: -100, z0: -100, x1: 100, z1: 100 } } as unknown as WorldMap;
const me = (over: Partial<Subject> = {}): Subject => ({ x: 0, y: 0, z: 0, height: 1.7, yaw: 0, pace: 0, ...over });
const settle = (c: FollowCamera, s: Subject, seconds = 3) => { for (let t = 0; t < seconds; t += 1 / 60) c.update(1 / 60, s); };

test('a wall behind the player stops the camera, and it can be switched off', () => {
  const c = new FollowCamera(map); c.yaw = 0; settle(c, me()); expect(c.camera.position.z).toBeLessThan(2);   // the house starts at z = 2
  const free = new FollowCamera(map, { ...DEFAULT_CAMERA, collision: false }); free.yaw = 0; settle(free, me()); expect(free.camera.position.z).toBeGreaterThan(3.5);
});
test('leaving a wall lets the camera drift back without a jump', () => {
  const c = new FollowCamera(map); c.yaw = 0; settle(c, me()); const before = c.camera.position.distanceTo(c.focus); c.update(1 / 60, me({ z: -20 })); expect(c.camera.position.distanceTo(c.focus) - before).toBeLessThan(0.4); settle(c, me({ z: -20 })); expect(c.camera.position.distanceTo(c.focus)).toBeCloseTo(4.2, 1);
});
test('zooming all the way in looks through the eyes, and out again', () => {
  const c = new FollowCamera(map); c.yaw = Math.PI; for (let i = 0; i < 20; i++) c.zoom(-3); expect(c.mode).toBe('eyes'); settle(c, me()); expect(c.camera.position.y).toBeCloseTo(1.59, 1); expect(c.camera.position.z).toBeGreaterThan(0.1);
  c.zoom(1); expect(c.mode).toBe('follow'); settle(c, me()); expect(c.camera.position.distanceTo(c.focus)).toBeCloseTo(1.8, 1);
});
test('the free camera flies over the city but not past its edge, and not indoors', () => {
  const c = new FollowCamera(map); c.use('sky', me()); settle(c, me()); expect(c.camera.position.y).toBeGreaterThan(10); for (let i = 0; i < 900; i++) { c.pan(1 / 60, 1, 0, 3); c.update(1 / 60, me()); } expect(c.centre!.x).toBe(100); c.use('follow', me()); settle(c, me()); expect(c.camera.position.y).toBeLessThan(4);
  c.enter({ x0: -4, x1: 4, z0: -4, z1: 4, floor: 0.2, height: 3 }, 0); c.use('sky', me()); expect(c.mode).toBe('follow');
});
test('indoors every view stays inside the walls', () => {
  const room = { x0: -2, x1: 2, z0: -2, z1: 2, floor: 0.2, height: 2.8 }, c = new FollowCamera(map); c.enter(room, 0); const s = me({ y: 0.2, x: 1.2, z: -1.4 });
  for (const mode of ['follow', 'cinema'] as const) { c.use(mode, s); for (let i = 0; i < 3000; i++) { c.turn(3, Math.sin(i / 50) * 4); c.update(1 / 60, s); const p = c.camera.position; if (p.x < room.x0 || p.x > room.x1 || p.z < room.z0 || p.z > room.z1 || p.y < room.floor || p.y > room.floor + room.height) throw new Error(`${mode} left the room at ${p.toArray()}`); } }
});
test('automatic turning waits until the player lets go, then goes behind the back', () => {
  const c = new FollowCamera(map, { ...DEFAULT_CAMERA, auto: true }); c.yaw = Math.PI - 1.5; c.turn(0, 0); const start = c.yaw; settle(c, me({ z: -30, pace: 2 }), 1); expect(c.yaw).toBeCloseTo(start); settle(c, me({ z: -30, pace: 2 }), 6); expect(Math.abs(c.yaw - Math.PI)).toBeLessThan(0.1);
});
test('damaged or out-of-range settings fall back to safe values', () => { expect(readCamera('oops')).toEqual(DEFAULT_CAMERA); expect(readCamera(null)).toEqual(DEFAULT_CAMERA); const s = readCamera('{"fov":500,"sensitivity":"x","invertY":true,"distance":null}'); expect(s).toMatchObject({ fov: 80, sensitivity: 1, invertY: true, distance: 4.2 }); });
