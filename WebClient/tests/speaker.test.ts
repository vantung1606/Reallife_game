import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hearAnyway, loudAnyway, Speaker, switchable } from '../src/game/speaker';

/** A context as phones give it: silent until somebody has touched the page. */
class Context {
  state = 'suspended'; currentTime = 0; constructor(private readonly page: { touched: boolean }) {}
  async resume() { if (this.page.touched) this.state = 'running'; } async suspend() { this.state = 'suspended'; } async close() { this.state = 'closed'; }
}
describe('sound on phones', () => {
  let page: { touched: boolean }, windows: EventTarget, doc: EventTarget & { hidden: boolean }, made: Context[], built: number, s: Speaker; const settled = () => new Promise(r => setTimeout(r)), fire = async (name: string, on: EventTarget = windows) => { on.dispatchEvent(new Event(name)); await settled(); };
  /** What browsers do: only the end of a touch counts as an act. */
  const touch = async () => { await fire('pointerdown'); page.touched = true; await fire('pointerup'); await fire('click'); };
  beforeEach(() => { page = { touched: false }; windows = new EventTarget(); doc = Object.assign(new EventTarget(), { hidden: false }); made = []; built = 0; vi.stubGlobal('addEventListener', windows.addEventListener.bind(windows)); vi.stubGlobal('document', doc); const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }); s = new Speaker(() => { built++; }, () => { const c = new Context(page); made.push(c); return c as unknown as AudioContext; }); });

  it('waits for the end of the first touch, then plays', async () => { await fire('pointerdown'); expect(made).toHaveLength(0); await touch(); expect(s.live).not.toBeNull(); expect(built).toBe(1); await touch(); expect(made).toHaveLength(1); });
  it('asks again with every touch as long as it is refused', async () => { await fire('pointerup'); expect(s.live).toBeNull(); await touch(); expect(s.live).not.toBeNull(); expect(made).toHaveLength(1); });
  it('comes back with the next touch after a call has taken the sound away', async () => { await touch(); made[0].state = 'interrupted'; expect(s.live).toBeNull(); await touch(); expect(s.live).not.toBeNull(); });
  it('is silent while the page is hidden and comes back with it', async () => { await touch(); doc.hidden = true; await fire('visibilitychange', doc); expect(made[0].state).toBe('suspended'); await touch(); expect(s.live).toBeNull(); doc.hidden = false; await fire('visibilitychange', doc); expect(s.live).not.toBeNull(); });
  it('builds everything anew when the sound stands still although it is said to run', async () => {
    await touch(); for (let t = 1; t < 4; t++) { made[0].currentTime = t; s.watch(t); await settled(); } await touch(); expect(made).toHaveLength(1);
    for (let t = 4; t < 8; t++) { s.watch(t); await settled(); } expect(made).toHaveLength(1); await touch(); expect(made).toHaveLength(2); expect(built).toBe(2); expect(made[0].state).toBe('closed'); expect(s.live).not.toBeNull();
  });
  it('is heard on a silenced iPhone only if the player wants that', () => {
    expect(switchable()).toBe(false); const audioSession = { type: 'auto' }; vi.stubGlobal('navigator', { audioSession }); expect(switchable()).toBe(true); expect(loudAnyway()).toBe(false); hearAnyway(true); expect(audioSession.type).toBe('playback'); audioSession.type = 'auto';
    new Speaker(() => {}, () => new Context(page) as unknown as AudioContext); expect(audioSession.type).toBe('playback'); hearAnyway(false); expect(audioSession.type).toBe('ambient'); expect(loudAnyway()).toBe(false); vi.unstubAllGlobals();
  });
  it('does not mistake a page that slept for lost sound', async () => { await touch(); made[0].currentTime = 1; s.watch(1); s.watch(60); s.watch(120); s.watch(180); await touch(); expect(made).toHaveLength(1); });
});
