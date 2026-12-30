import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { type Api, type Go, money, type SeasonsView, type SeasonTradeView, type SeasonView, type Wallet } from '../../net/api';
import { hasAura } from '../../people/effects';
import { FeastCard, Festivals } from '../events';
import { shortCash } from '../game-hud';
import type { Target } from '../map';
import { Failed, Loading } from '../window/states';
import { Art, type ArtName, badgeOf } from './art';
import { celebrate, type Prize, Stage, type StageTab } from './stage';

/** Something in the hub of events waits to be taken. */
export const waitingIn = (v: SeasonsView | null) => (v ? (v.login.taken ? 0 : 1) + v.seasons.filter(s => s.open).reduce((n, s) => n + s.tasks.filter(t => !t.claimed && t.value >= t.goal).length, 0) : 0);
/** The badges, gifts and vouchers of one character; asked again now and then while playing. */
export function useSeasons(api: Api, id: string) {
  const [view, setView] = useState<SeasonsView | null>(null), [error, setError] = useState(''), load = () => api.seasons(id).then(v => { setView(v); setError(''); }, e => setError((e as Error).message)); useEffect(() => { void load(); const t = setInterval(() => { if (!document.hidden) void load(); }, 90_000); return () => clearInterval(t); }, [id]); return { view, error, load };
}
export type Seasons = ReturnType<typeof useSeasons>;
const day = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7), left = (until: string) => { const m = Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 60_000)); return m >= 60 ? `${Math.floor(m / 60)} giờ` : `${m} phút`; }, inCents = (code: string) => code.endsWith('_wage') || code.endsWith('_save');
export const Meter = ({ part }: { part: number }) => <i class="st-meter"><i style={{ transform: `scaleX(${Math.min(1, part)})` }} /></i>;
const TASK_ART: Record<string, ArtName> = { shift: 'coin', talk: 'paw', meal: 'food', wage: 'coin', save: 'gem', deliver: 'moto', fest: 'music', piece: 'bed' };

