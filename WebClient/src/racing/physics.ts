import type { Track } from './track';

/** A racing car as RaceCar.cs describes it, with what its owner has built in. */
export interface CarSpec { code: string; name: string; class: string; mass: number; torque: number; redline: number; gears: number[]; final: number; drive: number; shift: number; drag: number; down: number; grip: number; rear: number; loose: number; brake: number; height: number; front: number; base: number; track: number; length: number; width: number; radius: number; lock: number; abs: boolean; traction: boolean; counter: number; nitro: number }
export const DT = 0.0125, STEPS = 4, G = 9.81;
export const FLAG = { Hand: 1, Boost: 2, Up: 4, Down: 8, Manual: 16 } as const;
export interface RaceInput { steer: number; gas: number; brake: number; flags: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const pullOf = (x: number) => (x > 1.02 ? 0 : Math.max(0, 0.6 + 1.35 * x - 1.1 * x * x));
export const inertiaOf = (c: CarSpec) => c.mass * (c.length * c.length + c.width * c.width) / 12 * 1.05;

/** The numbers of a car that the server sends for the own one, in this order. */
export const STATE = ['x', 'z', 'yaw', 'vx', 'vz', 'spin', 'steer', 'y', 'vy', 'ax', 'ay', 'rpm', 'shift', 'boost', 'gear'] as const;

/** A racing car on the road: the same rule as RaceBody.cs, so a predicted move ends where the server puts it. */
export class Body {
  x = 0; z = 0; yaw = 0; vx = 0; vz = 0; /** Turning to the right. */ spin = 0; steer = 0; y = 0; vy = 0; ax = 0; ay = 0; rpm = 900; shift = 0; boost = 0; gear = 1; readonly damage = [0, 0, 0, 0]; readonly slip = [0, 0, 0, 0]; flies = false; boosts = false; near = 0; along = 0; off = 0; blow = 0;
  private readonly inertia: number; private readonly hold = [0, 0, 0, 0]; private readonly roll = [0, 0, 0, 0];
  constructor(public car: CarSpec) { this.inertia = inertiaOf(car); }
  get speed() { return Math.sqrt(this.vx * this.vx + this.vz * this.vz); }
  get drift() { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), u = this.vx * s + this.vz * c, w = this.vz * s - this.vx * c; return Math.sqrt(u * u + w * w) < 3 ? 0 : Math.atan2(w, Math.abs(u)); }
  take(n: readonly number[]) { STATE.forEach((k, i) => { this[k] = n[i]; }); }
  get numbers() { return STATE.map(k => this[k]); }

