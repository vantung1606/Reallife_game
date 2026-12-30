import { useEffect, useState } from 'preact/hooks';
import { outer, turned } from './outer';

/** Fingers, or a window as small as a phone, get the touch layout. */
const small = matchMedia('(pointer: coarse), (max-width: 760px), (max-height: 500px)'), wide = matchMedia('(orientation: landscape)');
function useMatch(q: MediaQueryList) { const [on, set] = useState(q.matches); useEffect(() => { const f = () => set(q.matches); f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []); return on; }
export const useMobile = () => useMatch(small);
export const useLandscape = () => useMatch(wide);

/** Keeps --kb at the height of the on-screen keyboard, so whatever is being typed in stays visible, and undoes the page's own scrolling. */
export function followKeyboard() {
  const v = outer.visualViewport; if (!v) return; const root = document.documentElement;
  const fit = () => { const kb = v.scale > 1.05 ? 0 : Math.max(0, Math.round(outer.innerHeight - v.height - v.offsetTop)); /* turned: the page has already made the game shorter */ root.style.setProperty('--kb', `${turned() ? 0 : kb}px`); root.classList.toggle('typing', kb > 120); if (kb > 120) setTimeout(() => { const e = document.activeElement; if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) e.scrollIntoView({ block: 'center' }); }, 80); if (scrollY || v.offsetTop) scrollTo(0, 0); };
  v.addEventListener('resize', fit); v.addEventListener('scroll', fit); fit();
  // Safari zooms the page with two fingers whatever the viewport says.
  for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, x => x.preventDefault(), { passive: false });
}
