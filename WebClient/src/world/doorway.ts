import type { Room } from './interior';
/**
 * The open front door of a player's house, through which one simply walks. The same rules as Doorway and Threshold on the server:
 * a predicted step must end where the server puts it. All lengths in metres.
 */
const HALF = 0.36, OUTER = 0.35, INNER = -0.6, SLIP = 0.15, WALL = 0.3;
interface Walls { resolve(x: number, z: number): [number, number] }

export class Doorway implements Walls {
  readonly x: number; readonly line: number; readonly front: number;
  /** Controlled explicitly by the Open/Close door button; closed doors block crossing. */
  open = false;
  constructor(readonly room: Room, private readonly street: Walls, private readonly inside: Walls) { this.x = room.doorX; this.front = room.front; this.line = (room.front > 0 ? room.z1 : room.z0) + room.front * WALL; }
  /** Metres before the front wall; below zero is inside. */
  out(z: number) { return (z - this.line) * this.front; }
  private allowed(u: number) { return HALF + 1.5 * Math.max(0, u - 0.05, -0.3 - u); }
  private holds(x: number, z: number) { const u = this.out(z); return u > INNER && u < OUTER && Math.abs(x - this.x) <= this.allowed(u) + 0.01; }
  through(x: number, z: number, fromX: number, fromZ: number): [number, number] | null {
    const u = this.out(z); if (u <= INNER || u >= OUTER) return null; const a = this.allowed(u);
    return Math.abs(x - this.x) <= a + SLIP || this.holds(fromX, fromZ) ? [Math.min(this.x + a, Math.max(this.x - a, x)), z] : null;
  }
  resolve(x: number, z: number) { return this.step(x, z, x, z); }
  step(x: number, z: number, fromX: number, fromZ: number): [number, number] {
    const r = this.room; return (this.open ? this.through(x, z, fromX, fromZ) : null) ?? (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 ? this.inside : this.street).resolve(x, z);
  }
}