  step(i: RaceInput, track: Track, wet: number) {
    const c = this.car, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), u = this.vx * sin + this.vz * cos, w = this.vz * sin - this.vx * cos, m = c.mass, half = c.track / 2, lf = c.base * (1 - c.front), lr = c.base * c.front, D = this.damage;
    { const o = track.locate(this.x, this.z, this.near); this.near = o.near; this.along = o.along; this.off = o.off; } const tx = track.tx[this.near], tz = track.tz[this.near];
    const manual = (i.flags & FLAG.Manual) !== 0, hand = (i.flags & FLAG.Hand) !== 0; let { gas, brake } = i; this.shift = Math.max(0, this.shift - DT);
    if (!manual) { if (this.gear > 0 && brake > 0 && gas === 0 && u < 0.8) { this.gear = -1; this.shift = 0; } else if (this.gear < 0 && gas > 0 && u > -0.8) { this.gear = 1; this.shift = 0; } if (this.gear < 0) [gas, brake] = [brake, gas]; }
    const turnsOf = (g: number) => Math.abs(u) * c.gears[Math.max(1, g) - 1] * c.final / c.radius * 30 / Math.PI;
    if (this.shift === 0 && this.gear > 0) {
      if (manual) { if (i.flags & FLAG.Up && this.gear < c.gears.length) { this.gear++; this.shift = c.shift; } else if (i.flags & FLAG.Down) { if (this.gear > 1) { if (turnsOf(this.gear - 1) < c.redline * 1.05) { this.gear--; this.shift = c.shift; } } else if (u < 1) this.gear = -1; } }
      else if (this.gear < c.gears.length && turnsOf(this.gear) > c.redline * 0.955) { this.gear++; this.shift = c.shift; } else if (this.gear > 1 && turnsOf(this.gear - 1) < c.redline * (gas > 0.5 ? 0.8 : 0.62)) { this.gear--; this.shift = c.shift * 0.6; }
    } else if (manual && this.shift === 0 && i.flags & FLAG.Up && u > -1) this.gear = 1;
    const ratio = c.gears[Math.max(1, this.gear) - 1] * c.final, turns = turnsOf(this.gear), rev = Math.max(turns, 900 + gas * c.redline * 0.38 * Math.max(0, 1 - turns / (c.redline * 0.45))); let pull = this.shift > 0 || turns > c.redline * 1.02 ? 0 : c.torque * pullOf(rev / c.redline) * gas * ratio * 0.92 / c.radius * (1 - 0.35 * D[0]) * (this.gear < 0 ? -0.6 : 1);
    if (this.gear < 0 && u < -11) pull = 0; this.boosts = (i.flags & FLAG.Boost) !== 0 && this.boost > 0 && gas > 0.2 && this.gear > 0; if (this.boosts) this.boost = Math.max(0, this.boost - DT); const boost = this.boosts ? m * 3.4 : 0;
    const v2 = u * u, most = Math.min(c.lock, c.base * c.grip * wet * G * 1.1 / Math.max(1, v2) + 0.1), slide = Math.sqrt(v2 + w * w) > 5 && u > 0 ? clamp(Math.atan2(w, u) * c.counter * (hand ? 0.3 : 1), -0.55, 0.55) : 0, want = clamp(i.steer * most + slide + (D[3] - D[2]) * 0.02, -c.lock, c.lock); this.steer += clamp(want - this.steer, -4.2 * DT, 4.2 * DT); const ds = Math.sin(this.steer), dc = Math.cos(this.steer);
    let hf = 0, hr = 0, hl = 0, hR = 0, up = 1; const { hold, roll } = this, hilly = track.of.hilly;
    for (let k = 0; k < 4; k++) {
      const a = k < 2 ? lf : -lr, b = k & 1 ? half : -half, ox = sin * a - cos * b, oz = cos * a + sin * b, off = this.off - ox * tz + oz * tx, along = this.along + ox * tx + oz * tz, [grip, r] = track.ground(off);
      hold[k] = Math.min(1, grip < 1 ? grip * c.loose / 0.62 : grip * wet); roll[k] = r; if (hilly) { const h = track.height(along, off); if (k < 2) hf += h / 2; else hr += h / 2; if (k & 1) hR += h / 2; else hl += h / 2; }
    }
    const slopeF = (hf - hr) / c.base, slopeR = (hR - hl) / c.track, ground = (hf + hr) / 2;
    if (hilly) {
      const rise = u * slopeF + w * slopeR; if (this.y > ground + 0.03 || rise < this.vy - G * DT * 1.6) { this.vy -= G * DT; this.y += this.vy * DT; this.flies = this.y > ground + 0.01; if (!this.flies) { up = clamp(1 + (rise - this.vy) * 0.25, 1, 1.8); this.y = ground; this.vy = rise; } } else { up = clamp(1 + (rise - this.vy) / (DT * G) * 0.4, 0.4, 1.6); this.y = ground; this.vy = rise; this.flies = false; }
    } else { this.y = 0; this.vy = 0; this.flies = false; }
    const press = c.down * (1 - 0.6 * D[1]) * v2, fore = m * this.ax * c.height / c.base, side = m * this.ay * c.height / c.track, rubber = c.grip * (1 - 0.12 * Math.max(D[2], D[3])); let fx = 0, fy = 0, turn = 0, wheel = 0;
    for (let k = 0; k < 4; k++) {
      const front = k < 2, a = front ? lf : -lr, b = k & 1 ? half : -half, still = m * G * (front ? c.front : 1 - c.front) / 2; this.slip[k] = 0; if (this.flies) continue;
      const load = Math.max(0, (still + press * (front ? 0.45 : 0.55) / 2 + (front ? -fore : fore) / 2 + (k & 1 ? -side : side) * (front ? 0.54 : 0.46)) * up); if (load === 0) continue;
      let vl = u - this.spin * b, vs = w + this.spin * a; if (front) [vl, vs] = [vl * dc + vs * ds, vs * dc - vl * ds];
      const max = rubber * hold[k] * (front ? 1 : c.rear) * load * clamp(1.06 - 0.06 * load / still, 0.75, 1.03), angle = Math.atan2(vs, Math.abs(vl) + 0.6), sign = Math.sign(vl); let across = -max * Math.sin(1.45 * Math.atan(11.5 * angle));
      const drive = c.drive === 0 ? front ? 0.5 : 0 : c.drive === 1 ? front ? 0 : 0.5 : front ? 0.2 : 0.3, power = pull * drive + (drive > 0 ? boost * drive : 0), stop = brake * c.brake * m * G * (front ? 0.31 : 0.19) + (gas === 0 && this.shift === 0 && drive > 0 ? m * 0.5 * drive * Math.min(1, turns / 3000) : 0); let locked = 0, along: number;
      if (hand && !front) { along = -sign * max * 0.72; across *= 0.3; this.slip[k] = Math.abs(vl) > 1 ? 1 : 0; locked = 1; }
      else {
        along = power - sign * stop; const share = max > 0 ? Math.abs(along) / max : 2;
        if (power > stop && c.traction) { const left = Math.max(0.35, Math.sqrt(Math.max(0, 1 - across * across / (max * max)))) * max; if (along > left) along = left; if (along < -left) along = -left; across *= Math.sqrt(1 - 0.5 * Math.min(1, along * along / (max * max))); }
        else if (share <= 1) across *= Math.sqrt(1 - 0.85 * share * share);
        else if (stop > Math.abs(power) && c.abs) { along = Math.sign(along) * max * 0.94; across *= 0.62; this.slip[k] = Math.min(0.3, (share - 1) * 0.3); }
        else { const over = Math.min(2, share - 1); along = Math.sign(along) * max * (1 - Math.min(0.2, over * 0.15)); across *= Math.max(0.25, 0.387 - over * 0.15); this.slip[k] = over; if (stop > Math.abs(power)) locked = 1; }
      }
      const keep = m / 4 / DT, still2 = Math.abs(vs) * keep * 0.55; across = clamp(across, -still2, still2); if (power === 0 || locked > 0) { const halt = Math.abs(vl) * keep; along = clamp(along, -halt, halt); }
      const spin = Math.abs(angle) > 0.16 && Math.abs(vs) > 1.2 ? Math.min(1, (Math.abs(angle) - 0.16) * 3) : 0; if (spin > this.slip[k]) this.slip[k] = spin; if (drive > 0) wheel = Math.max(wheel, locked > 0 ? 0 : this.slip[k]);
      along -= sign * Math.min(roll[k] * load, Math.abs(vl) * keep); if (front) [along, across] = [along * dc - across * ds, along * ds + across * dc]; fx += along; fy += across; turn += a * across - b * along;
    }
    fx -= c.drag * (1 + 0.3 * D[0]) * u * Math.abs(u); fy -= c.drag * 2.2 * w * Math.abs(w); if (!this.flies) { fx -= m * G * slopeF; fy -= m * G * slopeR; }
    const lean = Math.atan2(w, u), deep = !this.flies && u > 0 && Math.sqrt(v2 + w * w) > 5 && lean * this.spin < 0 ? clamp(Math.abs(lean) - 0.38, 0, 0.6) * c.counter * 22 : 0;
    const au = fx / m, aw = fy / m; this.ax += (au - this.ax) * DT * 9; this.ay += (aw - this.ay) * DT * 9; this.spin += (turn / this.inertia - this.spin * ((this.flies ? 0.2 : 0.7) + deep)) * DT;
    this.vx += (sin * au - cos * aw) * DT; this.vz += (cos * au + sin * aw) * DT; this.x += this.vx * DT; this.z += this.vz * DT; this.yaw -= this.spin * DT; if (this.yaw > Math.PI) this.yaw -= 2 * Math.PI; else if (this.yaw < -Math.PI) this.yaw += 2 * Math.PI;
    const target = Math.min(c.redline * 1.03, this.shift > 0 ? turns : rev * (1 + Math.min(0.35, wheel * 0.2))); this.rpm += (target - this.rpm) * Math.min(1, DT * 14);
    if (gas === 0 && brake === 0 && this.speed < 0.12) this.vx = this.vz = this.spin = 0;
    this.barrier(track);
  }
  private barrier(track: Track) {
    const { wall, open, length } = track.of; for (let again = 0; again < 2; again++) {
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), l = this.car.length / 2, h = this.car.width / 2; let deep = 0, nx = 0, nz = 0, rx = 0, rz = 0;
      for (let k = 0; k < 4; k++) {
        const a = k < 2 ? l : -l, b = k & 1 ? h : -h, ox = sin * a - cos * b, oz = cos * a + sin * b, { near, along, off } = track.locate(this.x + ox, this.z + oz, this.near), tx = track.tx[near], tz = track.tz[near]; let over: number;
        if ((over = off - wall) > deep) { deep = over; nx = tz; nz = -tx; rx = ox; rz = oz; } if ((over = -off - wall) > deep) { deep = over; nx = -tz; nz = tx; rx = ox; rz = oz; }
        if (open) { if (-along > deep) { deep = -along; nx = tx; nz = tz; rx = ox; rz = oz; } if ((over = along - length) > deep) { deep = over; nx = -tx; nz = -tz; rx = ox; rz = oz; } }
      }
      if (deep === 0) return; this.x += nx * deep; this.z += nz * deep; this.push(rx, rz, nx, nz, 0.18, 0.22);
    }
  }
  private push(rx: number, rz: number, nx: number, nz: number, bounce: number, rub: number) {
    const vx = this.vx - this.spin * rz, vz = this.vz + this.spin * rx, vn = vx * nx + vz * nz; if (vn >= 0) return; const arm = rx * nz - rz * nx, im = 1 / this.car.mass, ii = 1 / this.inertia, j = -(1 + bounce) * vn / (im + arm * arm * ii), sx = -nz, sz = nx, vt = vx * sx + vz * sz, armT = rx * sz - rz * sx, f = clamp(-vt / (im + armT * armT * ii), -rub * j, rub * j); this.hit(j * nx + f * sx, j * nz + f * sz, rx, rz);
  }
  /** An impulse at a point seen from the middle of the car. Marks on the body are the server's business. */
  hit(jx: number, jz: number, rx: number, rz: number) { this.vx += jx / this.car.mass; this.vz += jz / this.car.mass; this.spin = clamp(this.spin + (rx * jz - rz * jx) / this.inertia, -6, 6); this.blow = Math.max(this.blow, Math.sqrt(jx * jx + jz * jz) / this.car.mass); }

  /** Two cars that touch. The same rule as RaceBody.Clash. */
  static clash(p: Body, q: Body): boolean {
    const dx = q.x - p.x, dz = q.z - p.z, reach = (p.car.length + q.car.length) / 2 + 0.6; if (dx * dx + dz * dz > reach * reach || Math.abs(p.y - q.y) > 1.3) return false; let deep = Infinity, nx = 0, nz = 0;
    const ax = [Math.sin(p.yaw), -Math.cos(p.yaw), Math.sin(q.yaw), -Math.cos(q.yaw)], az = [Math.cos(p.yaw), Math.sin(p.yaw), Math.cos(q.yaw), Math.sin(q.yaw)];
    for (let k = 0; k < 4; k++) { const x = ax[k], z = az[k], far = dx * x + dz * z, room = Math.abs(ax[0] * x + az[0] * z) * p.car.length / 2 + Math.abs(ax[1] * x + az[1] * z) * p.car.width / 2 + Math.abs(ax[2] * x + az[2] * z) * q.car.length / 2 + Math.abs(ax[3] * x + az[3] * z) * q.car.width / 2, over = room - Math.abs(far); if (over <= 0) return false; if (over < deep) { deep = over; const s = far < 0 ? -1 : 1; nx = x * s; nz = z * s; } }
    let cx = 0, cz = 0, n = 0; for (const [of, into] of [[p, q], [q, p]]) { const s = Math.sin(of.yaw), c = Math.cos(of.yaw), t = Math.sin(into.yaw), d = Math.cos(into.yaw); for (const a of [1, -1]) for (const b of [1, -1]) { const x = of.x + s * a * of.car.length / 2 - c * b * of.car.width / 2, z = of.z + c * a * of.car.length / 2 + s * b * of.car.width / 2, ex = x - into.x, ez = z - into.z; if (Math.abs(ex * t + ez * d) > into.car.length / 2 + 0.05 || Math.abs(ez * t - ex * d) > into.car.width / 2 + 0.05) continue; cx += x; cz += z; n++; } }
    if (!n) { cx = (p.x + q.x) / 2; cz = (p.z + q.z) / 2; } else { cx /= n; cz /= n; }
    const ip = 1 / p.car.mass, iq = 1 / q.car.mass, part = Math.min(deep, 0.6) / (ip + iq); p.x -= nx * part * ip; p.z -= nz * part * ip; q.x += nx * part * iq; q.z += nz * part * iq;
    const rx = cx - p.x, rz = cz - p.z, sx = cx - q.x, sz = cz - q.z, vx = q.vx - q.spin * sz - (p.vx - p.spin * rz), vz = q.vz + q.spin * sx - (p.vz + p.spin * rx), vn = vx * nx + vz * nz; if (vn >= 0) return true;
    const a = rx * nz - rz * nx, b = sx * nz - sz * nx, jp = 1 / p.inertia, jq = 1 / q.inertia, j = -1.12 * vn / (ip + iq + a * a * jp + b * b * jq), tx = -nz, tz = nx, at = rx * tz - rz * tx, bt = sx * tz - sz * tx, f = clamp(-(vx * tx + vz * tz) / (ip + iq + at * at * jp + bt * bt * jq), -0.25 * j, 0.25 * j), ix = j * nx + f * tx, iz = j * nz + f * tz;
    p.hit(-ix, -iz, rx, rz); q.hit(ix, iz, sx, sz); return true;
  }
}
