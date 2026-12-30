import { Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3 } from 'three';
import { shoreline } from './coast';
import { deckAt } from './piers';
import { lakeLevel, WATER } from './river';
import { inWater } from './water';
import type { WorldMap } from './types';

/** The share of the walking speed that is left in water; WorldMap.SwimPace on the server. */
export const SWIM_PACE = 0.55;
/** Metres from the surface down to the feet of somebody who swims. */
const UNDER = 0.72;
/** Where one can swim, and how high the water stands there. The same rule as WorldMap.Deep. */
export class Shallows {
  constructor(private readonly map: WorldMap) {}
  /** The height of the surface over a place that is too deep to stand in; null anywhere else. */
  deep(x: number, z: number): number | null {
    const m = this.map, on = (r: { x0: number; z0: number; x1: number; z1: number }) => x > r.x0 - 0.4 && x < r.x1 + 0.4 && z > r.z0 - 0.4 && z < r.z1 + 0.4;
    if ((m.piers ?? []).some(p => p.decks.some(on)) || (m.bridges ?? []).some(b => on(b.deck))) return null;
    for (const l of m.lakes ?? []) if (((x - l.x) / (l.rx - 0.4)) ** 2 + ((z - l.z) / (l.rz - 0.4)) ** 2 < 1) return lakeLevel(l);
    if (m.sea && z > shoreline(m.sea, x) + 7) return WATER; if (m.sea && z > shoreline(m.sea, x)) return null;
    return inWater(m, x, z, -0.4) ? WATER : null;
  }
  /** Where the feet are: on the ground, or hanging in the water. */
  feet(x: number, z: number, ground: number): number { const level = this.deep(x, z); return level === null || deckAt(this.map, x, z) !== null ? ground : level - UNDER; }
}

interface Ring { x: number; y: number; z: number; age: number; long: number; big: number }
interface Drop { at: Vector3; go: Vector3; age: number; long: number; size: number; tint: number }
const RINGS = 40, DROPS = 90, TINTS = ['#ffffff', '#bfeaf5', '#fff1d2', '#ffc3d2', '#ffe08a', '#c9f0d4'].map(c => new Color(c));
/** Rings that spread on water, drops that fly, and little puffs under somebody who lands. All in two draw calls. */
export class Splashes {
  readonly object = new Group(); private readonly rings: Ring[] = []; private readonly drops: Drop[] = []; private readonly flat: InstancedMesh; private readonly round: InstancedMesh; private readonly m = new Matrix4(); private readonly heard = new Map<number, number>();
  constructor() {
    this.flat = new InstancedMesh(new RingGeometry(0.9, 1, 36).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false }), RINGS); this.round = new InstancedMesh(new SphereGeometry(1, 8, 6), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }), DROPS);
    for (const mesh of [this.flat, this.round]) { mesh.count = 0; mesh.frustumCulled = false; this.object.add(mesh); }
  }
  ring(x: number, y: number, z: number, big = 1, long = 1.3) { if (this.rings.length >= RINGS) this.rings.shift(); this.rings.push({ x, y: y + 0.03, z, age: 0, long, big }); }
  /** Drops thrown up from the water; force 1 for somebody who jumps in. */
  splash(x: number, y: number, z: number, force: number) { this.ring(x, y, z, 0.8 * force + 0.25); this.ring(x, y, z, 0.45 * force + 0.2, 0.9); for (let k = 0; k < 6 + 16 * force; k++) { const q = Math.random() * 6.283, out = (0.5 + Math.random()) * force * 1.6; this.drop(x + Math.cos(q) * 0.15, y, z + Math.sin(q) * 0.15, Math.cos(q) * out, (1.4 + Math.random() * 2.2) * (0.4 + force * 0.8), Math.sin(q) * out, 0.03 + Math.random() * 0.045, k % 3 ? 0 : 1, 0.9); } }
  /** Small round clouds of dust, and for a jump a few coloured ones. */
  puff(x: number, y: number, z: number, count: number, bright: boolean) { for (let k = 0; k < count; k++) { const q = k / count * 6.283 + Math.random(); this.drop(x + Math.cos(q) * 0.12, y + 0.05, z + Math.sin(q) * 0.12, Math.cos(q) * (0.9 + Math.random() * 0.5), 0.5 + Math.random() * 0.7, Math.sin(q) * (0.9 + Math.random() * 0.5), 0.05 + Math.random() * 0.04, bright ? 2 + k % 4 : 2, 0.5); } }
  private drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, tint: number, long: number) { if (this.drops.length >= DROPS) this.drops.shift(); this.drops.push({ at: new Vector3(x, y, z), go: new Vector3(vx, vy, vz), age: 0, long: long * (0.7 + Math.random() * 0.5), size, tint }); }
  /** Rings behind a swimmer, one at each stroke. True when a stroke was made. */
  stroke(id: number, now: number, x: number, level: number, z: number, moving: boolean): boolean { if (now < (this.heard.get(id) ?? 0)) return false; this.heard.set(id, now + (moving ? 0.55 : 1.5)); if (this.heard.size > 80) this.heard.clear(); this.ring(x, level, z, moving ? 0.75 : 0.95, moving ? 1.2 : 1.9); if (moving) for (let k = 0; k < 3; k++) this.drop(x, level, z, (Math.random() - 0.5) * 1.2, 0.9 + Math.random() * 0.7, (Math.random() - 0.5) * 1.2, 0.022 + Math.random() * 0.02, 0, 0.6); return moving; }
  update(dt: number) {
    let n = 0; for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.age += dt; if (r.age > r.long) { this.rings.splice(i, 1); continue; } const t = r.age / r.long, s = 0.12 + r.big * (1 - (1 - t) ** 2); this.m.makeScale(s, 1, s).setPosition(r.x, r.y, r.z); this.flat.setMatrixAt(n, this.m); this.flat.setColorAt(n++, TINTS[0].clone().multiplyScalar(1 - t * 0.35)); } this.flat.count = n; this.flat.instanceMatrix.needsUpdate = true; if (this.flat.instanceColor) this.flat.instanceColor.needsUpdate = true; this.flat.visible = n > 0;
    n = 0; for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; d.age += dt; if (d.age > d.long) { this.drops.splice(i, 1); continue; } d.go.y -= 5.2 * dt; d.at.addScaledVector(d.go, dt); const s = d.size * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * d.age / d.long)); this.m.makeScale(s, s, s).setPosition(d.at); this.round.setMatrixAt(n, this.m); this.round.setColorAt(n++, TINTS[d.tint]); } this.round.count = n; this.round.instanceMatrix.needsUpdate = true; if (this.round.instanceColor) this.round.instanceColor.needsUpdate = true; this.round.visible = n > 0;
  }
}
