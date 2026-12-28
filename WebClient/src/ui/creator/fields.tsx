import { useState } from 'preact/hooks';
import { DYES, type Gender, numberIn, PARAMETERS } from '../../people/look';
import { GARMENTS, HAIR, ITEMS, itemCode, type Garment, type Slot } from '../../people/wardrobe';
import { money } from '../../net/api';
import { BUILDS, type Field } from './choices';
import { change, type Draft, kindOf, OPTIONAL, putOn, takeOff, turnInto, wornIn } from './draft';
import { Gem } from '../gems';
import { Pic } from './icons';

export interface Tag { price: number; gems: number; /** For diamonds only. */ vip?: boolean }
export const priceOf = (t: Tag) => (t.vip ? `${t.gems} kim cương` : money(t.price));
/** What may be chosen: things that are owned and, with their prices, things in the shop. */
export interface Closet { owned: ReadonlySet<string>; sale: ReadonlyMap<string, Tag> }
interface Props { draft: Draft; closet: Closet; /** tag: a name for a slider, whose steps count as one. */ onChange: (next: Draft, tag?: string) => void }
const SMALL = '/assets/chibi/small/', two = (n: string) => { const [a, , p] = n.split('+'); return p ? n.split('+').slice(0, 2).map(c => `#${c}`) : [`#${a}`]; };
/** One or two colors that stand for a thing in this color. */
export const dotOf = (g: Garment, i: number) => { const h = g.hues[i], a = two(h[1]), b = a[1] ?? (h[2] ? two(h[2])[0] : a[0]); return `linear-gradient(135deg, ${a[0]} 52%, ${b} 52%)`; };
const Card = ({ on, src, name, tag, onPick }: { on: boolean; src: string; name: string; tag?: Tag; onPick: () => void }) => <button type="button" class="cc-card" role="radio" aria-checked={on} aria-label={tag ? `${name}, ${priceOf(tag)}` : name} title={name} onClick={onPick}><img src={src} width={96} height={96} alt="" loading="lazy" draggable={false} /><span>{name}</span>{tag && <em>{tag.vip ? <>{tag.gems} <Gem /></> : money(tag.price)}</em>}</button>;
const Dots = ({ title, colors, now, onPick }: { title: string; colors: readonly (readonly [string, string])[]; now: number; onPick: (i: number) => void }) => <div class="cc-dots"><h3>{title}<small>{colors[now]?.[0]}</small></h3><div role="radiogroup" aria-label={title}>{colors.map(([n, c], i) => <button type="button" key={n} role="radio" aria-checked={i === now} aria-label={n} title={n} style={{ '--c': c }} onClick={() => onPick(i)} />)}</div></div>;

