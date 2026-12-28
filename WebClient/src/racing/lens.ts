import { type PerspectiveCamera, Vector3 } from 'three';
import type { V3 } from '../world/cars/shell';
import { BASE } from './ground';
import type { Track } from './track';

export const VIEWS = ['Sau xe', 'Trong cabin', 'Nắp capo', 'Cản trước', 'Điện ảnh'] as const;
export interface Seen { x: number; y: number; z: number; yaw: number; vx: number; vz: number; ax: number; pitch: number; roll: number; eye: V3; hood: V3; length: number; drift: number; rough: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Where the camera behind the car stands and looks, by the shape of the picture: metres behind the tail and above the road, how far ahead and how high it looks, and its angle from top to bottom. */
export interface Framing { back: number; high: number; ahead: number; aim: number; fov: number }
const FRAMES: readonly (readonly [aspect: number, f: Framing])[] = [
  [0.46, { back: 7.4, high: 4.7, ahead: 7.5, aim: 0.9, fov: 74 }], [0.75, { back: 6.6, high: 3.9, ahead: 7, aim: 0.95, fov: 68 }], [1.33, { back: 5.6, high: 3.4, ahead: 6, aim: 0.1, fov: 62 }], [1.78, { back: 5.2, high: 3.3, ahead: 6, aim: 0, fov: 61 }], [2.2, { back: 5.2, high: 3.5, ahead: 5.5, aim: -1, fov: 61 }]
];
export function frame(aspect: number): Framing { const a = Math.min(2.2, Math.max(0.46, aspect)); let i = 0; while (i < FRAMES.length - 2 && FRAMES[i + 1][0] < a) i++; const [x, p] = FRAMES[i], [y, q] = FRAMES[i + 1], t = (a - x) / (y - x), m = (k: keyof Framing) => p[k] + (q[k] - p[k]) * t; return { back: m('back'), high: m('high'), ahead: m('ahead'), aim: m('aim'), fov: m('fov') }; }
/** Five ways to look at the own car. */
export class RaceLens {
  mode = 0; shake = 1; private yaw = 0; private far = 6; private fov = 62; private up = 3; private jolt = 0; private fresh = true; private post: { at: Vector3; until: number } | null = null; private readonly to = new Vector3(); /** Looks back while held. */ back = false; private time = 0;
  cut() { this.fresh = true; this.post = null; }
  next() { this.mode = (this.mode + 1) % VIEWS.length; this.cut(); }
  /** A blow shakes the picture. */ hit(force: number) { this.jolt = Math.min(1.2, this.jolt + force * 0.09); }
  get heading() { return this.yaw + Math.PI; }
  /** Never inside a barrier. */
  private keep(camera: PerspectiveCamera, track: Track, gap: number) { const p = track.locate(camera.position.x, camera.position.z, track.nearest(camera.position.x, camera.position.z)), edge = track.of.wall - gap; if (Math.abs(p.off) > edge) { const d = p.off - Math.sign(p.off) * edge; camera.position.x += track.tz[p.near] * d; camera.position.z -= track.tx[p.near] * d; } return p; }
  update(dt: number, camera: PerspectiveCamera, s: Seen, track: Track) {
    // The window at the counter moves the picture aside; on the track the car stands in the middle again.
    if (camera.view?.enabled) camera.clearViewOffset();
    this.time += dt; const speed = Math.hypot(s.vx, s.vz), sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), at = (x: number, y: number, z: number) => this.to.set(s.x + sin * z + cos * x, BASE + s.y + y, s.z + cos * z - sin * x), jolt = this.jolt * this.shake; this.jolt *= Math.exp(-dt * 6); let fov = 60, look: Vector3; const turn = this.back ? Math.PI : 0;
    if (this.mode === 0) {
      // Behind and above the car, a little towards where it slides; it hangs back when the car speeds up, but only so far that nothing swims.
      const f = frame(camera.aspect), want = s.yaw + (speed > 4 ? -Math.max(-0.7, Math.min(0.7, s.drift)) * 0.4 : 0); this.yaw = this.fresh ? want : this.yaw + wrap(want - this.yaw) * (1 - Math.exp(-dt * 5.5)); const fast = Math.min(1, speed / 60), back = f.back + s.length / 2 + (Math.max(-0.5, Math.min(0.8, s.ax * 0.06)) + fast * 0.7) * this.shake; this.far = this.fresh ? back : this.far + (back - this.far) * (1 - Math.exp(-dt * 3.5)); const y = this.yaw + turn, sx = Math.sin(y), sz = Math.cos(y);
      camera.position.set(s.x - sx * this.far, 0, s.z - sz * this.far); const p = this.keep(camera, track, 0.4);
      const height = BASE + s.y + f.high + fast * 0.25; this.up = this.fresh ? height : this.up + (height - this.up) * (1 - Math.exp(-dt * 7)); camera.position.y = Math.max(BASE + track.height(p.along, Math.max(-track.of.half, Math.min(track.of.half, p.off))) + 1.2, this.up); look = this.to.set(s.x + sx * f.ahead, BASE + s.y + f.aim, s.z + sz * f.ahead); fov = f.fov + fast * 9 * this.shake;
    } else if (this.mode < 4) {
      const e: V3 = this.mode === 1 ? s.eye : this.mode === 2 ? [0, s.hood[1] + 0.22, s.hood[2] + 0.1] : [0, 0.42, s.length / 2 + 0.05]; camera.position.copy(at(e[0], e[1] - s.pitch * e[2] * 0.6, e[2])); this.yaw = s.yaw; if (this.mode > 1) this.keep(camera, track, 0.25); const y = s.yaw + turn; look = this.to.copy(camera.position); look.x += Math.sin(y) * 10; look.z += Math.cos(y) * 10; look.y -= 0.35 + s.pitch * 8 * (this.mode === 1 ? 0.5 : 1); fov = (this.mode === 1 ? 72 : 68) + Math.min(16, speed * 0.26);
    } else {
      // Cameras beside the track, each until the car has gone past.
      if (!this.post || this.time > this.post.until || this.post.at.distanceTo(at(0, 1, 0)) > 75) { const o = track.locate(s.x, s.z, track.nearest(s.x, s.z)), i = track.place(o.along + 18 + speed * 1.1, (Math.sin(this.time * 3) > 0 ? 1 : -1) * (track.of.wall - 1.1)); this.post = { at: new Vector3(i.x, BASE + track.height(o.along + 18 + speed * 1.1, 0) + 0.8 + 2.4 * Math.abs(Math.sin(this.time)), i.z), until: this.time + 6 }; }
      camera.position.copy(this.post.at); look = at(0, 0.6, 0); this.yaw = s.yaw; const far = camera.position.distanceTo(look); fov = Math.max(12, Math.min(75, 2 * Math.atan(3.4 / Math.min(1, camera.aspect) / Math.max(4, far)) * 57.3));
    }
    this.fov = this.fresh ? fov : this.fov + (fov - this.fov) * (1 - Math.exp(-dt * 4)); this.fresh = false; const buzz = (this.mode === 0 ? 0.35 : 1) * this.shake * (Math.max(0, speed - 35) * 0.00012 + s.rough * 0.006), n = this.time * 47; camera.position.x += (Math.sin(n * 1.3) * jolt * 0.14 + Math.sin(n * 1.9) * buzz); camera.position.y += (Math.sin(n * 1.7) * jolt * 0.11 + Math.sin(n * 2.3) * buzz);
    camera.lookAt(look); if (this.mode && this.mode < 4) camera.rotateZ(-s.roll * 0.8); camera.rotateZ(Math.sin(n) * jolt * 0.02); if (Math.abs(camera.fov - this.fov) > 0.02 || camera.near !== 0.1) { camera.fov = this.fov; camera.near = 0.1; camera.updateProjectionMatrix(); }
  }
}
