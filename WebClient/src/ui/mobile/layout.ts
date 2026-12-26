import { useEffect, useState } from 'preact/hooks';

/** Fingers, or a window as small as a phone, get the touch layout. */
const small = matchMedia('(pointer: coarse), (max-width: 760px), (max-height: 500px)'), wide = matchMedia('(orientation: landscape)');
function useMatch(q: MediaQueryList) { const [on, set] = useState(q.matches); useEffect(() => { const f = () => set(q.matches); f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []); return on; }
export const useMobile = () => useMatch(small);
export const useLandscape = () => useMatch(wide);

/** Keeps --kb at the height of the on-screen keyboard, so whatever is being typed in stays visible, and undoes the page's own scrolling. */
export function followKeyboard() {
  const v = visualViewport; if (!v) return; const root = document.documentElement;
  const fit = () => { const kb = v.scale > 1.05 ? 0 : Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)); root.style.setProperty('--kb', `${kb}px`); root.classList.toggle('typing', kb > 120); if (scrollY || v.offsetTop) scrollTo(0, 0); };
  v.addEventListener('resize', fit); v.addEventListener('scroll', fit); fit();
  // Safari zooms the page with two fingers whatever the viewport says.
  for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, x => x.preventDefault(), { passive: false });
}
