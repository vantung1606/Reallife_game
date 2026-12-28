import { useEffect, useRef, useState } from 'preact/hooks';
import type { AnglerView } from '../../fishing/angler';
import type { CatchNews } from '../../fishing/protocol';
import type { Game } from '../../game/game';
import { money, type Api, type Gear } from '../../net/api';
import { Icon } from '../mobile/icons';
import { useLayer } from '../window/window';
import './fishing.css';
import { Portrait, Stars, useFishing } from './parts';
import { shareTrophy } from './share';
import { heavyText, longText } from './words';

/** Seconds from no power to all of it; then it falls again. */
const FULL = 1.05, TAP = 0.16;
const power = (t: number) => { const k = (t / FULL) % 2; return k < 1 ? k : 2 - k; };
interface Props { game: Game; api: Api; id: string; name: string; onBook: () => void; onCover: (bottom: number, right: number) => void }

/** What an angler needs under the thumb: the tackle, one large button, and how tight the line is. */
export function FishingHud(p: Props) {
  const [view, setView] = useState<AnglerView | null>(p.game.angler.view); useEffect(() => p.game.on('fishing', setView), []);
  return view && <Angling {...p} view={view} />;
}
const WORDS: Record<AnglerView['phase'], [button: string, hint: string]> = { ready: ['Quăng', 'Giữ lấy đà, thả tay để quăng'], cast: ['…', 'Phao đang bay'], wait: ['Đợi', 'Phao chìm hẳn thì giật'], bite: ['Giật!', 'Cá cắn câu, giật ngay!'], fight: ['Thu dây', 'Giữ để cuốn, đỏ thì buông'], land: ['…', 'Kéo lên nào'], show: ['Quăng', 'Giữ lấy đà, thả tay để quăng'] };

function Angling({ game, api, id, name, view, onBook, onCover }: Props & { view: AnglerView }) {
  const { angler } = game, { data } = useFishing(game, api, id), [choice, setChoice] = useState(angler.choice), [list, setList] = useState<Gear['kind'] | null>(null), [held, setHeld] = useState(false), down = useRef<number | null>(null), ring = useRef<HTMLButtonElement>(null), phase = view.phase, card = view.caught, open = phase === 'ready' || phase === 'show';
  useEffect(() => { setChoice(angler.choice); }, [data]); const take = (c: Partial<typeof choice>) => { angler.choose(c); setChoice(angler.choice); if (c.rod) angler.reach = data?.gear.find(g => g.code === c.rod)?.reach ?? angler.reach; setList(null); };
  const bait = data?.gear.find(g => g.code === choice.bait), rod = data?.gear.find(g => g.code === choice.rod), empty = !!data && !data.gear.some(g => g.kind === 'bait' && g.quantity > 0), full = !!data && data.basket.length >= data.room, ready = open && !card && !!data && !empty && !full;
  const press = () => { if (down.current !== null) return; const now = angler.view?.phase; down.current = performance.now(); setHeld(true); if (now === 'wait' || now === 'bite') angler.strike(); else if (now === 'fight') angler.reel(true); };
  const lift = (go = true) => { const since = down.current; if (since === null) return; down.current = null; setHeld(false); const now = angler.view?.phase, t = (performance.now() - since) / 1000; if (now === 'fight') angler.reel(false); else if (go && ready && (now === 'ready' || now === 'show')) angler.cast(t < TAP ? 0.6 : power(t)); angler.aim(null); ring.current?.style.setProperty('--full', '0'); };
  // Whoever still holds the button after the strike goes straight on with reeling.
  useEffect(() => { if (phase === 'fight' && down.current !== null) angler.reel(true); }, [phase]);
  useEffect(() => { if (!held || !ready) return; let frame = 0; const show = () => { const t = (performance.now() - down.current!) / 1000, k = t < TAP ? 0 : power(t); ring.current?.style.setProperty('--full', k.toFixed(3)); if (t >= TAP) angler.aim(k); frame = requestAnimationFrame(show); }; frame = requestAnimationFrame(show); return () => cancelAnimationFrame(frame); }, [held, ready]);
  const act = useRef({ press, lift }); act.current = { press, lift };
  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName), key = (e: KeyboardEvent) => (e.code === 'Space' || e.code === 'KeyE') && !typing(e); const on = (e: KeyboardEvent) => { if (e.code === 'Escape' && !typing(e)) { if (angler.busy && angler.view?.phase !== 'show') angler.stop(); else angler.close(); return; } if (key(e) && !e.repeat && !e.ctrlKey && !e.metaKey) { e.preventDefault(); act.current.press(); } }, off = (e: KeyboardEvent) => { if (key(e)) act.current.lift(); }, gone = () => act.current.lift(false);
    addEventListener('keydown', on); addEventListener('keyup', off); addEventListener('blur', gone); return () => { removeEventListener('keydown', on); removeEventListener('keyup', off); removeEventListener('blur', gone); angler.aim(null); };
  }, []);
  const [word, hint] = WORDS[phase], tip = view.note || (open && !card ? empty ? 'Hết mồi rồi. Mua thêm ở quầy bến câu nhé.' : full ? 'Giỏ đầy rồi. Bán hoặc thả bớt cá nhé.' : hint : hint);
  return <><section class={`angling ${phase}`} aria-label="Câu cá">
    {!card && <p class={view.note ? 'angler-tip news' : 'angler-tip'} role="status" key={tip}>{tip}</p>}{phase === 'fight' && <Strain game={game} held={held} />}
    {open && !card && <div class="tackle">{list && data && <ul class="tackle-list" role="menu">{data.gear.filter(g => g.kind === list && g.quantity > 0).map(g => <li key={g.code}><button role="menuitemradio" aria-checked={choice[list] === g.code} onClick={() => take({ [list]: g.code })}><Portrait game={game} code={g.code} /><span>{g.name}<small>{g.kind === 'bait' ? `còn ${g.quantity}` : g.about}</small></span></button></li>)}<li><button role="menuitem" onClick={() => { setList(null); onBook(); }}>Mua thêm ở quầy</button></li></ul>}
      {rod && <button class="gear-chip" aria-expanded={list === 'rod'} aria-label={`Cần đang dùng: ${rod.name}. Đổi cần`} onClick={() => setList(list === 'rod' ? null : 'rod')}><Portrait game={game} code={rod.code} /><span>{rod.name}</span></button>}
      {bait && <button class="gear-chip" aria-expanded={list === 'bait'} aria-label={`Mồi đang dùng: ${bait.name}, còn ${bait.quantity}. Đổi mồi`} onClick={() => setList(list === 'bait' ? null : 'bait')}><Portrait game={game} code={bait.code} /><span>{bait.name}</span><b>{bait.quantity}</b></button>}</div>}
    {!card && <div class="angler-side"><button class="angler-off" onClick={() => (angler.busy && phase !== 'show' ? angler.stop() : angler.close())}>{angler.busy && phase !== 'show' ? 'Thu cần' : 'Thôi câu'}</button>{open && <button class="angler-off" onClick={onBook}>Sổ cá</button>}</div>}
    {!card && <button ref={ring} class={`haul${held ? ' held' : ''}`} disabled={open ? !ready : phase === 'cast' || phase === 'land'} onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); press(); }} onPointerUp={() => lift()} onPointerCancel={() => lift(false)} onContextMenu={e => e.preventDefault()}><span>{held && ready ? 'Thả tay' : word}</span><kbd>Space</kbd></button>}
  </section>{card && <CatchCard game={game} api={api} id={id} angler={name} caught={card} basket={data?.room ?? 30} onCover={onCover} onClose={() => angler.seen()} />}</>;
}

