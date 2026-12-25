import type { Pedals } from './driving';

/** Keyboard, mouse and touch. The left half of a touch screen is a stick; the rest turns the camera; two fingers zoom. */
export class Input {
  enabled = false; walk = false; /** At the wheel: the keys steer and the stick is not used. */ driving = false; readonly touch = { steer: 0, gas: 0, brake: 0, hand: 0 };
  private readonly keys = new Set<string>(); private readonly pointers = new Map<number, { x: number; y: number; stick: boolean; held: boolean; slide: boolean; moved: number; at: number }>(); private stick = { x: 0, z: 0 }; private pinch = 0;
  /** Building: no stick; a pointer may take hold of things. */ building = false; onGrab: (x: number, y: number, finger: boolean) => boolean = () => false; onDrag: (x: number, y: number) => void = () => {}; onDrop: () => void = () => {}; onSlide: (dx: number, dy: number) => void = () => {};
  onTurn: (dx: number, dy: number) => void = () => {}; onZoom: (steps: number) => void = () => {}; onTap: (x: number, y: number) => void = () => {}; onKey: (code: string) => void = () => {};
  constructor(target: HTMLElement) {
    const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    addEventListener('keydown', e => { if (!this.enabled || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.onKey(e.code); } });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    target.addEventListener('contextmenu', e => e.preventDefault());
    target.addEventListener('wheel', e => { e.preventDefault(); if (this.enabled) this.onZoom(Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 100)); }, { passive: false });
    target.addEventListener('pointerdown', e => { if (!this.enabled) return; (document.activeElement as HTMLElement | null)?.blur?.(); target.setPointerCapture(e.pointerId); const slide = this.building && e.button > 0, held = this.building && !slide && !this.pointers.size && this.onGrab(e.clientX, e.clientY, e.pointerType === 'touch');
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, held, slide, stick: !this.building && !this.driving && e.pointerType === 'touch' && e.clientX < innerWidth * 0.4 && e.clientY > innerHeight * 0.4, moved: 0, at: performance.now() }); this.pinch = 0; });
    target.addEventListener('pointermove', e => {
      const p = this.pointers.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (p.stick) { const l = Math.hypot(dx, dy), k = l > 60 ? 60 / l : 1; this.stick = l < 8 ? { x: 0, z: 0 } : { x: dx * k / 60, z: dy * k / 60 }; return; }
      p.moved += Math.hypot(dx, dy); p.x = e.clientX; p.y = e.clientY; if (p.held) { if (p.moved > 4) this.onDrag(e.clientX, e.clientY); return; } if (p.slide) { this.onSlide(dx, dy); return; } const free = [...this.pointers.values()].filter(q => !q.stick);
      if (free.length === 2) { const gap = Math.hypot(free[0].x - free[1].x, free[0].y - free[1].y); if (this.pinch) this.onZoom((this.pinch - gap) / 45); this.pinch = gap; if (this.building) this.onSlide(dx / 2, dy / 2); } else this.onTurn(dx, dy);
    });
    const end = (e: PointerEvent) => { const p = this.pointers.get(e.pointerId); if (!p) return; this.pointers.delete(e.pointerId); this.pinch = 0; if (p.held) this.onDrop(); if (p.stick) this.stick = { x: 0, z: 0 }; else if (e.type === 'pointerup' && p.moved < 6 && performance.now() - p.at < 350) this.onTap(e.clientX, e.clientY); };
    target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end);
  }
  pedals(): Pedals {
    if (!this.enabled) return { steer: 0, pedal: 0, hand: true }; const down = (...c: string[]) => (c.some(k => this.keys.has(k)) ? 1 : 0), t = this.touch, limit = (n: number) => Math.min(1, Math.max(-1, n));
    return { steer: limit(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + t.steer), pedal: limit(down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') + t.gas - t.brake * 2), hand: !!(down('Space') || t.hand) };
  }
  /** Direction on the ground for the camera's heading, and pace: 0 stand, 1 walk, 2 jog, 3 sprint. */
  read(yaw: number): { x: number; z: number; pace: number } {
    if (!this.enabled || this.driving) return { x: 0, z: 0, pace: 0 };
    const down = (...c: string[]) => (c.some(k => this.keys.has(k)) ? 1 : 0), right = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + this.stick.x, back = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp') + this.stick.z, l = Math.hypot(right, back);
    if (l < 0.15) return { x: 0, z: 0, pace: 0 };
    const s = Math.sin(yaw), c = Math.cos(yaw), touch = Math.hypot(this.stick.x, this.stick.z);
    return { x: (right * c + back * s) / l, z: (-right * s + back * c) / l, pace: touch ? (touch < 0.5 ? 1 : touch < 0.97 ? 2 : 3) : down('ShiftLeft', 'ShiftRight') ? 3 : this.walk ? 1 : 2 };
  }
}
