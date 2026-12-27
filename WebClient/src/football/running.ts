import { lead, type Led } from './dribble';
import { PITCH } from './field';

/** How footballers run: the numbers and the steps of Kicker.Run on the server. A test compares both. */
export const RUN = { Body: 0.32, Jog: 4.4, Sprint: 6.5, Gain: 15, Brake: 21, Turn: 11, Tire: 0.085, Rest: 0.06, Carry: 0.9 } as const;
export const STEP = 0.05;
export interface Runner { x: number; z: number; vx: number; vz: number; yaw: number; breath: number }
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** The speed that is asked for. */
export const wanted = (r: { breath: number }, aim: { x: number; z: number }, wantsFast: boolean, pace = 1, carrying = false) => { const top = (wantsFast && r.breath > 0.05 && aim.x * aim.x + aim.z * aim.z > 0.2 ? RUN.Sprint : RUN.Jog) * pace * (carrying ? RUN.Carry : 1); return { x: aim.x * top, z: aim.z * top }; };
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
  now: Runner = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, breath: 1 }; private before: Runner = this.now; private wishes: Wish[] = []; private acc = 0; private off = { x: 0, z: 0 }; private free = true; private fresh = true; carrying = false; held = false; /** Whether a kick is on its way, and where the ball may go: a free game has no lines. */ calm = false; open = false;
  /** The ball at the own feet, one step ahead of what is drawn, and when a foot touched it or will: seconds from what is drawn. */ private ball: Led | null = null; private ballWas: Led | null = null; private ballOff = { x: 0, z: 0 }; private touches: { at: number; foot: number }[] = []; private clock = 0; private gone = 0; /** Seconds until the next trick, and what the server says is going on. */ rest = 0; act = 0;
  /** Somebody else is steered from now on. */
  begin() { this.fresh = true; this.wishes = []; this.off = { x: 0, z: 0 }; this.acc = 0; this.ball = this.ballWas = null; this.touches = []; this.gone = 0; }
  private roll(b: Led, before: Runner, r: Runner, w: Wish) { return lead(b, STEP, r, wanted(before, w.p ? w : { x: 0, z: 0 }, w.p === 3, 1, true), this.calm, this.carrying && this.free, this.open ? PITCH.FenceX - 0.3 : PITCH.Length, this.open ? PITCH.FenceZ - 0.3 : PITCH.Width); }
  private step(r: Runner, w: Wish): Runner { if (!this.free) return { ...r, x: r.x + r.vx * STEP * 0.6, z: r.z + r.vz * STEP * 0.6 }; const n = run(r, STEP, w.p ? w : { x: 0, z: 0 }, w.p === 3, this.held ? 0.55 : 1, this.carrying); return { ...n, x: keep(n.x, EDGE_X), z: keep(n.z, EDGE_Z) }; }
  update(dt: number, dir: { x: number; z: number; pace: number }, number: () => number, send: (w: Wish) => void) {
    if (this.fresh) return; this.rest = Math.max(0, this.rest - dt); this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= STEP) { this.acc -= STEP; const w: Wish = { q: number(), x: Math.round(dir.x * 1e3) / 1e3, z: Math.round(dir.z * 1e3) / 1e3, p: dir.pace ? (dir.pace === 3 ? 3 : 2) : 0 }; send(w); this.wishes.push(w); if (this.wishes.length > 40) this.wishes.shift(); this.before = this.now; this.now = this.step(this.now, w); this.clock += STEP; if (this.ball) { this.ballWas = this.ball; const b = this.roll(this.ball, this.before, this.now, w); this.ball = b; this.touches = this.touches.filter(t => t.at < this.clock - STEP * 1.5 && t.at > this.clock - 0.4); if (b.touched) this.touches.push({ at: this.clock - STEP, foot: b.touched }); this.foresee(w); } }
    const fade = Math.exp(-dt * 9); this.off.x *= fade; this.off.z *= fade; this.ballOff.x *= fade; this.ballOff.z *= fade;
  }
  /** The leg has to swing before it is there: what happens in the next steps if the keys stay as they are. */
  private foresee(w: Wish) { let r = this.now, b: Led = this.ball!; for (let i = 0; i < 4; i++) { const n = this.step(r, w), c = this.roll(b, r, n, w); if (c.touched) { this.touches.push({ at: this.clock + i * STEP, foot: c.touched }); return; } r = n; b = c; } }
  confirm(q: number, s: readonly number[], act: number, rest: number, free: boolean, led: readonly number[] | null = null) {
    const was = this.now, [x, z, vx, vz, yaw, breath] = s; this.act = act; this.rest = rest; this.free = free; this.wishes = this.wishes.filter(w => w.q > q); let r: Runner = { x, z, vx, vz, yaw, breath }; if (led) this.calm = led[6] === 1; let b: Led | null = led && { x: led[0], z: led[1], vx: led[2], vz: led[3], since: led[4], foot: led[5] }; let last = b; for (const w of this.wishes) { const n = this.step(r, w); if (b) { last = b; b = this.roll(b, r, n, w); } r = n; }
    // After a kick the ball rolls on here for the moment until the kick is drawn as well.
    if (!b) { if (this.ball && !this.gone) this.gone = this.clock; if (this.clock - this.gone > 0.4) { this.ball = this.ballWas = null; this.touches = []; } } else if (!this.ball || !this.ballWas || this.gone) { this.gone = 0; this.ball = b; this.ballWas = last; this.ballOff = { x: 0, z: 0 }; } else { const bx = this.ball.x - b.x, bz = this.ball.z - b.z; this.ballWas = { ...this.ballWas, x: this.ballWas.x - bx, z: this.ballWas.z - bz }; this.ballOff.x += bx; this.ballOff.z += bz; this.ball = b; }
    this.now = r; if (this.fresh) { this.fresh = false; this.before = r; return; } const dx = was.x - r.x, dz = was.z - r.z; this.before = { ...this.before, x: this.before.x - dx, z: this.before.z - dz };
    // Large jumps, such as going to the place of a kick-off, are shown as they are.
    if (Math.hypot(dx, dz) < 2.5) { this.off.x += dx; this.off.z += dz; } else this.off = { x: 0, z: 0 };
  }
  /** The ball at the own feet as it is drawn, or null when the own player does not have it. */
  get led() { const a = this.ballWas, b = this.ball, t = this.acc / STEP; return a && b ? { x: a.x + (b.x - a.x) * t + this.ballOff.x, z: a.z + (b.z - a.z) * t + this.ballOff.z } : null; }
  /** Touches around now: seconds until each, negative when it is over. */
  get steps() { const now = this.clock - STEP + this.acc; return this.touches.map(t => ({ in: t.at - now, foot: t.foot })); }
  get ready() { return !this.fresh; }
  /** What to draw: between the last two steps, with corrections spread over several frames. */
  get view(): Runner { const t = this.acc / STEP, a = this.before, b = this.now; return { ...b, x: a.x + (b.x - a.x) * t + this.off.x, z: a.z + (b.z - a.z) * t + this.off.z, yaw: a.yaw + turnTo(a.yaw, b.yaw) * t }; }
}
