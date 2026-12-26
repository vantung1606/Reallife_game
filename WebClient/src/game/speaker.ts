/** What browsers count as an act of the player: a mouse has to be pressed, but a finger has to be lifted again. The beginning of a touch is not enough. */
const ACTS = ['pointerup', 'touchend', 'mousedown', 'click', 'keydown'] as const;
/** Phones that are busy drawing need a little more sound in reserve, or it breaks off. */
const create = () => new AudioContext({ latencyHint: matchMedia('(pointer: coarse)').matches ? 'balanced' : 'interactive' });
/** Safari's way to say what a page's sound is for. By default the switch at the side of an iPhone silences games; as 'playback' it is heard all the same, but music from other apps stops. */
const session = () => (navigator as { audioSession?: { type: string } }).audioSession;
export const switchable = () => !!session();
export const loudAnyway = () => localStorage.getItem('realm.loud') === '1';
export function hearAnyway(on: boolean) { localStorage.setItem('realm.loud', on ? '1' : '0'); const s = session(); if (s) s.type = on ? 'playback' : 'ambient'; }
/** Seconds between two looks at the clock of the sound, and how many looks it may stand still. */
const LOOK = 1, PATIENCE = 2;

/** Keeps the sound of a page alive. Phones allow it only after an act of the player, and take it away when the screen is locked, somebody calls or another app plays something; so every act asks for it again as long as it is missing. */
export class Speaker {
  private now: AudioContext | null = null; private looked = 0; private heard = -1; private still = 0;
  /** ready: builds everything that makes sound, again whenever the old context was lost. */
  constructor(private readonly ready: (c: AudioContext) => void, private readonly make = create) {
    if (loudAnyway()) hearAnyway(true); for (const a of ACTS) addEventListener(a, this.act, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { const c = this.now; if (!c) return; if (document.hidden) void c.suspend().catch(() => {}); else this.wake(); });
    addEventListener('pageshow', () => this.wake()); addEventListener('focus', () => this.wake());
  }
  /** The context, but only while something can be heard. */
  get live(): AudioContext | null { return this.now?.state === 'running' ? this.now : null; }
  /** Whether the clock of the sound stands still although the browser says that it runs. */
  private get lost() { return this.still >= PATIENCE; }
  private wake() { const c = this.now; if (c && !document.hidden && c.state !== 'running' && c.state !== 'closed') void c.resume().catch(() => { /* the next act tries again */ }); }
  private readonly act = () => {
    if (document.hidden) return; if (this.lost || this.now?.state === 'closed') { const old = this.now; this.now = null; if (old && old.state !== 'closed') void old.close().catch(() => {}); }
    if (this.now) { this.wake(); return; } const c = this.now = this.make(); this.still = 0; this.heard = -1; this.ready(c); this.wake();
  };
  /** Call with every frame. Notices sound that has died without a word, as it does on phones after a call or when headphones are taken off. */
  watch(seconds: number) {
    if (seconds - this.looked < LOOK) return; const pause = seconds - this.looked; this.looked = seconds; const c = this.live; if (!c || document.hidden || pause > LOOK * 4) { this.heard = -1; return; }
    if (this.heard >= 0 && c.currentTime - this.heard < 0.05) { this.still++; if (this.still === 1) void c.suspend().then(() => this.wake(), () => {}); } else this.still = 0; this.heard = c.currentTime;
  }
}
