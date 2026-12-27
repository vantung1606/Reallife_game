import { PITCH } from './field';

/** How footballers run: the numbers and the steps of Kicker.Run on the server. A test compares both. */
export const RUN = { Body: 0.32, Jog: 4.4, Sprint: 6.5, Gain: 15, Brake: 21, Turn: 11, Tire: 0.085, Rest: 0.06, Carry: 0.9 } as const;
export const STEP = 0.05;
export interface Runner { x: number; z: number; vx: number; vz: number; yaw: number; breath: number }
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** One step. aim: at most 1 long; pace: a share of the best speed. */
export function run(r: Runner, dt: number, aim: { x: number; z: number }, wantsFast: boolean, pace = 1, carrying = false): Runner {
  const push = aim.x * aim.x + aim.z * aim.z, fast = wantsFast && r.breath > 0.05 && push > 0.2, breath = Math.min(1, Math.max(0, r.breath + (fast ? -RUN.Tire : RUN.Rest) * dt)), top = (fast ? RUN.Sprint : RUN.Jog) * pace * (carrying ? RUN.Carry : 1), wx = aim.x * top, wz = aim.z * top, gx = wx - r.vx, gz = wz - r.vz;
  const slower = wx * r.vx + wz * r.vz < 0 || wx * wx + wz * wz < r.vx * r.vx + r.vz * r.vz, most = (slower ? RUN.Brake : RUN.Gain) * dt, gap = Math.hypot(gx, gz), vx = gap <= most ? wx : r.vx + gx / gap * most, vz = gap <= most ? wz : r.vz + gz / gap * most;
  const yaw = push > 0.01 ? r.yaw + Math.max(-RUN.Turn * dt, Math.min(RUN.Turn * dt, turnTo(r.yaw, Math.atan2(aim.x, aim.z)))) : r.yaw; return { x: r.x + vx * dt, z: r.z + vz * dt, vx, vz, yaw, breath };
}
interface Wish { q: number; x: number; z: number; p: number }
const EDGE_X = PITCH.FenceX - RUN.Body, EDGE_Z = PITCH.FenceZ - RUN.Body, keep = (v: number, edge: number) => Math.min(edge, Math.max(-edge, v));

/** The footballer the player steers: moves at once, and is put right by every answer of the server. */
export class OwnRunner {
  now: Runner = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, breath: 1 }; private before: Runner = this.now; private wishes: Wish[] = []; private acc = 0; private off = { x: 0, z: 0 }; private free = true; private fresh = true; carrying = false; held = false; /** Seconds until the next trick, and what the server says is going on. */ rest = 0; act = 0;
  /** Somebody else is steered from now on. */
  begin() { this.fresh = true; this.wishes = []; this.off = { x: 0, z: 0 }; this.acc = 0; }
  private step(r: Runner, w: Wish): Runner { if (!this.free) return { ...r, x: r.x + r.vx * STEP * 0.6, z: r.z + r.vz * STEP * 0.6 }; const n = run(r, STEP, w.p ? w : { x: 0, z: 0 }, w.p === 3, this.held ? 0.55 : 1, this.carrying); return { ...n, x: keep(n.x, EDGE_X), z: keep(n.z, EDGE_Z) }; }
  update(dt: number, dir: { x: number; z: number; pace: number }, number: () => number, send: (w: Wish) => void) {
    if (this.fresh) return; this.rest = Math.max(0, this.rest - dt); this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= STEP) { this.acc -= STEP; const w: Wish = { q: number(), x: Math.round(dir.x * 1e3) / 1e3, z: Math.round(dir.z * 1e3) / 1e3, p: dir.pace ? (dir.pace === 3 ? 3 : 2) : 0 }; send(w); this.wishes.push(w); if (this.wishes.length > 40) this.wishes.shift(); this.before = this.now; this.now = this.step(this.now, w); }
    const fade = Math.exp(-dt * 9); this.off.x *= fade; this.off.z *= fade;
  }
  confirm(q: number, s: readonly number[], act: number, rest: number, free: boolean) {
    const was = this.now, [x, z, vx, vz, yaw, breath] = s; this.act = act; this.rest = rest; this.free = free; this.wishes = this.wishes.filter(w => w.q > q); let r: Runner = { x, z, vx, vz, yaw, breath }; for (const w of this.wishes) r = this.step(r, w);
    this.now = r; if (this.fresh) { this.fresh = false; this.before = r; return; } const dx = was.x - r.x, dz = was.z - r.z; this.before = { ...this.before, x: this.before.x - dx, z: this.before.z - dz };
    // Large jumps, such as going to the place of a kick-off, are shown as they are.
    if (Math.hypot(dx, dz) < 2.5) { this.off.x += dx; this.off.z += dz; } else this.off = { x: 0, z: 0 };
  }
  get ready() { return !this.fresh; }
  /** What to draw: between the last two steps, with corrections spread over several frames. */
  get view(): Runner { const t = this.acc / STEP, a = this.before, b = this.now; return { ...b, x: a.x + (b.x - a.x) * t + this.off.x, z: a.z + (b.z - a.z) * t + this.off.z, yaw: a.yaw + turnTo(a.yaw, b.yaw) * t }; }
}
