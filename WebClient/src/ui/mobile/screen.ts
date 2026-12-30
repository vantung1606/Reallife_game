import { useEffect, useState } from 'preact/hooks';
import { lieDown, outer } from './outer';
import { DEFAULT_SCREEN, readScreen, tapFills, type ScreenChoice } from '../../game/screen-choice';

const KEY = 'realm.screen';

type OldRoot = HTMLElement & { webkitRequestFullscreen?: () => void };
type OldPage = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
type Turn = ScreenOrientation & { lock?: (to: string) => Promise<void> };

class FullScreen {
  private page = outer.document as OldPage; private kept = DEFAULT_SCREEN; private left = false; private lying = false; private hiddenAt = -1e9; private ears = new Set<() => void>(); private finger = matchMedia('(pointer: coarse)');
  /** Started from its own icon, the game has no address bar to begin with. */
  readonly installed = outer.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
  /** iPhones only give the whole screen to videos and to pages kept on the home screen. */
  readonly able = !!(this.page.fullscreenEnabled || this.page.webkitFullscreenEnabled);
  readonly iphone = /iPhone|iPod/.test(navigator.userAgent);
  constructor() { try { this.kept = readScreen(localStorage.getItem(KEY)); } catch { /* the usual choice */ } }
  get full() { return !!(this.page.fullscreenElement ?? this.page.webkitFullscreenElement); }
  get touch() { return this.finger.matches; }
  get choice() { return this.kept; }
  set choice(c: ScreenChoice) { this.kept = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* lasts until the page is closed */ } this.turn(); this.tell(); }
  onChange(f: () => void) { this.ears.add(f); return () => { this.ears.delete(f); }; }
  /** Browsers allow this only as the answer to a tap. */
  async enter() {
    this.left = false; const root = this.page.documentElement as OldRoot;
    try { if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' }); else root.webkitRequestFullscreen?.(); } catch { /* refused: the page simply stays as it is */ }
  }
  async leave() { this.left = true; try { if (this.page.exitFullscreen) await this.page.exitFullscreen(); else this.page.webkitExitFullscreen?.(); } catch { /* already closed */ } }
  /** On for everything but the forms at the door. */
  play(on: boolean) { this.lying = on; lieDown(on); this.turn(); }
  listen() {
    const change = () => { if (!this.full && document.visibilityState === 'visible' && performance.now() - this.hiddenAt > 1500) this.left = true; this.turn(); this.tell(); };
    this.page.addEventListener('fullscreenchange', change); this.page.addEventListener('webkitfullscreenchange', change); this.turn();
    // Going to another app also ends the full screen; that is not a wish to be without it.
    document.addEventListener('visibilitychange', () => { this.hiddenAt = performance.now(); });
    document.addEventListener('click', e => {
      const typing = document.documentElement.classList.contains('typing') || !!(e.target as Element).closest?.('input, textarea, select, label, a, [data-screen]');
      if (!this.installed && tapFills({ choice: this.kept, finger: this.touch, able: this.able, full: this.full, left: this.left, typing })) void this.enter();
    }, true);
  }
  private turn() {
    const o = outer.screen.orientation as Turn | undefined; if (!o || !this.touch || !(this.full || this.installed)) return;
    if (!this.lying) { try { o.unlock(); } catch { /* never locked */ } return; }
    // Where the device refuses, the page around the game turns it instead (shell.ts).
    o.lock?.('landscape').catch(() => { /* it stays turned by the page */ });
  }
  private tell() { for (const f of this.ears) f(); }
}
/** Chrome on Android offers to install the game once, early on; the offer is kept for the button on the sign-in page. */
type Offer = Event & { prompt: () => Promise<unknown> };
const android = /Android/.test(navigator.userAgent);
if (android && outer === window) addEventListener('beforeinstallprompt', e => { e.preventDefault(); outer.installOffer = e; });
/** Installs at once where the browser can do it; everywhere else a page explains the steps. */
export async function installAndroid() {
  const o = outer.installOffer as Offer | null | undefined; outer.installOffer = null; if (!o) { outer.location.assign('/android'); return; }
  try { await o.prompt(); } catch { outer.location.assign('/android'); }
}
export const fullScreen = new FullScreen();
export function useFullScreen() { const [, set] = useState(0); useEffect(() => fullScreen.onChange(() => set(n => n + 1)), []); return fullScreen; }
