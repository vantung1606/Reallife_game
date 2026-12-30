import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api, type BusView, type FuelView } from '../net/api';
import { farStop, stationHeight, waitFor } from '../stations/plan';
import type { Target } from './map';
import { Primer } from './primer';
import { Empty, Failed, Loading } from './window/states';
import './stations.css';

interface Props { game: Game; api: Api; id: string; onGuide: (t: Target) => void; onChange: () => void; onClose: () => void }
const litres = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 }), km = (m: number) => `${(m / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`;
/** The tank as a column that fills. */
const Tank = ({ left, to, low }: { left: number; to: number; low: number }) => <div class={left <= low ? 'tank low' : 'tank'} role="img" aria-label={`Còn ${Math.round(left)}% bình`}><i class="plan" style={{ height: `${to}%` }} /><i style={{ height: `${left}%` }} /><b>{Math.round(left)}%</b></div>;

/** What is in the tank, and more of it: at a pump, or brought in a can when the car has run dry elsewhere. */
export function PetrolPage({ game, api, id, onGuide, onChange, onClose }: Props) {
  const [v, setV] = useState<FuelView | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [to, setTo] = useState(100), key = useRef(crypto.randomUUID()), load = () => api.fuel(id).then(setV, e => setError((e as Error).message));
  useEffect(() => { void load(); }, []); const filling = v?.car?.filling != null; useEffect(() => { const t = setInterval(() => void load(), filling ? 600 : 3000); return () => clearInterval(t); }, [filling]); if (!v) return error ? <Failed text={error} onRetry={() => { setError(''); void load(); }} /> : <Loading />;
  const c = v.car, lead = () => { const p = game.map.petrol; if (p) { onGuide({ label: p.name, position: { x: (p.bounds.x0 + p.bounds.x1) / 2, z: p.bounds.z1 + 1 }, id: 'petrol' }); onClose(); } }; if (!c) return <Empty>Bạn chưa có ô tô. Mua xe trong Quản lý, mục Xe. Xăng ở đây {money(v.perLitre)} một lít.</Empty>;
  const cost = (p: number) => Math.ceil(Math.max(0, p - c.left) / 100 * c.litres * v.perLitre), buy = async (can: boolean, p: number, price: number) => { setBusy(true); setError(''); try { setV(await api.refuel(id, p, price, can, key.current)); onChange(); game.sound.success(); } catch (e) { setError((e as Error).message); void load(); } key.current = crypto.randomUUID(); setBusy(false); };
  const steps = [25, 50, 75, 100].filter(p => p > c.left + 1), pick = steps.includes(to) ? to : 100, sum = cost(pick);
  return <div class="petrol"><Primer code="petrol" api={api} id={id} />{error && <p class="error" role="alert">{error}</p>}<div class="tank-row"><Tank left={c.left} to={filling ? c.filling! : c.atPump && steps.length ? pick : c.left} low={v.low} /><div><p><b>{litres(c.left / 100 * c.litres)} / {c.litres} lít</b></p><p>Chạy được khoảng {km(c.range)}</p>{c.left <= v.low && !filling && <p class="lack">{c.left < 0.1 ? 'Hết xăng, xe chỉ lết được chậm.' : 'Sắp hết xăng.'}</p>}</div></div>
    {filling ? <p role="status">Đang bơm, còn khoảng {Math.max(1, Math.ceil((c.filling! - c.left) / v.flow))} giây. Đừng nổ máy vội.</p> : !steps.length || c.left > 99 ? <p class="note">Bình đầy, chưa cần đổ.</p> : c.atPump ? <><div class="steps" role="radiogroup" aria-label="Đổ tới mức">{steps.map(p => <button key={p} role="radio" aria-checked={p === pick} aria-pressed={p === pick} onClick={() => setTo(p)}>{p === 100 ? 'Đầy bình' : `${p}%`}<small>{money(cost(p))}</small></button>)}</div><button class="primary wide" disabled={busy || !c.still} onClick={() => void buy(false, pick, sum)}>{c.still ? `Đổ ${litres((pick - c.left) / 100 * c.litres)} lít, ${money(sum)}` : 'Dừng hẳn xe đã'}</button></>
      : <><p>Lái xe tới sát cột bơm rồi bấm Đổ xăng. Đầy bình hết {money(cost(100))}.</p><button class="primary wide" onClick={lead}>Chỉ đường tới trạm xăng</button>{c.left < v.low && <button class="wide" disabled={busy} onClick={() => void buy(true, 0, v.can)}>Gọi người mang xăng tới, {money(v.can)}<small>Thêm {v.canFills}% bình, tại chỗ xe đang đứng</small></button>}</>}</div>;
}

