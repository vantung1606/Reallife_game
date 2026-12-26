import { sexOf, type Gender, type Piece } from '../people/look';
import type { Game } from '../game/game';

interface OutfitArt { top: string; inner: string; bottom: string; dress?: boolean; daisy?: boolean; sailor?: boolean }
const BOY_ART: readonly OutfitArt[] = [
  { top: '#2c68b8', inner: '#f7f1e3', bottom: '#3a3f4a' },
  { top: '#ffffff', inner: '#ffe57f', bottom: '#363b45' },
  { top: '#2f3440', inner: '#e5e7eb', bottom: '#343840' },
  { top: '#eab308', inner: '#ffffff', bottom: '#3b4252' },
];
const GIRL_ART: readonly OutfitArt[] = [
  { top: '#4f85c9', inner: '#fffdf9', bottom: '#4f85c9', dress: true, daisy: true },
  { top: '#f7a8bc', inner: '#ffffff', bottom: '#354970' },
  { top: '#ffffff', inner: '#314672', bottom: '#314672', dress: true, sailor: true },
  { top: '#f8d25a', inner: '#fffdf9', bottom: '#f8d25a', dress: true, daisy: true },
];

function OutfitThumb({ art, male }: { art: OutfitArt; male: boolean }) {
  return <svg viewBox="0 0 64 78" width="56" height="68" aria-hidden="true">
    {!male && <><circle cx="46" cy="14" r="9" fill="#5e3d2e" /><circle cx="40" cy="12" r="4" fill="#ffefcf" /></>}
    <circle cx="32" cy="20" r="13" fill="#ffe6d6" />
    <path d="M19 19c0-9 6-14 13-14s13 5 13 14c-3-4-7-5-13-2-6-3-10-2-13 2Z" fill={male ? '#4c3227' : '#5e3d2e'} />
    <circle cx="27" cy="22" r="2.2" fill="#3a2018" /><circle cx="37" cy="22" r="2.2" fill="#3a2018" />
    <circle cx="26.3" cy="21.2" r="0.8" fill="#fff" /><circle cx="36.3" cy="21.2" r="0.8" fill="#fff" />
    <ellipse cx="23" cy="25" rx="2.4" ry="1.3" fill="#ff8ea4" opacity="0.55" /><ellipse cx="41" cy="25" rx="2.4" ry="1.3" fill="#ff8ea4" opacity="0.55" />
    <path d="M29 26q3 3 6 0" stroke="#7a3236" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    {art.dress ? <>
      <rect x="14" y="34" width="36" height="14" rx="6" fill={art.inner} />
      <path d="M20 36h24l5 25H15l5-25Z" fill={art.top} />
      {art.daisy && <><circle cx="32" cy="43" r="3" fill="#fff" /><circle cx="32" cy="43" r="1.4" fill="#ffcb3c" /></>}
      {art.sailor && <><path d="M20 34h24l-12 10-12-10Z" fill={art.bottom} /><rect x="29" y="40" width="6" height="4" rx="1" fill="#e24c68" /></>}
      <rect x="22" y="61" width="7" height="10" rx="3" fill="#ffe6d6" /><rect x="35" y="61" width="7" height="10" rx="3" fill="#ffe6d6" />
    </> : <>
      <rect x="16" y="34" width="32" height="24" rx="7" fill={art.top} />
      <rect x="26" y="34" width="12" height="20" rx="3" fill={art.inner} />
      <rect x="19" y="57" width="11" height="14" rx="3.5" fill={art.bottom} /><rect x="34" y="57" width="11" height="14" rx="3.5" fill={art.bottom} />
    </>}
    <ellipse cx="25" cy="72" rx="6" ry="3.5" fill="#fffdf9" stroke="#d9d2c5" strokeWidth="0.8" />
    <ellipse cx="39" cy="72" rx="6" ry="3.5" fill="#fffdf9" stroke="#d9d2c5" strokeWidth="0.8" />
  </svg>;
}

/** Outfits as cute Chibi silhouettes, and below them the colours in which the chosen one exists. */
export function Clothes({ game, owned, items, gender, onChange }: { game: Game; owned: string[]; items: string[]; gender: Gender; onChange: (items: string[]) => void }) {
  const male = sexOf(gender) === 'm';
  const shapes = new Map<string, Piece[]>(); for (const c of game.pack.clothes) if (c.sex === sexOf(gender) && owned.includes(c.code)) shapes.set(c.shape, [...(shapes.get(c.shape) ?? []), c]);
  const chosen = [...shapes.values()].find(s => s.some(c => items.includes(c.code)));
  const arts = male ? BOY_ART : GIRL_ART;
  return <><div class="gallery fits" role="radiogroup" aria-label="Trang phục">{[...shapes].map(([shape, pieces], idx) => <button type="button" key={shape} role="radio" aria-checked={pieces === chosen} title={pieces[0].kind} onClick={() => pieces !== chosen && onChange([pieces[0].code])} style={{ display: 'grid', justifyItems: 'center', gap: '4px', padding: '8px', borderRadius: '14px' }}><OutfitThumb art={arts[idx % arts.length]!} male={male} /><small>{pieces[0].kind}</small></button>)}</div>
    {chosen && <p class="chosen">{chosen[0].kind}</p>}
    {chosen && chosen.length > 1 && <div class="tones" role="radiogroup" aria-label={`Màu ${chosen[0].kind}`}>{chosen.map(c => <button type="button" key={c.code} role="radio" aria-checked={items.includes(c.code)} onClick={() => onChange([c.code])}><i style={{ background: c.tint ?? 'conic-gradient(#b9483a, #c9952f, #66704a, #27375a, #b9483a)' }} />{c.tone}</button>)}</div>}</>;
}
