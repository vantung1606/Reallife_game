import type { Rect } from '../world/types';
import { findRoute, routeLength, type Ground, type Spot } from './route';

/** On the way by themselves: where to, and how many metres are left. */
export interface Going { label: string; left: number }
const REACHED = 0.55, PATIENCE = 1.3, TRIES = 4, /** Metres from which on one follows the streets. */ FAR = 45;

/** Walks the player along a route until they arrive, are stopped, or take the stick themselves. */
export class Autopilot {
  private way: Spot[] | null = null; private next = 1; private goal: { to: Spot; label: string; near: number } | null = null; private tries = 0; private since = 0; private mark: Spot = { x: 0, z: 0 }; private run = 0; private told = -1; private seeking = false;
  /** once: called when the place is reached. */ private once: (() => void) | null = null;
  constructor(private readonly ground: Ground, private readonly limits: Rect, private readonly tell: (g: Going | null) => void, private readonly failed: (label: string) => void, /** Something ahead, such as a red light, says to stand still for now. */ private readonly wait: (at: Spot, way: Spot) => boolean = () => false, /** A way along the streets, for places that are far away. */ private readonly far: ((from: Spot, to: Spot) => Promise<Spot[] | null>) | null = null) {}
  get active() { return !!this.goal; }
  get path(): readonly Spot[] | null { return this.way; }
  /** near: metres from the goal that count as there. */
  async go(from: Spot, to: Spot, label: string, near = 0.8, then: (() => void) | null = null) {
    this.stop(false); this.goal = { to, label, near }; this.once = then; this.tries = 0; this.tell({ label, left: Math.round(Math.hypot(to.x - from.x, to.z - from.z)) }); await this.seek(from);
  }
  private async seek(from: Spot) {
    const run = ++this.run, goal = this.goal!; this.seeking = true; this.way = null; const planned = this.far && !this.tries && Math.hypot(goal.to.x - from.x, goal.to.z - from.z) > FAR ? await this.far(from, goal.to) : null; if (run !== this.run) return; const way = planned ?? await findRoute(from, goal.to, this.ground, this.limits); if (run !== this.run) return; this.seeking = false;
    if (!way) { this.stop(); this.failed(goal.label); return; } this.way = way; this.next = 1; this.since = 0; this.mark = { ...from };
  }
  stop(tell = true) { this.run++; this.seeking = false; const was = this.goal; this.goal = null; this.way = null; this.once = null; this.told = -1; if (was && tell) this.tell(null); }
  /** The direction for this moment, or null when the player is not being led. */
  steer(dt: number, at: Spot): { x: number; z: number } | null {
    const goal = this.goal, way = this.way; if (!goal) return null; if (!way) return { x: 0, z: 0 };
    if (Math.hypot(goal.to.x - at.x, goal.to.z - at.z) <= goal.near || this.next >= way.length) { const then = this.once; this.stop(); then?.(); return null; }
    while (this.next < way.length && Math.hypot(way[this.next].x - at.x, way[this.next].z - at.z) < REACHED) this.next++; if (this.next >= way.length) return { x: 0, z: 0 };
    const left = Math.round(routeLength(way, this.next + 1) + Math.hypot(way[this.next].x - at.x, way[this.next].z - at.z)); if (left !== this.told) this.tell({ label: goal.label, left: this.told = left });
    const on = way[this.next], far = Math.hypot(on.x - at.x, on.z - at.z) || 1; if (this.wait(at, { x: (on.x - at.x) / far, z: (on.z - at.z) / far })) { this.since = 0; this.mark = { ...at }; return { x: 0, z: 0 }; }
    // Someone or something stands in the way: look for another route from here.
    if ((this.since += dt) > PATIENCE) { if (!this.seeking && Math.hypot(at.x - this.mark.x, at.z - this.mark.z) < 0.5) { if (++this.tries > TRIES) { this.stop(); this.failed(goal.label); return null; } void this.seek({ ...at }); return { x: 0, z: 0 }; } this.since = 0; this.mark = { ...at }; }
    const to = way[this.next], l = Math.hypot(to.x - at.x, to.z - at.z) || 1; return { x: (to.x - at.x) / l, z: (to.z - at.z) / l };
  }
}