/** The timetable, counted down from the clock of the server. */
export function BusPage({ game, api, id, start, onGuide, onClose }: Props & { /** The number of a line whose bay was chosen. */ start: number }) {
  const [v, setV] = useState<(BusView & { skew: number }) | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(''), [, tick] = useState(0), plan = game.map.bus;
  useEffect(() => { api.buses().then(q => { const l = plan?.lines[0], now = Date.now() / 1000; setV({ ...q, skew: l ? waitFor(l, q.every, now) - q.lines[0].wait : 0 }); }, e => setError((e as Error).message)); const t = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(t); }, []);
  if (!plan) return <Empty>Thành phố này chưa có xe buýt.</Empty>; if (!v) return error ? <Failed text={error} /> : <Loading />; const { x, z } = game.player, home = !game.room && stationHeight([plan], x, z) !== null, far = game.room ? undefined : farStop(plan, x, z, plan.near), wait = (i: number) => waitFor(plan.lines[i], plan.every, Date.now() / 1000 + v.skew);
  const board = async (code: string) => { setBusy(code); setError(''); try { await api.boardBus(id, code); onClose(); } catch (e) { setError((e as Error).message); } setBusy(''); }, lead = (label: string, at: { x: number; z: number }, place?: string) => { onGuide({ label, position: at, id: place }); onClose(); };
  const lines = plan.lines.map((l, i) => ({ l, i })).filter(({ l }) => !far || l === far).sort((a, b) => (a.i === start ? -1 : b.i === start ? 1 : 0)), near = [...plan.lines].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0], hall = { x: (plan.hall.x0 + plan.hall.x1) / 2, z: plan.hall.z0 - 1.5 }, toHall = Math.hypot(hall.x - x, hall.z - z), toStop = Math.hypot(near.x - x, near.z - z);
  return <div class="buses"><Primer code="bus" api={api} id={id} />{error && <p class="error" role="alert">{error}</p>}<p>{home ? 'Chọn tuyến, đứng chờ trong bến. Xe chạy mới trả tiền vé.' : far ? `Trạm ${far.name}. Xe đưa bạn về ${plan.name}.` : `Xe ${plan.every} giây một chuyến, rẻ hơn taxi. Lên xe ở bến hoặc ở trạm.`}</p>
    <ul class="rows">{lines.map(({ l, i }) => { const w = wait(i); return <li key={l.code}><i class="line" style={{ background: `#${l.paint.toString(16).padStart(6, '0')}` }} aria-hidden="true" /><span>{far ? `Về ${plan.name}` : l.name}<small>{far ? `chạy sau ${Math.ceil(w)} giây` : `${l.about}. Chạy sau ${Math.ceil(w)} giây`}</small></span>{home || far ? <button class={i === start || far ? 'primary' : undefined} disabled={!!busy} onClick={() => void board(l.code)}>{money(l.fare)}</button> : <b>{money(l.fare)}</b>}</li>; })}</ul>
    {!home && !far && <div class="row"><button class="primary" onClick={() => lead(plan.name, hall, 'bus')}>Tới {plan.name}, {Math.round(toHall)} m</button><button onClick={() => lead(`Trạm xe buýt ${near.name}`, { x: near.x + 1.3, z: near.z })}>Trạm {near.name}, {Math.round(toStop)} m</button></div>}</div>;
}
/** While somebody waits for a bus, and the screen on the way. */
export function BusNote({ game, api, id }: { game: Game; api: Api; id: string }) {
  const [bus, setBus] = useState(game.bus), [, tick] = useState(0); useEffect(() => game.on('bus', setBus), []); useEffect(() => { if (!bus) return; const t = setInterval(() => tick(n => n + 1), 250); return () => clearInterval(t); }, [!!bus]); if (!bus) return null; const left = Math.max(0, Math.ceil(bus.at - performance.now() / 1000));
  return <div class="bus-note" role="status"><span class="bus-dot" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4h14v13H5zM5 11h14M8 17v2.500M16 17v2.500M8 14h.01M16 14h.01" /></svg></span><p><b>Xe đi {bus.to}</b><span>{left > 0 ? `Còn ${left}s · đứng chờ tại trạm` : 'Xe đang vào bến'}</span></p><button type="button" onClick={() => void api.boardBus(id, null).catch(() => {})}>Thôi</button></div>;
}
