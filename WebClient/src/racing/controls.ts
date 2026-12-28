import { FLAG, type RaceInput } from './physics';

/** How the player likes to drive. Kept in the browser. */
export interface Taste { /** Changes gears by hand. */ manual: boolean; /** Steers by leaning the phone. */ tilt: boolean; /** The car speeds up by itself; only for touch screens. */ auto: boolean; /** 0.5 slow to 1.6 quick. */ steer: number; /** How much the camera moves by itself, 0 to 1. */ shake: number; view: number }
const KEY = 'realm.racing', USUAL: Taste = { manual: false, tilt: false, auto: false, steer: 1, shake: 1, view: 0 };
export function readTaste(text: string | null): Taste { try { const v = JSON.parse(text ?? '{}') as Partial<Taste>, n = (x: unknown, a: number, b: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d); return { manual: v.manual === true, tilt: v.tilt === true, auto: v.auto === true, steer: n(v.steer, 0.5, 1.6, 1), shake: n(v.shake, 0, 1, 1), view: Math.round(n(v.view, 0, 4, 0)) }; } catch { return { ...USUAL }; } }
export type Button = 'left' | 'right' | 'gas' | 'brake' | 'hand' | 'boost' | 'up' | 'down';
const KEYS: Record<string, Button> = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', Space: 'hand', ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'up', KeyQ: 'down' };

/** Keys, fingers and the leaning of the phone, made into a steering wheel and pedals. */
export class Cockpit {
  taste = readTaste(localStorage.getItem(KEY)); private readonly held = new Set<string>(); private wheel = 0; private gear = 0; private lean: number | null = null; private listening = false; /** The page is in front of the game. */ paused = false;
  constructor() { addEventListener('blur', () => this.drop()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); }); }
  save(t: Partial<Taste>) { this.taste = { ...this.taste, ...t }; localStorage.setItem(KEY, JSON.stringify(this.taste)); if (t.tilt) void this.listen(); }
  /** Phones of one maker ask before a page may feel how they are held. False when they say no. */
  async listen(): Promise<boolean> {
    if (this.listening) return true; const ask = (globalThis.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined); if (!ask) return false; if (ask.requestPermission) try { if (await ask.requestPermission() !== 'granted') return false; } catch { return false; }
    this.listening = true; addEventListener('deviceorientation', e => { if (e.beta === null || e.gamma === null) return; const turned = screen.orientation?.angle ?? 0; this.lean = turned === 90 ? e.beta : turned === 270 || turned === -90 ? -e.beta : e.gamma; }); return true;
  }
  key(code: string, down: boolean): boolean { const b = KEYS[code]; if (!b) return false; this.set(b, down, code); return true; }
  /** from tells who holds the button, so that two fingers or a key and a finger do not let go of each other's. */
  set(b: Button, down: boolean, from = 'touch') { const id = `${b}:${from}`; if (down) { if (!this.held.has(id) && (b === 'up' || b === 'down')) this.gear = b === 'up' ? 1 : -1; this.held.add(id); } else this.held.delete(id); }
  drop() { this.held.clear(); }
  private on(b: Button) { for (const k of this.held) if (k.startsWith(b + ':')) return true; return false; }
  /** What was read last. */ read_: RaceInput = { steer: 0, gas: 0, brake: 0, flags: 0 };
  /** The wheel turns as quickly as hands do, more slowly when the car is fast. */
  read(dt: number, speed: number, touch: boolean): RaceInput {
    const t = this.taste, want = this.paused ? 0 : t.tilt && this.lean !== null ? Math.max(-1, Math.min(1, (Math.abs(this.lean) < 2 ? 0 : this.lean - Math.sign(this.lean) * 2) / 22 * t.steer)) : (this.on('right') ? 1 : 0) - (this.on('left') ? 1 : 0), rate = (want === 0 || want * this.wheel < 0 ? 6.5 : 3.4 / (1 + speed / 70)) * t.steer * dt; this.wheel += Math.max(-rate, Math.min(rate, want - this.wheel)); if (t.tilt && this.lean !== null) this.wheel += (want - this.wheel) * Math.min(1, dt * 10);
    const brake = this.on('brake'), gas = this.on('gas') || (t.auto && touch && !brake && !this.on('hand')), shift = this.gear; this.gear = 0; return this.read_ = { steer: Math.max(-1, Math.min(1, this.wheel)), gas: gas && !this.paused ? 1 : 0, brake: brake || this.paused ? 1 : 0, flags: (this.on('hand') && !this.paused ? FLAG.Hand : 0) | (this.on('boost') ? FLAG.Boost : 0) | (t.manual ? FLAG.Manual | (shift > 0 ? FLAG.Up : shift < 0 ? FLAG.Down : 0) : 0) };
  }
}
