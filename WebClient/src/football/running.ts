import { PITCH } from './field';
import { type Launch, type Order, type Play, type Rolling, roll, step as together, TOUCHED } from './feet';
import type { NearBall } from './protocol';

/** How footballers run: the numbers and the steps of Kicker.Run on the server. A test compares both. */
export const RUN = { Body: 0.32, Jog: 4.4, Sprint: 6.5, Gain: 15, Brake: 21, Turn: 11, Tire: 0.085, Rest: 0.06, Carry: 0.9 } as const;
export const STEP = 0.05;
export interface Runner { x: number; z: number; vx: number; vz: number; yaw: number; breath: number }
/** The shorter way round. Straight about is always to the left, so that the page and the server turn the same way. */
export const turnTo = (from: number, to: number) => { const t = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return t < -3.09 ? t + Math.PI * 2 : t; };
/** One step. aim: at most 1 long; pace: a share of the best speed. */
export function run(r: Runner, dt: number, aim: { x: number; z: number }, wantsFast: boolean, pace = 1, carrying = false): Runner {
  const push = aim.x * aim.x + aim.z * aim.z, fast = wantsFast && r.breath > 0.05 && push > 0.2, breath = Math.min(1, Math.max(0, r.breath + (fast ? -RUN.Tire : RUN.Rest) * dt)), top = (fast ? RUN.Sprint : RUN.Jog) * pace * (carrying ? RUN.Carry : 1), wx = aim.x * top, wz = aim.z * top, gx = wx - r.vx, gz = wz - r.vz;
  const slower = wx * r.vx + wz * r.vz < 0 || wx * wx + wz * wz < r.vx * r.vx + r.vz * r.vz, most = (slower ? RUN.Brake : RUN.Gain) * dt, gap = Math.hypot(gx, gz), vx = gap <= most ? wx : r.vx + gx / gap * most, vz = gap <= most ? wz : r.vz + gz / gap * most;
  const yaw = push > 0.01 ? r.yaw + Math.max(-RUN.Turn * dt, Math.min(RUN.Turn * dt, turnTo(r.yaw, Math.atan2(aim.x, aim.z)))) : r.yaw; return { x: r.x + vx * dt, z: r.z + vz * dt, vx, vz, yaw, breath };
}
interface Wish { q: number; x: number; z: number; p: number; order?: Order }
/** A foot at the ball: in or ago in seconds, which foot, for what, and for a kick the way it goes. */
export interface Meeting { t: number; foot: number; what: number; yaw?: number }
/** What the feet of somebody do with the ball: the touch to come and the one that has been. */
export interface Steps { next: Meeting | null; last: Meeting | null }
const EDGE_X = PITCH.FenceX - RUN.Body, EDGE_Z = PITCH.FenceZ - RUN.Body, keep = (v: number, edge: number) => Math.min(edge, Math.max(-edge, v));

