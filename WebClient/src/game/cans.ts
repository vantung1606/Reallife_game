import { type BufferGeometry, Group, type Material, Mesh, Vector3 } from 'three';
import { Drops } from '../fishing/effects';
import type { Character } from '../people/character';
import { Builder } from '../world/builder';
import { wateringCan } from '../world/crops';

/** Metres from the foot of the can to the top of its handle, how far the spout sinks, and how far in front of the hand the water leaves it. */
const HANDLE = 0.222, TILT = -0.62, SPOUT = 0.27;
/** A can in the hand of everybody who waters a garden, and the drops that fall from it. */
export class WateringCans {
  readonly object = new Group(); private readonly shape: BufferGeometry; private readonly cans: Mesh[] = []; private readonly drops = new Drops(120); private readonly hand = new Vector3(); private next = 0; private told = 0;
  /** heard: water falls on soil at this place. */
  constructor(private readonly material: Material, private readonly heard: (x: number, z: number) => void) { const b = new Builder(); wateringCan(b, 0.03, -HANDLE, 0); this.shape = b.build(); this.object.add(this.drops.mesh); }
  private make() { const m = new Mesh(this.shape, this.material); m.rotation.order = 'YXZ'; m.castShadow = true; this.cans.push(m); this.object.add(m); return m; }
  update(now: number, dt: number, who: { body: Character; yaw: number }[], night: number) {
    const pour = now >= this.next; if (pour) this.next = now + 0.05;
    who.forEach((w, i) => {
      const m = this.cans[i] ?? this.make(), h = this.hand; m.visible = true; w.body.palm(-1, h); m.position.copy(h); m.rotation.set(0, w.yaw - Math.PI / 2, TILT); if (!pour) return;
      const sin = Math.sin(w.yaw), cos = Math.cos(w.yaw); this.drops.pour(h.x + sin * SPOUT, h.y - 0.17, h.z + cos * SPOUT, sin, cos, w.body.object.position.y + 0.2); if (now - this.told > 0.16) { this.told = now; this.heard(h.x, h.z); }
    });
    for (let i = who.length; i < this.cans.length; i++) this.cans[i].visible = false; this.drops.update(dt, night);
  }
}
