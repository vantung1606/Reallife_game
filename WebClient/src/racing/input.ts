/** Everything a driver can do. */
export type Action = 'accelerate' | 'brake' | 'steerLeft' | 'steerRight' | 'handbrake' | 'boost' | 'cameraChange' | 'gearUp' | 'gearDown';

/**
 * Who holds what. Every finger, key and button of a gamepad is a source of its own and holds one action; an action is on while at least one source holds it.
 * So nothing that one finger does can touch what another one holds.
 */
export class InputManager {
  private readonly held = new Map<string, Action>(); private readonly count = new Map<Action, number>(); private readonly ears = new Set<(a: Action, on: boolean) => void>();
  /** Called when an action starts or ends, not for every source. */
  on(f: (a: Action, on: boolean) => void) { this.ears.add(f); return () => { this.ears.delete(f); }; }
  is(a: Action) { return (this.count.get(a) ?? 0) > 0; }
  /** What this source holds, if anything. */
  of(source: string) { return this.held.get(source); }
  /** Presses, or changes to another action without letting go of the pointer. */
  press(source: string, a: Action) { const old = this.held.get(source); if (old === a) return; if (old) this.release(source); this.held.set(source, a); const n = (this.count.get(a) ?? 0) + 1; this.count.set(a, n); if (n === 1) this.tell(a, true); }
  release(source: string) { const a = this.held.get(source); if (!a) return; this.held.delete(source); const n = this.count.get(a)! - 1; this.count.set(a, n); if (n === 0) this.tell(a, false); }
  /** Lets go of everything, or of every source of one kind ('touch:', 'key:', 'pad:'). */
  clear(kind = '') { for (const s of [...this.held.keys()]) if (s.startsWith(kind)) this.release(s); }
  get sources() { return this.held.size; }
  private tell(a: Action, on: boolean) { for (const f of this.ears) f(a, on); }
}

/** A button on the glass: where it is and what it does. */
export interface Spot { action: Action; x: number; y: number; r: number; off: boolean }
/** The button a finger means: the one it is on, or the closest one it only just misses. */
export function spotAt(spots: readonly Spot[], x: number, y: number, slack = 14): Spot | null { let best: Spot | null = null, near = Infinity; for (const s of spots) { if (s.off) continue; const d = Math.hypot(x - s.x, y - s.y) - s.r; if (d < slack && d < near) { near = d; best = s; } } return best; }
const STEER = new Set<Action>(['steerLeft', 'steerRight']);

/**
 * Fingers on the controls. pointerdown is heard on the controls; everything after it is heard on the window, so a finger is followed wherever it goes and
 * only its own end lets go of its button. Capture is asked for, but nothing depends on it.
 */
export class Fingers {
  private readonly live = new Map<number, Action>(); private readonly off: (() => void)[] = [];
  constructor(private readonly root: HTMLElement, private readonly input: InputManager) {
    const hear = <K extends keyof WindowEventMap>(on: Window | HTMLElement, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => { on.addEventListener(k, f as EventListener, o); this.off.push(() => on.removeEventListener(k, f as EventListener, o)); }, hard = { passive: false } as const;
    hear(root, 'pointerdown', e => { const s = spotAt(this.spots(), e.clientX, e.clientY); if (!s || (e.pointerType === 'mouse' && e.button)) return; e.preventDefault(); e.stopPropagation(); this.live.set(e.pointerId, s.action); this.input.press(`touch:${e.pointerId}`, s.action); try { this.root.setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } navigator.vibrate?.(6); });
    hear(window, 'pointermove', e => {
      // A thumb may roll from one steering button to the other; every other finger keeps what it pressed, even off the button.
      const a = this.live.get(e.pointerId); if (!a || !STEER.has(a)) return; const s = spotAt(this.spots(), e.clientX, e.clientY, 0); if (s && s.action !== a && STEER.has(s.action)) { this.live.set(e.pointerId, s.action); this.input.press(`touch:${e.pointerId}`, s.action); }
    });
    const end = (e: PointerEvent) => this.lift(e.pointerId); hear(window, 'pointerup', end, { capture: true }); hear(window, 'pointercancel', end, { capture: true });
    // The page must not scroll, zoom, select or open a menu under a thumb. A few phones forget pointerup: when no finger is left, nothing is held.
    hear(root, 'touchstart', e => { if (e.cancelable) e.preventDefault(); }, hard); hear(root, 'touchmove', e => { if (e.cancelable) e.preventDefault(); }, hard); const last = (e: TouchEvent) => { if (!e.touches.length) for (const id of [...this.live.keys()]) this.lift(id); }; hear(window, 'touchend', last); hear(window, 'touchcancel', last); hear(root, 'contextmenu', e => e.preventDefault());
    this.off.push(input.on((a, on) => { for (const b of this.root.querySelectorAll<HTMLElement>(`[data-do="${a}"]`)) b.toggleAttribute('data-on', on); }));
  }
  private lift(id: number) { if (this.live.delete(id)) this.input.release(`touch:${id}`); }
  private spots(): Spot[] { return [...this.root.querySelectorAll<HTMLButtonElement>('[data-do]')].map(b => { const r = b.getBoundingClientRect(); return { action: b.dataset.do as Action, x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.min(r.width, r.height) / 2, off: b.disabled }; }); }
  dispose() { for (const id of [...this.live.keys()]) this.lift(id); for (const f of this.off) f(); }
}

const KEYS: Record<string, Action> = { KeyA: 'steerLeft', ArrowLeft: 'steerLeft', KeyD: 'steerRight', ArrowRight: 'steerRight', KeyW: 'accelerate', ArrowUp: 'accelerate', KeyS: 'brake', ArrowDown: 'brake', Space: 'handbrake', ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'gearUp', KeyQ: 'gearDown', KeyC: 'cameraChange', KeyV: 'cameraChange' };
/** Every key is a source of its own. False for a key that means nothing here. */
export function key(input: InputManager, code: string, down: boolean): boolean { const a = KEYS[code]; if (!a) return false; if (down) input.press(`key:${code}`, a); else input.release(`key:${code}`); return true; }

export interface Stick { steer: number; gas: number; brake: number }
/** Buttons and stick of a gamepad with the usual layout, read once a frame. Null without one. */
export function readPad(input: InputManager, pads: readonly (Gamepad | null)[] = navigator.getGamepads?.() ?? []): Stick | null {
  const p = pads.find(g => g?.connected && g.mapping === 'standard'); if (!p) { input.clear('pad:'); return null; }
  for (const [i, a] of [[0, 'handbrake'], [1, 'handbrake'], [2, 'boost'], [3, 'cameraChange'], [4, 'gearDown'], [5, 'gearUp'], [14, 'steerLeft'], [15, 'steerRight']] as const) if (p.buttons[i]?.pressed) input.press(`pad:${i}`, a); else input.release(`pad:${i}`);
  const x = p.axes[0] ?? 0, steer = Math.abs(x) < 0.12 ? 0 : (x - Math.sign(x) * 0.12) / 0.88; return { steer, gas: p.buttons[7]?.value ?? 0, brake: p.buttons[6]?.value ?? 0 };
}
