import { outer, turned as lying } from '../ui/mobile/outer';
import { InputManager, key, readPad } from './input';
import { FLAG, type RaceInput } from './physics';

/** How the player likes to drive. Kept in the browser. */
export interface Taste { /** Changes gears by hand. */ manual: boolean; /** Steers by leaning the phone. */ tilt: boolean; /** The car speeds up by itself; only for touch screens. */ auto: boolean; /** 0.5 slow to 1.6 quick. */ steer: number; /** How much the camera moves by itself, 0 to 1. */ shake: number; view: number }
const KEY = 'realm.racing', USUAL: Taste = { manual: false, tilt: false, auto: false, steer: 1, shake: 1, view: 0 };
export function readTaste(text: string | null): Taste { try { const v = JSON.parse(text ?? '{}') as Partial<Taste>, n = (x: unknown, a: number, b: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d); return { manual: v.manual === true, tilt: v.tilt === true, auto: v.auto === true, steer: n(v.steer, 0.5, 1.6, 1), shake: n(v.shake, 0, 1, 1), view: Math.round(n(v.view, 0, 4, 0)) }; } catch { return { ...USUAL }; } }

/** Keys, fingers, a gamepad and the leaning of the phone, made into a steering wheel and pedals. Who holds what is the business of InputManager. */
export class Cockpit {
  taste = readTaste(localStorage.getItem(KEY)); readonly input = new InputManager(); private wheel = 0; private gear = 0; private lean: number | null = null; private listening = false; /** The page is in front of the game. */ paused = false; /** Somebody wants the next camera. */ onView: () => void = () => {};
  constructor() {
    addEventListener('blur', () => this.drop()); addEventListener('pagehide', () => this.drop()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); });
    this.input.on((a, on) => { if (!on) return; if (a === 'gearUp') this.gear = 1; else if (a === 'gearDown') this.gear = -1; else if (a === 'cameraChange') this.onView(); });
  }
  save(t: Partial<Taste>) { this.taste = { ...this.taste, ...t }; localStorage.setItem(KEY, JSON.stringify(this.taste)); if (t.tilt) void this.listen(); }
  /** Phones of one maker ask before a page may feel how they are held. False when they say no. */
  async listen(): Promise<boolean> {
    if (this.listening) return true; const ask = (globalThis.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined); if (!ask) return false; if (ask.requestPermission) try { if (await ask.requestPermission() !== 'granted') return false; } catch { return false; }
    this.listening = true; addEventListener('deviceorientation', e => { if (e.beta === null || e.gamma === null) return; const turned = lying() ? 90 : outer.screen.orientation?.angle ?? 0; this.lean = turned === 90 ? e.beta : turned === 270 || turned === -90 ? -e.beta : e.gamma; }); return true;
  }
  key(code: string, down: boolean): boolean { return key(this.input, code, down); }
  /** Nothing is held any more. */
  drop() { this.input.clear(); this.gear = 0; }
  /** What was read last. */ read_: RaceInput = { steer: 0, gas: 0, brake: 0, flags: 0 };
  /** Puts together everything that is held this moment. The wheel turns as quickly as hands do, more slowly when the car is fast. */
  read(dt: number, speed: number, touch: boolean): RaceInput {
    const t = this.taste, i = this.input, pad = readPad(i), free = !this.paused, tilted = t.tilt && this.lean !== null, stick = pad && Math.abs(pad.steer) > 0; let want = 0; if (free) { want = (i.is('steerRight') ? 1 : 0) - (i.is('steerLeft') ? 1 : 0); if (want === 0) want = stick ? pad.steer : tilted ? Math.max(-1, Math.min(1, (Math.abs(this.lean!) < 2 ? 0 : this.lean! - Math.sign(this.lean!) * 2) / 22 * t.steer)) : 0; }
    const rate = (want === 0 || want * this.wheel < 0 ? 7 : 3.8 / (1 + speed / 75)) * t.steer * dt; this.wheel += Math.max(-rate, Math.min(rate, want - this.wheel)); if (tilted || stick) this.wheel += (want - this.wheel) * Math.min(1, dt * 10);
    const hand = i.is('handbrake'), stop = Math.max(i.is('brake') ? 1 : 0, pad?.brake ?? 0), go = Math.max(i.is('accelerate') || (t.auto && touch && !stop && !hand) ? 1 : 0, pad?.gas ?? 0), shift = this.gear, o = this.read_; this.gear = 0;
    o.steer = Math.max(-1, Math.min(1, this.wheel)); o.gas = free ? go : 0; o.brake = free ? stop : 1; o.flags = (hand && free ? FLAG.Hand : 0) | (i.is('boost') && free ? FLAG.Boost : 0) | (t.manual ? FLAG.Manual | (shift > 0 ? FLAG.Up : shift < 0 ? FLAG.Down : 0) : 0); return o;
  }
}
