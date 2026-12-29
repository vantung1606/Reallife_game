/** The rules of Tiến lên as the server has them (Realm.Domain/Cards/TienLen.cs), so that the table can show what may be played. The server decides. A card is a number from 0 to 51: four times its rank and its suit. */
export const TWO = 12, RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'], SUITS = ['♠', '♣', '♦', '♥'], SUIT_WORDS = ['bích', 'chuồn', 'rô', 'cơ'];
export const rank = (c: number) => Math.floor(c / 4), suit = (c: number) => c % 4, red = (c: number) => c % 4 >= 2, nameOf = (c: number) => `${RANKS[rank(c)]} ${SUIT_WORDS[suit(c)]}`;
export const KIND = { Single: 0, Pair: 1, Triple: 2, Four: 3, Run: 4, Pairs: 5 } as const;
export interface Combo { kind: number; count: number; top: number }
export function read(cards: readonly number[]): Combo | null {
  const c = [...cards].sort((a, b) => a - b), n = c.length; if (!n || n > 13 || new Set(c).size !== n) return null; const r = c.map(rank), top = c[n - 1];
  if (r.every(q => q === r[0])) return { kind: n - 1, count: n, top }; if (r[n - 1] === TWO) return null; if (n >= 3 && r.every((q, i) => q === r[0] + i)) return { kind: KIND.Run, count: n, top };
  return n >= 6 && n % 2 === 0 && r.every((q, i) => q === r[0] + (i >> 1)) ? { kind: KIND.Pairs, count: n, top } : null;
}
const twos = (b: Combo) => rank(b.top) === TWO && b.kind <= KIND.Triple;
export const cuts = (a: Combo, b: Combo) => a.kind === KIND.Four ? twos(b) && b.kind !== KIND.Triple || b.kind === KIND.Pairs && b.count === 6 : a.kind === KIND.Pairs && (twos(b) && (b.kind === KIND.Single || b.kind === KIND.Pair && a.count >= 8 || b.kind === KIND.Triple && a.count >= 10) || a.count >= 8 && b.kind === KIND.Four || b.kind === KIND.Pairs && a.count > b.count);
export const beats = (a: Combo, b: Combo) => (a.kind === b.kind && a.count === b.count ? a.top > b.top : cuts(a, b));
/** Everything a hand could play on what lies there, or could begin with; of a row only the highest card is varied. */
export function moves(hand: readonly number[], on: Combo | null): number[][] {
  const out: number[][] = [], by = RANKS.map((_, r) => hand.filter(c => rank(c) === r).sort((a, b) => a - b)), add = (c: number[]) => { const w = read(c); if (w && (!on || beats(w, on))) out.push(c); };
  for (const g of by) { g.forEach((a, i) => { add([a]); for (let j = i + 1; j < g.length; j++) { add([a, g[j]]); for (let k = j + 1; k < g.length; k++) add([a, g[j], g[k]]); } }); if (g.length === 4) add(g); }
  for (const deep of [1, 2]) for (let from = 0; from < TWO; from++) for (let to = from; to < TWO && by[to].length >= deep; to++) { if (to - from < 2) continue; const low = by.slice(from, to).flatMap(g => g.slice(0, deep)), g = by[to]; g.forEach((a, i) => { if (deep === 1) add([...low, a]); else for (let j = i + 1; j < g.length; j++) add([...low, a, g[j]]); }); }
  return out;
}
/** A play to begin with when the button for a hint is pressed: the weakest first, whole groups before torn ones, twos and cutters last. */
export function hints(hand: readonly number[], on: Combo | null, must = -1): number[][] {
  const by = (c: number) => hand.filter(q => rank(q) === rank(c)).length, cost = (m: number[]) => { const w = read(m)!, same = w.kind <= KIND.Four, torn = same ? by(m[0]) - m.length : m.filter(c => by(c) > (w.kind === KIND.Pairs ? 2 : 1)).length; return rank(w.top) + torn * 5 + (rank(w.top) === TWO ? 20 : 0) + (on ? 0 : (w.kind === KIND.Four || w.kind === KIND.Pairs ? 40 : 0) - m.length * 3) + (on && cuts(w, on) ? -8 : 0); };
  return moves(hand, on).filter(m => must < 0 || m.includes(must)).sort((a, b) => cost(a) - cost(b));
}
/** The hand in order: by rank, or with what belongs together side by side, the group with the lowest card first and the twos last. */
export function arrange(hand: readonly number[], grouped: boolean): number[] {
  const all = [...hand].sort((a, b) => a - b); if (!grouped) return all; let left = all.filter(c => rank(c) !== TWO); const groups: number[][] = [], take = (c: number[]) => { groups.push(c); left = left.filter(q => !c.includes(q)); }, same = (c: number) => left.filter(q => rank(q) === rank(c)), best = (kind: number) => moves(left, null).filter(m => read(m)!.kind === kind).sort((a, b) => b.length - a.length || a[a.length - 1] - b[b.length - 1])[0];
  for (const c of [...left]) if (left.includes(c) && same(c).length === 4) take(same(c)); for (let m = best(KIND.Pairs); m; m = best(KIND.Pairs)) take(m); for (const c of [...left]) if (left.includes(c) && same(c).length === 3) take(same(c)); for (let m = best(KIND.Run); m; m = best(KIND.Run)) take(m); while (left.length) take(same(left[0]));
  return [...groups.sort((a, b) => a[0] - b[0]).flat(), ...all.filter(c => rank(c) === TWO)];
}
/** A name for what lies on the table. */
export const wordsOf = (c: Combo) => { const r = RANKS[rank(c.top)]; return c.kind === KIND.Single ? (rank(c.top) === TWO ? 'Heo' : `Lá ${r}`) : c.kind === KIND.Pair ? (rank(c.top) === TWO ? 'Đôi heo' : `Đôi ${r}`) : c.kind === KIND.Triple ? (rank(c.top) === TWO ? 'Ba heo' : `Sám ${r}`) : c.kind === KIND.Four ? `Tứ quý ${r}` : c.kind === KIND.Run ? `Sảnh ${c.count} lá` : `${c.count / 2} đôi thông`; };
