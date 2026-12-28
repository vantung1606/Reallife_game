import { describe, expect, it } from 'vitest';
import { LIMITS, PRESETS, presetOf, qualityOf, recommend, relieve, repair, Steady } from '../src/game/graphics';

const machine = (gpu: string, more = {}) => ({ gpu, cores: 8, memory: 8, phone: false, ...more });
describe('choices about the picture', () => {
  it('suggests a start that fits the graphics chip', () => {
    expect(recommend(machine('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'))).toBe('tiny');
    expect(recommend(machine('ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11)'))).toBe('low');
    expect(recommend(machine('ANGLE (Intel, Intel(R) UHD Graphics (0x00008A56) Direct3D11)'))).toBe('medium');
    expect(recommend(machine('ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti Direct3D11)'))).toBe('high');
    expect(recommend(machine('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)'))).toBe('ultra');
    expect(recommend(machine('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)', { cores: 2 }))).toBe('tiny');
    expect(recommend(machine('Adreno (TM) 610', { phone: true }))).toBe('low'); expect(recommend(machine('Adreno (TM) 740', { phone: true }))).toBe('medium'); expect(recommend(machine('Mali-G57', { phone: true }))).toBe('low');
    expect(recommend(machine('Apple GPU', { phone: true, memory: undefined }))).toBe('medium');
  });
  it('knows a preset again, and the player\'s own mix', () => { for (const k of Object.keys(PRESETS) as (keyof typeof PRESETS)[]) expect(presetOf({ ...PRESETS[k] })).toBe(k); expect(presetOf({ ...PRESETS.high, view: 0.5 })).toBeNull(); });
  it('every step up costs more, never less', () => { const list = (['low', 'medium', 'high', 'ultra'] as const).map(k => qualityOf(PRESETS[k])); for (let i = 1; i < 4; i++) for (const k of ['detail', 'props', 'trees', 'grass', 'rain', 'shadow', 'pixelRatio', 'people', 'cars'] as const) expect(list[i][k]).toBeGreaterThanOrEqual(list[i - 1][k]); });
  it('repairs broken settings', () => { expect(repair('x', PRESETS.low)).toEqual(PRESETS.low); const g = repair({ view: 99, scale: 'big', people: NaN, corners: true, shadows: -4 }, PRESETS.medium); expect(g).toEqual({ ...PRESETS.medium, view: LIMITS.view[1], reach: PRESETS.ultra.reach, trees: LIMITS.trees[1], street: LIMITS.street[1], corners: true, shadows: 0 }); });
  it('every part has its own level', () => { const fine = qualityOf({ ...PRESETS.low, people: 2 }), plain = qualityOf(PRESETS.low); expect(fine.people).toBeGreaterThan(plain.people); expect([fine.fine, plain.fine]).toEqual([true, false]); for (const k of ['trees', 'props', 'detail', 'cars'] as const) expect(fine[k]).toBe(plain[k]); const bare = qualityOf({ ...PRESETS.high, trees: 0.5 }); expect(bare.trees).toBeLessThan(qualityOf(PRESETS.high).trees); expect(bare.people).toBe(qualityOf(PRESETS.high).people); });
  it('settings from before trees had their own level still count', () => { expect(repair({ view: 1.5, effects: 0 }, PRESETS.medium)).toMatchObject({ view: 1.5, trees: 1.5, street: 1.5, grass: 0, rain: 0 }); });
});
describe('resolution that follows the frame rate', () => {
  const run = (s: Steady, fps: (ratio: number) => number, seconds: number) => { let changes = 0; for (let i = 0; i < seconds; i++) if (s.tick(fps(s.ratio))) changes++; return changes; };
  it('goes down to what the machine can do and stays there', () => { const s = new Steady(1); run(s, r => 24 / r, 60); expect(24 / s.ratio).toBeGreaterThanOrEqual(28); expect(run(s, r => 24 / r, 600)).toBe(0); });
  it('does not swing between two resolutions', () => { const s = new Steady(1); s.reset(1, 4); const fps = (r: number) => (r > 0.8 ? 20 : 60); run(s, fps, 60); expect(run(s, fps, 120)).toBe(0); expect(s.ratio).toBeGreaterThanOrEqual(0.7); });
  it('comes back when there is room again', () => { const s = new Steady(1); run(s, () => 15, 30); expect(s.ratio).toBeCloseTo(0.55); run(s, () => 60, 400); expect(s.ratio).toBe(1); });
  it('sees less far before the picture gets blurred, and leaves shadows out next', () => { const s = new Steady(1), seen: string[] = []; for (let i = 0; i < 60; i++) if (s.tick(20)) seen.push(`${s.ratio} ${s.relief}`); expect(seen[0]).toBe('1 1'); expect(seen.at(-1)).toBe('0.55 3'); const q = qualityOf(PRESETS.high), l = [0, 1, 2, 3].map(n => relieve(q, n)); expect(l.map(k => k.reach)).toEqual([600, 260, 100, 70]); expect(l.map(k => k.shadows)).toEqual([true, true, false, false]); });
  it('begins where the machine ended last time', () => { const s = new Steady(1); s.reset(1, 5); expect(s.relief).toBe(2); s.reset(1, 99); expect(s.relief).toBe(3); s.reset(1, NaN); expect(s.relief).toBe(0); });
  it('tries again less and less often what was too much', () => { const s = new Steady(1); s.reset(1, 2); let changes = 0; for (let i = 0; i < 3600; i++) if (s.tick(s.rung < 2 ? 20 : 60)) changes++; expect(changes).toBeLessThan(14); });
  it('gives choices from before there was a view distance the one of their preset', () => { const { reach, ...old } = PRESETS.low; void reach; expect(repair(old, PRESETS.medium).reach).toBe(PRESETS.low.reach); const { reach: far, ...high } = PRESETS.high; void far; expect(repair({ ...high, people: 1 }, PRESETS.medium).reach).toBe(PRESETS.high.reach); });
});
