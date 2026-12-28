import { DEFAULT_CONTROLS, inStickZone, RING, stickAt, type Controls } from './controls';
import type { Pedals } from './driving';

/** Where the stick is drawn: its middle, and the knob's distance from it. */
export interface StickView { x: number; y: number; dx: number; dy: number; sprint: boolean }

/** Keyboard, mouse and touch. The lower corner of a touch screen is a stick; the rest turns the camera; two fingers zoom. */
export class Input {
  enabled = false; walk = false; /** At the wheel: the keys steer and the stick is not used. */ driving = false; readonly touch = { steer: 0, gas: 0, brake: 0, hand: 0 };
  private readonly keys = new Set<string>(); private readonly pointers = new Map<number, { x: number; y: number; stick: boolean; held: boolean; slide: boolean; moved: number; at: number }>(); private stick = { x: 0, z: 0, pace: 0 }; private origin = { x: 0, y: 0 }; /** Where the ring is drawn; it stays on the screen. */ private ring = { x: 0, y: 0 }; private pinch = 0;
  controls: Controls = DEFAULT_CONTROLS; /** Middle of the stick when nobody touches it. */ rest = { x: 80, y: 0 }; /** The stick runs instead of jogging. */ run = false; onStick: (s: StickView | null) => void = () => {};
  /** Two quick taps, and a finger that rests on something. */ onDouble: (x: number, y: number) => void = () => {}; onHold: (x: number, y: number) => void = () => {}; private hold = 0; private lastTap = { x: 0, y: 0, at: -1e9, timer: 0 };
  /** Building: no stick; a pointer may take hold of things. */ building = false; onGrab: (x: number, y: number, finger: boolean) => boolean = () => false; onDrag: (x: number, y: number) => void = () => {}; onDrop: () => void = () => {}; onSlide: (dx: number, dy: number) => void = () => {};
  onTurn: (dx: number, dy: number) => void = () => {}; onZoom: (steps: number) => void = () => {}; onTap: (x: number, y: number, finger: boolean) => void = () => {}; onKey: (code: string) => void = () => {}; onKeyUp: (code: string) => void = () => {};
  /** A short touch on the picture while a window is open. true: the window took it. */ onAside: () => boolean = () => false;
  /** What windows forbid: the stick, or everything. */ private held: 'none' | 'stick' | 'all' = 'none';
  get lock() { return this.held; }
  set lock(h: 'none' | 'stick' | 'all') { if (h === this.held) return; this.held = h; if (h === 'all') this.drop(); else if (h === 'stick') { for (const p of this.pointers.values()) if (p.stick) { p.stick = false; p.moved = 9; } this.release(); } }
  constructor(target: HTMLElement) {
    // Boxes to tick and sliders leave the letters to the game; a slider keeps the arrows, a box keeps the space bar.
    const typing = (e: KeyboardEvent) => { const t = e.target; if (t instanceof HTMLTextAreaElement) return true; if (!(t instanceof HTMLInputElement)) return false; return t.type === 'range' ? e.code.startsWith('Arrow') || /^(Home|End|Page)/.test(e.code) : t.type === 'checkbox' || t.type === 'radio' ? e.code === 'Space' : true; };
    addEventListener('keydown', e => { if (!this.enabled || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.onKey(e.code); } });
    addEventListener('keyup', e => { if (this.keys.delete(e.code)) this.onKeyUp(e.code); }); addEventListener('blur', () => this.drop()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); });
    target.addEventListener('contextmenu', e => e.preventDefault());
    target.addEventListener('wheel', e => { e.preventDefault(); if (this.enabled) this.onZoom(Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 100)); }, { passive: false });
    target.addEventListener('pointerdown', e => { if (!this.enabled) return; (document.activeElement as HTMLElement | null)?.blur?.(); target.setPointerCapture(e.pointerId); const slide = this.building && e.button > 0, held = this.building && !slide && !this.pointers.size && this.onGrab(e.clientX, e.clientY, e.pointerType === 'touch');
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, held, slide, stick: false, moved: 0, at: performance.now() }); this.pinch = 0;
      const p = this.pointers.get(e.pointerId)!, only = this.pointers.size === 1; if (!this.building && !this.driving && this.held === 'none' && e.pointerType === 'touch' && ![...this.pointers.values()].some(q => q.stick) && inStickZone(e.clientX, e.clientY, innerWidth, innerHeight, this.controls.mirror)) this.grip(p);
      // Two fingers set down together, close to each other, want to zoom, even where the stick lives.
      const other = [...this.pointers.values()].find(q => q !== p && q.stick); if (other && !this.building && performance.now() - other.at < 250 && other.moved < 10 && Math.hypot(other.x - p.x, other.y - p.y) < 220) { other.stick = false; other.moved = 9; this.release(); }
      clearTimeout(this.hold); if (only && !p.stick && !held && !slide && e.pointerType === 'touch') this.hold = window.setTimeout(() => { if (this.held === 'none' && this.pointers.get(e.pointerId) === p && p.moved < 8 && this.pointers.size === 1) { p.at = -1e9; this.onHold(e.clientX, e.clientY); } }, 480); });
    target.addEventListener('pointermove', e => {
      const p = this.pointers.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (p.stick) { p.moved = Math.max(p.moved, Math.hypot(dx, dy)); this.push(e.clientX, e.clientY); return; }
      p.moved += Math.hypot(dx, dy); p.x = e.clientX; p.y = e.clientY; if (p.held) { if (p.moved > 4) this.onDrag(e.clientX, e.clientY); return; } if (p.slide) { this.onSlide(dx, dy); return; } const free = [...this.pointers.values()].filter(q => !q.stick);
      if (free.length === 2) { const gap = Math.hypot(free[0].x - free[1].x, free[0].y - free[1].y); if (this.pinch) this.onZoom((this.pinch - gap) / 45); this.pinch = gap; if (this.building) this.onSlide(dx / 2, dy / 2); } else if (this.held !== 'all') this.onTurn(dx, dy);
    });
    const end = (e: PointerEvent) => { const p = this.pointers.get(e.pointerId); if (!p) return; this.pointers.delete(e.pointerId); this.pinch = 0; if (p.held) this.onDrop(); if (p.stick) this.release(); if (e.type === 'pointerup' && p.moved < 8 && performance.now() - p.at < 350) this.tap(e); };
    target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end); target.addEventListener('lostpointercapture', end);   // a finger the browser takes away lets go like any other
  }
  private grip(p: { x: number; y: number; stick: boolean }) {
    const r = RING * this.controls.size + 6; p.stick = true; this.origin = this.controls.float ? { x: p.x, y: p.y } : { ...this.rest }; this.ring = this.controls.float ? { x: Math.min(innerWidth - r, Math.max(r, p.x)), y: Math.min(innerHeight - r, Math.max(r, p.y)) } : this.origin; this.push(p.x, p.y);
  }
  private push(x: number, y: number) { const { size, stick } = this.controls, s = stickAt(x - this.origin.x, y - this.origin.y, size, stick); this.stick = s; this.onStick({ ...this.ring, dx: s.dx, dy: s.dy, sprint: s.pace === 3 }); }
  private release() { this.stick = { x: 0, z: 0, pace: 0 }; this.onStick(null); }
  /** Lets go of everything, when another screen takes over. */
  drop() { clearTimeout(this.hold); this.pointers.clear(); this.keys.clear(); this.release(); }
  /** A finger may tap twice, so its single tap waits a moment; a mouse click acts at once. */
  private tap(e: PointerEvent) {
    if (this.onAside()) { clearTimeout(this.lastTap.timer); this.lastTap.at = -1e9; return; }
    const { clientX: x, clientY: y } = e, l = this.lastTap; const finger = e.pointerType === 'touch'; if (!finger || this.building) { this.onTap(x, y, finger); return; } clearTimeout(l.timer);
    if (performance.now() - l.at < 300 && Math.hypot(x - l.x, y - l.y) < 36) { l.at = -1e9; this.onDouble(x, y); return; } this.lastTap = { x, y, at: performance.now(), timer: window.setTimeout(() => this.onTap(x, y, true), 260) };
  }
  pedals(): Pedals {
    if (!this.enabled || this.held === 'all') return { steer: 0, pedal: 0, hand: true }; const down = (...c: string[]) => (c.some(k => this.keys.has(k)) ? 1 : 0), t = this.touch, limit = (n: number) => Math.min(1, Math.max(-1, n));
    return { steer: limit(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + t.steer), pedal: limit(down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') + t.gas - t.brake * 2), hand: !!(down('Space') || t.hand) };
  }
  /** Direction on the ground for the camera's heading, and pace: 0 stand, 1 walk, 2 jog, 3 sprint. */
  read(yaw: number): { x: number; z: number; pace: number } {
    if (!this.enabled || this.driving || this.held === 'all') return { x: 0, z: 0, pace: 0 };
    const down = (...c: string[]) => (c.some(k => this.keys.has(k)) ? 1 : 0), right = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + this.stick.x, back = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp') + this.stick.z, l = Math.hypot(right, back);
    if (l < 0.15) return { x: 0, z: 0, pace: 0 };
    const s = Math.sin(yaw), c = Math.cos(yaw), touch = this.stick.pace;
    return { x: (right * c + back * s) / l, z: (-right * s + back * c) / l, pace: touch ? (this.run && touch > 1 ? 3 : touch) : down('ShiftLeft', 'ShiftRight') ? 3 : this.walk ? 1 : 2 };
  }
}
