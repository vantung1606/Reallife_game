import { describe, expect, it } from 'vitest';
import { begin, change, choose, putOn, redo, sameLook, start, surprise, takeOff, tidy, turnInto, undo, wornIn } from '../src/ui/creator/draft';
import { GARMENTS, ITEMS, itemCode } from '../src/people/wardrobe';
import { PARAMETERS } from '../src/people/look';

const free = new Set(GARMENTS.filter(g => g.way === 'free').flatMap(g => g.hues.map((_, i) => itemCode(g, i))));
const slots = (items: readonly string[]) => items.map(c => ITEMS.get(c)!.of.slot);
describe('a person in the making', () => {
  it('starts dressed, from what everybody owns', () => { for (const g of ['female', 'male', 'unspecified'] as const) { const d = begin(g); expect(d.items.every(c => free.has(c))).toBe(true); const s = slots(d.items); expect(s.includes('dress') || (s.includes('top') && s.includes('bottom'))).toBe(true); } });
  it('wears one thing in each place and never both a dress and a shirt', () => {
    let d = putOn(begin('female'), 'ao_thun-2'); expect(slots(d.items).filter(s => s === 'dress')).toHaveLength(0); expect(wornIn(d, 'top')).toBe('ao_thun-2'); expect(wornIn(d, 'bottom')).not.toBeNull();
    d = putOn(d, 'ao_thun-3'); expect(slots(d.items).filter(s => s === 'top')).toHaveLength(1); d = putOn(d, 'dam_hoa-2'); expect(wornIn(d, 'top')).toBeNull(); expect(wornIn(d, 'bottom')).toBeNull(); expect(wornIn(d, 'dress')).toBe('dam_hoa-2');
  });
  it('takes off a hat but never the clothes', () => { const d = putOn(begin('male'), 'mu_rom-1'); expect(wornIn(takeOff(d, 'hat'), 'hat')).toBeNull(); expect(takeOff(d, 'dress').items).toEqual(d.items); });
  it('throws people who own what they wear and stay within the limits', () => {
    let seed = 5; const dice = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 300; i++) { const d = surprise(i % 2 ? 'female' : 'male', free, dice), s = slots(d.items); expect(d.items.every(c => free.has(c))).toBe(true); expect(new Set(s).size).toBe(s.length); expect(s.includes('dress') !== (s.includes('top') || s.includes('bottom'))).toBe(true); for (const p of PARAMETERS) { const v = tidy(d.appearance)[p.key]; expect(v).toBeGreaterThanOrEqual(p.min); expect(v).toBeLessThanOrEqual(p.max); } }
  });
  it('keeps skin and colors when the body changes', () => { const d = turnInto(change(begin('female'), { 'skin.tone': 0.7, 'hair.dye': 11 }), 'male'); expect(d.gender).toBe('male'); expect(d.appearance['skin.tone']).toBe(0.7); expect(d.appearance['hair.dye']).toBe(11); expect(slots(d.items)).not.toContain(undefined); });
  it('goes back and forth, and counts one drag of a slider as one step', () => {
    const a = begin('female'); let h = start(a); h = choose(h, change(a, { 'skin.tone': 0.4 }), 'tone', 100); h = choose(h, change(a, { 'skin.tone': 0.5 }), 'tone', 300); h = choose(h, change(a, { 'skin.tone': 0.6 }), 'tone', 400); expect(h.past).toHaveLength(1);
    h = choose(h, putOn(h.now, 'mu_rom-1')); expect(h.past).toHaveLength(2); h = undo(h); expect(wornIn(h.now, 'hat')).toBeNull(); expect(h.now.appearance['skin.tone']).toBe(0.6); h = undo(h); expect(sameLook(h.now, a)).toBe(true); expect(undo(h)).toBe(h); h = redo(redo(h)); expect(wornIn(h.now, 'hat')).toBe('mu_rom-1'); h = choose(undo(h), putOn(h.now, 'kinh_tron-1')); expect(h.future).toHaveLength(0);
  });
});
