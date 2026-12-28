import { useEffect, useState } from 'preact/hooks';
import { DEFAULT_SCREEN, readScreen, tapFills, type ScreenChoice } from '../../game/screen-choice';

const KEY = 'realm.screen';

type OldRoot = HTMLElement & { webkitRequestFullscreen?: () => void };
type OldPage = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
type Turn = ScreenOrientation & { lock?: (to: string) => Promise<void> };

class FullScreen {
  private page = document as OldPage; private kept = DEFAULT_SCREEN; private left = false; private hiddenAt = -1e9; private lying = false; private ears = new Set<() => void>(); private finger = matchMedia('(pointer: coarse)');
  /** Started from its own icon, the game has no address bar to begin with. */
  readonly installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
  /** iPhones only give the whole screen to videos and to pages kept on the home screen. */
  readonly able = !!(document.fullscreenEnabled || this.page.webkitFullscreenEnabled);
  readonly iphone = /iPhone|iPod/.test(navigator.userAgent);
  constructor() { try { this.kept = readScreen(localStorage.getItem(KEY)); } catch { /* the usual choice */ } }
  get full() { return !!(document.fullscreenElement ?? this.page.webkitFullscreenElement); }
  get touch() { return this.finger.matches; }
  get choice() { return this.kept; }
  set choice(c: ScreenChoice) { this.kept = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* lasts until the page is closed */ } this.turn(); this.tell(); }
  onChange(f: () => void) { this.ears.add(f); return () => { this.ears.delete(f); }; }
  /** Browsers allow this only as the answer to a tap. */
  async enter() {
    this.left = false; const root = document.documentElement as OldRoot;
    try { if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' }); else root.webkitRequestFullscreen?.(); } catch { /* refused: the page simply stays as it is */ }
  }
  async leave() { this.left = true; try { if (document.exitFullscreen) await document.exitFullscreen(); else this.page.webkitExitFullscreen?.(); } catch { /* already closed */ } }
  /** In the city the phone lies down; forms are easier to fill in upright. */
  play(on: boolean) { this.lying = on; this.turn(); }
  listen() {
    const change = () => { if (!this.full && document.visibilityState === 'visible' && performance.now() - this.hiddenAt > 1500) this.left = true; this.turn(); this.tell(); };
    document.addEventListener('fullscreenchange', change); document.addEventListener('webkitfullscreenchange', change);
    // Going to another app also ends the full screen; that is not a wish to be without it.
    document.addEventListener('visibilitychange', () => { this.hiddenAt = performance.now(); });
    document.addEventListener('click', e => {
      const typing = document.documentElement.classList.contains('typing') || !!(e.target as Element).closest?.('input, textarea, select, label, a, [data-screen]');
      if (!this.installed && tapFills({ choice: this.kept, finger: this.touch, able: this.able, full: this.full, left: this.left, typing })) void this.enter();
    }, true);
  }
  private turn() {
    const o = screen.orientation as Turn | undefined; if (!o || !this.touch || !(this.full || this.installed)) return;
    if (this.lying && this.kept.lying) o.lock?.('landscape').catch(() => { /* this device turns only by hand */ }); else try { o.unlock(); } catch { /* never locked */ }
  }
  private tell() { for (const f of this.ears) f(); }
}
/** Chrome on Android offers to install the game once, early on; the offer is kept for the button on the sign-in page. */
type Offer = Event & { prompt: () => Promise<unknown> };
let offer: Offer | null = null; const android = /Android/.test(navigator.userAgent);
if (android) addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e as Offer; });
/** Installs at once where the browser can do it; everywhere else a page explains the steps. */
export async function installAndroid() {
  const o = offer; offer = null; if (!o) { location.assign('/android'); return; }
  try { await o.prompt(); } catch { location.assign('/android'); }
}
export const fullScreen = new FullScreen();
export function useFullScreen() { const [, set] = useState(0); useEffect(() => fullScreen.onChange(() => set(n => n + 1)), []); return fullScreen; }
