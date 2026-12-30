import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { ApiError, money, type Api, type Fashion, type FashionSet, type GuideRow } from '../../net/api';
import type { CharacterLook } from '../../people/look';
import type { Mood } from '../../people/face';
import { ITEMS } from '../../people/wardrobe';
import { USUAL_TURN, type Stage } from '../../studio/stage';
import { Gem } from '../gems';
import { useLandscape, useMobile } from '../mobile/layout';
import { CATEGORIES, FEELINGS, MOTIONS, ONCE, VIP, type CategoryId } from './choices';
import { begin, choose, type Draft, kindOf, redo, sameLook, start, surprise, tidy, turnInto, undo, type History } from './draft';
import { Choice, type Closet, type Tag } from './fields';
import { Pic, type IconName } from './icons';
import { useLayer } from '../window/window';
import { SavedLooks } from './saved';
import { VipSets, wornSet } from './vip';
import { Coach } from '../coach';
import { GUIDES } from '../guides';
import '../house.css';
import './creator.css';

/** new: somebody who does not live here yet; own: the player in front of their own mirror. */
export type Purpose = { kind: 'new'; owned: ReadonlySet<string>; onDone: (id: string) => void; onCancel?: () => void } | { kind: 'own'; id: string; look: CharacterLook; first?: CategoryId; onSave: (look: CharacterLook) => Promise<void>; onSpent: () => void; onClose: () => void; /** To where diamonds come from. */ onGems: () => void };
/** Something that is about to be paid for. */
interface Deal { name: string; what: string; codes: string[]; gems?: number; full?: number; price?: number; run: (key: string) => Promise<void> }
const NOTHING: Closet = { owned: new Set(), sale: new Map() };
const Round = ({ icon, name, onClick, disabled, pressed }: { icon: IconName; name: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) => <button type="button" class="cc-round" aria-label={name} title={name} disabled={disabled} aria-pressed={pressed} onClick={onClick}><Pic name={icon} /></button>;
/** A card in the middle of the screen that keeps the rest from being used. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const box = useRef<HTMLDialogElement>(null); useEffect(() => { box.current?.showModal(); }, []); return <dialog class="cc-sheet" ref={box} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === box.current) onClose(); }}><div><header><h2>{title}</h2><Round icon="close" name="Đóng" onClick={onClose} /></header>{children}</div></dialog>;
}

export function Creator({ game, api, purpose }: { game: Game; api: Api; purpose: Purpose }) {
  const fresh = purpose.kind === 'new', home = useRef<Draft>(fresh ? begin('female') : purpose.look).current, [steps, setSteps] = useState<History>(() => start(home)), [category, setCategory] = useState<CategoryId>(fresh ? 'face' : purpose.first ?? 'outfit'), [parts, setParts] = useState<Partial<Record<CategoryId, string>>>({}), [closet, setCloset] = useState<Closet>(fresh ? { owned: purpose.owned, sale: new Map() } : NOTHING);
  const [stage, setStage] = useState<Stage | null>(null), [open, setOpen] = useState<'' | 'move' | 'mood' | 'saved' | 'name' | 'reset' | 'leave' | 'pay' | 'past'>(''), [close, setClose] = useState(true), [motion, setMotion] = useState('idle'), [mood, setMood] = useState<Mood>('calm'), [error, setError] = useState(''), [busy, setBusy] = useState(false), mobile = useMobile(), landscape = useLandscape();
  const [shop, setShop] = useState<Fashion | null>(null), [deal, setDeal] = useState<Deal | null>(null), [before, setBefore] = useState(false), [note, setNote] = useState(''), [guides, setGuides] = useState<GuideRow[] | null>(null), [lesson, setLesson] = useState<number | null>(null), tried = useRef(false);
  const root = useRef<HTMLElement>(null), panel = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), draft = steps.now, rail = fresh ? CATEGORIES : [VIP, ...CATEGORIES], group = rail.find(c => c.id === category)!, section = group.sections.find(s => s.id === parts[category]) ?? group.sections[0], portrait = mobile && !landscape;

  useEffect(() => { let gone = false; void game.openStudio(home).then(s => { if (!gone) setStage(s); }, e => setError((e as Error).message)); return () => { gone = true; game.closeStudio(); }; }, []);
  const own = purpose.kind === 'own' ? purpose.id : '', stock = async () => { if (!own) return; const [w, s, f] = await Promise.all([api.wardrobe(own), api.outfitShop(own), api.fashion(own)]); setCloset({ owned: new Set(w.items), sale: new Map(s.map(o => [o.code, { price: o.price, gems: o.gems, vip: o.vip }])) }); setShop(f); };
  useEffect(() => { stock().catch(e => setError((e as Error).message)); }, []);
  useEffect(() => { stage?.dress(before ? home : draft).catch(e => setError((e as Error).message)); }, [draft, stage, before]);
  // The guide of the collections comes once by itself.
  useEffect(() => { if (own) api.guides(own).then(setGuides, () => {}); }, []);
  useEffect(() => { const row = guides?.find(g => g.code === 'vip'); if (category !== 'vip' || !shop || !stage || tried.current || !row || row.status === 'done' || row.status === 'skipped') return; tried.current = true; setLesson(row.step); }, [category, guides, shop, stage]);
  const mark = (status: 'active' | 'done' | 'skipped', step: number) => { if (own) api.markGuide(own, 'vip', status, step).catch(() => {}); };
  // The camera goes to what is being chosen.
  useEffect(() => { if (!stage) return; stage.frame(section.close); setClose(section.close); if (section.id === 'bag') stage.face(Math.PI + 0.5); else stage.face(USUAL_TURN); }, [section, stage]);
  // The person stands in the middle of what the panels leave free.
  useLayoutEffect(() => {
    const el = root.current; if (!el || !stage) return; const fit = () => { const p = panel.current!.getBoundingClientRect(), rail = el.querySelector('.cc-rail')!.getBoundingClientRect(), top = el.querySelector('.cc-bar')!.getBoundingClientRect(), view = (el.querySelector('.cc-pop') ?? el.querySelector('.cc-view')!).getBoundingClientRect(); /* the list of moods must not lie over the mouth */ Object.assign(stage.cover, portrait ? { left: 0, right: 0, top: top.bottom, bottom: innerHeight - (el.querySelector('.cc-pop') ? view.top : p.top) } : { left: rail.right, right: innerWidth - p.left, top: landscape && mobile ? 0 : top.bottom * 0.6, bottom: landscape && mobile ? 0 : innerHeight - view.top }); }; fit(); const watch = new ResizeObserver(fit); watch.observe(panel.current!); watch.observe(document.body); return () => watch.disconnect();
  }, [stage, portrait, landscape, mobile, open === 'move' || open === 'mood']);
  useEffect(() => { list.current?.scrollTo({ left: 0, top: 0 }); }, [section]);
  const set = (next: Draft, tag = '') => { setSteps(h => choose(h, next, tag, performance.now())); setError(''); setNote(''); }, back = () => setSteps(undo), forth = () => setSteps(redo);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.target instanceof HTMLInputElement && e.target.type !== 'range') return; if (e.code === 'KeyZ') { e.preventDefault(); (e.shiftKey ? forth : back)(); } else if (e.code === 'KeyY') { e.preventDefault(); forth(); } }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, []);
  const move = (name: string) => { if (ONCE.has(name)) stage?.play(name, true); else { setMotion(name); stage?.play(name); } if (name !== 'idle') { stage?.frame(false); setClose(false); } }, feel = (m: Mood) => { setMood(m); if (stage) stage.mood = m; if (m !== 'calm') { stage?.frame(true); setClose(true); } }, zoom = (face: boolean) => { stage?.frame(face); setClose(face); };
  const throwDice = () => { set(surprise(draft.gender, closet.owned)); stage?.play('celebrate', true); };

  const unpaid = draft.items.filter(c => !closet.owned.has(c) && closet.sale.has(c)), changed = !sameLook(draft, home), finish = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (e) { setError((e as Error).message); setBusy(false); } };
  const born = (e: Event) => { e.preventDefault(); if (purpose.kind !== 'new') return; const f = new FormData(e.currentTarget as HTMLFormElement); void finish(async () => { const c = await api.createCharacter({ name: String(f.get('name')).trim(), age: Number(f.get('age')), displayGender: draft.gender, appearance: tidy(draft.appearance), items: draft.items }); purpose.onDone(c.character.id); }); };
  const save = () => { if (purpose.kind === 'own') void finish(async () => { await purpose.onSave({ ...draft, appearance: tidy(draft.appearance), items: [...draft.items] }); purpose.onClose(); }); };
  const leave = () => { if (purpose.kind === 'new') purpose.onCancel?.(); else if (changed) setOpen('leave'); else purpose.onClose(); };
  useLayer('wardrobe', !fresh, leave, { outside: false });
  const key = useRef(crypto.randomUUID()), ask = (d: Deal) => { setDeal(d); setError(''); setNote(''); setOpen('pay'); };
  const buy = (code: string, tag: Tag, withGems: boolean) => ask({ name: ITEMS.get(code)!.name, what: 'Món này là của bạn mãi mãi, chỉ để mặc và phối đồ.', codes: [code], ...(withGems ? { gems: tag.gems } : { price: tag.price }), run: k => api.buyOutfit(own, code, withGems, withGems ? tag.gems : tag.price, k) });
  const buySet = (s: FashionSet) => { const codes = s.items.filter(i => !i.owned).map(i => i.code); ask({ name: s.name, what: codes.length > 1 && s.gems < s.full ? `Mua ${codes.length} món cùng lúc, bớt ${shop!.discount}%.` : 'Món còn thiếu của bộ này.', codes, gems: s.gems, full: s.full, run: k => api.buySet(own, s.code, s.gems, k) }); };
  const settle = async () => { if (!deal) return; setBusy(true); setError(''); try { await deal.run(key.current); key.current = crypto.randomUUID(); await stock(); setOpen(''); setNote(`Đã mua ${deal.name}. Bấm Lưu lại để mặc.`); stage?.play('celebrate', true); if (purpose.kind === 'own') purpose.onSpent(); } catch (e) { setError((e as Error).message); if (!(e instanceof ApiError && e.status === 0)) key.current = crypto.randomUUID(); } setBusy(false); };

  const title = fresh ? 'Tạo nhân vật' : 'Tủ đồ', canLeave = purpose.kind === 'own' || !!purpose.onCancel, done = <button type="button" class="cc-big" disabled={busy || !stage || !fresh && (!changed || unpaid.length > 0)} onClick={() => (fresh ? setOpen('name') : save())}><Pic name="check" />{fresh ? 'Hoàn tất' : 'Lưu lại'}</button>;
  return <section class={`creator ${portrait ? 'tall' : mobile ? 'low' : 'wide'}`} aria-label={title} ref={root}>
    <header class="cc-bar">{canLeave && <Round icon="back" name="Quay lại" onClick={leave} />}<h2>{title}</h2><div class="cc-tools"><Round icon="undo" name="Hoàn tác" disabled={!steps.past.length} onClick={back} /><Round icon="redo" name="Làm lại" disabled={!steps.future.length} onClick={forth} /><Round icon="dice" name="Ngẫu nhiên" onClick={throwDice} /><Round icon="book" name="Mẫu đã lưu" onClick={() => setOpen('saved')} /><Round icon="reset" name="Về ban đầu" disabled={!changed} onClick={() => setOpen('reset')} /></div>{portrait && done}</header>
    <nav class="cc-rail" role="tablist" aria-label="Nhóm">{rail.map(c => <button type="button" role="tab" key={c.id} data-coach={c.id === 'vip' ? 'vip-tab' : undefined} class={c.id === 'vip' ? 'vip' : ''} aria-selected={c.id === category} onClick={() => setCategory(c.id)}><Pic name={c.icon} /><span>{c.name}</span></button>)}</nav>
    <div class="cc-view" role="group" aria-label="Góc nhìn"><Round icon="whole" name="Xem toàn thân" pressed={!close} onClick={() => zoom(false)} /><Round icon="near" name="Xem gần khuôn mặt" pressed={close} onClick={() => zoom(true)} />{!mobile && <><hr /><Round icon="turnL" name="Xoay trái" onClick={() => stage?.rotate(-75, 0)} /><Round icon="turnR" name="Xoay phải" onClick={() => stage?.rotate(75, 0)} /><Round icon="plus" name="Phóng to" onClick={() => stage?.zoom(-2)} /><Round icon="minus" name="Thu nhỏ" onClick={() => stage?.zoom(2)} /></>}{!fresh && <button type="button" class="cc-round" data-coach="vip-compare" aria-label="So với bộ đang mặc" title="Giữ để xem bộ đang mặc" disabled={!changed} aria-pressed={before} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setBefore(true); }} onPointerUp={() => setBefore(false)} onPointerCancel={() => setBefore(false)} onKeyDown={e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); setBefore(true); } }} onKeyUp={() => setBefore(false)} onBlur={() => setBefore(false)} onContextMenu={e => e.preventDefault()}><Pic name="compare" /></button>}<hr /><Round icon="move" name="Động tác" pressed={open === 'move'} onClick={() => setOpen(open === 'move' ? '' : 'move')} /><Round icon="mood" name="Nét mặt" pressed={open === 'mood'} onClick={() => setOpen(open === 'mood' ? '' : 'mood')} />
      {open === 'move' && <div class="cc-pop" role="group" aria-label="Động tác">{MOTIONS.map(([m, n]) => <button type="button" key={m} aria-pressed={motion === m} onClick={() => move(m)}>{n}</button>)}</div>}{open === 'mood' && <div class="cc-pop" role="group" aria-label="Nét mặt">{FEELINGS.map(([m, n, face]) => <button type="button" key={m} aria-pressed={mood === m} onClick={() => feel(m)}><i aria-hidden="true">{face}</i>{n}</button>)}</div>}</div>
    <div class="cc-shelf" ref={panel}>
      {fresh && <div class="cc-pick3 cc-gender" role="radiogroup" aria-label="Giới tính nhân vật">
        {([['female', 'Nữ'], ['male', 'Nam'], ['unspecified', 'Không nêu']] as const).map(([g, label]) => (
          <button type="button" key={g} role="radio" aria-checked={draft.gender === g} onClick={() => set(turnInto(draft, g))}>{label}</button>
        ))}
      </div>}
      {group.sections.length > 1 ? <div class="cc-tabs" role="tablist" aria-label={group.name}>{group.sections.map(s => <button type="button" role="tab" key={s.id} aria-selected={s === section} onClick={() => setParts({ ...parts, [category]: s.id })}>{s.name}</button>)}</div> : !portrait && <h3 class="cc-only">{group.name}</h3>}
      <div class="cc-fields" ref={list} key={`${category} ${section.id}`}>{category === 'vip' && (shop ? <VipSets shop={shop} draft={draft} busy={busy} onChange={set} onBuy={buySet} onHistory={() => setOpen('past')} /> : <p>Đang tải bộ sưu tập…</p>)}{section.fields.map((f, i) => <Choice key={i} field={f} draft={draft} closet={closet} onChange={set} />)}</div>
      {error && !open && <p class="error" role="alert">{error}</p>}
      {note && !open && <p class="cc-note" role="status">{note}</p>}
      {unpaid.length > 0 && !(category === 'vip' && shop && wornSet(draft, shop.collections)) && <ul class="cc-pay" aria-label="Chưa mua">{unpaid.map(c => { const t = closet.sale.get(c)!; return <li key={c}><img src={`/assets/chibi/small/${c}.webp`} width={40} height={40} alt="" /><b>{ITEMS.get(c)!.name}</b>{!t.vip && <button type="button" disabled={busy} onClick={() => buy(c, t, false)}>{money(t.price)}</button>}<button type="button" disabled={busy} aria-label={`${t.gems} kim cương`} onClick={() => buy(c, t, true)}>{t.gems} <Gem /></button></li>; })}</ul>}
      {!portrait && <footer>{done}</footer>}</div>
    {open === 'saved' && <Sheet title="Mẫu đã lưu" onClose={() => setOpen('')}><SavedLooks game={game} api={api} draft={draft} owned={closet.owned} onLoad={d => { set(d); setOpen(''); }} /></Sheet>}
    {open === 'pay' && deal && shop && <Sheet title="Xác nhận mua" onClose={() => { if (!busy) setOpen(''); }}><div class="cc-deal"><div>{deal.codes.map(c => <img key={c} src={`/assets/chibi/small/${c}.webp`} width={56} height={56} alt={ITEMS.get(c)?.name ?? ''} />)}</div><h3>{deal.name}</h3><p>{deal.what}</p>
      <dl>{deal.full !== undefined && deal.gems! < deal.full && <><dt>Giá lẻ cộng lại</dt><dd><s>{deal.full}</s> <Gem /></dd></>}<dt>Phải trả</dt><dd><b>{deal.price !== undefined ? money(deal.price) : <>{deal.gems} <Gem /></>}</b></dd>{deal.gems !== undefined && <><dt>Bạn đang có</dt><dd>{shop.balance} <Gem /></dd><dt>Sau khi mua</dt><dd>{shop.balance >= deal.gems ? <>{shop.balance - deal.gems} <Gem /></> : <span class="short">thiếu {deal.gems - shop.balance} <Gem /></span>}</dd></>}</dl></div>
      {error && <p class="error" role="alert">{error}</p>}<div class="cc-two"><button type="button" disabled={busy} onClick={() => setOpen('')}>Để sau</button>{deal.gems !== undefined && shop.balance < deal.gems ? <button type="button" class="cc-big" onClick={() => { if (purpose.kind === 'own') purpose.onGems(); }}>Tìm kim cương</button> : <button type="button" class="cc-big" disabled={busy} onClick={() => void settle()}>{busy ? 'Đang mua…' : 'Đồng ý mua'}</button>}</div></Sheet>}
    {open === 'past' && shop && <Sheet title="Đồ VIP đã mua" onClose={() => setOpen('')}>{shop.history.length ? <ul class="cc-past">{shop.history.map((h, i) => <li key={i}><span><b>{h.collection ?? h.names[0]}</b><small>{new Date(h.boughtAt).toLocaleString('vi-VN')}{h.collection && `, ${h.names.length} món`}</small></span><b>{h.gems} <Gem /></b></li>)}</ul> : <p>Bạn chưa mua món VIP nào.</p>}</Sheet>}
    {lesson !== null && <Coach guide={GUIDES.find(g => g.code === 'vip')!} from={lesson} onTab={() => setCategory('vip')} onStep={k => mark('active', k)} onEnd={(status, k) => { mark(status, k); setLesson(null); }} />}
    {open === 'reset' && <Sheet title="Về ban đầu?" onClose={() => setOpen('')}><p>Nhân vật trở lại như lúc mở màn hình này. Bấm Hoàn tác nếu bạn đổi ý.</p><div class="cc-two"><button type="button" onClick={() => setOpen('')}>Giữ lại</button><button type="button" class="cc-big" onClick={() => { set(home); setOpen(''); }}>Về ban đầu</button></div></Sheet>}
    {open === 'leave' && purpose.kind === 'own' && <Sheet title="Chưa lưu thay đổi" onClose={() => setOpen('')}><p>Ra ngoài bây giờ thì những gì vừa chọn sẽ mất.</p><div class="cc-two"><button type="button" onClick={purpose.onClose}>Bỏ thay đổi</button><button type="button" class="cc-big" onClick={() => setOpen('')}>Chọn tiếp</button></div></Sheet>}
    {open === 'name' && <Sheet title="Bạn tên là gì?" onClose={() => { if (!busy) setOpen(''); }}><form onSubmit={born}><label>Tên nhân vật<input name="name" minLength={2} maxLength={40} required autocomplete="off" placeholder={kindOf(draft.gender) === 'female' ? 'Nguyễn Minh Anh' : 'Trần Quốc Bảo'} /></label><label>Tuổi<input name="age" type="number" inputMode="numeric" min={18} max={100} defaultValue="25" required /></label>{error && <p class="error" role="alert">{error}</p>}<button class="cc-big" disabled={busy}>{busy ? 'Đang dọn nhà mới…' : 'Bắt đầu cuộc sống'}</button></form></Sheet>}
  </section>;
}