export function EventHub({ game, api, id, seasons, wallet, gems, start, onGo, onWardrobe, onBag, onChange, onGuide, onClose }: { game: Game; api: Api; id: string; seasons: Seasons; wallet: Wallet | null; gems: number | null; start?: string; onGo: (g: Go) => void; onWardrobe: () => void; onBag: () => void; onChange: () => void; onGuide: (t: Target) => void; onClose: () => void }) {
  const { view, error, load } = seasons, [tab, setTab] = useState(start ?? ''), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), [ask, setAsk] = useState<SeasonTradeView | null>(null); useEffect(() => { void load(); }, []); useEffect(() => { setAsk(null); setWrong(''); }, [tab]);
  const now = tab || (view && !view.login.taken ? 'login' : view?.seasons.find(s => s.open)?.code ?? 'login'), season = view?.seasons.find(s => s.code === now);
  const act = async (run: () => Promise<void>) => { setBusy(true); setWrong(''); try { await run(); onChange(); await load(); } catch (e) { setWrong((e as Error).message); await load(); } setBusy(false); };
  const tabs: StageTab<string>[] = [{ key: 'login', name: 'Điểm danh', art: 'calendar', dot: !!view && !view.login.taken }, ...(view?.seasons ?? []).map(s => ({ key: s.code, name: s.name, art: badgeOf(s.code), dot: s.open && s.tasks.some(t => !t.claimed && t.value >= t.goal) })), { key: 'city', name: 'Hội phố', art: 'music' as const }];
  const take = () => act(async () => { setTab('login'); const g = await api.takeLogin(id); celebrate('Quà hôm nay', [...(g.cash ? [{ art: 'coin' as const, text: money(g.cash) }] : []), ...(g.gems ? [{ art: 'gem' as const, text: `${g.gems} kim cương` }] : [])]); });
  const trade = (s: SeasonView, t: SeasonTradeView) => act(async () => { await api.tradeSeason(id, s.code, t.code, t.badges); setAsk(null); celebrate(t.name, prizesOf(t)); });
  return <Stage id="events" title="Sự kiện" tone={now.startsWith('snow') ? 'snow' : now.startsWith('tet') ? 'tet' : now === 'login' ? 'rose' : 'mint'} tabs={tabs} tab={now} onTab={setTab} onClose={onClose} cash={wallet?.balance} gems={gems} badge={season ? { art: badgeOf(season.code), n: season.balance } : null}>
    {wrong && <p class="st-wrong" role="alert">{wrong}</p>}
    {!view ? error ? <Failed text={error} /> : <Loading /> : now === 'login' ? <Login view={view} busy={busy} onTake={() => void take()} /> : now === 'city' ? <div class="st-plain page"><FeastCard game={game} api={api} id={id} onChange={onChange} /><Festivals game={game} api={api} onGuide={onGuide} onClose={onClose} /></div>
      : season && <SeasonPage s={season} ends={view.dayEnds} busy={busy} onClaim={t => void act(async () => { const n = await api.claimSeason(id, season.code, t.code); celebrate(t.name, [{ art: badgeOf(season.code), text: `+${n} ${season.badge}` }]); })} onGo={g => onGo(g as Go)} onPick={setAsk} />}
    {ask && season && <div class="st-ask" role="dialog" aria-label={ask.name} onClick={e => { if (e.target === e.currentTarget) setAsk(null); }}><div class="st-sheet"><Pictures t={ask} size={92} /><h3>{ask.name}</h3>{ask.codes.some(hasAura) && <span class="st-glow">Có hiệu ứng quanh người</span>}{ask.kind === 'car' && <small>Phiếu xe vào túi đồ, chọn màu rồi nhận xe.</small>}
      <div class="row">{ask.taken >= ask.most ? <button type="button" class="primary" onClick={ask.kind === 'car' ? onBag : ask.kind === 'wear' ? onWardrobe : () => setAsk(null)}>{ask.kind === 'car' ? 'Mở túi đồ' : ask.kind === 'wear' ? 'Mặc thử' : 'Đã đổi hết'}</button> : <button type="button" class="primary" disabled={busy || season.balance < ask.badges} onClick={() => void trade(season, ask)}><Art name={badgeOf(season.code)} size={24} />{season.balance < ask.badges ? `Còn thiếu ${ask.badges - season.balance}` : `Đổi ${ask.badges}`}</button>}<button type="button" onClick={() => setAsk(null)}>Thôi</button></div></div></div>}
  </Stage>;
}
const prizesOf = (t: SeasonTradeView): Prize[] => (t.kind === 'wear' ? t.codes.map((c, i) => ({ wear: c, text: i ? '' : t.name })) : [t.kind === 'car' ? { wear: `ride-${t.codes[0]}`, text: t.name } : { art: t.kind === 'gems' ? 'gem' : 'coin', text: t.name }]);
const Pictures = ({ t, size }: { t: SeasonTradeView; size: number }) => <span class={`st-pics n${t.kind === 'wear' ? t.codes.length : 1}`}>{t.kind === 'wear' ? t.codes.map(c => <img key={c} src={`/assets/chibi/small/${c}.webp`} width={size} height={size} alt="" />) : t.kind === 'car' ? <img src={`/assets/chibi/small/ride-${t.codes[0]}.webp`} width={size} height={size} alt="" /> : <Art name={t.kind === 'gems' ? 'gem' : 'coin'} size={size * 0.7} />}</span>;

