/**
 * The game always lies on its side. Android can turn the screen itself, but only after a tap; iPhones never let a page do it, and many people have locked theirs upright.
 * So on phones and tablets the game runs in a frame that this page turns by a quarter while the device stands upright. Not where people type: the keyboard always stands as the device does, so forms, and anything while the keyboard is open, stand upright with it. Inside the frame everything is as wide as it looks: sizes, media queries and touches need to know nothing about it.
 */
type Offer = Window & { installOffer?: Event | null };
export function openShell(): boolean {
  const query = new URLSearchParams(location.search); if (window !== parent || query.has('stats') || query.has('in') || !matchMedia('(pointer: coarse)').matches) return false;
  const root = document.documentElement, frame = document.createElement('iframe'), edge = document.createElement('div'); query.set('in', '1'); frame.id = 'game'; frame.title = document.title; frame.allow = 'fullscreen; autoplay; accelerometer; gyroscope; clipboard-write; web-share'; frame.src = `${location.pathname}?${query}${location.hash}`;
  frame.style.cssText = 'position:fixed;left:0;top:0;border:0;margin:0;transform-origin:0 0;display:block;'; edge.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
  root.style.cssText = document.body.style.cssText = 'margin:0;height:100%;overflow:hidden;overscroll-behavior:none;touch-action:none;background:linear-gradient(160deg,#ddf1fd,#cfeaff);'; document.body.replaceChildren(edge, frame);
  // Chrome tells only the outermost page that the game may be installed; the game asks for it here.
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); (window as Offer).installOffer = e; });
  let width = 0, tall = false; try { root.dataset.lying = localStorage.getItem('realm.session') ? '1' : ''; } catch { root.dataset.lying = ''; }
  const fit = () => {
    const v = visualViewport, W = innerWidth, H = innerHeight, keys = !v || v.scale > 1.05 ? 0 : Math.max(0, Math.round(H - v.height - v.offsetTop));
    // A keyboard that makes the page lower must not look like a phone that was turned.
    if (W !== width) { width = W; tall = H > W; } else if (H > W) tall = true;
    const upright = tall && root.dataset.lying === '1' && keys <= 120, long = upright ? H : W, high = upright ? W : H; frame.style.width = `${long}px`; frame.style.height = `${high}px`; frame.style.transform = upright ? `translateX(${W}px) rotate(90deg)` : 'none'; root.dataset.upright = upright ? '1' : ''; if (scrollX || scrollY) scrollTo(0, 0);
    // Notches: a frame does not feel them by itself.
    const inner = frame.contentDocument?.documentElement; if (!inner) return; const s = getComputedStyle(edge), at = { top: s.paddingTop, right: s.paddingRight, bottom: s.paddingBottom, left: s.paddingLeft }; for (const [to, from] of upright ? [['top', 'right'], ['right', 'bottom'], ['bottom', 'left'], ['left', 'top']] as const : [['top', 'top'], ['right', 'right'], ['bottom', 'bottom'], ['left', 'left']] as const) inner.style.setProperty(`--sa-${to}`, at[from]);
  };
  addEventListener('resize', fit); addEventListener('orientationchange', () => { fit(); setTimeout(fit, 300); }); visualViewport?.addEventListener('resize', fit); visualViewport?.addEventListener('scroll', fit); frame.addEventListener('load', () => { fit(); frame.contentWindow?.focus(); }); for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, x => x.preventDefault(), { passive: false });
  fit(); return true;
}
