/** Draws at most so many frames a second: an even 30 feels better than a rate that jumps between 25 and 45, and keeps a phone cool. */
export class Pace {
  private due = 0;
  /** Frames a second, or 0 for as many as the screen shows. */
  constructor(public cap: number) {}
  /** Whether the frame offered at this moment (seconds) is to be drawn. */
  take(now: number): boolean {
    if (!this.cap) return true; const step = 1 / this.cap; if (now < this.due - 0.004) return false;
    this.due = now - this.due > step ? now + step : this.due + step; return true;
  }
}
const KEY = 'realm.pace';
/** 30 when the player chose it, or on a weak phone where nothing was chosen yet. */
export const readCap = (saved: string | null, weakPhone: boolean) => (saved === '30' ? 30 : saved === '0' ? 0 : weakPhone ? 30 : 0);
export function loadCap(weakPhone: boolean) { try { return readCap(localStorage.getItem(KEY), weakPhone); } catch { return weakPhone ? 30 : 0; } }
export function saveCap(cap: number) { try { localStorage.setItem(KEY, String(cap)); } catch { /* the choice then lasts until the page is closed */ } }
