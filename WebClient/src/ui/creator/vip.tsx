import { useState } from 'preact/hooks';
import type { Fashion, FashionSet } from '../../net/api';
import { RARITIES, STYLES, type Rarity } from '../../people/collections';
import { ITEMS } from '../../people/wardrobe';
import { Gem } from '../gems';
import { type Draft, kindOf, OPTIONAL, putOn, takeOff } from './draft';
import type { Slot } from '../../people/wardrobe';

const day = (iso: string) => iso.split('-').reverse().join('/'), PLACES: Record<string, string> = { top: 'Áo', bottom: 'Quần váy', dress: 'Nguyên bộ', footwear: 'Giày', hat: 'Mũ', glasses: 'Kính', backpack: 'Túi', watch: 'Đồng hồ', jewelry: 'Trang sức', accessory: 'Phụ kiện' };
/** Somebody in nothing but this set. */
export const wearSet = (d: Draft, s: FashionSet): Draft => s.items.reduce((q, i) => putOn(q, i.code), [...OPTIONAL].reduce((q, slot: Slot) => takeOff(q, slot), d));
export const wornSet = (d: Draft, sets: readonly FashionSet[]) => sets.find(s => s.items.every(i => d.items.includes(i.code))) ?? null;

/** The VIP collections. Touching one puts it on; nothing is paid for before the player has said yes to the price. */
export function VipSets({ shop, draft, busy, onChange, onBuy, onHistory }: { shop: Fashion; draft: Draft; busy: boolean; onChange: (d: Draft) => void; onBuy: (s: FashionSet) => void; onHistory: () => void }) {
  const [style, setStyle] = useState(''), not = kindOf(draft.gender) === 'female' ? 'boy' : 'girl', styles = [...new Set(shop.collections.map(s => s.style))], list = shop.collections.filter(s => !style || s.style === style).sort((a, b) => +(a.wornBy === not) - +(b.wornBy === not)), on = wornSet(draft, shop.collections), missing = on?.items.filter(i => !i.owned) ?? [];
  return <><div class="cc-chips" role="group" aria-label="Phong cách" data-coach="vip-styles">{['', ...styles].map(s => <button type="button" key={s} aria-pressed={style === s} onClick={() => setStyle(s)}>{s ? STYLES[s as keyof typeof STYLES] ?? s : 'Tất cả'}</button>)}<button type="button" class="past" onClick={onHistory}>Đã mua</button></div>
    <div class="cc-cards cc-sets" role="radiogroup" aria-label="Bộ sưu tập VIP" data-coach="vip-sets">{list.map(s => { const own = s.items.every(i => i.owned); return <button type="button" key={s.code} class={`cc-card cc-set ${s.rarity}`} role="radio" aria-checked={on === s} aria-label={`${s.name}, ${RARITIES[s.rarity as Rarity]}, ${own ? 'đã có đủ' : `${s.gems} kim cương`}`} onClick={() => onChange(wearSet(draft, s))}><img src={`/assets/chibi/small/set-${s.code}.webp`} width={96} height={96} alt="" loading="lazy" draggable={false} /><span>{s.name}</span><i>{RARITIES[s.rarity as Rarity]}</i><em>{own ? 'Đã có' : <>{s.gems} <Gem /></>}</em></button>; })}</div>
    <div class="cc-tray cc-vip" data-coach="vip-buy">{on ? <><h3>{on.name}<small class={on.rarity}>{RARITIES[on.rarity as Rarity]}</small></h3><p>{on.about}{on.soldUntil && ` ${on.open ? `Bán đến hết ${day(on.soldUntil)}.` : 'Đã hết thời gian bán.'}`}</p>
      <ul>{on.items.map(i => <li key={i.code} title={ITEMS.get(i.code)?.name ?? i.name} class={i.owned ? 'own' : ''}><img src={`/assets/chibi/small/${i.code}.webp`} width={44} height={44} alt="" /><span>{PLACES[i.slot]}</span><b>{i.owned ? 'Đã có' : <>{i.gems} <Gem /></>}</b></li>)}</ul>
      {!missing.length ? <p class="own">Bạn đã có đủ bộ này. Bấm Lưu lại để mặc.</p> : on.open ? <button type="button" class="cc-big" disabled={busy} onClick={() => onBuy(on)}>Mua {missing.length > 1 ? `${missing.length} món` : '1 món'} {on.gems < on.full && <s>{on.full}</s>} {on.gems} <Gem /></button> : null}</> : <p>Chạm một bộ để mặc thử và xoay ngắm. Mặc thử không mất kim cương.</p>}</div></>;
}
