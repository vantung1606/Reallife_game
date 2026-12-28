import { describe, expect, it } from 'vitest';
import { type Action, InputManager, key, readPad, spotAt } from '../src/racing/input';
import { frame } from '../src/racing/lens';

const pad = (down: number[], x = 0, gas = 0) => [{ connected: true, mapping: 'standard', axes: [x], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: i === 7 ? gas : 0 })) }] as unknown as Gamepad[];

describe('racing controls', () => {
  it('keep every finger apart', () => {
    const m = new InputManager(); m.press('touch:1', 'accelerate'); m.press('touch:2', 'steerLeft'); m.press('touch:3', 'handbrake'); expect([m.is('accelerate'), m.is('steerLeft'), m.is('handbrake')]).toEqual([true, true, true]);
    m.release('touch:2'); expect([m.is('accelerate'), m.is('steerLeft'), m.is('handbrake')]).toEqual([true, false, true]); m.press('touch:4', 'steerRight'); m.release('touch:3'); expect([m.is('accelerate'), m.is('steerRight'), m.is('handbrake')]).toEqual([true, true, false]); m.release('touch:9'); expect(m.is('accelerate')).toBe(true);
  });
  it('end an action only with its last source', () => {
    const m = new InputManager(), news: [Action, boolean][] = []; m.on((a, on) => news.push([a, on])); m.press('touch:1', 'accelerate'); key(m, 'KeyW', true); key(m, 'KeyW', true); m.release('touch:1'); expect(m.is('accelerate')).toBe(true); key(m, 'KeyW', false); expect(m.is('accelerate')).toBe(false); expect(news).toEqual([['accelerate', true], ['accelerate', false]]);
  });
  it('change from one button to the other under one thumb', () => { const m = new InputManager(); m.press('touch:1', 'steerLeft'); m.press('touch:1', 'steerRight'); expect([m.is('steerLeft'), m.is('steerRight'), m.sources]).toEqual([false, true, 1]); });
  it('let go of everything when the window is left', () => { const m = new InputManager(); m.press('touch:1', 'accelerate'); key(m, 'KeyA', true); m.clear('touch:'); expect([m.is('accelerate'), m.is('steerLeft')]).toEqual([false, true]); m.clear(); expect(m.sources).toBe(0); });
  it('take four keys at once and leave other keys alone', () => { const m = new InputManager(); for (const k of ['KeyW', 'KeyA', 'Space', 'ShiftLeft']) expect(key(m, k, true)).toBe(true); expect(['accelerate', 'steerLeft', 'handbrake', 'boost'].every(a => m.is(a as Action))).toBe(true); expect(key(m, 'KeyZ', true)).toBe(false); });
  it('find the button a finger only just misses, never one that is off', () => {
    const spots = [{ action: 'accelerate', x: 100, y: 100, r: 40, off: false }, { action: 'brake', x: 20, y: 100, r: 30, off: false }, { action: 'boost', x: 100, y: 20, r: 24, off: true }] as const;
    expect(spotAt(spots, 130, 100)?.action).toBe('accelerate'); expect(spotAt(spots, 150, 100)?.action).toBe('accelerate'); expect(spotAt(spots, 170, 100)).toBeNull(); expect(spotAt(spots, 100, 20)).toBeNull(); expect(spotAt(spots, 54, 100)?.action).toBe('brake');
  });
  it('read a gamepad and drop it when it is pulled out', () => { const m = new InputManager(), s = readPad(m, pad([0], -1, 0.7))!; expect([s.steer, s.gas, m.is('handbrake')]).toEqual([-1, 0.7, true]); expect(readPad(m, pad([], 0.05))!.steer).toBe(0); expect(m.is('handbrake')).toBe(false); readPad(m, pad([0])); expect(readPad(m, [])).toBeNull(); expect(m.sources).toBe(0); });
});
describe('camera of the race', () => { it('stands farther and higher on a narrow screen and changes smoothly', () => { let was = frame(0.3); expect(was).toEqual(frame(0.46)); for (let a = 0.3; a < 3; a += 0.02) { const f = frame(a); expect(Math.abs(f.back - was.back)).toBeLessThan(0.1); expect(f.high).toBeGreaterThanOrEqual(3.29); expect(f.fov).toBeGreaterThanOrEqual(60); expect(f.fov).toBeLessThanOrEqual(74); was = f; } expect(frame(0.46).back).toBeGreaterThan(frame(1.78).back); }); });
