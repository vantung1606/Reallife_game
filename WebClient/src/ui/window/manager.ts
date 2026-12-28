/** card: something about a person, a plot or a place; page: a page of the menu; dialog: a question that must be answered first. */
export type Layer = 'card' | 'page' | 'dialog';
/** What the world may still be told while windows are open. stick: no joystick; all: nothing. */
export type Hold = 'none' | 'stick' | 'all';
export interface Mark { d: string; color?: string }
export interface Entry {
  id: string; title: string; mark: Mark; layer: Layer; close: () => void;
  /** Something would be lost now: money on its way, words half written. */ busy?: () => boolean;
  /** false: a touch beside it belongs to the world. */ outside?: boolean;
  /** Tells the player why the touch beside it did nothing. */ nudge?: () => void;
}

/**
 * Every window of the game is known here, and only here it is decided which one is open.
 * One window at a time; a dialog may lie over it; what was put aside waits as a chip.
 * There is no sheet of glass behind a window: touches beside it arrive at the picture, which asks `outside`.
 */
export class Windows {
  private list: Entry[] = []; private readonly aside = new Set<string>(); private readonly ears = new Set<() => void>();
  listen(f: () => void) { this.ears.add(f); return () => { this.ears.delete(f); }; }
  private tell() { for (const f of [...this.ears]) f(); }

  /** Makes a window known. Returns how to forget it. */
  open(e: Entry, folded = false) {
    this.list = [...this.list.filter(q => q.id !== e.id), e]; if (folded) this.aside.add(e.id); else { this.aside.delete(e.id); this.clear(e); } this.tell();
    return () => { if (!this.list.includes(e)) return; this.list = this.list.filter(q => q !== e); this.aside.delete(e.id); this.tell(); };
  }
  /** A new window takes the place of the one before; what is put aside stays there. */
  private clear(e: Entry) { if (e.layer !== 'dialog') for (const q of this.list) if (q !== e && !this.aside.has(q.id)) q.close(); }

  /** The window that has the player's attention. */
  get active(): Entry | null { const up = this.list.filter(e => !this.aside.has(e.id)); return up.findLast(e => e.layer === 'dialog') ?? up.at(-1) ?? null; }
  get folded(): Entry[] { return this.list.filter(e => this.aside.has(e.id)); }
  isFolded(id: string) { return this.aside.has(id); }
  get hold(): Hold { const a = this.active; return !a ? 'none' : a.layer === 'dialog' ? 'all' : 'stick'; }

  fold(id: string) { if (this.aside.has(id) || !this.list.some(e => e.id === id)) return; this.aside.add(id); this.tell(); }
  unfold(id: string) { const e = this.list.find(q => q.id === id); if (!e || !this.aside.delete(id)) return; this.list = [...this.list.filter(q => q !== e), e]; this.clear(e); this.tell(); }

  /** Escape. true: a window took it. */
  escape() { const a = this.active; if (!a) return false; a.close(); return true; }
  /** A short touch on the picture. true: it closed or shook a window and must do nothing else. */
  outside() { const a = this.active; if (!a || a.outside === false) return false; if (a.layer === 'dialog' || a.busy?.()) a.nudge?.(); else a.close(); return true; }
}
export const windows = new Windows();
