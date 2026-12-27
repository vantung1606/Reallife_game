import type { Hue, Slot } from '../people/wardrobe';

/** Places on the body that only people on a football pitch use. */
export type KitSlot = Slot | 'socks' | 'gloves' | 'band' | 'wrist';
/** What somebody wears, whether it comes from the wardrobe or from the football shop. */
export interface Worn { of: { code: string; slot: KitSlot }; hue: Hue }

const W = 'fffaf0', NAVY = '2c3d66', INK = '33363f', GOLD = 'f2c14e';
/** The colours of the eight teams, in the order of their numbers on the server (1 to 8 in codes, 0 to 7 in rooms). */
export const TEAM_HUES: readonly { name: string; main: string; trim: string; shorts: string; keeper: string; keeperTrim: string }[] = [
  { name: 'Đỏ', main: 'df4038', trim: W, shorts: W, keeper: 'c3dd45', keeperTrim: INK }, { name: 'Xanh dương', main: '2f7fd2', trim: W, shorts: NAVY, keeper: 'f58fb4', keeperTrim: NAVY },
  { name: 'Vàng', main: 'f9c92e', trim: NAVY, shorts: NAVY, keeper: '3fc1bd', keeperTrim: INK }, { name: 'Xanh lá', main: '3da45c', trim: W, shorts: W, keeper: 'b9c1cd', keeperTrim: INK },
  { name: 'Cam', main: 'f5852f', trim: W, shorts: INK, keeper: 'a9558a', keeperTrim: W }, { name: 'Tím', main: '8559cc', trim: 'ffe08a', shorts: W, keeper: 'a6d5f4', keeperTrim: NAVY },
  { name: 'Trắng', main: 'f8f4ea', trim: NAVY, shorts: NAVY, keeper: 'f1a565', keeperTrim: INK }, { name: 'Đen', main: '35373f', trim: GOLD, shorts: INK, keeper: '72855a', keeperTrim: W }
];
const perTeam = (f: (t: (typeof TEAM_HUES)[number], i: number) => string[]): Hue[] => TEAM_HUES.map((t, i) => [t.name, ...f(t, i)] as Hue);
/** Everything the football shop sells to wear. The codes are those of Database/Seeds/0021_football.sql; a test compares them. */
export const KIT: ReadonlyMap<string, { slot: KitSlot; hues: readonly Hue[] }> = new Map([
  ['ao_bong_da', { slot: 'top', hues: perTeam(t => [t.main, t.trim, GOLD]) }], ['ao_thu_mon', { slot: 'top', hues: perTeam(t => [t.keeper, t.keeperTrim, W]) }], ['ao_tap', { slot: 'top', hues: perTeam(t => [t.main, t.main === 'f8f4ea' ? 'cfd6df' : W, t.trim]) }],
  ['quan_bong_da', { slot: 'bottom', hues: perTeam(t => [t.shorts, t.shorts === W ? t.main : t.main === '35373f' ? GOLD : t.main, W]) }], ['tat_bong_da', { slot: 'socks', hues: perTeam(t => [t.main, t.trim]) }],
  ['giay_san_co', { slot: 'footwear', hues: [['cam lửa', 'ff6a3c', W, INK], ['xanh ngọc', '20b8b0', W, INK], ['trắng vàng', 'fbf8f2', GOLD, INK]] }], ['giay_futsal', { slot: 'footwear', hues: [['đen', '3b3e4a', W, 'd99a56'], ['xanh', '3f8fd8', W, 'd99a56'], ['hồng', 'f27f9f', W, 'd99a56']] }], ['giay_tap', { slot: 'footwear', hues: [['xám', '9aa4b4', W, 'f5852f'], ['xanh lá', '5fae73', W, INK], ['đỏ', 'd9504a', W, INK]] }],
  ['gang_thu_mon', { slot: 'gloves', hues: [['trắng xanh', 'fbf8f2', '2f7fd2', 'ff6a3c']] }], ['bang_doi_truong', { slot: 'band', hues: [['vàng', GOLD, 'd9504a']] }], ['bang_co_tay', { slot: 'wrist', hues: perTeam(t => [t.main]) }]
] satisfies [string, { slot: KitSlot; hues: Hue[] }][]);
/** The color of a team for the page and for signs on the turf. */
export const teamColor = (hue: number) => `#${(TEAM_HUES[hue] ?? TEAM_HUES[0]).main}`;
const made = new Map<string, Worn>();
/** 'ao_bong_da-3' as something to wear, or null when it is no football kit. */
export function kitItem(code: string): Worn | null {
  const known = made.get(code); if (known) return known; const cut = code.lastIndexOf('-'), of = KIT.get(code.slice(0, cut)); if (!of) return null;
  const item: Worn = { of: { code: code.slice(0, cut), slot: of.slot }, hue: of.hues[+code.slice(cut + 1) - 1] ?? of.hues[0] }; made.set(code, item); return item;
}
/** What a player wears in a team: as `Dressed` in Backend/src/Realm.Api/Realtime/Matches.cs. For previews in the changing room. */
export function dressedFor(items: readonly string[], team: number, keeper: boolean): string[] {
  const hue = team + 1, own = (...codes: string[]) => codes.find(c => items.includes(c)), shirt = keeper ? 'ao_thu_mon' : own('ao_bong_da') ?? 'ao_tap', out = [`${shirt}-${hue}`, `quan_bong_da-${hue}`, `tat_bong_da-${hue}`, `${own('giay_san_co', 'giay_futsal', 'giay_tap') ?? 'giay_tap'}-${team % 3 + 1}`];
  if (keeper) out.push('gang_thu_mon-1'); if (items.includes('bang_doi_truong')) out.push('bang_doi_truong-1'); if (items.includes('bang_co_tay')) out.push(`bang_co_tay-${hue}`); return out;
}
