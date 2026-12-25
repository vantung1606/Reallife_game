import { PerspectiveCamera, Vector3 } from 'three';
import type { WorldMap } from '../world/types';
import { rayBox } from './collision';
const NEAR = 0.7, FAR = 1700, CITY = new Vector3(1180, 0, 500);
/** One continuous zoom, from the character's face up to the whole city. */
export class FollowCamera {
  readonly camera = new PerspectiveCamera(52, 1, 0.1, 6000);
  yaw = Math.PI; pitch = 0.18; distance = 4.2; private shown = 4.2; readonly focus = new Vector3();
  constructor(private readonly map: WorldMap) {}
  get wide() { return this.shown > 70; }
  get closeUp() { return this.shown < 1.6; }
  turn(dx: number, dy: number) { this.yaw -= dx * 0.0045; this.pitch = Math.min(1.5, Math.max(-0.35, this.pitch + dy * 0.0035)); }
  zoom(steps: number) { this.distance = Math.min(FAR, Math.max(NEAR, this.distance * Math.exp(steps * 0.18))); }
  update(dt: number, x: number, y: number, z: number, height: number) {
    this.shown += (this.distance - this.shown) * (1 - Math.exp(-dt * 9));
    const s = this.shown, lift = Math.min(1, Math.max(0, Math.log(s / 12) / Math.log(20))), pitch = Math.max(-0.35, this.pitch * (1 - lift) + (0.95 + this.pitch * 0.25) * lift);
    // Close to the face the camera looks at the eyes; further away at the chest.
    this.focus.set(x, y + height * (0.93 - 0.13 * Math.min(1, Math.max(0, (s - 1) / 3))), z);
    // From high up the view slides from the player to the middle of the city.
    this.focus.lerp(CITY, Math.min(1, Math.max(0, (s - 350) / 900)));
    const d = new Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch)); let reach = s;
    if (s < 60) { for (const l of this.map.lots) { const b = l.building; if (!b || Math.abs((b.footprint.x0 + b.footprint.x1) / 2 - x) > 95 || Math.abs((b.footprint.z0 + b.footprint.z1) / 2 - z) > 95) continue; reach = Math.min(reach, Math.max(0.5, rayBox(this.focus, d, b.footprint, 0, 4.5 + b.floors * 3.5) - 0.3)); } if (d.y < 0) reach = Math.min(reach, Math.max(0.5, (this.focus.y - y - 0.15) / -d.y)); }
    this.camera.position.copy(this.focus).addScaledVector(d, reach); this.camera.lookAt(this.focus);
    const near = s > 60 ? s * 0.03 : 0.08; if (Math.abs(this.camera.near - near) > near * 0.05) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
  }
}
