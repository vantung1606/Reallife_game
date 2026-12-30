/** What stops a walking person: the city's buildings, or the walls and furniture of a room. */
export interface Obstacles { resolve(x: number, z: number): [number, number]; /** Where it matters which way the step came. */ step?(x: number, z: number, fromX: number, fromZ: number): [number, number] }
export const STEP = 0.05;
interface Input { q: number; x: number; z: number; p: number }
/** Moves the player at once and corrects itself from the server's answers. The server always wins. */
export class Prediction {
  x = 0; z = 0; private px = 0; private pz = 0; private ex = 0; private ez = 0; private pending: Input[] = []; private seq = 0; private acc = 0;
  corrections = 0;
  /** Where the first step after sitting starts, and the number of that step while the server has not answered it. */
  private rise: [number, number] | null = null; private rose = 0;
  /** Other speeds for a while, as on a badminton court (CourtSpeeds on the server). */ haste: number[] | null = null;
  /** What takes the speed away at a place, such as water: a share of the usual one. */ drag: ((x: number, z: number) => number) | null = null;
  constructor(public collision: Obstacles, private speeds: number[]) {}
  /** The server moved the player through a door. Input numbers go on, so answers still match. */
  jump(x: number, z: number, collision: Obstacles) { this.collision = collision; this.x = this.px = x; this.z = this.pz = z; this.ex = this.ez = 0; this.pending = []; this.rise = null; }
  /** On a seat, until the first step. */
  get seated() { return !!this.rise && !this.rose; }
  /** The server put the player on a seat. */
  sit(x: number, z: number, rise: [number, number]) { this.jump(x, z, this.collision); this.rise = rise; this.rose = 0; }
  place(x: number, z: number, speeds = this.speeds) { this.x = this.px = x; this.z = this.pz = z; this.ex = this.ez = 0; this.pending = []; this.rise = null; this.seq = 0; this.speeds = speeds; }
  private apply(i: Input) { const l = Math.hypot(i.x, i.z); if (l < 0.01 || !i.p) return; if (this.rise && (!this.rose || this.rose === i.q)) { this.rose = i.q; [this.x, this.z] = this.rise; } const s = (this.haste ?? this.speeds)[i.p] * (this.drag?.(this.x, this.z) ?? 1) * STEP / l; const x = this.x + i.x * s, z = this.z + i.z * s, c = this.collision; [this.x, this.z] = c.step ? c.step(x, z, this.x, this.z) : c.resolve(x, z); }
  /** bend: may turn a step aside, asked anew for every step, because a slow picture holds several. */
  update(dt: number, dir: { x: number; z: number }, pace: number, send: (i: Input) => void, bend?: (go: { x: number; z: number; pace: number }) => { x: number; z: number; pace: number }) {
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= STEP) { this.acc -= STEP; this.px = this.x; this.pz = this.z; const go = pace && bend && !this.seated ? bend({ x: dir.x, z: dir.z, pace }) : { x: dir.x, z: dir.z, pace }; if (go.pace) { const i = { q: ++this.seq, x: Math.round(go.x * 1e4) / 1e4, z: Math.round(go.z * 1e4) / 1e4, p: go.pace }; this.pending.push(i); if (this.pending.length > 200) this.pending.shift(); send(i); const up = this.rise && !this.rose, ox = this.x, oz = this.z; this.apply(i); if (up) { this.ex += ox - this.x; this.ez += oz - this.z; this.px = this.x; this.pz = this.z; } } }
    const fade = Math.exp(-dt * 10); this.ex *= fade; this.ez *= fade;
  }
  confirm(q: number, x: number, z: number) {
    const bx = this.x, bz = this.z; this.pending = this.pending.filter(i => i.q > q); if (this.rose && q >= this.rose) this.rise = null; this.x = x; this.z = z; for (const i of this.pending) this.apply(i);
    const dx = bx - this.x, dz = bz - this.z, off = Math.hypot(dx, dz); if (off < 0.004) return;
    if (off > 0.02) this.corrections++;
    this.px -= dx; this.pz -= dz; if (off < 4) { this.ex += dx; this.ez += dz; }
  }
  /** Metres per second of the last step, whatever was asked for. */
  get going() { return Math.hypot(this.x - this.px, this.z - this.pz) / STEP; }
  /** The next input number, for inputs that are not steps. */
  number() { return ++this.seq; }
  /** Position to draw: between the last two steps, with corrections spread over several frames. */
  get view() { const t = this.acc / STEP; return { x: this.px + (this.x - this.px) * t + this.ex, z: this.pz + (this.z - this.pz) * t + this.ez }; }
}
