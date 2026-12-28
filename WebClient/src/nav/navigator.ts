import type { Spot } from '../game/route';
import type { Mode } from './graph';
import type { Goal, Maneuver, RoutePlanner, Turn, Way } from './planner';

export interface NavState { label: string; mode: Mode; /** Metres and seconds that are left. */ left: number; seconds: number; /** What to do now, in words. */ text: string; sign: Turn | 'straight'; /** There is no way there. */ lost: boolean; /** The car stands at the stop; the rest has to be walked. */ parkHere: boolean }
const WORDS: Record<Turn, string> = { left: 'rẽ trái', right: 'rẽ phải', 'slight-left': 'rẽ chếch trái', 'slight-right': 'rẽ chếch phải', uturn: 'quay đầu', 'round-in': 'đi vào vòng xuyến', 'round-out': 'ra khỏi vòng xuyến', arrive: 'đến nơi' };
const step = (d: number) => (d < 20 ? Math.round(d) : Math.round(d / 10) * 10);
/** Turns are named from this far on. */ export const SOON = 100, NOW = 50, HERE = 10;
/** What to say this far before a turn. */
export function say(next: Maneuver, far: number, label: string): { text: string; sign: NavState['sign'] } {
  if (next.kind === 'arrive') return far > SOON ? { text: `Đi thẳng ${step(far)} m`, sign: 'straight' } : { text: far > 4 ? `Còn ${step(far)} m tới ${label}` : `Đến nơi: ${label}`, sign: 'arrive' };
  if (far > SOON) return { text: `Đi thẳng ${step(far)} m`, sign: 'straight' }; const onto = next.onto && next.onto !== 'Trục Bắc - Nam' && !next.kind.startsWith('round') ? ` vào ${next.onto}` : '';
  return { text: far > NOW ? `Còn ${step(far)} m: chuẩn bị ${WORDS[next.kind]}` : far > HERE ? `Còn ${step(far)} m: ${WORDS[next.kind]}${onto}` : `Đến giao lộ: ${WORDS[next.kind]}${onto}`, sign: next.kind };
}
/** off: metres beside the line that still count as on it. rest: seconds between two searches. */
const OFF = { foot: 11, car: 13 }, BACK = 25, WAIT = 1, REST = 2.5, RETRY = 6;

/** Leads the player to one place: keeps the way, knows how far they have come, and looks for a new way when they have left it. */
export class Navigator {
  goal: (Goal & { label: string }) | null = null; way: Way | null = null; /** Metres along the way the player has come. */ progress = 0; state: NavState | null = null;
  private run = 0; private busy = false; private asked = -1e9; private lostSince = 0; private furthest = 0; private last: Spot | null = null; private mode: Mode = 'foot'; private told = '';
  constructor(private readonly planner: Pick<RoutePlanner, 'plan'>, private readonly tell: (s: NavState | null) => void, private readonly changed: (w: Way | null) => void, private readonly arrived: (label: string) => void) {}
  aim(goal: (Goal & { label: string }) | null) {
    if (goal && this.goal && goal.x === this.goal.x && goal.z === this.goal.z && goal.label === this.goal.label) return; this.run++; this.busy = false; this.goal = goal; this.asked = -1e9; this.lostSince = 0; this.drop(); this.state = null; this.told = ''; this.tell(null);
  }
  /** The city or the player was changed: what is known no longer holds. */ renew() { this.asked = Math.min(this.asked, -1e9); this.lostSince = 0; this.run++; this.busy = false; this.drop(); }
  private drop() { if (this.way) { this.way = null; this.changed(null); } this.progress = this.furthest = 0; }
  /** The way from where the player is. */ get ahead(): Spot[] | null { const w = this.way; if (!w) return null; const k = w.along.findIndex(d => d > this.progress + 0.05); return k < 0 ? [w.points.at(-1)!] : [this.point(this.progress), ...w.points.slice(k)]; }
  point(at: number): Spot { const w = this.way!, k = Math.max(1, w.along.findIndex(d => d >= at)), a = w.points[k - 1], b = w.points[k], t = Math.min(1, Math.max(0, (at - w.along[k - 1]) / (w.along[k] - w.along[k - 1] || 1))); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; }
  /** Every picture, or a few times a second. now in seconds. */
  update(now: number, at: Spot, mode: Mode, heading: number) {
    const goal = this.goal; if (!goal) return; const left = Math.hypot(at.x - goal.x, at.z - goal.z);
    if (mode === 'foot' && left < 2.2) { const label = goal.label; this.aim(null); this.arrived(label); return; }
    // Got into a car, or was put down somewhere else.
    if (mode !== this.mode || this.last && Math.hypot(at.x - this.last.x, at.z - this.last.z) > 30) { this.mode = mode; this.renew(); } this.last = { ...at };
    if (!this.way) { if (!this.busy && now - this.asked > RETRY) void this.seek(now, at, mode, heading); return; }
    const off = this.follow(at);
    if (off > OFF[mode] || this.progress < this.furthest - BACK) { this.lostSince ||= now; if (now - this.lostSince > WAIT && now - this.asked > REST && !this.busy) void this.seek(now, at, mode, heading); } else this.lostSince = 0;
    this.report();
  }
  /** Finds the player on the line, looking only near where they were; returns how far beside it they are. */
  private follow(at: Spot) {
    const w = this.way!; let best = Infinity, where = this.progress;
    for (let k = 1; k < w.points.length; k++) {
      if (w.along[k] < this.progress - 60 || w.along[k - 1] > this.progress + 120) continue; const a = w.points[k - 1], b = w.points[k], l = w.along[k] - w.along[k - 1], t = Math.min(1, Math.max(0, ((at.x - a.x) * (b.x - a.x) + (at.z - a.z) * (b.z - a.z)) / (l * l || 1))), d = Math.hypot(at.x - a.x - (b.x - a.x) * t, at.z - a.z - (b.z - a.z) * t);
      if (d < best - 0.2) { best = d; where = w.along[k - 1] + l * t; }
    }
    if (best <= OFF[w.mode]) this.progress = where; this.furthest = Math.max(this.furthest, this.progress); return best;
  }
  private report() {
    const w = this.way!, goal = this.goal!, left = Math.max(0, Math.round(w.length - this.progress)), next = w.turns.find(t => t.at > this.progress + 1) ?? w.turns.at(-1)!, far = Math.max(0, next.at - this.progress), parkHere = w.mode === 'car' && left < 9, s = parkHere ? { text: `Xuống xe, đi bộ tới ${goal.label}`, sign: 'arrive' as const } : say(next, far, goal.label), key = `${s.text}|${left}|${w.mode}`; if (key === this.told) return;
    this.told = key; this.state = { label: goal.label, mode: w.mode, left, seconds: Math.round(w.seconds * left / Math.max(1, w.length)), ...s, lost: false, parkHere }; this.tell(this.state);
  }
  private async seek(now: number, at: Spot, mode: Mode, heading: number) {
    const run = ++this.run, goal = this.goal!; this.busy = true; this.asked = now; this.mode = mode; const way = await this.planner.plan({ x: at.x, z: at.z }, goal, mode, mode === 'car' ? heading : null).catch(() => null); if (run !== this.run) return; this.busy = false; this.lostSince = 0;
    this.way = way; this.progress = this.furthest = 0; this.told = ''; this.changed(way); if (way) this.report(); else { this.state = { label: goal.label, mode, left: Math.round(Math.hypot(at.x - goal.x, at.z - goal.z)), seconds: 0, text: 'Chưa tìm được đường tới đây', sign: 'straight', lost: true, parkHere: false }; this.tell(this.state); }
  }
}