/** The footballer the player steers: moves at once, and is put right by every answer of the server. */
export class OwnRunner {
  now: Runner = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, breath: 1 }; private before: Runner = this.now; private wishes: Wish[] = []; private acc = 0; private off = { x: 0, z: 0 }; private free = true; private fresh = true; carrying = false; held = false; /** Seconds until the next trick, and what the server says is going on. */ rest = 0; act = 0;
  /** The ball near the feet, moved on like the player; null while it is far away or in the hands. */ play: Play | null = null; private wasPlay: Play | null = null; private offBall = { x: 0, y: 0, z: 0 }; private ahead: (Play | null)[] = []; private order: Order | undefined; private last: Meeting | null = null; private weight = 0; /** Seconds since the picture before. */ private passed = 0;
  /** A pitch without lines, and how a kick sends the ball. */ open = false; launch: Launch = (s, aim) => ({ v: [aim[0] * (9 + 9 * s.power), 1, aim[1] * (9 + 9 * s.power)], spin: [0, 0, 0] });
  /** Somebody else is steered from now on. */
  begin() { this.fresh = true; this.wishes = []; this.off = { x: 0, z: 0 }; this.acc = 0; this.play = this.wasPlay = null; this.ahead = []; this.order = undefined; this.last = null; this.weight = 0; this.shot = null; }
  /** The last kick of the player: how many so far, and the ball as it left the foot. */ shot: { n: number; ball: Rolling } | null = null;
  private off_(p: Play, from: Rolling | null) { const b = p.sent ?? { ...p.ball, x: from?.x ?? p.ball.x, y: from?.y ?? p.ball.y, z: from?.z ?? p.ball.z }, o = this.offBall; this.shot = { n: (this.shot?.n ?? 0) + 1, ball: { ...b, x: b.x + o.x, y: b.y + o.y, z: b.z + o.z } }; }
  /** The number of the step that comes next. */ get next() { return this.sent + 1; } private sent = 0;
  /** A kick, from the next step on. */
  kick(o: Order) { if (this.play && !this.held) this.order = o; }
  private step(r: Runner, p: Play | null, w: Wish): [Runner, Play | null] {
    if (!this.free) return [{ ...r, x: r.x + r.vx * STEP * 0.6, z: r.z + r.vz * STEP * 0.6 }, p && { ...p, swing: null, has: Math.min(0, p.has), kicked: p.kicked + STEP, ball: roll(p.ball, STEP) }];
    let n: Runner, q: Play | null = null; if (p && !this.held) [n, q] = together(r, p, { x: w.x, z: w.z, pace: w.p, order: w.order }, this.open, this.launch); else n = run(r, STEP, w.p ? w : { x: 0, z: 0 }, w.p === 3, this.held ? 0.55 : 1, this.carrying); return [{ ...n, x: keep(n.x, EDGE_X), z: keep(n.z, EDGE_Z) }, q];
  }
  update(dt: number, dir: { x: number; z: number; pace: number }, number: () => number, send: (w: { q: number; x: number; z: number; p: number }) => void) {
    this.passed = dt; if (this.fresh) return; this.rest = Math.max(0, this.rest - dt); this.acc = Math.min(this.acc + dt, 0.25); if (this.last) this.last.t += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP; const i = { q: number(), x: Math.round(dir.x * 1e3) / 1e3, z: Math.round(dir.z * 1e3) / 1e3, p: dir.pace ? (dir.pace === 3 ? 3 : 2) : 0 }, w: Wish = this.order ? { ...i, order: this.order } : i; this.order = undefined; this.sent = i.q; send(i); this.wishes.push(w); if (this.wishes.length > 40) this.wishes.shift(); this.before = this.now; this.wasPlay = this.play; [this.now, this.play] = this.step(this.now, this.play, w);
      // The touch was made where this step began, and that is what is seen now.
      if (this.play && this.wasPlay && this.play.n !== this.wasPlay.n) { const s = this.wasPlay.swing ?? null; this.last = { t: this.acc, foot: this.play.touch.foot, what: this.play.touch.what, yaw: s && this.play.touch.what ? this.aim(s.aim) : undefined }; if (this.play.touch.what) this.off_(this.play, null); }
      this.look(i);
    }
    const fade = Math.exp(-dt * 9), o = this.offBall; this.off.x *= fade; this.off.z *= fade; o.x *= fade; o.y *= fade; o.z *= fade;
    const p = this.play, near = !!p && (p.has > 0 || !!p.swing || p.kicked < 0.12 || p.has === 0 && p.kicked > 0.5 && this.comes(p.ball)); this.weight = p ? Math.min(1, Math.max(0, this.weight + (near ? dt / 0.25 : -dt / 0.5))) : 0; if (!p || !p.has && this.weight === 0) this.last = this.last && this.last.t < 0.5 ? this.last : null;
  }
  /** Whether a loose ball is about to be at the feet; one that only flies past stays where the server shows it. */
  private comes(b: Rolling) { const x = b.x - this.now.x, z = b.z - this.now.z, u = b.vx - this.now.vx, w = b.vz - this.now.vz, far = Math.hypot(x, z), fast = u * u + w * w; if (far > 2.4) return false; if (Math.hypot(b.vx, b.vz) < 3) return true; const t = Math.max(0, -(x * u + z * w) / fast); return t > 0 && t < 0.4 && Math.hypot(x + u * t, z + w * t) < 0.7; }
  private aim(a: readonly [number, number]) { return a[0] ** 2 + a[1] ** 2 < 0.04 ? this.now.yaw : Math.atan2(a[0], a[1]); }
  /** What the next two steps will bring if the player goes on like this, so that a foot can be on its way. */
  private look(w: Wish) { this.ahead = []; let r = this.now, p = this.play; for (let k = 0; k < 2 && p; k++) { [r, p] = this.step(r, p, w); this.ahead.push(p); } }
  confirm(q: number, s: readonly number[], act: number, rest: number, free: boolean, near?: NearBall | null) {
    const was = this.now, ball = this.play?.ball ?? null, [x, z, vx, vz, yaw, breath] = s; this.act = act; this.rest = rest; this.free = free; this.wishes = this.wishes.filter(w => w.q > q); let r: Runner = { x, z, vx, vz, yaw, breath }, p: Play | null = near ? { ball: { x: near.b[0], y: near.b[1], z: near.b[2], vx: near.b[3], vy: near.b[4], vz: near.b[5], sx: near.b[6], sy: near.b[7], sz: near.b[8] }, has: near.c, due: near.f[0], since: near.f[1], foot: near.f[2], want: [near.f[3], near.f[4]], kicked: near.f[5], swing: near.w && { what: near.w.k, power: near.w.p, aim: [near.w.v[0], near.w.v[1]], curl: near.w.v[2], in: near.w.v[3], waited: near.w.v[4], foot: near.w.v[5], head: near.b[1] > 0.75 }, n: 0, touch: { foot: near.f[2], what: TOUCHED.Lead } } : null;
    for (const w of this.wishes) [r, p] = this.step(r, p, w); if (!near && this.weight > 0 && !this.held && this.play) p = this.play;   // out of the server's sight it rolls on until the picture has let go of it
    // A kick that comes with the answer before it was seen here is seen now.
    const s0 = this.play?.swing; if (s0 && p && !p.swing && p.has <= 0 && p.kicked < 0.3) { this.last = { t: 0, foot: s0.foot, what: s0.head ? TOUCHED.Head : s0.what === 2 ? TOUCHED.Shoot : TOUCHED.Pass, yaw: this.aim(s0.aim) }; this.off_(p, ball); }
    if (s0 && p?.swing) p = { ...p, swing: { ...p.swing, foot: s0.foot } };   // the leg that swings goes on
    const n = this.play?.n ?? 0; if (p) p = { ...p, n }; this.now = r; this.play = p; if (this.fresh) { this.fresh = false; this.before = r; this.wasPlay = p; return; } const dx = was.x - r.x, dz = was.z - r.z; this.before = { ...this.before, x: this.before.x - dx, z: this.before.z - dz };
    // Large jumps, such as going to the place of a kick-off, are shown as they are.
    if (Math.hypot(dx, dz) < 2.5) { this.off.x += dx; this.off.z += dz; } else this.off = { x: 0, z: 0 };
    if (p && ball && this.wasPlay) { const b = p.ball, ex = ball.x - b.x, ey = ball.y - b.y, ez = ball.z - b.z, w = this.wasPlay.ball, o = this.offBall; this.wasPlay = { ...this.wasPlay, ball: { ...w, x: w.x - ex, y: w.y - ey, z: w.z - ez } }; if (Math.hypot(ex, ez) < 4) { o.x += ex; o.y += ey; o.z += ez; } else this.offBall = { x: 0, y: 0, z: 0 }; } else { this.wasPlay = p; this.offBall = { x: 0, y: 0, z: 0 }; }
  }
  get ready() { return !this.fresh; }
  /** What to draw: between the last two steps, with corrections spread over several frames. */
  get view(): Runner { const t = this.acc / STEP, a = this.before, b = this.now; return { ...b, x: a.x + (b.x - a.x) * t + this.off.x, z: a.z + (b.z - a.z) * t + this.off.z, yaw: a.yaw + turnTo(a.yaw, b.yaw) * t }; }
  /** The ball as it is now, and how much of the picture follows it instead of the server's moments, which are a little older. */
  get ball(): { x: number; y: number; z: number; w: number } | null { if (!this.play || !this.wasPlay || this.weight <= 0) return null; const l = this.last, t = l?.what && l.t <= Math.min(this.passed, 0.04) + 1e-6 ? 0 : this.acc / STEP, /* the picture of a kick shows the touch itself */ a = this.wasPlay.ball, b = this.play.ball, o = this.offBall, w = this.weight; return { x: a.x + (b.x - a.x) * t + o.x, y: a.y + (b.y - a.y) * t + o.y, z: a.z + (b.z - a.z) * t + o.z, w: w * w * (3 - 2 * w) }; }
  /** The feet at the ball, as they are seen now. */
  get steps(): Steps | null {
    const p = this.play; if (!p || this.held) return this.last && this.last.t < 0.5 ? { next: null, last: this.last } : null; let next: Meeting | null = null; const left = STEP - this.acc, s = p.swing;
    const k = this.ahead.findIndex((q, i) => q && q.n !== (i ? this.ahead[i - 1]?.n : p.n)); if (k >= 0) { const q = this.ahead[k]!; next = { t: left + k * STEP, foot: q.touch.foot, what: q.touch.what }; } else if (s || p.has > 0) next = { t: left + Math.max(this.ahead.length, Math.ceil((s ? s.in : p.due) / STEP - 1e-3) - 1) * STEP, foot: s ? s.foot : p.foot, what: s ? (s.head ? TOUCHED.Head : s.what === 2 ? TOUCHED.Shoot : TOUCHED.Pass) : TOUCHED.Lead };
    if (next?.what && s) next.yaw = this.aim(s.aim); return { next, last: this.last };
  }
}
