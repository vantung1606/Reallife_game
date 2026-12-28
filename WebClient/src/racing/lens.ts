import { type PerspectiveCamera, Vector3 } from 'three';
import type { V3 } from '../world/cars/shell';
import { BASE } from './ground';
import type { Track } from './track';

export const VIEWS = ['Sau xe', 'Trong cabin', 'Nắp capo', 'Cản trước', 'Điện ảnh'] as const;
export interface Seen { x: number; y: number; z: number; yaw: number; vx: number; vz: number; ax: number; pitch: number; roll: number; eye: V3; hood: V3; length: number; drift: number; rough: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Five ways to look at the own car. */
export class RaceLens {
  mode = 0; shake = 1; private yaw = 0; private far = 6; private fov = 62; private jolt = 0; private fresh = true; private post: { at: Vector3; until: number } | null = null; private readonly to = new Vector3(); /** Looks back while held. */ back = false; private time = 0;
  cut() { this.fresh = true; this.post = null; }
  next() { this.mode = (this.mode + 1) % VIEWS.length; this.cut(); }
  /** A blow shakes the picture. */ hit(force: number) { this.jolt = Math.min(1.2, this.jolt + force * 0.09); }
  get heading() { return this.yaw + Math.PI; }
  update(dt: number, camera: PerspectiveCamera, s: Seen, track: Track) {
    this.time += dt; const speed = Math.hypot(s.vx, s.vz), tall = Math.max(0, 1 - camera.aspect), sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), at = (x: number, y: number, z: number) => this.to.set(s.x + sin * z + cos * x, BASE + s.y + y, s.z + cos * z - sin * x), jolt = this.jolt * this.shake; this.jolt *= Math.exp(-dt * 6); let fov = 60, look: Vector3; const turn = this.back ? Math.PI : 0;
    if (this.mode === 0) {
      // Behind the car, a little towards where it slides; it hangs back when the car speeds up.
      const want = s.yaw + (speed > 4 ? -s.drift * 0.42 : 0); this.yaw = this.fresh ? want : this.yaw + wrap(want - this.yaw) * (1 - Math.exp(-dt * 6.5)); const back = 3.5 + tall * 2.6 + s.length / 2 + Math.max(-0.5, Math.min(0.9, s.ax * 0.07)) * this.shake + speed * 0.008; this.far = this.fresh ? back : this.far + (back - this.far) * (1 - Math.exp(-dt * 5)); const y = this.yaw + turn, high = 1.75 + tall * 1.3 - speed * 0.004;
      camera.position.set(s.x - Math.sin(y) * this.far, 0, s.z - Math.cos(y) * this.far); const p = track.locate(camera.position.x, camera.position.z, track.nearest(camera.position.x, camera.position.z)), edge = track.of.wall - 0.4; if (Math.abs(p.off) > edge) { const d = p.off - Math.sign(p.off) * edge; camera.position.x += track.tz[p.near] * d; camera.position.z -= track.tx[p.near] * d; }
      camera.position.y = Math.max(BASE + track.height(p.along, Math.max(-track.of.half, Math.min(track.of.half, p.off))) + 0.6, BASE + s.y + high); look = this.to.set(s.x + Math.sin(y) * 4, BASE + s.y + 0.85 + tall * 2.1, s.z + Math.cos(y) * 4); fov = 60 + tall * 14 + Math.min(20, speed * 0.32);
    } else if (this.mode < 4) {
      const e: V3 = this.mode === 1 ? s.eye : this.mode === 2 ? [0, s.hood[1] + 0.22, s.hood[2] + 0.1] : [0, 0.42, s.length / 2 + 0.05]; camera.position.copy(at(e[0], e[1] - s.pitch * e[2] * 0.6, e[2])); this.yaw = s.yaw; const y = s.yaw + turn; look = this.to.copy(camera.position); look.x += Math.sin(y) * 10; look.z += Math.cos(y) * 10; look.y -= 0.35 + s.pitch * 8 * (this.mode === 1 ? 0.5 : 1); fov = (this.mode === 1 ? 72 : 68) + Math.min(16, speed * 0.26);
    } else {
      // Cameras beside the track, each until the car has gone past.
      if (!this.post || this.time > this.post.until || this.post.at.distanceTo(at(0, 1, 0)) > 75) { const o = track.locate(s.x, s.z, track.nearest(s.x, s.z)), i = track.place(o.along + 18 + speed * 1.1, (Math.sin(this.time * 3) > 0 ? 1 : -1) * (track.of.wall - 1.1)); this.post = { at: new Vector3(i.x, BASE + track.height(o.along + 18 + speed * 1.1, 0) + 0.8 + 2.4 * Math.abs(Math.sin(this.time)), i.z), until: this.time + 6 }; }
      camera.position.copy(this.post.at); look = at(0, 0.6, 0); this.yaw = s.yaw; const far = camera.position.distanceTo(look); fov = Math.max(12, Math.min(75, 2 * Math.atan(3.4 / Math.min(1, camera.aspect) / Math.max(4, far)) * 57.3));
    }
    this.fov = this.fresh ? fov : this.fov + (fov - this.fov) * (1 - Math.exp(-dt * 4)); this.fresh = false; const buzz = (this.mode === 0 ? 0.35 : 1) * this.shake * (Math.max(0, speed - 35) * 0.00012 + s.rough * 0.006), n = this.time * 47; camera.position.x += (Math.sin(n * 1.3) * jolt * 0.14 + Math.sin(n * 1.9) * buzz); camera.position.y += (Math.sin(n * 1.7) * jolt * 0.11 + Math.sin(n * 2.3) * buzz);
    camera.lookAt(look); if (this.mode && this.mode < 4) camera.rotateZ(-s.roll * 0.8); camera.rotateZ(Math.sin(n) * jolt * 0.02); if (Math.abs(camera.fov - this.fov) > 0.02 || camera.near !== 0.1) { camera.fov = this.fov; camera.near = 0.1; camera.updateProjectionMatrix(); }
  }
}
