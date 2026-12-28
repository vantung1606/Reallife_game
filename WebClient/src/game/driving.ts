import { STEP } from './prediction';

/** The order of CarModel.All on the server. kind is the size in VEHICLES. */
export const CAR_MODELS = [{ code: 'hatch', kind: 0 }, { code: 'sedan', kind: 0 }, { code: 'suv', kind: 1 }, { code: 'van', kind: 2 }, { code: 'apex0', kind: 0 }] as const;
export const MAX_STEER = 0.6;
const STEER_RATE = 2.2, BRAKE = 8, HANDBRAKE = 9, REVERSE_TOP = 4, REVERSE_PULL = 2.2;
export interface CarState { x: number; z: number; yaw: number; speed: number; steer: number }
export interface CarBuild { length: number; width: number; top: number; pull: number; /** 1 on a dry street, less in the rain. */ grip?: number; /** A bent axle draws the wheel aside. */ drift?: number }
/** steer: -1 left to 1 right. pedal: 1 full throttle, negative brakes and then reverses. */
export interface Pedals { steer: number; pedal: number; hand: boolean }
type Resolve = (x: number, z: number, radius: number) => [number, number];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** One step of a car. The same rule as DrivenCar.Step on the server, so a predicted move ends where the server puts it. */
export function step(c: CarState, b: CarBuild, p: Pedals, room: number, resolve: Resolve): CarState {
  let { x, z, yaw, speed: v, steer } = c; const radius = b.width / 2, want = clamp(p.steer + (b.drift ?? 0), -1, 1) * MAX_STEER / (1 + v * v / 60); steer += clamp(want - steer, -STEER_RATE * STEP, STEER_RATE * STEP);
  let slow = 0, push = 0;
  const grip = b.grip ?? 1; if (p.hand) slow = HANDBRAKE * grip;
  else if (p.pedal > 0) { if (v < 0) slow = BRAKE * grip * p.pedal; else push = b.pull * p.pedal * (1 - v / b.top * (v / b.top)); }
  else if (p.pedal < 0) { if (v > 0) slow = BRAKE * grip * -p.pedal; else push = REVERSE_PULL * p.pedal * (1 - v / REVERSE_TOP * (v / REVERSE_TOP)); }
  else slow = 0.7 + 0.03 * Math.abs(v);
  v += push * STEP; v = v > 0 ? Math.max(0, v - slow * STEP) : Math.min(0, v + slow * STEP); const limit = Math.sqrt(2 * BRAKE * Math.max(0, room)); v = clamp(v, -limit, limit);
  yaw -= v / (b.length * 0.6) * Math.tan(steer) * STEP; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); x += Math.sin(yaw) * v * STEP; z += Math.cos(yaw) * v * STEP;
  let held = 0; const arm = b.length / 2 - radius;
  for (const at of [arm, 0, -arm]) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw), cx = x + sin * at, cz = z + cos * at, [px, pz] = resolve(cx, cz, radius), dx = px - cx, dz = pz - cz; if (dx === 0 && dz === 0) continue;
    x += dx; z += dz; held += dx * sin + dz * cos; if (at !== 0) yaw -= clamp((dz * sin - dx * cos) / at, -0.05, 0.05) * 0.5;
  }
  return { x, z, yaw, steer, speed: v > 0 ? clamp(v + held / STEP, 0, v) : clamp(v + held / STEP, v, 0) };
}
/** Free metres to the nearest person before the bumper that leads; the same rule as DrivenCar.RoomFor. */
export function roomFor(c: CarState, b: CarBuild, people: Iterable<{ x: number; z: number }>, reversing: boolean): number {
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), half = b.length / 2, wide = b.width / 2 + 0.45; let best = 1000;
  for (const p of people) { const dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue; const along = (dx * sin + dz * cos) * (reversing ? -1 : 1); if (along < half * 0.6 || Math.abs(dz * sin - dx * cos) > wide) continue; best = Math.min(best, along - half - 0.6); }
  return best;
}

interface Input extends Pedals { q: number }
/** The player's own car: moves at once and corrects itself from the server's answers. */
export class Driving {
  private before: CarState; private pending: Input[] = []; private acc = 0; private off = { x: 0, z: 0, yaw: 0 }; corrections = 0;
  constructor(public state: CarState, readonly build: CarBuild, private readonly resolve: Resolve, private readonly people: () => { x: number; z: number }[]) { this.before = state; }
  private next(s: CarState, i: Pedals) { return step(s, this.build, i, roomFor(s, this.build, this.people(), s.speed < 0 || (s.speed === 0 && i.pedal < 0)), this.resolve); }
  /** Number is the running number of inputs, shared with walking. */
  update(dt: number, wish: (s: CarState) => Pedals, number: () => number, send: (i: { q: number; x: number; z: number; p: number }) => void) {
    this.acc = Math.min(this.acc + dt, 0.25); const round = (n: number) => Math.round(clamp(n, -1, 1) * 1e3) / 1e3;
    while (this.acc >= STEP) { this.acc -= STEP; const p = wish(this.state), i = { q: number(), steer: round(p.steer), pedal: round(p.pedal), hand: p.hand }; this.pending.push(i); if (this.pending.length > 100) this.pending.shift(); send({ q: i.q, x: i.steer, z: i.pedal, p: i.hand ? 2 : 1 }); this.before = this.state; this.state = this.next(this.state, i); }
    const fade = Math.exp(-dt * 8); this.off = { x: this.off.x * fade, z: this.off.z * fade, yaw: this.off.yaw * fade };
  }
  confirm(q: number, s: CarState) {
    const was = this.state; this.pending = this.pending.filter(i => i.q > q); let now = s; for (const i of this.pending) now = this.next(now, i); this.state = now;
    const dx = was.x - now.x, dz = was.z - now.z, turn = Math.atan2(Math.sin(was.yaw - now.yaw), Math.cos(was.yaw - now.yaw)), away = Math.hypot(dx, dz); if (away < 0.004 && Math.abs(turn) < 0.001) return; if (away > 0.05) this.corrections++;
    this.before = { ...this.before, x: this.before.x - dx, z: this.before.z - dz, yaw: this.before.yaw - turn }; if (away < 5) this.off = { x: this.off.x + dx, z: this.off.z + dz, yaw: this.off.yaw + turn };
  }
  /** Where to draw the car: between the last two steps, with corrections spread over several frames. */
  get view(): CarState { const t = this.acc / STEP, a = this.before, b = this.state; return { x: a.x + (b.x - a.x) * t + this.off.x, z: a.z + (b.z - a.z) * t + this.off.z, yaw: a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t + this.off.yaw, speed: b.speed, steer: b.steer }; }
}
