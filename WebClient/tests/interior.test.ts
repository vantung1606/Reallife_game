import { MeshBasicMaterial } from 'three';
import { expect, test } from 'vitest';
import { Prediction } from '../src/game/prediction';
import { Builder } from '../src/world/builder';
import { addFurniture, FURNITURE } from '../src/world/furniture';
import { buildRoom, InteriorView, RoomCollision, type Room } from '../src/world/interior';

const room = (style: string, front: number): Room => ({ style, name: '', job: null, x0: 10, z0: 20, x1: 24, z1: 31, height: 3.6, front, doorX: 17, items: [['desk', 15, 24, 1], ['sofa', 20, 24, 2]], stations: [], solids: [[14.6, 23.2, 15.4, 24.8]] });
test('every piece of furniture has valid geometry close to its spot', () => { for (const kind of FURNITURE) for (let turn = 0; turn < 4; turn++) { const b = new Builder(); addFurniture(b, kind, 5, -7, turn, 0); const g = b.build(), p = g.attributes.position.array; let sum = 0; for (let i = 0; i < p.length; i++) sum += p[i]; expect(Number.isFinite(sum), kind).toBe(true); expect(b.triangles, kind).toBeLessThan(9000); expect(Math.hypot(g.boundingSphere!.center.x - 5, g.boundingSphere!.center.z + 7), kind).toBeLessThan(0.4); expect(g.boundingBox!.min.y, kind).toBeGreaterThan(-0.01); } });
// Window sills may reach 0.22 m outwards on each side, the front door of a small house 0.3 m.
test('rooms of every style and direction are closed boxes of the right size', () => { for (const style of ['office', 'civic', 'post', 'hospital', 'school', 'mall', 'cafe', 'bar', 'factory', 'hall', 'home', 'cottage']) for (const front of [1, -1]) { const g = buildRoom(room(style, front)).shell.build(), b = g.boundingBox!; expect(Number.isFinite(g.boundingSphere!.radius)).toBe(true); expect(b.max.x - b.min.x).toBeLessThan(14.5); expect(b.max.z - b.min.z).toBeLessThan(style === 'cottage' ? 11.53 : 11.45); } });
test('a wall between the camera and the player steps aside', () => {
  const home: Room = { ...room('cottage', 1), x1: 18.4, z1: 27.4, doorX: 14.2, items: [], partitions: [[10, 23.4, 13, 23.52]], doorways: [[13, 23.4, 14, 23.52]] }, view = new InteriorView(home, new MeshBasicMaterial()), walls = view.object.children.slice(0, 2);
  view.clear(11, 26, 11, 22); expect(walls.map(w => w.visible)).toEqual([false, true]); view.clear(11, 26, 12, 25); expect(walls.map(w => w.visible)).toEqual([true, true]); view.dispose();
});
test('people slide along furniture and stay within the walls', () => { const c = new RoomCollision(room('office', 1)); expect(c.resolve(0, 100)).toEqual([10.3, 30.7]); const [x] = c.resolve(14.5, 24); expect(x).toBeCloseTo(14.3); });
test('passing a door keeps input numbers and forgets steps taken outside', () => { const inside = new RoomCollision(room('office', 1)), sent: number[] = [], p = new Prediction(new RoomCollision(room('office', 1)), [0, 1.5, 3.4, 5.8]); p.place(12, 25); for (let i = 0; i < 20; i++) p.update(0.05, { x: 1, z: 0 }, 1, q => sent.push(q.q)); p.jump(17, 30, inside); p.confirm(3, 17, 30); expect(p.view).toEqual({ x: 17, z: 30 }); p.update(0.051, { x: 0, z: -1 }, 1, q => sent.push(q.q)); expect(sent.at(-1)).toBe(sent.length); });
test('standing up starts in front of the seat, also while the server has not answered', () => {
  const open = { resolve: (x: number, z: number): [number, number] => [x, z] }, p = new Prediction(open, [0, 1.5, 3.4, 5.8]); p.place(5, 5); p.sit(5, 5, [5, 6]);
  p.confirm(0, 5, 5); expect(p.z).toBe(5); p.update(0.01, { x: 1, z: 0 }, 1, () => {}); expect(p.seated).toBe(true); p.update(0.04, { x: 1, z: 0 }, 1, () => {}); expect(p.seated).toBe(false); expect([p.x, p.z]).toEqual([5.075, 6]); expect(p.view.z).toBeGreaterThan(5.1); expect(p.view.z).toBeLessThan(5.6);   // slides, does not jump
  p.update(0.05, { x: 1, z: 0 }, 1, () => {}); p.confirm(0, 5, 5); expect(p.x).toBeCloseTo(5.15); expect(p.z).toBe(6);
  p.confirm(1, 5.075, 6); p.update(0.05, { x: 1, z: 0 }, 1, () => {}); expect(p.x).toBeCloseTo(5.225); expect(p.corrections).toBe(0);
});