/** Tension and the way that is left; read from the game with every frame, not through the page. */
function Strain({ game, held }: { game: Game; held: boolean }) {
  const bar = useRef<HTMLDivElement>(null), far = useRef<HTMLElement>(null), way = useRef<HTMLElement>(null), pulling = useRef(held); pulling.current = held;
  useEffect(() => {
    let frame = 0, shown = 0.3, click = 0; const draw = (now: number) => {
      const { tension, left, of } = game.angler.fight; shown += (tension - shown) * 0.35; const b = bar.current; if (b) { b.style.setProperty('--k', shown.toFixed(3)); b.dataset.state = shown > 0.78 ? 'tight' : shown < 0.12 ? 'loose' : 'good'; b.setAttribute('aria-valuenow', String(Math.round(shown * 100))); }
      if (far.current && of) far.current.textContent = `còn ${left.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`; way.current?.style.setProperty('--way', String(of ? Math.max(0, Math.min(1, 1 - left / of)) : 0)); if (pulling.current && now > click) { game.sound.ratchet(shown); click = now + 95 + 60 * shown; } frame = requestAnimationFrame(draw);
    }; frame = requestAnimationFrame(draw); return () => cancelAnimationFrame(frame);
  }, []);
  return <div class="line-gauge"><div class="gauge-head"><b>Độ căng dây</b><span ref={far} /></div><div ref={bar} class="strain" role="meter" aria-label="Độ căng của dây" aria-valuemin={0} aria-valuemax={100}><i /></div><i ref={way} class="way" aria-hidden="true" /></div>;
}

/** What was caught, with everything one can do about it. */
function CatchCard({ game, api, id, angler, caught: c, basket, onClose, onCover }: { game: Game; api: Api; id: string; angler: string; caught: CatchNews; basket: number; onClose: () => void; onCover: (bottom: number, right: number) => void }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), el = useRef<HTMLElement>(null); useLayer('catch', true, onClose, { outside: false }); useEffect(() => { onCover(innerHeight > innerWidth ? el.current!.offsetHeight + 16 : 0, 0); return () => onCover(0, 0); }, []); const run = async (what: () => Promise<string>) => { setBusy(true); try { setNote(await what()); } catch (e) { setNote((e as Error).message); } setBusy(false); };
  return <section ref={el} class={`catch r${c.rarity}`} aria-label="Cá vừa câu được"><Portrait game={game} code={c.code} name={c.name} large /><button class="shut" aria-label="Đóng" title="Đóng (Esc)" onClick={onClose}><Icon name="close" /></button><div class="catch-text"><p class="catch-tags">{c.first && <b>Loài mới</b>}{!c.first && c.record && <b>Kỷ lục mới</b>}<Stars n={c.rarity} /></p><h2>{c.name}</h2><p class="catch-size"><b>{longText(c.mm)}</b> <b>{heavyText(c.g)}</b> <span>{money(c.price)}</span></p><small>+{c.xp} điểm câu cá, cấp {c.level}. Giỏ {c.basket}/{basket}</small></div>
    {note && <p class="note" role="status">{note}</p>}<div class="row"><button class="primary" onClick={onClose}>Câu tiếp</button><button disabled={busy} onClick={() => void run(async () => { await api.boastFish(id, c.code); return 'Người ở gần đã nghe bạn khoe.'; })}>Khoe</button><button disabled={busy} onClick={() => void run(() => shareTrophy(game, c, angler))}>Gửi ảnh</button><button disabled={busy} onClick={() => void run(async () => { await api.releaseFish(id, [c.id]); onClose(); return ''; })}>Thả</button></div></section>;
}
