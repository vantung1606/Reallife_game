import { Body, type CarSpec, DT, FLAG, G, type RaceInput, STATE, STEPS } from './physics';
import type { OwnState } from './protocol';
import type { Track } from './track';

/** Seconds one message of the driver covers. */
export const STEP = DT * STEPS;
interface Sent extends RaceInput { q: number }
/** The own racing car: drives at once, touches the others where they are now, and corrects itself from the server's answers. */
export class OwnRacer {
  readonly body: Body; private readonly ghost: Body; private pending: Sent[] = []; private acc = 0; private before = { x: 0, z: 0, yaw: 0, y: 0 }; private readonly off = { x: 0, z: 0, yaw: 0, y: 0 }; private seq = 0; ready = false; corrections = 0; /** Held still: lights, a reset, or the race is over. */ held = true; private asked = 0;
  constructor(spec: CarSpec, private readonly track: Track, readonly wet: number, private readonly rivals: (x: number, z: number, /** Seconds before now. */ back: number) => readonly { car: CarSpec; x: number; z: number; yaw: number; vx: number; vz: number; y: number }[]) { this.body = new Body(spec); this.ghost = new Body(spec); }
  /** How far the own car is ahead of what the server last told, in seconds. */
  get lead() { return this.pending.length * STEP + this.acc; }
  private go(i: RaceInput, back: number) {
    const b = this.body; if (this.held) { b.rpm += (900 + i.gas * b.car.redline * 0.7 - b.rpm) * 0.35; return; } for (let k = 0; k < STEPS; k++) b.step(k ? { ...i, flags: i.flags & ~(FLAG.Up | FLAG.Down) } : i, this.track, this.wet);
    for (const r of this.rivals(b.x, b.z, back)) { const g = this.ghost; g.car = r.car; g.x = r.x; g.z = r.z; g.yaw = r.yaw; g.vx = r.vx; g.vz = r.vz; g.y = r.y; g.spin = 0; Body.clash(b, g); }
  }
  /** What the driver wants for every step that is due. */
  update(dt: number, wish: (dt: number) => RaceInput, send: (m: object) => void) {
    if (!this.ready) return; this.acc = Math.min(this.acc + dt, 0.25); const round = (n: number) => Math.round(n * 1e3) / 1e3, b = this.body;
    while (this.acc >= STEP) { this.acc -= STEP; const w = wish(STEP), i: Sent = { q: ++this.seq, steer: round(w.steer), gas: round(w.gas), brake: round(w.brake), flags: w.flags }; this.pending.push(i); if (this.pending.length > 60) this.pending.shift(); send({ t: 'rd', q: i.q, s: i.steer, g: i.gas, b: i.brake, f: i.flags }); this.before = { x: b.x, z: b.z, yaw: b.yaw, y: b.y }; this.go(i, this.acc); }
    const fade = Math.exp(-dt * 9); for (const k of ['x', 'z', 'yaw', 'y'] as const) this.off[k] *= fade;
  }
  confirm(m: OwnState, held: boolean) {
    const b = this.body, was = { x: b.x, z: b.z, yaw: b.yaw, y: b.y }; this.pending = this.pending.filter(i => i.q > m.q); b.take(m.s); b.damage.splice(0, 4, ...m.d); this.held = held; if (!this.ready || Math.hypot(was.x - b.x, was.z - b.z) > 25) { b.near = this.track.nearest(b.x, b.z); if (!this.ready || m.rest > 0) this.pending = []; }
    const blow = b.blow; this.pending.forEach((i, k, all) => this.go(i, this.acc + (all.length - 1 - k) * STEP)); b.blow = blow; if (!this.ready) { this.ready = true; this.before = { x: b.x, z: b.z, yaw: b.yaw, y: b.y }; return; }
    const dx = was.x - b.x, dz = was.z - b.z, turn = Math.atan2(Math.sin(was.yaw - b.yaw), Math.cos(was.yaw - b.yaw)), dy = was.y - b.y, far = Math.hypot(dx, dz); if (far < 0.004 && Math.abs(turn) < 0.001) return; if (far > 0.08) this.corrections++; this.asked = far;
    this.before = { x: this.before.x - dx, z: this.before.z - dz, yaw: this.before.yaw - turn, y: this.before.y - dy }; if (far < 8) { this.off.x += dx; this.off.z += dz; this.off.yaw += turn; this.off.y += dy; } else this.off.x = this.off.z = this.off.yaw = this.off.y = 0;
  }
  get miss() { return this.asked; }
  /** Where to draw it: between the last two steps, with corrections spread over several pictures. */
  get view() { const t = this.held ? 1 : this.acc / STEP, a = this.before, b = this.body, o = this.off; return { x: a.x + (b.x - a.x) * t + o.x, z: a.z + (b.z - a.z) * t + o.z, y: a.y + (b.y - a.y) * t + o.y, yaw: a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t + o.yaw }; }
}
export { G, STATE };
