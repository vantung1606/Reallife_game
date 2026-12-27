import { BALL, PITCH } from './field';
import { RUN, run, type Runner, STEP, turnTo } from './running';

// The own footballer and the ball at the own feet, one tick at a time: the same rule as Feet.cs, Ball.cs and Match.Play.cs on the server, so that a touch or a kick
// is seen when it is made and not when the answer comes. The server's answers put it right. football.test.ts and FootballTests.cs run the same ways.
export const FEET = { Reach: 0.66, Legs: 0.3, Most: 14, React: 0.05, Apart: 0.1, Wide: 1.2 } as const;
/** Seconds from the decision to the touch. */
export const SWING = { ForPass: 0.15, ForShot: 0.2, Hang: 0.1, Longest: 0.76 } as const;
/** What a touch is for: leading or stopping the ball, a pass, a shot, a header. */
export const TOUCHED = { Lead: 0, Pass: 1, Shoot: 2, Head: 3 } as const;
type Pair = readonly [number, number];
export interface Rolling { x: number; y: number; z: number; vx: number; vy: number; vz: number; sx: number; sy: number; sz: number }
/** what: 0 a pass, 1 a high one, 2 a shot; the order of Realm.Domain.Football.Order. */
export interface Swing { what: number; power: number; aim: Pair; curl: number; in: number; waited: number; foot: number; head: boolean }
/** The ball near the own footballer. has: 1 it is ours, 0 nobody's, -1 somebody else's. n counts the touches; foot is the one that comes next, touch the last one. */
export interface Play { ball: Rolling; has: number; due: number; since: number; foot: number; want: Pair; kicked: number; swing: Swing | null; n: number; touch: { foot: number; what: number }; /** The ball as the last kick sent it off. */ sent?: Rolling }
/** How the ball leaves; what it depends on besides the kick itself (team-mates) only the match knows. */
export type Launch = (s: Swing, aim: Pair, ball: Rolling, r: Runner) => { v: [number, number, number]; spin: [number, number, number] };

const len = (x: number, z: number) => Math.hypot(x, z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), heading = (yaw: number): Pair => [Math.sin(yaw), Math.cos(yaw)], unit = (x: number, z: number): Pair => { const l = len(x, z); return l < 1e-4 ? [0, 0] : [x / l, z / l]; };
/** Metres from one step of a foot to the next one of the same foot. */
export const cycle = (speed: number) => (speed > 5.1 ? 2.07 : speed > 2.3 ? 1.39 : 0.71);

/** Free flight, bounces and rolling; posts, nets and other people are left to the server. meet: asked after every short step. */
export function roll(b: Rolling, dt: number, meet?: (b: Rolling) => boolean): Rolling {
  const o = { ...b }, steps = Math.max(3, Math.ceil(Math.hypot(b.vx, b.vy, b.vz) * dt / 0.07)), h = dt / steps, R = BALL;
  for (let i = 0; i < steps; i++) {
    const s = Math.hypot(o.vx, o.vy, o.vz), cx = o.sy * o.vz - o.sz * o.vy, cy = o.sz * o.vx - o.sx * o.vz, cz = o.sx * o.vy - o.sy * o.vx; o.vx += (-o.vx * 0.0135 * s + cx * 0.0055) * h; o.vy += (-9.81 - o.vy * 0.0135 * s + cy * 0.0055) * h; o.vz += (-o.vz * 0.0135 * s + cz * 0.0055) * h; o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h; const less = 1 - 0.25 * h; o.sx *= less; o.sy *= less; o.sz *= less;
    if (o.y <= R) { o.y = R; const fall = -o.vy; if (fall >= 0) {
      const px = o.vx + o.sz * R, pz = o.vz - o.sx * R, l = len(px, pz), bounce = fall > 0.9, push = 0.55 * (bounce ? 1.58 * fall : 9.81 * h); if (l > 1e-3) { const k = -Math.min(push / l, 0.4), dx = px * k, dz = pz * k, q = 1.5 / R; o.vx += dx; o.vz += dz; o.sx -= dz * q; o.sz += dx * q; }
      if (bounce) o.vy = fall * 0.58; else { o.vy = 0; const v = len(o.vx, o.vz); if (v < 0.03) o.vx = o.vz = o.sx = o.sy = o.sz = 0; else { const k = Math.max(0, 1 - (1.05 + 0.13 * v) * h / v), t = Math.min(1, 12 * h); o.vx *= k; o.vz *= k; o.sy *= 1 - 2 * h; o.sx += (o.vz / R - o.sx) * t; o.sz += (-o.vx / R - o.sz) * t; } } } }
    if (meet?.(o)) break;
  }
  return o;
}

