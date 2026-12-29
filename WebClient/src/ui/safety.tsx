import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api, type Emergency } from '../net/api';
import type { Incident, Service } from '../world/trouble';
import { placeName } from '../world/types';
import { BUILDING_NAMES } from './labels';
import type { Target } from './map';
import { Icon, type IconName } from './mobile/icons';

export const SERVICES: Record<Service, { number: string; name: string; comes: string; about: string; icon: IconName; kind: string }> = {
  police: { number: '113', name: 'Công an', comes: 'Công an đang tới', about: 'Cướp giật, cãi nhau, đánh nhau', icon: 'shield', kind: 'police' },
  fire: { number: '114', name: 'Cứu hỏa', comes: 'Lính cứu hỏa đang tới', about: 'Cháy, khói lạ', icon: 'flame', kind: 'fire_station' },
  ambulance: { number: '115', name: 'Cấp cứu', comes: 'Bác sĩ đang tới', about: 'Người ngất, bị thương', icon: 'cross', kind: 'hospital' }
};
/** As Trouble.Sight on the server: how near one has to be to report something. */
const SIGHT = 60, HEARD = 95;
const metres = (game: Game, i: { x: number; z: number }) => Math.hypot(i.x - game.player.x, i.z - game.player.z), near = (d: number) => `${Math.max(5, Math.round(d / 5) * 5)} m`;
/** The incidents around the player, nearest first; looked at again every second, because people walk. */
function useIncidents(game: Game) { const [, tick] = useState(0); useEffect(() => { const again = () => tick(n => n + 1), off = game.on('incidents', again), t = setInterval(again, 1000); return () => { off(); clearInterval(t); }; }, []); return game.incidents.map(i => ({ ...i, away: metres(game, i) })).sort((a, b) => a.away - b.away); }
const way = (i: Incident): Target => ({ label: i.title, position: { x: i.x, z: i.z }, exact: true });

/** A line near something that happens: what it is, and the number to call. */
export function Alarm({ game, api, id, onGuide }: { game: Game; api: Api; id: string; onGuide: (t: Target) => void }) {
  const list = useIncidents(game), [hidden, setHidden] = useState(0), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ id: number; text: string } | null>(null);
  const i = list.find(q => q.away < HEARD && q.id !== hidden); if (!i || game.room || game.car) return null; const s = SERVICES[i.service], close = i.away < SIGHT;
  const call = async () => { setBusy(true); try { setSaid({ id: i.id, text: (await api.callHelp(id, i.service)).text }); } catch (e) { setSaid({ id: i.id, text: (e as Error).message }); } setBusy(false); };
  return <div class="alarm-pill" role="alert">
    <span class={`alarm-dot ${i.service}`} aria-hidden="true"><Icon name={s.icon} /></span>
    <span class="alarm-text">
      <b>{i.state === 'over' ? 'Xong rồi' : i.title}</b>
      <small>{i.state === 'over' ? i.text : i.state === 'open' ? (said?.id === i.id ? said.text : near(i.away)) : i.state === 'coming' ? s.comes : 'Đang xử lý'}</small>
    </span>
    {i.state === 'open' && (close ? <button type="button" class="alarm-act call" disabled={busy} onClick={() => void call()}>Gọi {s.number}</button> : <button type="button" class="alarm-act" onClick={() => onGuide(way(i))}>Xem</button>)}
    <button type="button" class="alarm-x" aria-label="Đóng tin" onClick={() => setHidden(i.id)}>×</button>
  </div>;
}

/** The three numbers, what happens nearby, and what happened today. */
export function EmergencyPage({ game, api, id, onGuide, onClose }: { game: Game; api: Api; id: string; onGuide: (t: Target) => void; onClose: () => void }) {
  const list = useIncidents(game).filter(i => i.state !== 'over'), [view, setView] = useState<Emergency | null>(null), [answer, setAnswer] = useState<{ service: Service; text: string; bad: boolean } | null>(null), [busy, setBusy] = useState(false), load = () => api.emergency(id).then(setView, () => {}); useEffect(() => { void load(); }, []);
  const call = async (service: Service) => { setBusy(true); try { const r = await api.callHelp(id, service); setAnswer({ service, text: r.text, bad: r.outcome === 'warning' || r.outcome === 'fined' }); } catch (e) { setAnswer({ service, text: (e as Error).message, bad: true }); } setBusy(false); void load(); };
  const nearest = (service: Service) => { const s = SERVICES[service], p = game.player, at = game.map.lots.filter(l => l.kind === s.kind && l.building).map(l => { const f = l.building!.footprint; return { label: placeName(l) ?? BUILDING_NAMES[l.building!.style], position: { x: (f.x0 + f.x1) / 2, z: l.building!.facing > 0 ? f.z1 + 1.5 : f.z0 - 1.5 } }; }).sort((a, b) => Math.hypot(a.position.x - p.x, a.position.z - p.z) - Math.hypot(b.position.x - p.x, b.position.z - p.z))[0]; if (at) { onGuide(at); onClose(); } };
  return <div class="sos">
    <ul class="numbers">{(Object.keys(SERVICES) as Service[]).map(k => { const s = SERVICES[k]; return <li key={k} class={k}><button class="dial" disabled={busy} onClick={() => void call(k)} aria-label={`Gọi ${s.number}, ${s.name}`}><Icon name={s.icon} /><b>{s.number}</b><span>{s.name}</span></button><small>{s.about}</small><button class="plain" onClick={() => nearest(k)}>Chỉ đường tới nơi</button></li>; })}</ul>
    {answer && <p class={answer.bad ? 'reply bad' : 'reply'} role="status"><b>{SERVICES[answer.service].number}:</b> {answer.text}</p>}
    <h3>Quanh bạn lúc này</h3>{list.length ? <ul class="rows">{list.map(i => <li key={i.id}><span>{i.title}<small>{near(i.away)}, {i.state === 'open' ? `cần gọi ${SERVICES[i.service].number}` : i.state === 'coming' ? SERVICES[i.service].comes.toLowerCase() : 'đang xử lý'}</small></span><button onClick={() => { onGuide(way(i)); onClose(); }}>Tới xem</button></li>)}</ul> : <p>Yên ổn. Khi có chuyện, trên phố sẽ hiện biển đỏ và có người kêu cứu.</p>}
    <p class="note">Báo đúng: thưởng {money(view?.thanks ?? 6000)} và 1 uy tín. Báo giả lần đầu bị nhắc, lần sau phạt {money(view?.fine ?? 10000)}.{view && view.helped > 0 && ` Bạn đã giúp ${view.helped} vụ.`}</p>
    {view && view.recent.length > 0 && <><h3>Trong thành phố hôm nay</h3><ul class="rows">{view.recent.map(r => <li key={r.createdAt}><span>{r.about}<small>{new Date(r.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, {r.status === 'resolved' ? 'đã xong' : r.status === 'responding' ? 'đang xử lý' : 'chưa ai tới'}{r.mine && ', bạn đã gọi giúp'}</small></span></li>)}</ul></>}
  </div>;
}
