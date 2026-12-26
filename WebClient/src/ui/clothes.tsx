import { sexOf, type Gender, type Piece } from '../people/look';
import type { Game } from '../game/game';

/** Outfits as pictures, and below them the colours in which the chosen one exists. */
export function Clothes({ game, owned, items, gender, onChange }: { game: Game; owned: string[]; items: string[]; gender: Gender; onChange: (items: string[]) => void }) {
  const shapes = new Map<string, Piece[]>(); for (const c of game.pack.clothes) if (c.sex === sexOf(gender) && owned.includes(c.code)) shapes.set(c.shape, [...(shapes.get(c.shape) ?? []), c]);
  const chosen = [...shapes.values()].find(s => s.some(c => items.includes(c.code)));
  const swatches = sexOf(gender) === 'm' ? ['#2c68b8', '#f8fafc', '#2b2f38', '#eab308'] : ['#4b82c4', '#f6a6b8', '#ffffff', '#f9d257'];
  return <><div class="gallery fits" role="radiogroup" aria-label="Trang phục">{[...shapes].map(([shape, pieces], idx) => <button type="button" key={shape} role="radio" aria-checked={pieces === chosen} title={pieces[0].kind} onClick={() => pieces !== chosen && onChange([pieces[0].code])} style={{ display: 'grid', justifyItems: 'center', gap: '4px', padding: '8px', borderRadius: '14px' }}><svg viewBox="0 0 64 76" width="56" height="66" aria-hidden="true"><circle cx="32" cy="20" r="13" fill="#ffe4d1" /><path d="M19 19c0-9 6-14 13-14s13 5 13 14c-3-5-7-6-13-2-6-4-10-3-13 2Z" fill="#4e3124" /><rect x="18" y="34" width="28" height="24" rx="8" fill={swatches[idx % swatches.length]} /><rect x="20" y="56" width="10" height="14" rx="4" fill="#3a3d45" /><rect x="34" y="56" width="10" height="14" rx="4" fill="#3a3d45" /></svg><small>{pieces[0].kind}</small></button>)}</div>
    {chosen && <p class="chosen">{chosen[0].kind}</p>}
    {chosen && chosen.length > 1 && <div class="tones" role="radiogroup" aria-label={`Màu ${chosen[0].kind}`}>{chosen.map(c => <button type="button" key={c.code} role="radio" aria-checked={items.includes(c.code)} onClick={() => onChange([c.code])}><i style={{ background: c.tint ?? 'conic-gradient(#b9483a, #c9952f, #66704a, #27375a, #b9483a)' }} />{c.tone}</button>)}</div>}</>;
}
