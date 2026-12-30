import { useEffect, useRef, useState } from 'preact/hooks';
import type { CityNews } from '../net/socket';
import type { Game } from '../game/game';
import { money, type Api, type CityEventView } from '../net/api';
import type { FestivalInfo } from '../world/festival';
import type { Target } from './map';
import { Icon } from './mobile/icons';
import { Loading } from './window/states';

const ICONS: Record<FestivalInfo['kind'], string> = { music: 'M9 18V6l10-2v11M9 18a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 9 18M19 15a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 19 15', market: 'M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9h16M9 14h6', cleanup: 'M6 8h12l-1 12H7zM4 8h16M10 8V5h4v3M10 12v5M14 12v5' };
const wait = (s: number) => (s < 90 ? `${Math.max(0, Math.round(s))} giây` : s < 5400 ? `${Math.round(s / 60)} phút` : `${Math.floor(s / 3600)} giờ ${Math.round(s % 3600 / 60)} phút`);
function useFestival(game: Game) { const [f, setF] = useState(game.festival), [, tick] = useState(0); useEffect(() => { const off = game.on('festival', setF), t = setInterval(() => tick(n => n + 1), 1000); return () => { off(); clearInterval(t); }; }, []); return { f, passed: (performance.now() - game.festivalAt) / 1000 }; }
const way = (e: FestivalInfo): Target => ({ label: e.title, position: { x: e.place!.gx, z: e.place!.gz }, exact: true });

/** What the city has on, now and next. */
export function Festivals({ game, api, onGuide, onClose }: { game: Game; api?: Api; onGuide: (t: Target) => void; onClose: () => void }) {
  const { f, passed } = useFestival(game);
  const [cityEvents, setCityEvents] = useState<CityEventView[]>([]);
  useEffect(() => { if (!api) return; let gone = false; api.cityEvents().then(rows => { if (!gone) setCityEvents(rows); }, () => {}); return () => { gone = true; }; }, [api]);
  if (!f) return <Loading />;
  const go = (e: FestivalInfo) => { onGuide(way(e)); onClose(); };
  return <>{f.now ? <section class="tonight"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[f.now.kind]} /></svg><div><h3>{f.now.title}</h3><p>{f.now.about}</p>{f.now.place && <p>{f.now.place.address}</p>}<p><b>{f.paused ? 'Trời mưa, tạm nghỉ tới khi tạnh.' : `Còn ${wait(f.now.seconds - passed)}`}</b>{f.now.kind === 'cleanup' && !f.paused && `, còn ${game.litterLeft} món rác`}</p>{f.now.place && <button class="primary" onClick={() => go(f.now!)}>Chỉ đường</button>}</div></section> : <p>Lúc này chưa có sự kiện nào.</p>}
    {cityEvents.length > 0 && <><h3>Thông báo từ thành phố</h3><ul class="rows coming">{cityEvents.map(ev => <li key={ev.id}><span>{ev.title}{ev.description && <small>{ev.description}</small>}</span><b>{ev.live ? 'Đang diễn ra' : new Date(ev.startsAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</b></li>)}</ul></>}
    <h3>Sắp tới</h3><ul class="rows coming">{f.next.map(e => <li key={e.kind + e.seconds}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[e.kind]} /></svg><span>{e.title}<small>{e.place?.address ?? 'Mọi cửa hàng của thành phố'}</small></span><b>{wait(e.seconds - passed)}</b></li>)}</ul></>;
}