/** How far somebody gets who changes from one way of running to another. */
function way(v: Pair, want: Pair, t: number): Pair {
  const gx = want[0] - v[0], gz = want[1] - v[1], l = len(gx, gz); if (l < 1e-4) return [v[0] * t, v[1] * t]; const a = want[0] * v[0] + want[1] * v[1] < 0 || want[0] ** 2 + want[1] ** 2 < v[0] ** 2 + v[1] ** 2 ? RUN.Brake : RUN.Gain, u = Math.min(t, l / a), k = a * u * u / 2 / l; return [v[0] * u + gx * k + want[0] * (t - u), v[1] * u + gz * k + want[1] * (t - u)];
}
/** The foot gives the ball the speed that brings it to the next foot at the next touch. */
function touch(p: Play, r: Runner, me: Pair, want: Pair, towards: Pair, free: boolean) {
  const b = p.ball, ox = b.x - me[0], oz = b.z - me[1], off = len(ox, oz), to = Math.atan2(towards[0], towards[1]), bearing = off < 1e-3 ? to : Math.atan2(ox, oz), about = turnTo(bearing, to), turn = about < -2.7 ? about + Math.PI * 2 : about /* nearly straight about: always round the same side */, pace = len(...want), now = len(r.vx, r.vz), v: Pair = [r.vx, r.vz], pt = side(me, b, heading(r.yaw), p.foot);
  const stride = cycle(pace) / 2 / Math.max(0.5, pace); let t = Math.abs(turn) > 0.8 ? 0.22 : pace < 0.5 ? 0.35 : stride * 3 < 0.62 ? stride * 3 : Math.min(0.5, stride), sx = 0, sz = 0; p.foot = -pt;
  for (;;) {
    const g = heading(bearing + clamp(turn, -1.75, 1.75)), far = 0.44 + 0.017 * pace, w = way(v, want, t), aside = t > 0.25 && now > 1 ? 0.06 * p.foot : 0; let tx = me[0] + w[0] + g[0] * far + towards[1] * aside, tz = me[1] + w[1] + g[1] * far - towards[0] * aside; if (!free) { tx = clamp(tx, -PITCH.Length + 0.15, PITCH.Length - 0.15); tz = clamp(tz, -PITCH.Width + 0.15, PITCH.Width - 0.15); }
    sx = (tx - b.x) / t; sz = (tz - b.z) / t; const l = len(sx, sz), slows = 1.05 + 0.13 * l; if (l > 0.05) { const k = 1 + slows * t / 2 / l; sx *= k; sz *= k; } else sx = sz = 0; if (t < 0.12) break;
    let most = 0; const s = len(sx, sz); for (let i = 1; i < 4; i++) { const u = t * i / 4, q = way(v, want, u), back = l > 0.05 ? slows * u * u / 2 / s : 0; most = Math.max(most, len(ox + sx * (u - back) - q[0], oz + sz * (u - back) - q[1])); } if (most <= Math.max(FEET.Reach - 0.05, off + 0.02)) break; t = t > 0.25 ? 0.22 : t - 0.06;
  }
  const px = sx - b.vx, pz = sz - b.vz, push = len(px, pz); if (push > FEET.Most) { sx = b.vx + px / push * FEET.Most; sz = b.vz + pz / push * FEET.Most; }
  p.ball = { ...b, vx: sx, vy: b.y > BALL + 0.02 ? Math.min(0, b.vy) * 0.3 : 0, vz: sz, sx: sz / BALL, sy: 0, sz: -sx / BALL }; p.due = t; p.since = 0; p.want = want; p.n++; p.touch = { foot: pt, what: TOUCHED.Lead };
}
function lead(p: Play, r: Runner, want: Pair, towards: Pair, free: boolean) {
  p.since += STEP; p.due -= STEP; const me: Pair = [r.x - r.vx * STEP, r.z - r.vz * STEP]; { const b = p.ball, ox = b.x - me[0], oz = b.z - me[1], l = len(ox, oz); if (l < FEET.Legs && b.y <= 1.3) { const n: Pair = l < 1e-3 ? heading(r.yaw) : [ox / l, oz / l], into = -((b.vx - r.vx) * n[0] + (b.vz - r.vz) * n[1]), k = into > 0 ? into * 1.1 : 0; p.ball = { ...b, x: b.x + n[0] * (FEET.Legs - l), z: b.z + n[1] * (FEET.Legs - l), vx: b.vx + n[0] * k, vz: b.vz + n[1] * k }; } }
  const b = p.ball, far = len(b.x - me[0], b.z - me[1]); if (p.due > FEET.React + 1e-3 && len(want[0] - p.want[0], want[1] - p.want[1]) > 1.2) { p.due = Math.max(FEET.React, FEET.Apart - p.since); p.foot = side(me, b, heading(r.yaw), p.foot); p.want = want; }
  if (p.due > 1e-4 && leaves(r, b)) p.due = 0;
  if (p.due > 1e-4 || far > FEET.Reach || b.y > 0.75) return; touch(p, r, me, want, towards, free);
}
/** Whether a ball that nobody touches now is out of reach in the next tick. */
function leaves(r: Runner, b: Rolling) { const next = len(b.x + b.vx * STEP - r.x, b.z + b.vz * STEP - r.z); return next > FEET.Reach - 0.02 && next > len(b.x - r.x + r.vx * STEP, b.z - r.z + r.vz * STEP); }
/** The foot on whose side the ball lies; the one that was to come next when it lies in the middle. */
function side(at: Pair, b: Rolling, to: Pair, next: number) { const left = (b.x - at[0]) * to[1] - (b.z - at[1]) * to[0]; return left > 0.12 ? 1 : left < -0.12 ? -1 : next; }
function ready(at: Pair, b: Rolling, aim: Pair, waited: number) { const dx = b.x - at[0], dz = b.z - at[1], l = len(dx, dz); return l <= FEET.Reach && b.y < 2 && (l < 0.05 || waited > 0.41 || b.y > 0.75 || Math.abs(turnTo(Math.atan2(dx, dz), Math.atan2(aim[0], aim[1]))) < FEET.Wide); }
/** When a loose ball is at the foot of somebody who waits for it. */
function meets(r: Runner, b: Rolling) { for (let k = 0; k < 8; k++) { const t = k * 0.05; if (len(b.x + b.vx * t - r.x - r.vx * t, b.z + b.vz * t - r.z - r.vz * t) < 0.52) return t; } return null; }
/** Where the ball will be if nobody touches it. */
function soon(b: Rolling, t: number): [number, number, number] {
  if (b.y < 0.4 && Math.abs(b.vy) < 2) { const s = len(b.vx, b.vz); if (s < 0.05) return [b.x, b.y, b.z]; const stop = s / (1.05 + 0.09 * s), u = Math.min(t, stop), k = u - u * u / (2 * stop); return [b.x + b.vx * k, b.y, b.z + b.vz * k]; }
  const k = 1 / (1 + 0.0135 * Math.hypot(b.vx, b.vy, b.vz) * t * 0.5); return [b.x + b.vx * t * k, Math.max(BALL, b.y + b.vy * t - 9.81 / 2 * t * t), b.z + b.vz * t * k];
}
const aimed = (r: Runner, aim: Pair): Pair => (aim[0] ** 2 + aim[1] ** 2 < 0.04 ? heading(r.yaw) : unit(...aim));

