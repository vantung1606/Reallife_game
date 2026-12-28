import { PARK } from '../park/plan';

export type P3 = readonly [x: number, y: number, z: number];
/** The flight of a shuttle; the same steps as Realm.Domain/Badminton/Shuttle.cs, so both sides see the same curve. Coordinates count from the middle of the court. */
const STEP = 1 / 120, G = 9.81, FALLS = 6.8, DRAG = G / (FALLS * FALLS), FLOOR = 0.03, LONGEST = 720;
const top = (x: number) => PARK.post - (PARK.post - PARK.middle) * (1 - Math.min(1, x * x / PARK.courtX ** 2));
export class Flight {
  private readonly path: P3[] = []; readonly netted: boolean = false;
  constructor(from: P3, speed: P3) {
    let [x, y, z] = from, [vx, vy, vz] = speed; this.path.push([x, y, z]);
    for (let i = 0; i < LONGEST && y > FLOOR; i++) {
      const wx = x, wy = y, wz = z, k = DRAG * Math.hypot(vx, vy, vz); vx -= k * vx * STEP; vy += (-G - k * vy) * STEP; vz -= k * vz * STEP; x += vx * STEP; y += vy * STEP; z += vz * STEP;
      if (!this.netted && wz * z < 0) { const t = wz / (wz - z), hy = wy + (y - wy) * t, hx = wx + (x - wx) * t; if (hy < top(hx) && hy > PARK.middle - 0.76 && Math.abs(hx) < PARK.courtX) { this.netted = true; z = wz > 0 ? 0.04 : -0.04; vx *= 0.15; vy = Math.min(0, vy) * 0.2; vz = (wz > 0 ? 1 : -1) * 0.35; } }
      this.path.push([x, y, z]);
    }
    const last = this.path[this.path.length - 1]; if (last[1] < FLOOR) this.path[this.path.length - 1] = [last[0], FLOOR, last[2]];
  }
  get lasts() { return (this.path.length - 1) * STEP; } get lands() { return this.path[this.path.length - 1]; }
  at(t: number): P3 { const k = Math.min(this.path.length - 1, Math.max(0, t / STEP)), i = Math.floor(k), a = this.path[i], b = this.path[i + 1]; return b ? [a[0] + (b[0] - a[0]) * (k - i), a[1] + (b[1] - a[1]) * (k - i), a[2] + (b[2] - a[2]) * (k - i)] : a; }
}
/** The ground somebody may stand on, from the middle of the court; the same rule as Match.Ground. */
export function groundOf(side: 0 | 1, phase: string, server: number, from: number) {
  const w = side === 0 ? 1 : -1; let near = -w * 0.55, far = -w * (PARK.courtZ + 1.75), x0 = -PARK.courtX - 1.3, x1 = -x0;
  if (phase === 'serve' || phase === 'ready') { const right = side === server ? from : -from; near = -w * (PARK.short + 0.25); far = -w * (PARK.courtZ - 0.3); [x0, x1] = right > 0 ? [0.15, PARK.single - 0.1] : [-PARK.single + 0.1, -0.15]; }
  return { x0, x1, z0: Math.min(near, far), z1: Math.max(near, far) };
}
export const STRIDE = 0.32;