const FEAST = 'M4 11h16v9H4zM3 7.500h18V11H3zM12 7.500V20M12 7.500C9 7.500 7.500 6 7.500 4.800S9 3 10 4s2 3.500 2 3.500M12 7.500c3 0 4.500-1.500 4.500-2.700S15 3 14 4s-2 3.500-2 3.500';
/** The feast of the real calendar and its present of the day. onClose: null where it stays, on the page of events. */
export function FeastCard({ game, api, id, onChange, onClose }: { game: Game; api: Api; id: string; onChange: () => void; onClose?: () => void }) {
  const [f, setF] = useState(game.feast), [busy, setBusy] = useState(false), [error, setError] = useState(''); useEffect(() => game.on('feast', setF), []); if (!f) return null;
  const take = async () => { setBusy(true); setError(''); try { game.celebrates(await api.takeGift(id)); onChange(); } catch (e) { setError((e as Error).message); } setBusy(false); };
  return <section class="tonight feast"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={FEAST} /></svg><div><h3>{f.name}</h3><p>{f.wish} Phố treo đèn lồng, từ 19 giờ trong thành phố có pháo hoa trên công viên lớn.</p>{error && <p class="error" role="alert">{error}</p>}<div class="row">{f.taken ? <p role="status">Bạn đã nhận quà hôm nay. {f.last > new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10) ? 'Mai lại có nữa.' : ''}</p> : <button class="primary" disabled={busy} onClick={() => void take()}>Nhận quà {money(f.gift)}</button>}{onClose && <button onClick={onClose}>{f.taken ? 'Đóng' : 'Để sau'}</button>}</div></div></section>;
}
/** Asks once whether there is a feast, and shows it once a day. */
export function FeastNews({ game, api, id, quiet, onChange }: { game: Game; api: Api; id: string; quiet: boolean; onChange: () => void }) {
  const [open, setOpen] = useState(false); useEffect(() => { let gone = false; api.holiday(id).then(f => { if (gone || !f) return; game.celebrates(f); const key = 'realm.feast', day = new Date().toDateString(); try { if (f.taken || localStorage.getItem(key) === day) return; localStorage.setItem(key, day); } catch { /* shown every time then */ } setOpen(true); }, () => {}); return () => { gone = true; }; }, [id]);
  return open && !quiet ? <div class="feast-news" role="dialog" aria-label="Ngày lễ"><FeastCard game={game} api={api} id={id} onChange={onChange} onClose={() => setOpen(false)} /></div> : null;
}

/** News of the city takes one small line: a tap on it shows the way, the cross puts it away. */
const Brief = ({ text, onGo, onClose }: { text: string; onGo?: () => void; onClose: () => void }) => <div class="news brief" role="status">{onGo ? <button class="go" title="Chỉ đường" aria-label={`${text}. Chỉ đường`} onClick={onGo}><Icon name="pin" /><span>{text}</span></button> : <span>{text}</span>}<button class="shut" aria-label="Đóng tin" onClick={onClose}>×</button></div>;

/** Tells once that something has begun. */
export function FestivalNews({ game, guided, onGuide }: { game: Game; /** The label the guide shows the way to. */ guided?: string; onGuide: (t: Target) => void }) {
  const [e, setE] = useState<FestivalInfo | null>(null), [told, setTold] = useState(''); useEffect(() => game.on('festival', f => { const now = f.paused ? null : f.now; setE(now); }), []);
  useEffect(() => { if (!e) return; const t = setTimeout(() => setTold(e.kind), 12000); return () => clearTimeout(t); }, [e]); useEffect(() => { if (!e) setTold(''); }, [e]);
  // Whoever is on the way or already there needs no invitation.
  useEffect(() => { if (e && (guided === e.title || e.place && Math.hypot(game.player.x - e.place.gx, game.player.z - e.place.gz) < 45)) setTold(e.kind); }, [e, guided]);
  if (!e || told === e.kind) return null;
  return <Brief text={`${e.title} vừa bắt đầu`} onGo={e.place ? () => { onGuide(way(e)); setTold(e.kind); } : undefined} onClose={() => setTold(e.kind)} />;
}

/** Seconds a line about building work stays, and the quiet time after it. Everything can be read again under the bell. */
const SHOWN = 6, QUIET = 75;
/** A line when the city starts or finishes a building. */
export function BuildingNews({ game, onGuide }: { game: Game; onGuide: (t: Target) => void }) {
  const [news, setNews] = useState<CityNews | null>(null), last = useRef(-1e9);
  useEffect(() => game.on('city', n => { const now = performance.now() / 1000; if (!n || now - last.current < SHOWN + QUIET) return; last.current = now; setNews(n); }), []); useEffect(() => { if (!news) return; const t = setTimeout(() => setNews(null), SHOWN * 1000); return () => clearTimeout(t); }, [news]);
  if (!news) return null;
  // What was built and where; the rest of the story is under the bell.
  return <Brief text={news.text.split('. ')[0].replace(/ \d+ tầng|\.$/g, '')} onGo={() => { onGuide({ label: news.label, position: { x: news.x, z: news.z } }); setNews(null); }} onClose={() => setNews(null)} />;
}
