/** A track as the server describes it: points two metres apart along its middle. */
export interface TrackData { code: string; name: string; about: string; kind: 'asphalt' | 'street' | 'arena' | 'earth' | 'strip'; open: boolean; hilly: boolean; laps: number; most: number; length: number; step: number; line: number; goal: number; half: number; wall: number; x: number[]; z: number[]; y: number[] }

/** The same rules as RaceTrack.cs. */
export class Track {
  readonly count: number; readonly tx: Float64Array; readonly tz: Float64Array;
  constructor(readonly of: TrackData) {
    const { x, z } = of, n = this.count = x.length; this.tx = new Float64Array(n); this.tz = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = this.before(i), b = this.after(i), dx = x[b] - x[a], dz = z[b] - z[a], l = Math.sqrt(dx * dx + dz * dz); this.tx[i] = dx / l; this.tz[i] = dz / l; }
  }
  private before(i: number) { return i > 0 ? i - 1 : this.of.open ? 0 : this.count - 1; }
  after(i: number) { return i + 1 < this.count ? i + 1 : this.of.open ? this.count - 1 : 0; }
  /** The nearest point of the middle, looked for from the last one known. Fills at. */
  readonly at = { near: 0, along: 0, off: 0 };
  locate(x: number, z: number, near: number) {
    const { x: xs, z: zs, step } = this.of, D = (i: number) => { const dx = x - xs[i], dz = z - zs[i]; return dx * dx + dz * dz; }; let here = D(near);
    for (let k = 0; k < 40; k++) { const a = this.after(near), b = this.before(near), da = D(a), db = D(b); if (da < here && da <= db) { near = a; here = da; } else if (db < here) { near = b; here = db; } else break; }
    const ex = x - xs[near], ez = z - zs[near], o = this.at; o.near = near; o.along = near * step + ex * this.tx[near] + ez * this.tz[near]; o.off = ez * this.tx[near] - ex * this.tz[near]; return o;
  }
  nearest(x: number, z: number) { let best = 0, far = Infinity; for (let i = 0; i < this.count; i++) { const dx = x - this.of.x[i], dz = z - this.of.z[i], d = dx * dx + dz * dz; if (d < far) { far = d; best = i; } } return best; }
  wrap(along: number) { const l = this.of.length; return this.of.open ? Math.min(l, Math.max(0, along)) : (along % l + l) % l; }
  /** How well the ground holds (0) and how much it slows wheels down (1). */
  ground(off: number): readonly [number, number] { const over = Math.abs(off) - this.of.half; return this.of.kind === 'earth' ? over <= 0 ? EARTH : SAND : this.of.kind === 'asphalt' ? over <= 0 ? ROAD : over <= 1.1 ? KERB : TURF : ROAD; }
  height(along: number, off: number) {
    if (!this.of.hilly) return 0; along = this.wrap(along); const f = along / this.of.step, i = Math.min(Math.trunc(f), this.count - 1), y = this.of.y, h = y[i] + (y[this.after(i)] - y[i]) * (f - i); if (this.of.kind !== 'earth') return h;
    return h + 0.1 * Math.sin(off * 0.9 + along * 0.21) * Math.sin(along * 0.37);
  }
  place(along: number, off: number) { const { x, z, step, length, open } = this.of; along = this.wrap(along); const i = Math.min(Math.round(along / step), this.count) % this.count; let d = along - i * step; if (!open && d < -length / 2) d += length; const tx = this.tx[i], tz = this.tz[i]; return { x: x[i] + tx * d - tz * off, z: z[i] + tz * d + tx * off, yaw: Math.atan2(tx, tz), near: i }; }
}
const ROAD = [1, 0.013] as const, KERB = [0.999, 0.018] as const, TURF = [0.45, 0.075] as const, EARTH = [0.62, 0.028] as const, SAND = [0.5, 0.07] as const;
