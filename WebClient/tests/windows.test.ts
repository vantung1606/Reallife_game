import { describe, expect, it } from 'vitest';
import { Windows, type Entry } from '../src/ui/window/manager';

function set() {
  const w = new Windows(), gone: string[] = [], off = new Map<string, () => void>();
  const open = (id: string, more: Partial<Entry> = {}, folded = false) => { off.set(id, w.open({ id, title: id, mark: { d: '' }, layer: 'page', close: () => { gone.push(id); off.get(id)!(); }, ...more }, folded)); };
  return { w, gone, open };
}
describe('the windows', () => {
  it('shows one at a time and leaves none behind', () => { const { w, gone, open } = set(); open('map'); open('bank'); open('talk', { layer: 'card' }); expect(gone).toEqual(['map', 'bank']); expect(w.active?.id).toBe('talk'); });
  it('lets a dialog lie over a window, and only the dialog answers', () => { const { w, gone, open } = set(); open('bank'); open('sure', { layer: 'dialog' }); expect(gone).toEqual([]); expect(w.hold).toBe('all'); w.escape(); expect(gone).toEqual(['sure']); expect(w.active?.id).toBe('bank'); expect(w.hold).toBe('stick'); });
  it('gives everything back when the last one is gone', () => { const { w, open } = set(); open('bank'); expect(w.escape()).toBe(true); expect(w.hold).toBe('none'); expect(w.escape()).toBe(false); expect(w.outside()).toBe(false); });
  it('puts aside and brings back, one instead of the other', () => { const { w, gone, open } = set(); open('work', { layer: 'card' }); w.fold('work'); expect(w.hold).toBe('none'); expect(w.folded.map(e => e.id)).toEqual(['work']); open('bank'); expect(w.isFolded('work')).toBe(true); w.unfold('work'); expect(gone).toEqual(['bank']); expect(w.active?.id).toBe('work'); });
  it('can begin put aside, without disturbing what is open', () => { const { w, gone, open } = set(); open('bank'); open('work', {}, true); expect(gone).toEqual([]); expect(w.active?.id).toBe('bank'); });
  it('is not closed by a touch beside it while something would be lost', () => { const { w, gone, open } = set(); let shaken = 0, busy = true; open('bank', { busy: () => busy, nudge: () => shaken++ }); expect(w.outside()).toBe(true); expect([gone.length, shaken]).toEqual([0, 1]); busy = false; w.outside(); expect(gone).toEqual(['bank']); });
  it('leaves touches to the world where a window says so', () => { const { w, gone, open } = set(); open('task', { outside: false }); expect(w.outside()).toBe(false); expect(gone).toEqual([]); });
  it('forgets who listened', () => { const { w, open } = set(); let n = 0; const off = w.listen(() => n++); open('a'); off(); open('b'); expect(n).toBe(1); });
});
