import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { arrange, beats, hints, moves, read, wordsOf } from '../src/cards/rules';
interface Row { a: number[]; b: number[]; kind: number; beats: boolean; can: boolean; hand: number[] }
const rows = JSON.parse(readFileSync(new URL('./tienlen.json', import.meta.url), 'utf8')) as Row[];
test('reads and compares cards like the server', () => { expect(rows.length).toBe(900); for (const r of rows) { const w = read(r.a), on = read(r.b)!; expect(w?.kind ?? -1).toBe(r.kind); expect(!!w && beats(w, on)).toBe(r.beats); expect(moves(r.hand, on).length > 0).toBe(r.can); } });
test('offers only what may be played, and sorts without losing a card', () => { for (const r of rows) { const on = read(r.b)!; for (const h of hints(r.hand, on)) { expect(beats(read(h)!, on)).toBe(true); expect(h.every(c => r.hand.includes(c))).toBe(true); } for (const how of [true, false]) expect([...arrange(r.hand, how)].sort((a, b) => a - b)).toEqual([...r.hand].sort((a, b) => a - b)); } expect(hints([0, 1, 9, 20], null, 0).every(h => h.includes(0))).toBe(true); });
test('names what lies there', () => { expect(wordsOf(read([48])!)).toBe('Heo'); expect(wordsOf(read([0, 1, 4, 5, 8, 9])!)).toBe('3 đôi thông'); });