function Login({ view, busy, onTake }: { view: SeasonsView; busy: boolean; onTake: () => void }) {
  const { login: l } = view;
  return <div class="st-login"><p class="st-lead">{l.taken ? `Đã điểm danh. Quà mới sau ${left(view.dayEnds)}.` : 'Hôm nay có quà cho bạn!'}</p><ol>{l.gifts.map((g, k) => { const got = k < l.step || l.taken && k === l.step, now = !l.taken && k === l.step; return <li key={k} class={`${got ? 'got' : ''}${now ? ' now' : ''}${k === l.gifts.length - 1 ? ' grand' : ''}`}><button type="button" disabled={!now || busy} aria-label={`Ngày ${k + 1}: ${[g.cash && money(g.cash), g.gems && `${g.gems} kim cương`].filter(Boolean).join(' và ')}${got ? ', đã nhận' : ''}`} onClick={onTake}><small>Ngày {k + 1}</small><span>{g.cash > 0 && <i><Art name="coin" size={44} /><b>{shortCash(g.cash)}</b></i>}{g.gems > 0 && <i><Art name="gem" size={44} /><b>{g.gems}</b></i>}</span>{got && <em><Art name="check" size={34} /></em>}</button></li>; })}</ol>
    {!l.taken && <button type="button" class="primary st-big" disabled={busy} onClick={onTake}>Nhận quà</button>}<small class="st-foot">Lỡ một ngày không mất gì, lần sau nhận tiếp.</small></div>;
}
function SeasonPage({ s, ends, busy, onClaim, onGo, onPick }: { s: SeasonView; ends: string; busy: boolean; onClaim: (t: SeasonView['tasks'][number]) => void; onGo: (g: string) => void; onPick: (t: SeasonTradeView) => void }) {
  const badge = badgeOf(s.code), order = [...s.tasks].sort((a, b) => +a.claimed - +b.claimed || +(b.value >= b.goal) - +(a.value >= a.goal));
  return <div class="st-season"><header><Art name={badge} size={58} /><div><h3>{s.name}</h3><p>{s.open ? `Đến hết ${day(s.last)}` : `Bắt đầu ${day(s.from)}, xem trước quà bên dưới`}</p></div></header>
    <h4>Đổi {s.badge.toLowerCase()} lấy quà</h4><ul class="st-tiles">{s.trades.map(t => { const gone = t.taken >= t.most; return <li key={t.code}><button type="button" class={`st-tile${gone ? ' gone' : ''}${t.kind === 'car' && t.badges > 800 ? ' rare' : ''}`} disabled={!s.open} aria-label={`${t.name}, ${t.badges} ${s.badge}${gone ? ', đã đổi' : ''}`} onClick={() => onPick(t)}><Pictures t={t} size={76} /><b>{t.name}</b><span class="st-price">{gone ? 'Đã đổi' : <><Art name={badge} size={20} />{t.badges}</>}</span>{t.codes.some(hasAura) && <i class="st-flag">Hiệu ứng</i>}</button></li>; })}</ul>
    {s.open && <><h4>Nhiệm vụ <small>việc hằng ngày đổi sau {left(ends)}</small></h4><ul class="st-tasks">{order.map(t => { const done = t.value >= t.goal, n = (v: number) => (inCents(t.code) ? Math.floor(v / 100) : v).toLocaleString('vi-VN'); return <li key={t.code} class={t.claimed ? 'claimed' : done ? 'done' : ''}><Art name={TASK_ART[t.code.slice(2)] ?? 'gift'} size={40} /><div><b>{t.name}</b><Meter part={t.value / t.goal} /><small>{t.daily ? 'Hôm nay' : 'Cả mùa'} {n(Math.min(t.value, t.goal))}/{n(t.goal)}</small></div>{t.claimed ? <Art name="check" size={34} /> : <button type="button" class={done ? 'primary' : ''} disabled={busy} aria-label={done ? `Nhận ${t.badges} ${s.badge}: ${t.name}` : `Đi làm: ${t.name}`} onClick={() => (done ? onClaim(t) : onGo(t.go))}><Art name={badge} size={22} />{t.badges}<span>{done ? 'Nhận' : 'Đi'}</span></button>}</li>; })}</ul></>}
  </div>;
}
