import { type PerspectiveCamera, Vector3 } from 'three';
import { PITCH } from './field';

/** match: from the side, like on television; player: behind the own player; ball: close to the ball; over: from above. */
export type LensMode = 'match' | 'player' | 'ball' | 'over';
export const LENSES: readonly [LensMode, string][] = [['match', 'Toàn trận'], ['player', 'Sau cầu thủ'], ['ball', 'Theo bóng'], ['over', 'Từ trên cao']];
export interface Scene2D { ball: Vector3; own: { x: number; z: number } | null; /** Where the own team attacks: 1 to +x. */ way: 1 | -1; phase: number; /** A goal is shown once more; the side of the goal. */ replay: 1 | -1 | null; over: boolean }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), KEY = 'realm.football.lens';

/** The camera of a match, in metres of the pitch. It glides; only a replay cuts. */
export class MatchLens {
  mode: LensMode; private readonly at = new Vector3(0, 12, 20); private readonly to = new Vector3(); private readonly eye = new Vector3(); private readonly aim = new Vector3(); private fresh = true; private replayed = false; private turn = 0; near = 1; /** On an upright screen the pitch is seen along its length, for that is where the room is. */ along = false; /** Direction of the view, as the follow camera counts it: for steering. */ yaw = 0;
  constructor() { const saved = localStorage.getItem(KEY) as LensMode | null; this.mode = LENSES.some(l => l[0] === saved) ? saved! : 'match'; }
  use(mode: LensMode) { this.mode = mode; localStorage.setItem(KEY, mode); }
  next() { this.use(LENSES[(LENSES.findIndex(l => l[0] === this.mode) + 1) % LENSES.length][0]); return this.mode; }
  /** Starts without gliding there from the last place. */
  cut() { this.fresh = true; }
  update(dt: number, camera: PerspectiveCamera, s: Scene2D, middle: { x: number; y: number; z: number }) {
    const upright = this.along = camera.aspect < 1, way = s.way, far = (upright ? 1.32 : 1) * this.near, own = s.own ?? { x: s.ball.x, z: s.ball.z }, bx = s.ball.x, bz = s.ball.z; let fov = 40, soft = 3.6;
    // Seen from the side on which the own team plays from left to right.
    const side = way;
    if (s.replay !== null) { this.eye.set(s.replay * 12.6, 2.5, -side * 9.6); this.aim.set(bx, Math.max(0.5, s.ball.y), bz); fov = clamp(46 - this.eye.distanceTo(this.aim) * 0.9, 26, 44); soft = 9; }
    else if (s.over) { this.turn += dt * 0.12; this.eye.set(Math.sin(this.turn) * 13 * far, 6.5, side * Math.cos(this.turn) * 13 * far); this.aim.set(0, 0.6, 0); fov = 42; }
    else if (this.mode === 'player') { const x = own.x, z = own.z; this.eye.set(clamp(x - way * 5.6 * far, -PITCH.FenceX + 0.4, PITCH.FenceX - 0.4), 3 * far, z); this.aim.set(x + way * 5.5, 0.75, z + (clamp(bz, z - 7, z + 7) - z) * 0.5); fov = upright ? 62 : 52; }
    else if (upright) {
      // Far enough away for both the own player and the ball; when that is too far, the own player stays in the picture.
      const over = this.mode === 'over', close = this.mode === 'ball', high = over ? 25 : close ? 5.2 : 9.5, back = over ? 5 : close ? 8 : 12.5; fov = over ? 44 : close ? 50 : 54; const wide = camera.aspect * Math.tan(fov * Math.PI / 360), k = close ? 0.8 : 0.5;
      const dz = Math.abs(bz - own.z) * (close ? 0.8 : 0.5) + 2, dx = Math.abs(bx - own.x), full = Math.hypot(high, back), grow = clamp(Math.max(dz / wide / full, 0.8 + dx / 34), 1, 1.55) * this.near, half = Math.max(0.5, full * grow * wide - 1.1);
      const z = clamp(own.z + (bz - own.z) * k, own.z - half, own.z + half), x = clamp(own.x + (bx - own.x) * k, own.x - (close ? 5.5 : 9 * grow), own.x + (close ? 5.5 : 9 * grow)); this.eye.set(x - way * back * grow, high * grow, z); this.aim.set(x + way * (over ? 0 : 1.5), 0.6, z);
    }
    else if (this.mode === 'over') { const x = clamp(clamp((own.x + bx) / 2, -11, 11), own.x - 13, own.x + 13); this.eye.set(x, 24 * far, side * 5.4); this.aim.set(x, 0, 0); fov = 40; }
    else {
      const close = this.mode === 'ball', k = close ? 0.85 : 0.62, x = clamp(clamp(own.x + (bx - own.x) * k, -14.5, 14.5), own.x - (close ? 5 : 9), own.x + (close ? 5 : 9)), z = clamp(own.z + (bz - own.z) * k, -8, 8), apart = clamp(Math.abs(bx - own.x) - 7, 0, 12);
      this.eye.set(x, (close ? 5.6 : 9.2 + apart * 0.42) * far, z * 0.55 + side * (close ? 8.6 : 14.6 + apart * 0.6) * far); this.aim.set(x, 0.6, z * 0.8); fov = close ? 40 : 38;
    }
    const jump = this.fresh || this.replayed !== (s.replay !== null), a = jump ? 1 : 1 - Math.exp(-dt * soft), b = jump ? 1 : 1 - Math.exp(-dt * (s.replay !== null ? 14 : 5)); this.fresh = false; this.replayed = s.replay !== null; this.at.lerp(this.eye, a); this.to.lerp(this.aim, b);
    camera.position.set(middle.x + this.at.x, middle.y + this.at.y, middle.z + this.at.z); camera.near = 0.1; if (Math.abs(camera.fov - fov) > 0.01) camera.fov = jump ? fov : camera.fov + (fov - camera.fov) * a; camera.lookAt(middle.x + this.to.x, middle.y + this.to.y, middle.z + this.to.z); camera.updateProjectionMatrix();
    this.yaw = upright || this.mode === 'player' ? -way * Math.PI / 2 : side > 0 ? 0 : Math.PI;
  }
}
