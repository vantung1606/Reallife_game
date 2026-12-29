import { STEP } from './prediction';
import type { Pedals } from './driving';

export const BIKE_PHYSICS = {
  wheelRadius: 0.275,
  wheelbase: 0.86,
  length: 1.41,
  width: 0.56,
  top: 7.6,
  reverseTop: 1.4,
  pull: 2.9,
  reversePull: 1.6,
  brake: 7.5,
  handbrake: 9.0,
  maxSteer: 0.52,
  steerRate: 3.6,
  maxLean: 0.42,
  gravity: 9.81,
} as const;

export interface BikeState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  lean: number;
  pitch: number;
  wheel: number;
  crank: number;
  braking: boolean;
}

type Resolve = (x: number, z: number, radius: number) => [number, number];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The two-wheelers in the order of BikeModel.All on the server. */
export interface BikeModel { top: number; pull: number; moto: boolean }
export const BIKE_MODELS: readonly BikeModel[] = [{ top: 7.6, pull: 2.9, moto: false }, { top: 8.2, pull: 3.2, moto: false }, { top: 12.5, pull: 4, moto: true }, { top: 13.5, pull: 4.4, moto: true }, { top: 17, pull: 5.6, moto: true }];

/** One fixed step (0.05s) of an Urban Sport Bicycle. Matches Realm.Domain.Bicycle.Step identically. */
export function stepBike(s: BikeState, p: Pedals, resolve: Resolve, grip = 1, model: BikeModel = BIKE_MODELS[0]): BikeState {
  const B = BIKE_PHYSICS;
  let { x, z, yaw, speed: v, steer, lean, pitch, wheel, crank } = s;
  const was = v;
  const want = clamp(p.steer, -1, 1) * B.maxSteer / (1 + v * v / 28.0);
  steer += clamp(want - steer, -B.steerRate * STEP, B.steerRate * STEP);

  let slow = 0, push = 0, pedaling = false;
  if (p.hand) slow = B.handbrake * grip;
  else if (p.pedal > 0) {
    if (v < -0.05) slow = B.brake * grip * p.pedal;
    else { push = model.pull * p.pedal * (1 - (v / model.top) ** 2); pedaling = !model.moto; }
  } else if (p.pedal < 0) {
    if (v > 0.05) slow = B.brake * grip * -p.pedal;
    else push = B.reversePull * p.pedal * (1 - (v / B.reverseTop) ** 2);
  } else slow = 0.42 + 0.045 * Math.abs(v);

  v += push * STEP;
  v = v > 0 ? Math.max(0, v - slow * STEP) : Math.min(0, v + slow * STEP);

  const yawRate = (-v / B.wheelbase) * Math.tan(steer);
  yaw += yawRate * STEP;
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  x += Math.sin(yaw) * v * STEP;
  z += Math.cos(yaw) * v * STEP;

  // Two-circle collision (front + rear axle).
  let held = 0;
  const radius = 0.3, half = 0.4;
  for (const at of [half, -half]) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const cx = x + sin * at, cz = z + cos * at;
    const [px, pz] = resolve(cx, cz, radius);
    const dx = px - cx, dz = pz - cz;
    if (dx === 0 && dz === 0) continue;
    x += dx; z += dz; held += dx * sin + dz * cos;
  }
  const speed = v > 0 ? clamp(v + held / STEP, 0, v) : clamp(v + held / STEP, v, 0);
  const braking = p.hand || (p.pedal < 0 && was > 0.1) || (p.pedal > 0 && was < -0.1);

  const targetLean = Math.abs(speed) < 0.15 ? 0 : clamp((speed * yawRate) / B.gravity * 0.95, -B.maxLean, B.maxLean);
  lean += (targetLean - lean) * 0.22;
  const accel = (speed - was) / STEP;
  const targetPitch = clamp(-accel * 0.012, -0.055, 0.065);
  pitch += (targetPitch - pitch) * 0.25;

  wheel += (speed * STEP) / B.wheelRadius;
  if (pedaling && speed > 0.08) crank += (Math.max(0.2, speed) * STEP) / (B.wheelRadius * 2.15);

  return { x, z, yaw, speed, steer, lean, pitch, wheel, crank, braking };
}

interface Input extends Pedals { q: number }

/** Client-side predicted bicycle controller corrected smoothly by server snapshots. */
export class BikeRide {
  private before: BikeState;
  private pending: Input[] = [];
  private acc = 0;
  private off = { x: 0, z: 0, yaw: 0 };
  grip = 1;
  corrections = 0;

  constructor(public state: BikeState, private readonly resolve: Resolve, readonly model: BikeModel = BIKE_MODELS[0]) {
    this.before = { ...state };
  }

  update(dt: number, wish: Pedals | ((s: BikeState) => Pedals), number: () => number, send: (i: { q: number; x: number; z: number; p: number }) => void) {
    this.acc = Math.min(this.acc + dt, 0.25);
    const round = (n: number) => Math.round(clamp(n, -1, 1) * 1e3) / 1e3;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      const p = typeof wish === 'function' ? wish(this.state) : wish;
      const i = { q: number(), steer: round(p.steer), pedal: round(p.pedal), hand: p.hand };
      this.pending.push(i);
      if (this.pending.length > 100) this.pending.shift();
      send({ q: i.q, x: i.steer, z: i.pedal, p: i.hand ? 2 : 1 });
      this.before = this.state;
      this.state = stepBike(this.state, i, this.resolve, this.grip, this.model);
    }
    const fade = Math.exp(-dt * 8);
    this.off = { x: this.off.x * fade, z: this.off.z * fade, yaw: this.off.yaw * fade };
  }

  confirm(q: number, s: { x: number; z: number; yaw: number; speed: number; steer: number }) {
    const was = this.state;
    this.pending = this.pending.filter(i => i.q > q);
    let now: BikeState = { ...this.state, ...s };
    for (const i of this.pending) now = stepBike(now, i, this.resolve, this.grip, this.model);
    this.state = now;
    const dx = was.x - now.x, dz = was.z - now.z;
    const turn = Math.atan2(Math.sin(was.yaw - now.yaw), Math.cos(was.yaw - now.yaw));
    const away = Math.hypot(dx, dz);
    if (away < 0.004 && Math.abs(turn) < 0.001) return;
    if (away > 0.05) this.corrections++;
    this.before = { ...this.before, x: this.before.x - dx, z: this.before.z - dz, yaw: this.before.yaw - turn };
    if (away < 5) this.off = { x: this.off.x + dx, z: this.off.z + dz, yaw: this.off.yaw + turn };
  }

  get view(): BikeState {
    const t = this.acc / STEP, a = this.before, b = this.state;
    const wrap = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return {
      x: a.x + (b.x - a.x) * t + this.off.x,
      z: a.z + (b.z - a.z) * t + this.off.z,
      yaw: a.yaw + wrap * t + this.off.yaw,
      speed: b.speed,
      steer: a.steer + (b.steer - a.steer) * t,
      lean: a.lean + (b.lean - a.lean) * t,
      pitch: a.pitch + (b.pitch - a.pitch) * t,
      wheel: a.wheel + (b.wheel - a.wheel) * t,
      crank: a.crank + (b.crank - a.crank) * t,
      braking: b.braking,
    };
  }
}

