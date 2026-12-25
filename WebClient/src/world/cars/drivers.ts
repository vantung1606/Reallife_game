import { Group, Matrix4, Vector3 } from 'three';
import { Character } from '../../character/character';
import type { CharacterPack } from '../../character/pack';
import { CAST } from '../../character/cast';
import type { V3 } from './shell';

export interface Cab { id: number; matrix: Matrix4; seat: V3; lean: number }
/** A player or friend on a seat of a car. */
export interface Rider { matrix: Matrix4; seat: V3; lean: number }
const PLACE = new Matrix4();
/** Puts a body whose animation is already chosen on the seat: hips on the cushion, leaning back with it. */
export function sitInCar(body: Character, r: Rider) { const o = body.object, hip = o.children[0].position; PLACE.makeTranslation(...r.seat).multiply(TILT.makeRotationX(-r.lean)).multiply(HIP.makeTranslation(-hip.x, -hip.y, -hip.z)).premultiply(r.matrix).decompose(o.position, o.quaternion, o.scale); }
const MOST = 4, TILT = new Matrix4(), HIP = new Matrix4();
interface Driver { body: Character; hip: Vector3; cab: number }

/** Real people behind the wheel of the nearest vehicles. A few are enough: further away the tinted glass hides the seats. */
export class Drivers {
  readonly object = new Group(); private readonly people: Driver[] = [];
  constructor(pack: CharacterPack) { void this.seat(pack); }
  private async seat(pack: CharacterPack) {
    for (let i = 0; i < MOST; i++) {
      const body = new Character(pack, 'low'), look = CAST[(i * 2 + 1) % CAST.length]; await body.setLook(look); body.play('drive', 0); body.update(0.4); body.setLod(1); body.object.updateMatrixWorld(true);
      const hip = new Vector3(); body.object.children[0].getWorldPosition(hip); body.object.matrixAutoUpdate = false; body.object.visible = false; body.object.traverse(o => { o.castShadow = false; }); this.object.add(body.object); this.people.push({ body, hip, cab: -1 });
      await new Promise(r => setTimeout(r, 120));   // spread the work of shaping people over several frames
    }
  }
  /** Puts people into the given vehicles, nearest first; whoever already drives one stays in it. */
  place(cabs: readonly Cab[], dt: number) {
    const wanted = cabs.slice(0, this.people.length), taken = new Set(wanted.map(c => c.id)); for (const d of this.people) if (!taken.has(d.cab)) { d.cab = -1; d.body.object.visible = false; }
    for (const c of wanted) { const d = this.people.find(q => q.cab === c.id) ?? this.people.find(q => q.cab < 0); if (!d) continue; d.cab = c.id; d.body.object.visible = true; d.body.update(dt); d.body.object.matrix.makeTranslation(...c.seat).multiply(TILT.makeRotationX(-c.lean)).multiply(HIP.makeTranslation(-d.hip.x, -d.hip.y, -d.hip.z)).premultiply(c.matrix); d.body.object.matrixWorldNeedsUpdate = true; }
  }
}
