import type { WorldMap } from '../world/types';
import type { CatchNews, LineNews, Lost, PullNews } from './protocol';
import { castAt } from './water';

/** ready: the rod is chosen and no line is out. land: the fish is out of the water and being counted. */
export type AnglerPhase = 'ready' | 'cast' | 'wait' | 'bite' | 'fight' | 'land' | 'show';
export interface AnglerView { phase: AnglerPhase; /** What just happened, in words. */ note: string; caught: CatchNews | null }
/** What the game lends to the angler. */
export interface Host { send(m: object): void; /** The movement of the own body, or none. */ pose(motion: string): void; /** Turns the body and the view. */ face(yaw: number): void; at(): { x: number; z: number }; /** Where the camera looks. */ heading(): number; point(at: { x: number; z: number } | null): void; tighten(k: number): void; changed(v: AnglerView | null): void }

export const LOST: Record<Lost, string> = { stop: '', missed: 'Cá nhả mồi mất rồi. Phao chìm là giật ngay nhé!', snapped: 'Đứt cước! Lần sau dây căng đỏ thì buông tay ra.', slipped: 'Dây chùng quá, cá tuột mất rồi.', ran: 'Cá kéo hết dây chạy mất rồi.' };
const EARLY = 'Giật sớm quá, cá hoảng rồi. Đợi phao chìm hẳn nhé.', MOTION: Partial<Record<AnglerPhase, string>> = { cast: 'cast', wait: 'fishing', bite: 'fishing', fight: 'reel', land: 'showfish', show: 'showfish' };
/** The shortest and the longest throw, as a share of what the rod can do. The same numbers as on the server. */
const LEAST = 0.35, NEAR_WATER = 6; const KEPT = 'realm.tackle';
export interface Choice { rod: string; bait: string }
export function readChoice(text: string | null): Choice { try { const v: unknown = JSON.parse(text ?? ''); if (v && typeof v === 'object' && 'rod' in v && 'bait' in v && typeof v.rod === 'string' && typeof v.bait === 'string') return { rod: v.rod, bait: v.bait }; } catch { /* nothing chosen yet */ } return { rod: 'can_truc', bait: 'giun' }; }

/** The player's own fishing: what the buttons do, and what the city answers. */
export class Angler {
  view: AnglerView | null = null; /** Metres left, tension, and metres at the beginning of the fight. */ fight = { left: 0, tension: 0, of: 1 }; choice = readChoice(localStorage.getItem(KEPT)); /** How far the chosen rod throws. */ reach = 6.5;
  constructor(private readonly map: () => WorldMap, private readonly host: Host) {}
  /** The line is out, so the feet stand still. */
  get busy() { return !!this.view && this.view.phase !== 'ready'; }
  /** Whether a line thrown from here would reach water. */
  static near(map: WorldMap, x: number, z: number, yaw: number) { return !!castAt(map, x, z, yaw, NEAR_WATER); }
  choose(c: Partial<Choice>) { this.choice = { ...this.choice, ...c }; localStorage.setItem(KEPT, JSON.stringify(this.choice)); }
  private show(phase: AnglerPhase, note = '', caught: CatchNews | null = null) { this.view = { phase, note, caught }; this.host.pose(MOTION[phase] ?? ''); this.host.changed(this.view); }
  open() { if (!this.view) this.show('ready'); }
  close() { if (!this.view) return; if (this.busy) this.host.send({ t: 'fish', a: 'stop' }); this.host.point(null); this.view = null; this.host.pose(''); this.host.changed(null); }
  /** Walked away from the water without a line in it. */
  check() { if (this.view?.phase !== 'ready') return; const p = this.host.at(); if (!Angler.near(this.map(), p.x, p.z, this.host.heading())) this.close(); }
  /** Where the float would come down with so much power. */
  aim(power: number | null) { const p = this.host.at(); this.host.point(power === null ? null : castAt(this.map(), p.x, p.z, this.host.heading(), this.reach * (LEAST + (1 - LEAST) * power))); }
  cast(power: number) { if (!this.view || (this.busy && this.view.phase !== 'show')) return; this.host.point(null); this.host.send({ t: 'fish', a: 'cast', power, yaw: this.host.heading(), ...this.choice }); }
  strike() { if (this.view?.phase === 'wait' || this.view?.phase === 'bite') this.host.send({ t: 'fish', a: 'strike' }); }
  reel(on: boolean) { if (this.view?.phase === 'fight') this.host.send({ t: 'fish', a: 'reel', on }); }
  stop() { if (this.busy) this.host.send({ t: 'fish', a: 'stop' }); }

  /** The own line, as the city sees it. */
  line(m: LineNews) {
    const p = this.host.at(); switch (m.p) {
      case 'cast': this.host.face(Math.atan2(m.x! - p.x, m.z! - p.z)); this.show('cast'); break;
      case 'wait': this.show('wait'); break; case 'nibble': if (this.view?.phase === 'wait') this.show('wait', 'Phao nhấp nháy…'); break; case 'early': this.show('wait', EARLY); break;
      case 'bite': this.show('bite'); break; case 'fight': if (this.view?.phase !== 'fight') { this.fight = { left: 0, tension: 0.3, of: 0 }; this.show('fight'); } break;
      case 'show': if (this.view?.phase !== 'show') this.show('show', '', this.view?.caught ?? null); break;
      case 'end': { const seen = this.view?.phase === 'show' ? this.view.caught : null; if (this.view) this.show('ready', LOST[m.why ?? 'stop'], seen); break; }
    }
  }
  pull(m: PullNews) { this.fight = { left: m.d, tension: m.k, of: Math.max(m.of, m.d, 1) }; this.host.tighten(m.k); }
  caught(m: CatchNews) { this.show('show', '', m); }
  /** Puts the card of the last catch away. */
  seen() { if (this.view?.caught) { this.view = { ...this.view, caught: null }; this.host.changed(this.view); } }
}