function Wear({ slots, draft, closet, onChange }: Props & { slots: Slot[] }) {
  const mine = (g: Garment) => g.hues.map((_, i) => itemCode(g, i)).filter(c => closet.owned.has(c) || closet.sale.has(c)), not = kindOf(draft.gender) === 'female' ? 'boy' : 'girl', all = GARMENTS.filter(g => slots.includes(g.slot) && mine(g).length).sort((a, b) => +(a.of === not) - +(b.of === not)), worn = slots.map(s => wornIn(draft, s)).filter(c => c !== null), last = worn.at(-1), open = last ? ITEMS.get(last)!.of : null;
  return <><div class="cc-cards" role="radiogroup" aria-label="Trang phục">{slots.every(s => OPTIONAL.has(s)) && <button type="button" class="cc-card none" role="radio" aria-checked={!worn.length} onClick={() => onChange(slots.reduce(takeOff, draft))}><Pic name="none" /><span>Không dùng</span></button>}
    {all.map(g => { const codes = mine(g), on = codes.find(c => worn.includes(c)), code = on ?? codes[0]; return <Card key={g.code} on={!!on} src={`${SMALL}${code}.webp`} name={g.name} tag={closet.owned.has(code) ? undefined : closet.sale.get(code)} onPick={() => onChange(on ? (OPTIONAL.has(g.slot) ? takeOff(draft, g.slot) : draft) : putOn(draft, code))} />; })}</div>
    {open && <div class="cc-tray"><div class="cc-dots"><h3>{open.name}<small>{ITEMS.get(last!)!.hue[0]}</small></h3><div role="radiogroup" aria-label={`Màu của ${open.name}`}>{open.hues.map((h, i) => ({ h, i, code: itemCode(open, i) })).filter(q => closet.owned.has(q.code) || closet.sale.has(q.code)).map(({ h, i, code }) => <button type="button" key={code} role="radio" aria-checked={code === last} aria-label={h[0]} title={h[0]} class={closet.owned.has(code) ? '' : 'sale'} style={{ '--c': dotOf(open, i) }} onClick={() => onChange(putOn(draft, code))} />)}</div></div></div>}</>;
}
function Hair({ draft, onChange }: Props) {
  const her = kindOf(draft.gender) === 'female', [all, setAll] = useState(false), now = Math.round(numberIn(draft.appearance, 'hair.style')), list = HAIR.map((h, i) => ({ ...h, i })).filter(h => all || h.of !== (her ? 'boy' : 'girl') || h.i === now);
  return <><div class="cc-cards" role="radiogroup" aria-label="Kiểu tóc">{list.map(h => <Card key={h.code} on={h.i === now} src={`${SMALL}hair-${h.i}.webp`} name={h.name} onPick={() => onChange(change(draft, { 'hair.style': h.i }))} />)}<button type="button" class="cc-card more" aria-pressed={all} onClick={() => setAll(!all)}><Pic name={all ? 'minus' : 'plus'} /><span>{all ? 'Thu gọn' : 'Mọi kiểu tóc'}</span></button></div>
    <div class="cc-tray"><Dots title="Màu tóc" colors={DYES} now={Math.round(numberIn(draft.appearance, 'hair.dye'))} onPick={i => onChange(change(draft, { 'hair.dye': i }))} /></div></>;
}
const GENDERS: readonly (readonly [Gender, string])[] = [['female', 'Nữ'], ['male', 'Nam'], ['unspecified', 'Không nêu']];
function Build({ draft, onChange }: Props) {
  const a = draft.appearance; return <><div class="cc-pick3" role="radiogroup" aria-label="Giới tính hiển thị">{GENDERS.map(([g, n]) => <button type="button" key={g} role="radio" aria-checked={draft.gender === g} onClick={() => onChange(turnInto(draft, g))}>{n}</button>)}</div>
    <div class="cc-builds">{BUILDS[kindOf(draft.gender)].map(([n, cm, kg]) => <button type="button" key={n} aria-pressed={numberIn(a, 'body.height_cm') === cm && numberIn(a, 'body.weight_kg') === kg} onClick={() => onChange(change(draft, { 'body.height_cm': cm, 'body.weight_kg': kg }))}>{n}</button>)}</div></>;
}
const LIMITS = new Map(PARAMETERS.map(p => [p.key, p]));
/** One way to choose something about a person. */
export function Choice({ field: f, ...p }: Props & { field: Field }) {
  const { draft, onChange } = p, a = draft.appearance; switch (f.kind) {
    case 'wear': return <Wear {...p} slots={f.slots} />; case 'hair': return <Hair {...p} />; case 'build': return <Build {...p} />;
    case 'pictures': { const now = Math.round(numberIn(a, f.key)); return <div class="cc-cards" role="radiogroup">{f.names.map((n, i) => <Card key={n} on={i === now} src={`${SMALL}${f.folder}-${i}.webp`} name={n} onPick={() => onChange(change(draft, { [f.key]: i }))} />)}</div>; }
    case 'colors': { const v = numberIn(a, f.key); if (f.key === 'skin.tone') { const steps = f.colors.length - 1; return <Dots title={f.title} colors={f.colors} now={Math.round(v * steps)} onPick={i => onChange(change(draft, { [f.key]: +(i / steps).toFixed(2) }))} />; } const colors = f.none ? [[f.none, 'conic-gradient(#fff 0 25%, #e9dcc3 0 50%, #fff 0 75%, #e9dcc3 0)'] as const, ...f.colors] : f.colors; return <Dots title={f.title} colors={colors} now={Math.round(v)} onPick={i => onChange(change(draft, { [f.key]: i }))} />; }
    case 'slider': { const l = LIMITS.get(f.key)!, v = numberIn(a, f.key); return <label class="cc-slide"><span>{f.title}{l.unit === 'cm' || l.unit === 'kg' ? <small>{v} {l.unit}</small> : null}</span><i>{f.low}</i><input type="range" min={l.min} max={l.max} step={l.step} value={v} style={{ '--at': `${(v - l.min) / (l.max - l.min) * 100}%` }} onInput={e => onChange(change(draft, { [f.key]: Number(e.currentTarget.value) }), f.key)} /><i>{f.high}</i></label>; }
  }
}
