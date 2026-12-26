import { sexOf, type Gender, type Piece } from '../people/look';
import type { Game } from '../game/game';

/** Outfits as pictures, and below them the colours in which the chosen one exists. */
export function Clothes({ game, owned, items, gender, onChange }: { game: Game; owned: string[]; items: string[]; gender: Gender; onChange: (items: string[]) => void }) {
  const shapes = new Map<string, Piece[]>(); for (const c of game.pack.clothes) if (c.sex === sexOf(gender) && owned.includes(c.code)) shapes.set(c.shape, [...(shapes.get(c.shape) ?? []), c]);
  const chosen = [...shapes.values()].find(s => s.some(c => items.includes(c.code)));
  return <><div class="gallery fits" role="radiogroup" aria-label="Trang phục">{[...shapes].map(([shape, pieces]) => <button type="button" key={shape} role="radio" aria-checked={pieces === chosen} title={pieces[0].kind} onClick={() => pieces !== chosen && onChange([pieces[0].code])}><img src={`/assets/people/small/${shape.slice(4)}_fit.webp`} width={96} height={168} alt={pieces[0].kind} loading="lazy" /></button>)}</div>
    {chosen && <p class="chosen">{chosen[0].kind}</p>}
    {chosen && chosen.length > 1 && <div class="tones" role="radiogroup" aria-label={`Màu ${chosen[0].kind}`}>{chosen.map(c => <button type="button" key={c.code} role="radio" aria-checked={items.includes(c.code)} onClick={() => onChange([c.code])}><i style={{ background: c.tint ?? 'conic-gradient(#b9483a, #c9952f, #66704a, #27375a, #b9483a)' }} />{c.tone}</button>)}</div>}</>;
}
