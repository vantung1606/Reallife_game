/** Draws at most so many frames a second: an even 30 feels better than a rate that jumps between 25 and 45, and keeps a phone cool. */
export class Pace {
  private due = 0; private last = 0; private gap = 1 / 60; private drew = false;
  /** Frames a second, or 0 for as many as the screen shows. */
  constructor(public cap: number, /** On a phone that shows 120 pictures a second only every other one is drawn: 60 look the same in this game and keep it cool. */ private readonly cool = fastPhone()) {}
  /** Whether the frame offered at this moment (seconds) is to be drawn. */
  take(now: number): boolean {
    const gap = now - this.last; this.last = now; if (gap > 0 && gap < 0.1) this.gap += (gap - this.gap) * 0.05;
    if (!this.cap) return this.drew = !(this.cool && this.gap < 0.0095 && this.drew); const step = 1 / this.cap; if (now < this.due - 0.004) return false;
    this.due = now - this.due > step ? now + step : this.due + step; return true;
  }
}
const KEY = 'realm.pace';
/** Unless the player asked for every picture the screen can show. */
function fastPhone() { try { return matchMedia('(pointer: coarse)').matches && localStorage.getItem(KEY) !== '0'; } catch { return false; } }
/** 30 when the player chose it, or on a weak phone where nothing was chosen yet. */
export const readCap = (saved: string | null, weakPhone: boolean) => (saved === '30' ? 30 : saved === '0' ? 0 : weakPhone ? 30 : 0);
export function loadCap(weakPhone: boolean) { try { return readCap(localStorage.getItem(KEY), weakPhone); } catch { return weakPhone ? 30 : 0; } }
/** Whether the player chose a limit, and not the game. */ export const pickedCap = () => { try { return localStorage.getItem(KEY) !== null; } catch { return false; } };
export function saveCap(cap: number) { try { localStorage.setItem(KEY, String(cap)); } catch { /* the choice then lasts until the page is closed */ } }
