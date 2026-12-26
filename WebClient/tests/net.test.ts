import { expect, test } from 'vitest';
import { load } from '../src/net/files';
import { Silence } from '../src/net/socket';

const reply = (status: number) => ({ ok: status < 300, status }) as Response;
const script = (...steps: (number | null)[]) => { let n = 0; const waits: number[] = []; return { waits, get asked() { return n; }, run: () => load('/a/b.bin', async () => { const s = steps[n++]; if (s === null) throw new TypeError('offline'); return reply(s); }, async ms => { waits.push(ms); }) }; };
test('a file is asked for again after a dropped connection', async () => { const s = script(null, 503, 200); expect((await s.run()).status).toBe(200); expect(s.waits).toEqual([600, 1800]); });
test('it gives up after four tries, and at once when the file does not exist', async () => { const s = script(null, null, null, null); await expect(s.run()).rejects.toThrow('Mất kết nối'); expect(s.asked).toBe(4); const m = script(404); await expect(m.run()).rejects.toThrow('b.bin (404)'); expect(m.asked).toBe(1); });
test('a silent connection is noticed, a sleeping page is not blamed on it', () => {
  const s = new Silence(8000); s.heard(0); expect(s.check(2000)).toBe(false); s.heard(3000); expect([s.check(4000), s.check(6000), s.check(8000), s.check(10000)]).toEqual([false, false, false, false]); expect(s.check(12000)).toBe(true);
  s.heard(20000); s.check(20500); expect(s.check(90000)).toBe(false); expect(s.check(92000)).toBe(false); expect([s.check(94000), s.check(96000), s.check(98500)]).toEqual([false, false, true]);
});
