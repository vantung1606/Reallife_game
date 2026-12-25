import { PerspectiveCamera, Vector3 } from 'three';
import type { Rect, WorldMap } from '../world/types';
import { rayBox } from './collision';
const NEAR = 0.7, FAR = 1900;
/** One continuous zoom, from the character's face up to the whole city. */
export class FollowCamera {
  readonly camera = new PerspectiveCamera(52, 1, 0.1, 6000);
  yaw = Math.PI; pitch = 0.18; distance = 4.2; private shown = 4.2; readonly focus = new Vector3();
  private readonly city: Vector3;
  constructor(private readonly map: WorldMap) { const l = map.limits; this.city = new Vector3((l.x0 + l.x1) / 2, 0, (l.z0 + l.z1) / 2); }
  /** Walls and ceiling that hold the camera while the player is indoors. */
  room: (Rect & { floor: number; height: number }) | null = null;
  enter(room: FollowCamera['room'], yaw: number) { this.room = room; this.yaw = yaw + Math.PI; if (room) this.distance = this.shown = Math.min(this.shown, 4.2); this.pitch = 0.22; }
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
    this.focus.lerp(this.city, Math.min(1, Math.max(0, (s - 350) / 900)));
    const d = new Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch)); let reach = s;
    if (this.room) { const r = this.room, o = this.focus, edge = (p: number, v: number, a: number, b: number) => Math.abs(v) < 1e-6 ? Infinity : ((v > 0 ? b - 0.18 : a + 0.18) - p) / v; reach = Math.max(0.35, Math.min(s, 7, edge(o.x, d.x, r.x0, r.x1), edge(o.y, d.y, r.floor, r.floor + r.height), edge(o.z, d.z, r.z0, r.z1))); } else if (s < 60) { for (const l of this.map.lots) { const b = l.building; if (!b || Math.abs((b.footprint.x0 + b.footprint.x1) / 2 - x) > 95 || Math.abs((b.footprint.z0 + b.footprint.z1) / 2 - z) > 95) continue; reach = Math.min(reach, Math.max(0.5, rayBox(this.focus, d, b.footprint, 0, 4.5 + b.floors * 3.5) - 0.3)); } if (d.y < 0) reach = Math.min(reach, Math.max(0.5, (this.focus.y - y - 0.15) / -d.y)); }
    // With a wall right behind the player the view moves over the shoulder, so the player does not fill the screen.
    if (this.room && s > 1.6) { const r = this.room, tight = Math.max(0, 1 - reach / 2.6), side = tight * 0.95 * Math.min(1, this.camera.aspect / 1.6), keep = (p: number, a: number, b: number) => Math.min(b - 0.25, Math.max(a + 0.25, p)); this.focus.set(keep(this.focus.x + Math.cos(this.yaw) * side, r.x0, r.x1), Math.min(r.floor + r.height - 0.3, this.focus.y + tight * 0.3), keep(this.focus.z - Math.sin(this.yaw) * side, r.z0, r.z1)); }
    this.camera.position.copy(this.focus).addScaledVector(d, reach); this.camera.lookAt(this.focus);
    const near = s > 60 ? s * 0.03 : 0.08; if (Math.abs(this.camera.near - near) > near * 0.05) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
  }
}
