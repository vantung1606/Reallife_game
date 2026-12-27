import { RUN } from './running';

/** Running with the ball: the steps of Realm.Domain.Football.Dribble, so that the own ball answers at once. A test compares both. */
export const LEAD = { Reach: 0.86, Lost: 1.35, Legs: 0.3 } as const;
const QUICK = 0.12, BEAT = 0.24, HARDEST = 9;
interface P { x: number; z: number }
const clamp = (v: number, e: number) => Math.min(e, Math.max(-e, v));
/** What turf and air take from a rolling ball every second. */
export const slowing = (v: number) => 1.05 + 0.13 * v + 0.0135 * v * v;

/** The new speed of the ball if a foot touches it now, or null while it rolls on. foot: 1 left, -1 right. */
export function touch(at: P, speed: P, want: P, ahead: P, ball: P, roll: P, since: number, foot: number, calm: boolean, edgeX: number, edgeZ: number): P | null {
  const rx = ball.x - at.x, rz = ball.z - at.z, l = Math.hypot(rx, rz); if (l > LEAD.Reach || since < QUICK) return null;
  const pace = Math.hypot(want.x, want.z), moving = pace > 0.5, dx = moving ? want.x / pace : ahead.x, dz = moving ? want.z / pace : ahead.z, lx = dz, lz = -dx, a = rx * dx + rz * dz, s = rx * lx + rz * lz; if (calm && a > 0.2 && l < 0.62 && Math.abs(s) < 0.4) return null;
  const lead = calm ? 0.42 : 0.42 + 0.008 * pace, ex = roll.x - want.x, ez = roll.z - want.z, along = ex * dx + ez * dz, drift = ex * lx + ez * lz, off = l > 1e-6 ? (ex * rx + ez * rz) / l : 0;
  const caught = a < lead && along < 0.1 && since >= BEAT, astray = Math.abs(s + drift * 0.25) > 0.3 || a < 0.12 || l > 0.6 && off > 0.05 && l + off * 0.2 > 0.76;
  if (!moving) { if (Math.hypot(roll.x, roll.z) < 0.12 && a > 0.2 && l < 0.65 && Math.abs(s) < 0.3) return null; } else if (!caught && !astray) return null;
  const gx = want.x - speed.x, gz = want.z - speed.z, change = Math.hypot(gx, gz), push = want.x * speed.x + want.z * speed.z < 0 || pace < Math.hypot(speed.x, speed.z) - 0.05 ? RUN.Brake : RUN.Gain, time = !moving || l > 0.62 || change > 2 ? 0.32 : 0.3 + 0.07 * pace;
  const late = change > push * time, k = late ? push * time * time / (2 * change) : -change / (2 * push), base = late ? speed : want; let ox = dx * lead + lx * 0.05 * foot, oz = dz * lead + lz * 0.05 * foot;
  if (a < 0.15) { const side = Math.abs(s) < 0.02 ? foot : Math.sign(s); ox = dx * 0.2 + lx * 0.46 * side; oz = dz * 0.2 + lz * 0.46 * side; }
  const vx = (clamp(at.x + base.x * time + gx * k + ox, edgeX) - ball.x) / time, vz = (clamp(at.z + base.z * time + gz * k + oz, edgeZ) - ball.z) / time, fast = Math.hypot(vx, vz); if (fast < 0.05) return { x: 0, z: 0 };
  const more = Math.min(HARDEST, fast + (moving ? slowing(fast) * time / 2 : 0)) / fast; return { x: vx * more, z: vz * more };
}

/** The own ball at the feet. since: seconds since the last touch; foot: which one is next. */
export interface Led { x: number; z: number; vx: number; vz: number; since: number; foot: number }
/** One step of it. r is where the runner is at the end of the step; steered: whether they still have it. */
export function lead(b: Led, dt: number, r: { x: number; z: number; vx: number; vz: number; yaw: number }, want: P, calm: boolean, steered: boolean, edgeX: number, edgeZ: number): Led & { touched: number } {
  const ahead = { x: Math.sin(r.yaw), z: Math.cos(r.yaw) }, speed = { x: r.vx, z: r.vz }; let { x, z, vx, vz, foot } = b, since = b.since + dt, touched = 0;
  const v = steered ? touch({ x: r.x - r.vx * dt, z: r.z - r.vz * dt }, speed, want, ahead, b, { x: vx, z: vz }, since, foot, calm, edgeX, edgeZ) : null; if (v) { vx = v.x; vz = v.z; touched = foot; foot = -foot; since = 0; }
  const fast = Math.hypot(vx, vz), less = Math.min(1, slowing(fast) * dt / Math.max(fast, 1e-6)); x += vx * dt * (1 - less / 2); z += vz * dt * (1 - less / 2); vx *= 1 - less; vz *= 1 - less;
  const rx = x - r.x, rz = z - r.z, l = Math.hypot(rx, rz); if (steered && l < LEAD.Legs) { const nx = l < 1e-3 ? ahead.x : rx / l, nz = l < 1e-3 ? ahead.z : rz / l, into = -((vx - r.vx) * nx + (vz - r.vz) * nz); x = r.x + nx * LEAD.Legs; z = r.z + nz * LEAD.Legs; if (into > 0) { vx += nx * into; vz += nz * into; } }
  return { x, z, vx, vz, since, foot, touched };
}
