import { useRef, useState } from 'preact/hooks';

/** One finger on one button. */
export interface Press { down: (id: number) => boolean; up: (id: number) => boolean; readonly held: boolean }
/** Remembers which finger holds a button: others neither press it again nor let it go. */
export function press(): Press { let by: number | null = null; return { down: id => { if (by !== null) return false; by = id; return true; }, up: id => { if (by !== id) return false; by = null; return true; }, get held() { return by !== null; } }; }

/**
 * Handlers for a button that acts the moment a finger comes down. A browser gives `click` only to the first finger on the screen,
 * so a button that waits for it is dead while the other thumb steers. The keyboard still works through click.
 */
export function usePress(act: () => void) {
  const state = useRef(press()), [down, setDown] = useState(false), end = (e: PointerEvent) => { if (state.current.up(e.pointerId)) setDown(false); };
  return { down, on: {
    onPointerDown: (e: PointerEvent) => { if (e.button > 0 || !state.current.down(e.pointerId)) return; e.preventDefault(); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } setDown(true); act(); },
    onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end, onContextMenu: (e: Event) => e.preventDefault(), onClick: (e: MouseEvent) => { if (e.detail === 0) act(); }
  } };
}
