/** Seconds between two steps of a race on the server. */
export const TICK = 0.05;
/** What the server said about a car at one step; at is the time of the race on the server. */
export interface Fix { at: number; x: number; z: number; y: number; yaw: number; vx: number; vz: number }
export interface Place { x: number; z: number; y: number; yaw: number; vx: number; vz: number; /** How its speed changes, across the world. */ ax: number; az: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * The server's clock as heard over a network that is sometimes late. Messages carry the number of the step, so a late one is known to be late and moves nothing:
 * the clock runs evenly and only leans slowly towards what it hears, sooner towards an early message than towards a late one.
 */
export class RaceClock {
  private base: number | null = null;
  hear(tick: number, now: number) { const b = now - tick * TICK; if (this.base === null || Math.abs(b - this.base) > 0.6) this.base = b; else this.base += (b - this.base) * (b < this.base ? 0.12 : 0.02); }
  time(now: number) { return this.base === null ? 0 : now - this.base; }
}

/** Follows one car that somebody else drives: between two reports it is on the curve through both, after the last one it goes on as it went, for a moment. */
export class Follower {
  private readonly past: Fix[] = []; private turn = 0; private bend = 0; private pull = 0;
  get last(): Fix | null { return this.past[this.past.length - 1] ?? null; }
  add(f: Fix) {
    const o = this.last; if (o && f.at <= o.at) return; this.past.push(f); if (this.past.length > 12) this.past.shift(); if (!o) return; const dt = f.at - o.at, s = Math.hypot(f.vx, f.vz), q = Math.hypot(o.vx, o.vz);
    if (dt > 1 || Math.hypot(f.x - o.x, f.z - o.z) > 8 + (s + q) * dt) { this.past.splice(0, this.past.length - 1); this.turn = this.bend = this.pull = 0; return; }
    // A blow changes everything at once and says nothing about what comes next.
    const turn = wrap(f.yaw - o.yaw) / dt, bend = s > 3 && q > 3 ? wrap(Math.atan2(f.vx, f.vz) - Math.atan2(o.vx, o.vz)) / dt : turn, pull = (s - q) / dt, hit = Math.abs(pull) > 30 || Math.abs(bend) > 7 || Math.abs(turn) > 7, k = 0.5;
    if (hit) { this.turn = clamp(turn, -3, 3); this.bend = this.pull = 0; } else { this.turn += (turn - this.turn) * k; this.bend += (bend - this.bend) * k; this.pull += (pull - this.pull) * k; }
  }
  at(time: number): Place {
    const n = this.past.length, l = this.past[n - 1], speed = Math.hypot(l.vx, l.vz), push = (vx: number, vz: number) => { const s = Math.hypot(vx, vz) || 1; return { ax: vx / s * this.pull + vz * this.bend, az: vz / s * this.pull - vx * this.bend }; };
    if (time >= l.at || n < 2) {
      const t = clamp(time - l.at, 0, 0.42), pull = Math.max(this.pull, -speed / 0.42), far = speed * t + pull * Math.min(t, 0.25) ** 2 / 2, go = speed > 0.01 ? far / speed : 0, m = this.bend * t / 2, sin = Math.sin(m), cos = Math.cos(m), e = speed > 0.01 ? 1 + pull * Math.min(t, 0.25) / speed : 1, vx = (l.vx * Math.cos(2 * m) + l.vz * Math.sin(2 * m)) * e, vz = (l.vz * Math.cos(2 * m) - l.vx * Math.sin(2 * m)) * e;
      return { x: l.x + (l.vx * cos + l.vz * sin) * go, z: l.z + (l.vz * cos - l.vx * sin) * go, y: l.y, yaw: l.yaw + this.turn * t, vx, vz, ...push(vx, vz) };
    }
    let i = n - 2; while (i > 0 && this.past[i].at > time) i--; const a = this.past[i], b = this.past[i + 1], d = b.at - a.at, t = clamp((time - a.at) / d, 0, 1), t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2, vx = a.vx + (b.vx - a.vx) * t, vz = a.vz + (b.vz - a.vz) * t;
    return { x: h0 * a.x + h1 * d * a.vx + h2 * b.x + h3 * d * b.vx, z: h0 * a.z + h1 * d * a.vz + h2 * b.z + h3 * d * b.vz, y: a.y + (b.y - a.y) * t, yaw: a.yaw + wrap(b.yaw - a.yaw) * t, vx, vz, ...push(vx, vz) };
  }
}
