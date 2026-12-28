import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { ApiError, money, type Api } from '../../net/api';
import type { CharacterLook } from '../../people/look';
import type { Mood } from '../../people/face';
import { ITEMS } from '../../people/wardrobe';
import { USUAL_TURN, type Stage } from '../../studio/stage';
import { Gem } from '../gems';
import { useLandscape, useMobile } from '../mobile/layout';
import { CATEGORIES, FEELINGS, MOTIONS, ONCE, type CategoryId } from './choices';
import { begin, choose, type Draft, kindOf, redo, sameLook, start, surprise, tidy, undo, type History } from './draft';
import { Choice, type Closet, type Tag } from './fields';
import { Pic, type IconName } from './icons';
import { useLayer } from '../window/window';
import { SavedLooks } from './saved';
import './creator.css';

/** new: somebody who does not live here yet; own: the player in front of their own mirror. */
export type Purpose = { kind: 'new'; owned: ReadonlySet<string>; onDone: (id: string) => void; onCancel?: () => void } | { kind: 'own'; id: string; look: CharacterLook; first?: CategoryId; onSave: (look: CharacterLook) => Promise<void>; onSpent: () => void; onClose: () => void };
const NOTHING: Closet = { owned: new Set(), sale: new Map() };
const Round = ({ icon, name, onClick, disabled, pressed }: { icon: IconName; name: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) => <button type="button" class="cc-round" aria-label={name} title={name} disabled={disabled} aria-pressed={pressed} onClick={onClick}><Pic name={icon} /></button>;
/** A card in the middle of the screen that keeps the rest from being used. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const box = useRef<HTMLDialogElement>(null); useEffect(() => { box.current?.showModal(); }, []); return <dialog class="cc-sheet" ref={box} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === box.current) onClose(); }}><div><header><h2>{title}</h2><Round icon="close" name="Đóng" onClick={onClose} /></header>{children}</div></dialog>;
}

export function Creator({ game, api, purpose }: { game: Game; api: Api; purpose: Purpose }) {
  const fresh = purpose.kind === 'new', home = useRef<Draft>(fresh ? begin('female') : purpose.look).current, [steps, setSteps] = useState<History>(() => start(home)), [category, setCategory] = useState<CategoryId>(fresh ? 'face' : purpose.first ?? 'outfit'), [parts, setParts] = useState<Partial<Record<CategoryId, string>>>({}), [closet, setCloset] = useState<Closet>(fresh ? { owned: purpose.owned, sale: new Map() } : NOTHING);
  const [stage, setStage] = useState<Stage | null>(null), [open, setOpen] = useState<'' | 'move' | 'mood' | 'saved' | 'name' | 'reset' | 'leave'>(''), [close, setClose] = useState(true), [motion, setMotion] = useState('idle'), [mood, setMood] = useState<Mood>('calm'), [error, setError] = useState(''), [busy, setBusy] = useState(false), mobile = useMobile(), landscape = useLandscape();
  const root = useRef<HTMLElement>(null), panel = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), draft = steps.now, group = CATEGORIES.find(c => c.id === category)!, section = group.sections.find(s => s.id === parts[category]) ?? group.sections[0], portrait = mobile && !landscape;

  useEffect(() => { let gone = false; void game.openStudio(home).then(s => { if (!gone) setStage(s); }, e => setError((e as Error).message)); return () => { gone = true; game.closeStudio(); }; }, []);
  const own = purpose.kind === 'own' ? purpose.id : '', stock = async () => { if (!own) return; const [w, s] = await Promise.all([api.wardrobe(own), api.outfitShop(own)]); setCloset({ owned: new Set(w.items), sale: new Map(s.map(o => [o.code, { price: o.price, gems: o.gems }])) }); };
  useEffect(() => { stock().catch(e => setError((e as Error).message)); }, []);
  useEffect(() => { stage?.dress(draft).catch(e => setError((e as Error).message)); }, [draft, stage]);
  // The camera goes to what is being chosen.
  useEffect(() => { if (!stage) return; stage.frame(section.close); setClose(section.close); if (section.id === 'bag') stage.face(Math.PI + 0.5); else stage.face(USUAL_TURN); }, [section, stage]);
  // The person stands in the middle of what the panels leave free.
  useLayoutEffect(() => {
    const el = root.current; if (!el || !stage) return; const fit = () => { const p = panel.current!.getBoundingClientRect(), rail = el.querySelector('.cc-rail')!.getBoundingClientRect(), top = el.querySelector('.cc-bar')!.getBoundingClientRect(), view = (el.querySelector('.cc-pop') ?? el.querySelector('.cc-view')!).getBoundingClientRect(); /* the list of moods must not lie over the mouth */ Object.assign(stage.cover, portrait ? { left: 0, right: 0, top: top.bottom, bottom: innerHeight - (el.querySelector('.cc-pop') ? view.top : p.top) } : { left: rail.right, right: innerWidth - p.left, top: landscape && mobile ? 0 : top.bottom * 0.6, bottom: landscape && mobile ? 0 : innerHeight - view.top }); }; fit(); const watch = new ResizeObserver(fit); watch.observe(panel.current!); watch.observe(document.body); return () => watch.disconnect();
  }, [stage, portrait, landscape, mobile, open === 'move' || open === 'mood']);
  useEffect(() => { list.current?.scrollTo({ left: 0, top: 0 }); }, [section]);
  const set = (next: Draft, tag = '') => { setSteps(h => choose(h, next, tag, performance.now())); setError(''); }, back = () => setSteps(undo), forth = () => setSteps(redo);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.target instanceof HTMLInputElement && e.target.type !== 'range') return; if (e.code === 'KeyZ') { e.preventDefault(); (e.shiftKey ? forth : back)(); } else if (e.code === 'KeyY') { e.preventDefault(); forth(); } }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, []);
  const move = (name: string) => { if (ONCE.has(name)) stage?.play(name, true); else { setMotion(name); stage?.play(name); } if (name !== 'idle') { stage?.frame(false); setClose(false); } }, feel = (m: Mood) => { setMood(m); if (stage) stage.mood = m; if (m !== 'calm') { stage?.frame(true); setClose(true); } }, zoom = (face: boolean) => { stage?.frame(face); setClose(face); };
  const throwDice = () => { set(surprise(draft.gender, closet.owned)); stage?.play('celebrate', true); };

  const unpaid = draft.items.filter(c => !closet.owned.has(c) && closet.sale.has(c)), changed = !sameLook(draft, home), finish = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (e) { setError((e as Error).message); setBusy(false); } };
  const born = (e: Event) => { e.preventDefault(); if (purpose.kind !== 'new') return; const f = new FormData(e.currentTarget as HTMLFormElement); void finish(async () => { const c = await api.createCharacter({ name: String(f.get('name')).trim(), age: Number(f.get('age')), displayGender: draft.gender, appearance: tidy(draft.appearance), items: draft.items }); purpose.onDone(c.character.id); }); };
  const save = () => { if (purpose.kind === 'own') void finish(async () => { await purpose.onSave({ ...draft, appearance: tidy(draft.appearance), items: [...draft.items] }); purpose.onClose(); }); };
  const leave = () => { if (purpose.kind === 'new') purpose.onCancel?.(); else if (changed) setOpen('leave'); else purpose.onClose(); };
  useLayer('wardrobe', !fresh, leave, { outside: false });
  const key = useRef(crypto.randomUUID()), buy = async (code: string, tag: Tag, withGems: boolean) => { setBusy(true); setError(''); try { await api.buyOutfit(own, code, withGems, withGems ? tag.gems : tag.price, key.current); key.current = crypto.randomUUID(); await stock(); if (purpose.kind === 'own') purpose.onSpent(); } catch (e) { setError((e as Error).message); if (!(e instanceof ApiError && e.status === 0)) key.current = crypto.randomUUID(); } setBusy(false); };

  const title = fresh ? 'Tạo nhân vật' : 'Tủ đồ', canLeave = purpose.kind === 'own' || !!purpose.onCancel, done = <button type="button" class="cc-big" disabled={busy || !stage || !fresh && (!changed || unpaid.length > 0)} onClick={() => (fresh ? setOpen('name') : save())}><Pic name="check" />{fresh ? 'Hoàn tất' : 'Lưu lại'}</button>;
  return <section class={`creator ${portrait ? 'tall' : mobile ? 'low' : 'wide'}`} aria-label={title} ref={root}>
    <header class="cc-bar">{canLeave && <Round icon="back" name="Quay lại" onClick={leave} />}<h2>{title}</h2><div class="cc-tools"><Round icon="undo" name="Hoàn tác" disabled={!steps.past.length} onClick={back} /><Round icon="redo" name="Làm lại" disabled={!steps.future.length} onClick={forth} /><Round icon="dice" name="Ngẫu nhiên" onClick={throwDice} /><Round icon="book" name="Mẫu đã lưu" onClick={() => setOpen('saved')} /><Round icon="reset" name="Về ban đầu" disabled={!changed} onClick={() => setOpen('reset')} /></div>{portrait && done}</header>
    <nav class="cc-rail" role="tablist" aria-label="Nhóm">{CATEGORIES.map(c => <button type="button" role="tab" key={c.id} aria-selected={c.id === category} onClick={() => setCategory(c.id)}><Pic name={c.icon} /><span>{c.name}</span></button>)}</nav>
    <div class="cc-view" role="group" aria-label="Góc nhìn"><Round icon="whole" name="Xem toàn thân" pressed={!close} onClick={() => zoom(false)} /><Round icon="near" name="Xem gần khuôn mặt" pressed={close} onClick={() => zoom(true)} />{!mobile && <><hr /><Round icon="turnL" name="Xoay trái" onClick={() => stage?.rotate(-75, 0)} /><Round icon="turnR" name="Xoay phải" onClick={() => stage?.rotate(75, 0)} /><Round icon="plus" name="Phóng to" onClick={() => stage?.zoom(-2)} /><Round icon="minus" name="Thu nhỏ" onClick={() => stage?.zoom(2)} /></>}<hr /><Round icon="move" name="Động tác" pressed={open === 'move'} onClick={() => setOpen(open === 'move' ? '' : 'move')} /><Round icon="mood" name="Nét mặt" pressed={open === 'mood'} onClick={() => setOpen(open === 'mood' ? '' : 'mood')} />
      {open === 'move' && <div class="cc-pop" role="group" aria-label="Động tác">{MOTIONS.map(([m, n]) => <button type="button" key={m} aria-pressed={motion === m} onClick={() => move(m)}>{n}</button>)}</div>}{open === 'mood' && <div class="cc-pop" role="group" aria-label="Nét mặt">{FEELINGS.map(([m, n, face]) => <button type="button" key={m} aria-pressed={mood === m} onClick={() => feel(m)}><i aria-hidden="true">{face}</i>{n}</button>)}</div>}</div>
    <div class="cc-shelf" ref={panel}>{group.sections.length > 1 ? <div class="cc-tabs" role="tablist" aria-label={group.name}>{group.sections.map(s => <button type="button" role="tab" key={s.id} aria-selected={s === section} onClick={() => setParts({ ...parts, [category]: s.id })}>{s.name}</button>)}</div> : !portrait && <h3 class="cc-only">{group.name}</h3>}
      <div class="cc-fields" ref={list} key={`${category} ${section.id}`}>{section.fields.map((f, i) => <Choice key={i} field={f} draft={draft} closet={closet} onChange={set} />)}</div>
      {error && !open && <p class="error" role="alert">{error}</p>}
      {unpaid.length > 0 && <ul class="cc-pay" aria-label="Chưa mua">{unpaid.map(c => { const t = closet.sale.get(c)!; return <li key={c}><img src={`/assets/chibi/small/${c}.webp`} width={40} height={40} alt="" /><b>{ITEMS.get(c)!.name}</b><button type="button" disabled={busy} onClick={() => void buy(c, t, false)}>{money(t.price)}</button><button type="button" disabled={busy} aria-label={`${t.gems} kim cương`} onClick={() => void buy(c, t, true)}>{t.gems} <Gem /></button></li>; })}</ul>}
      {!portrait && <footer>{done}</footer>}</div>
    {open === 'saved' && <Sheet title="Mẫu đã lưu" onClose={() => setOpen('')}><SavedLooks game={game} api={api} draft={draft} owned={closet.owned} onLoad={d => { set(d); setOpen(''); }} /></Sheet>}
    {open === 'reset' && <Sheet title="Về ban đầu?" onClose={() => setOpen('')}><p>Nhân vật trở lại như lúc mở màn hình này. Bấm Hoàn tác nếu bạn đổi ý.</p><div class="cc-two"><button type="button" onClick={() => setOpen('')}>Giữ lại</button><button type="button" class="cc-big" onClick={() => { set(home); setOpen(''); }}>Về ban đầu</button></div></Sheet>}
    {open === 'leave' && purpose.kind === 'own' && <Sheet title="Chưa lưu thay đổi" onClose={() => setOpen('')}><p>Ra ngoài bây giờ thì những gì vừa chọn sẽ mất.</p><div class="cc-two"><button type="button" onClick={purpose.onClose}>Bỏ thay đổi</button><button type="button" class="cc-big" onClick={() => setOpen('')}>Chọn tiếp</button></div></Sheet>}
    {open === 'name' && <Sheet title="Bạn tên là gì?" onClose={() => { if (!busy) setOpen(''); }}><form onSubmit={born}><label>Tên nhân vật<input name="name" minLength={2} maxLength={40} required autocomplete="off" placeholder={kindOf(draft.gender) === 'female' ? 'Nguyễn Minh Anh' : 'Trần Quốc Bảo'} /></label><label>Tuổi<input name="age" type="number" inputMode="numeric" min={18} max={100} defaultValue="25" required /></label>{error && <p class="error" role="alert">{error}</p>}<button class="cc-big" disabled={busy}>{busy ? 'Đang dọn nhà mới…' : 'Bắt đầu cuộc sống'}</button></form></Sheet>}
  </section>;
}