export interface Order { what: number; power: number; aim: Pair; curl: number }
/** The leg begins to swing, if the ball can be kicked from here. */
export function begin(p: Play, r: Runner, o: Order): Play {
  if (p.swing || p.has < 0) return p; let long: number = o.what === 2 ? SWING.ForShot : SWING.ForPass; const b = p.ball;
  if (!p.has) { if (p.kicked <= 0.25 || b.y >= 2 || len(b.x - r.x, b.z - r.z) >= (b.y > 0.7 ? 0.85 : 1.05)) return p; if (Math.hypot(b.vx, b.vy, b.vz) >= 3) { const t = meets(r, b); if (t === null) return p; long = clamp(t, 0.1, 0.3); } }
  const at = soon(b, long); return { ...p, swing: { ...o, in: long, waited: 0, foot: side([r.x, r.z], { ...b, x: at[0], z: at[2] }, aimed(r, o.aim), p.foot), head: at[1] > 0.75 } };
}

/** What the player asks of one tick. */
export interface Ask { x: number; z: number; pace: number; order?: Order }
/** One tick of the own footballer with a ball around. */
export function step(r0: Runner, p0: Play, ask: Ask, free: boolean, launch: Launch, able = true): [Runner, Play] {
  let p: Play = { ...p0, kicked: p0.kicked + STEP }; if (ask.order && able) p = begin(p, r0, ask.order); let aim: Pair = ask.pace ? [ask.x, ask.z] : [0, 0], fast = ask.pace === 3; const s = p.swing ? (p.swing = { ...p.swing }) : null;
  if (s) { const b = p.ball, d = len(b.x - r0.x, b.z - r0.z), v = Math.hypot(b.vx, b.vy, b.vz); if (d > FEET.Reach - 0.04 && (p.has || v <= 3)) { const a = aimed(r0, s.aim), gx = b.vx + (b.x - a[0] * 0.42 - r0.x) / 0.15, gz = b.vz + (b.z - a[1] * 0.42 - r0.z) / 0.15, l = Math.max(RUN.Jog, len(gx, gz)); aim = [gx / l, gz / l]; fast ||= d > FEET.Reach && v > 3; } }
  const quick = fast && r0.breath > 0.05 && aim[0] ** 2 + aim[1] ** 2 > 0.2, top = (quick ? RUN.Sprint : RUN.Jog) * (p.has > 0 ? RUN.Carry : 1), want: Pair = [aim[0] * top, aim[1] * top], r = run(r0, STEP, { x: aim[0], z: aim[1] }, fast, 1, p.has > 0);
  if (s) { const a = aimed(r, s.aim), turn = turnTo(r.yaw, Math.atan2(a[0], a[1])), m = RUN.Turn * STEP; r.yaw += clamp(turn, -m, m); }
  const me: Pair = [r.x - r.vx * STEP, r.z - r.vz * STEP], towards: Pair = len(...want) > 0.3 ? unit(...want) : heading(r.yaw);
  if (s) {
    const a = aimed(r, s.aim); s.waited += STEP; s.in -= STEP; if (ready(me, p.ball, a, s.waited)) { if (s.in <= 1e-4) { const head = p.ball.y > 0.75, l = launch(head ? { ...s, power: s.power * 0.55, curl: 0 } : s, a, p.ball, r); p.ball = { ...p.ball, vx: l.v[0], vy: l.v[1], vz: l.v[2], sx: l.spin[0], sy: l.spin[1], sz: l.spin[2] }; p.sent = p.ball; p.has = 0; p.kicked = 0; p.swing = null; p.n++; p.touch = { foot: s.foot, what: head ? TOUCHED.Head : s.what === 2 ? TOUCHED.Shoot : TOUCHED.Pass }; } } else s.in = Math.max(s.in, SWING.Hang);
    if (p.swing && s.waited > SWING.Longest) p.swing = null;
  }
  if (p.has > 0) {
    if (len(p.ball.x - r.x, p.ball.z - r.z) > 1.9) { p.has = 0; p.swing = null; } else { const w = p.swing, a = w && aimed(r, w.aim); if (!w || !a) lead(p, r, want, towards, free); else if (!ready(me, p.ball, a, w.waited) || leaves(r, p.ball)) { p.due = Math.min(p.due, FEET.React); lead(p, r, want, a, free); } }
  }
  // A loose ball that comes to the feet is stopped.
  let caught = false; p.ball = roll(p.ball, STEP, p.has !== 0 || p.swing || p.kicked < 0.4 || !able ? undefined : b => (caught = len(b.x - r.x, b.z - r.z) < FEET.Reach - 0.06 && b.y < 0.75 && Math.hypot(b.vx - r.vx, b.vz - r.vz) < 13));
  if (caught) { p.has = 1; p.foot = side([r.x, r.z], p.ball, heading(r.yaw), p.foot); touch(p, r, [r.x, r.z], want, towards, free); }
  return [r, p];
}
