import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { OWNER_COLORS, OWNER_NAMES, RAMP, ZONE_COLORS, type Layer, type PlanSession } from '../city/planner';
import type { Problem, ZoneRule } from '../city/rules';
import { typeOf } from '../city/rules';
import type { Game } from '../game/game';
import { money, type Api, type CityView, type Estate, type ProposalView, type WardView } from '../net/api';
import type { Lot } from '../world/types';
import { LineChart } from './chart';
import { ZONES } from './labels';

type Tab = 'lot' | 'ward' | 'votes' | 'growth';
const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'lot', name: 'Lô đất', icon: 'M4 8l8-4 8 4-8 4zM4 8v8l8 4 8-4V8M12 12v8' }, { id: 'ward', name: 'Khu phố', icon: 'M4 20V9l5-3v14M9 20V4l6 3v13M15 20v-9l5 2v7M3 20h18' },
  { id: 'votes', name: 'Đề xuất', icon: 'M5 4h14v11H9l-4 4zM8.500 9.500l2 2 4-4' }, { id: 'growth', name: 'Thành phố', icon: 'M4 19h16M6 16l4-5 3 3 5-7M18 7h-3M18 7v3' }
];
const LAYERS: [Layer, string][] = [['none', 'Thực tế'], ['zone', 'Phân khu'], ['owner', 'Chủ đất'], ['price', 'Giá đất'], ['quality', 'Chất lượng sống'], ['service', 'Hạ tầng'], ['work', 'Công trình']];
export const SERVICES: Record<string, string> = { power: 'Điện', water: 'Nước sạch', drainage: 'Thoát nước', waste: 'Thu gom rác', internet: 'Internet', lighting: 'Chiếu sáng', park: 'Cây xanh', school: 'Trường học', hospital: 'Bệnh viện' };
const NETWORKS = ['power', 'water', 'drainage', 'waste', 'internet', 'lighting'], RANKS: Record<CityView['me']['rank'], string> = { resident: 'Cư dân', investor: 'Nhà đầu tư', developer: 'Nhà phát triển đô thị', manager: 'Quản lý thành phố' };
const STATUS: Record<string, string> = { accepted: 'Đã thông qua', rejected: 'Không được thông qua', vetoed: 'Đã bị bác', failed: 'Không thực hiện được' };
const percent = (v: number) => `${Math.round(v * 100)}%`, count = (v: number) => v.toLocaleString('vi-VN'), cityMoney = (cents: number) => `${Math.round(cents / 100).toLocaleString('vi-VN')} RC`;
const left = (seconds: number) => (seconds >= 60 ? `${Math.ceil(seconds / 60)} phút` : `${Math.max(0, Math.ceil(seconds))} giây`);
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
function explain(problem: Problem, zone: ZoneRule, s: PlanSession): string {
  const t = s.plan!.type; switch (problem) {
    case 'zone': return 'Phân khu này không cho xây loại công trình đó.'; case 'floors': return `${t.name} có từ ${t.minFloors} đến ${t.maxFloors} tầng.`; case 'height': return `Phân khu này chỉ cho tối đa ${zone.maxFloors} tầng.`;
    case 'size': return `${t.name} cần ít nhất ${t.minWidth} × ${t.minDepth} m. Lô này có thể quá hẹp.`; case 'bounds': return 'Phải chừa ít nhất 3 m trước mặt đường, 2 m hai bên và phía sau.'; case 'street': return 'Quá xa mặt đường. Cửa chính phải cách ranh đất trước không quá 16 m.';
    case 'coverage': return `Công trình chỉ được phủ tối đa ${zone.coverage}% lô đất.`; case 'road': return 'Công trình lớn thế này cần đường rộng từ 10 m trở lên.';
  }
}

/** The planning table: the whole city from above, what every plot is, what may be built, and what people want to change. */
export function CityMode({ game, api, id, balance, start, onMoney, onGuide, onClose }: { game: Game; api: Api; id: string; balance: number; start: string | null; onMoney: () => void; onGuide: (l: Lot) => void; onClose: () => void }) {
  const [s, setSession] = useState<PlanSession | null>(null), [, draw] = useReducer((n: number) => n + 1, 0), [tab, setTab] = useState<Tab>('lot'), [error, setError] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), panel = useRef<HTMLDivElement>(null), top = useRef<HTMLElement>(null), live = useRef<PlanSession | null>(null);
  const load = async () => { const [city, rows] = await Promise.all([api.city(id), api.lots()]); live.current?.receive(city, rows); };
  useEffect(() => {
    const session = game.startPlanning(); if (!session) { setError(game.car ? 'Hãy xuống xe trước.' : 'Chưa mở được bản đồ quy hoạch.'); return; } live.current = session; session.onChange = () => draw(0); setSession(session); if (start) session.choose(game.map.lots.find(l => l.parcelId === start) ?? null);
    let timer = 0; load().catch(e => setError((e as Error).message)); const off = [game.on('city', () => { clearTimeout(timer); timer = window.setTimeout(() => void load().catch(() => {}), 500); }), game.on('key', c => { const q = live.current; if (c === 'Escape' && q) { if (q.plan) q.cancel(); else onClose(); } else if (c === 'KeyR') q?.turn(); })];
    return () => { live.current = null; clearTimeout(timer); off.forEach(f => f()); game.stopPlanning(); };
  }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 7000); return () => clearTimeout(t); }, [note]); const chosen = s?.lot?.code, drafting = !!s?.plan; useEffect(() => { if (drafting) setNote(''); }, [drafting]); useEffect(() => { if (chosen) setTab('lot'); setError(''); }, [chosen]);
  useEffect(() => { const e = panel.current; if (!e) return; const fit = () => { const r = e.getBoundingClientRect(), wide = r.height > innerHeight * 0.75; game.coverScreen(wide ? innerWidth - r.left : 0, wide ? 0 : innerHeight - r.top, wide ? 0 : top.current?.getBoundingClientRect().bottom ?? 0); }, o = new ResizeObserver(fit); o.observe(e); addEventListener('resize', fit); fit(); return () => { o.disconnect(); removeEventListener('resize', fit); game.coverScreen(0, 0); }; }, [!!s]);
  if (!s) return <section class="build loading"><p>{error || 'Đang mở bản đồ quy hoạch…'}</p>{error && <button onClick={onClose}>Đóng</button>}</section>;
  const act = async (work: () => Promise<unknown>, done: string) => { setBusy(true); setError(''); try { await work(); setNote(done); onMoney(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); await load().catch(() => {}); } }, city = s.city;
  const common = { s, city: city!, api, id, busy, balance, act, onGuide };
  return <section class="build townplan" aria-label="Quy hoạch thành phố">
    <header ref={top}><button class="exit" onClick={onClose} aria-label="Thoát quy hoạch"><Icon d="M6 6l12 12M18 6 6 18" /></button><div class="seg" role="group" aria-label="Góc nhìn"><button onClick={() => game.planAngle('free')}>Nghiêng</button><button onClick={() => game.planAngle('top')}>Từ trên</button></div>
      <div class="chips layers" role="radiogroup" aria-label="Lớp bản đồ">{LAYERS.map(([l, n]) => <button key={l} role="radio" aria-checked={s.layer === l} onClick={() => s.show(l)}>{n}</button>)}</div>{s.layer !== 'none' && city && <Legend s={s} city={city} />}</header>
    {(note || error) && <p class={error ? 'say error' : 'say'} role="status">{error || note}</p>}
    <div class="board" ref={panel}><nav role="tablist">{TABS.map(t => <button key={t.id} role="tab" aria-selected={tab === t.id} disabled={!!s.plan && t.id !== 'lot'} onClick={() => setTab(t.id)}><Icon d={t.icon} />{t.name}{t.id === 'votes' && !!city?.proposals.some(p => p.status === 'open' && p.vote === null) && <i class="dot" />}</button>)}</nav>
      {!city ? <div class="tray"><p>Đang lấy số liệu của thành phố…</p></div> : <div class="tray" key={`${tab} ${chosen ?? ''} ${!!s.plan}`}>{tab === 'lot' ? s.plan ? <Draft {...common} /> : s.lot ? <LotInfo key={chosen} {...common} l={s.lot} /> : <><h3>Chọn một lô đất</h3><p>Chạm vào bất kỳ lô nào trên bản đồ để xem chủ đất, phân khu, giá và những gì được xây.</p><Standing city={city} /></> : tab === 'ward' ? <Wards {...common} /> : tab === 'votes' ? <Votes {...common} /> : <Growth {...common} />}</div>}
    </div></section>;
}
interface Common { s: PlanSession; city: CityView; api: Api; id: string; busy: boolean; balance: number; act: (work: () => Promise<unknown>, done: string) => Promise<boolean>; onGuide: (l: Lot) => void }

function Legend({ s, city }: { s: PlanSession; city: CityView }) {
  const dot = (c: string, n: string) => <span key={n}><i style={{ background: c }} />{n}</span>, scale = (a: string, b: string) => <><span>{a}</span><b class="ramp" style={{ background: `linear-gradient(90deg, ${RAMP.join(',')})` }} /><span>{b}</span></>;
  return <div class="key" aria-label="Chú thích">{s.layer === 'zone' ? city.zones.map(z => dot(ZONE_COLORS[z.code], z.name)) : s.layer === 'owner' ? OWNER_NAMES.map((n, k) => dot(OWNER_COLORS[k], n)) : s.layer === 'work' ? <>{dot('#ffb238', 'Đang xây')}{dot('#1f9e8a', 'Đã xây lại')}{dot('#e9ecee', 'Như ban đầu')}</> : s.layer === 'price' ? scale(`${money(Math.round(s.prices[0] / 10) * 10)}/m²`, `${money(Math.round(s.prices[1] / 10) * 10)}/m²`) : s.layer === 'quality' ? scale('40%', '100%')
    : <><select aria-label="Loại hạ tầng" value={s.service} onChange={e => s.show('service', (e.target as HTMLSelectElement).value)}>{Object.entries(SERVICES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>{scale('0%', '100% nhu cầu')}</>}</div>;
}
const Bar = ({ part, label, children }: { part: number; label: string; children?: ComponentChildren }) => <div class="gauge"><span>{label}</span><b>{percent(part)}</b><div class="meter"><i style={{ transform: `scaleX(${Math.max(0.01, Math.min(1, part))})` }} /></div>{children}</div>;

function LotInfo({ s, city, api, id, busy, balance, act, onGuide, l }: Common & { l: Lot }) {
  const [estate, setEstate] = useState<Estate | null>(null), [view, setView] = useState<'' | 'buy' | 'sell' | 'zone'>(''), [past, setPast] = useState<Awaited<ReturnType<Api['history']>> | null>(null), [zone, setZone] = useState(''), [reason, setReason] = useState(''), key = useRef(crypto.randomUUID()), [, tick] = useReducer((n: number) => n + 1, 0);
  const row = s.row(l), site = l.site, now = l.building ?? l.grounds, kind = city.zones.find(z => z.code === l.zone), b = l.bounds, mine = row?.[0] === 2, free = row?.[0] === 0, road = s.plot(l).street, rank = city.me.rank, power = rank === 'developer' || rank === 'manager';
  const load = () => api.estate(id, l.parcelId).then(setEstate, () => {}); useEffect(() => { void load(); }, [city.day, !!site, row?.[0]]); useEffect(() => { if (!site) return; const t = setInterval(() => tick(0), 1000); return () => clearInterval(t); }, [!!site]);
  const order = async (work: () => Promise<unknown>, done: string) => { if (await act(work, done)) { setView(''); key.current = crypto.randomUUID(); } await load(); }, title = l.name ?? `${l.number} ${l.street}`, price = row?.[2] ?? null, wall = now && now.footprint, home = !!l.setting && mine, may = !estate?.isProtected && !site;
  return <><h3>{title}<small>{l.code}</small></h3>
    {site && <div class="works"><p>Đang xây {typeOf(site.type)?.name.toLowerCase()}{site.plan.floors ? ` ${site.plan.floors} tầng` : ''}, còn {left((site.end - s.clock()) / 1000)}.</p><div class="meter"><i style={{ transform: `scaleX(${Math.min(1, Math.max(0.01, (s.clock() - site.start) / (site.end - site.start)))})` }} /></div></div>}
    <dl><dt>Phân khu</dt><dd><i class="swatch" style={{ background: ZONE_COLORS[l.zone] }} />{kind?.name ?? ZONES[l.zone]}</dd><dt>Chủ đất</dt><dd>{row ? OWNER_NAMES[row[0]] : '…'}</dd><dt>Giá trị đất</dt><dd>{row ? cityMoney(row[1]) : '…'}</dd><dt>Diện tích</dt><dd>{count(Math.round((b.x1 - b.x0) * (b.z1 - b.z0)))} m² ({Math.round(b.x1 - b.x0)} × {Math.round(b.z1 - b.z0)})</dd><dt>Mặt đường</dt><dd>{l.street}, rộng {road} m</dd>
      {now && wall && !site && <><dt>Trên đất</dt><dd>{l.grounds ? 'Công viên' : `${now.floors} tầng, sàn ${count(Math.round((wall.x1 - wall.x0) * (wall.z1 - wall.z0)))} m²`}</dd></>}{estate && !!(estate.people || estate.jobs) && <><dt>Sức chứa</dt><dd>{[estate.people && `${count(estate.people)} người ở`, estate.jobs && `${count(estate.jobs)} việc làm`].filter(Boolean).join(', ')}</dd></>}{estate && estate.building > 0 && <><dt>Giá trị nhà</dt><dd>{cityMoney(estate.building)}</dd></>}{estate && estate.daily > 0 && <><dt>Cho thuê</dt><dd>{money(estate.daily)} một ngày thành phố</dd></>}</dl>
    {kind && <p>{kind.about} Tối đa {kind.maxFloors} tầng, phủ {kind.coverage}% lô đất.</p>}{estate?.reason && <p class="why">{estate.reason}</p>}
    {mine && estate && estate.due > 0 && <button class="primary" disabled={busy} onClick={() => order(() => api.collectRent(id, l.parcelId, key.current), `Đã thu ${money(estate.due)} tiền thuê.`)}>Thu {money(estate.due)} tiền thuê</button>}
    {!view && <div class="acts">{price !== null && !mine && <button class="primary" disabled={balance < price} onClick={() => setView('buy')}>{balance < price ? `Giá ${money(price)}, chưa đủ tiền` : `Mua, ${money(price)}`}</button>}{mine && !home && may && price === null && <button onClick={() => setView('sell')}>Rao bán</button>}{may && (mine || (free && power)) && rank !== 'resident' && !home && <button onClick={() => setView('zone')}>Xin đổi phân khu</button>}<button onClick={() => onGuide(l)}>Chỉ đường</button></div>}
    {view === 'buy' && price !== null && <div class="confirm"><p>Mua lô đất này với giá {money(price)}? Bạn sẽ còn {money(balance - price)}.</p><div class="row"><button onClick={() => setView('')}>Để sau</button><button class="primary" disabled={busy} onClick={() => order(async () => { const p = await api.parcel(l.parcelId); if (!p.listing?.id) throw new Error('Lô đất này vừa ngừng bán.'); if (p.listing.price !== price) throw new Error('Giá vừa thay đổi. Hãy xem lại.'); await api.buy(p.listing.id, id, price, key.current); }, 'Đã mua. Đất đứng tên bạn, giờ bạn xây được rồi.')}>Mua đất</button></div></div>}
    {view === 'sell' && <form class="row" onSubmit={e => { e.preventDefault(); const v = Number(new FormData(e.currentTarget as HTMLFormElement).get('price')); void order(() => api.sell(l.parcelId, id, Math.round(v * 100)), 'Đã rao bán.'); }}><input name="price" type="number" inputMode="decimal" min={1} step="0.01" placeholder="Giá bán (RC)" required /><button class="primary" disabled={busy}>Rao bán</button></form>}
    {view === 'zone' && <div class="confirm"><p>Đổi sang phân khu nào? Cư dân và người chơi sẽ bỏ phiếu.</p><div class="chips">{city.zones.filter(z => z.code !== l.zone && (z.open || free)).map(z => <button key={z.code} role="radio" aria-checked={zone === z.code} onClick={() => setZone(z.code)}>{z.name}</button>)}</div><Reason value={reason} onInput={setReason} /><div class="row"><button onClick={() => setView('')}>Thôi</button><button class="primary" disabled={busy || !zone || (rank !== 'manager' && balance < city.fee)} onClick={() => order(() => api.propose(id, { kind: 'rezone', parcelId: l.parcelId, zone, reason }, key.current), 'Đã gửi đề xuất. Mọi người đang bỏ phiếu.')}>Gửi, lệ phí {money(city.fee)}</button></div></div>}
    {may && !home && !view && mine && price === null && <Choices s={s} title="Xây trên đất này" isPublic={false} />}{may && free && !view && power && <Choices s={s} title="Đề xuất thành phố xây" isPublic />}
    {!mine && free && may && !power && <p class="why">Đất thành phố. Bạn mua được khi đất đang bán. Công trình công cộng do nhà phát triển đô thị đề xuất và mọi người bỏ phiếu.</p>}
    <details onToggle={() => { if (!past) void api.history(l.parcelId).then(setPast, () => {}); }}><summary>Lịch sử sở hữu</summary><ol class="rows">{past?.map(h => <li key={h.certificateNumber}><span>{h.ownerName ?? 'Cá nhân, không công khai tên'}<small>{h.certificateNumber}, từ {new Date(h.acquiredAt).toLocaleDateString('vi-VN')}</small></span>{h.price !== null && <b>{money(h.price)}</b>}</li>)}</ol></details></>;
}
const Reason = ({ value, onInput }: { value: string; onInput: (v: string) => void }) => <label>Lý do (không bắt buộc)<input value={value} maxLength={300} placeholder="Vì sao khu này cần thay đổi?" onInput={e => onInput((e.target as HTMLInputElement).value)} /></label>;
function Choices({ s, title, isPublic }: { s: PlanSession; title: string; isPublic: boolean }) {
  const list = s.options(isPublic); return <><h3>{title}</h3>{list.length ? <ul class="types">{list.map(t => <li key={t.code}><button onClick={() => s.start(t.code)}><b>{t.name}</b><small>{t.about}</small><span>{t.maxFloors ? `${t.minFloors} đến ${Math.min(t.maxFloors, s.zone(s.lot!.zone).maxFloors)} tầng, ` : ''}{money(t.cost)}/m²</span></button></li>)}</ul> : <p>Phân khu này không có loại công trình nào phù hợp. Có thể xin đổi phân khu.</p>}</>;
}

/** The building on the drawing board: the player drags it on the plot, the numbers follow. */
function Draft({ s, city, api, id, busy, balance, act }: Common) {
  const p = s.plan!, l = s.lot!, zone = s.zone(l.zone), f = s.figures!, problem = s.problem, isPublic = !!p.type.public, [reason, setReason] = useState(''), key = useRef(crypto.randomUUID()), w = p.at.x1 - p.at.x0, d = p.at.z1 - p.at.z0, b = l.bounds, ward = city.wards[l.ward], manager = city.me.rank === 'manager', need = isPublic ? (manager ? 0 : city.fee) : f.cost;
  const order = { type: p.type.code, floors: p.floors, ...p.at, expectedPrice: f.cost }, send = async () => { if (await act(() => (isPublic ? api.propose(id, { kind: 'public', parcelId: l.parcelId, building: order, reason }, key.current) : api.construct(id, l.parcelId, order, key.current)), isPublic ? 'Đã gửi đề xuất. Mọi người đang bỏ phiếu.' : 'Đã khởi công. Công trường mở ngay trên lô đất.')) s.cancel(); key.current = crypto.randomUUID(); };
  const slider = (name: string, value: number, min: number, max: number, step: number, unit: string, set: (v: number) => void) => <label class="slider">{name}<span class="value">{value.toLocaleString('vi-VN')} {unit}</span><input type="range" min={min} max={max} step={step} value={value} onInput={e => set(Number((e.target as HTMLInputElement).value))} /></label>;
  return <><h3>{p.type.name}<small>{l.number} {l.street}</small></h3><p>Kéo công trình trên bản đồ để đặt chỗ. Cửa chính luôn quay ra đường.</p>
    {p.type.maxFloors > 0 && slider('Số tầng', p.floors, p.type.minFloors, Math.max(p.type.minFloors, Math.min(p.type.maxFloors, zone.maxFloors)), 1, 'tầng', v => s.setFloors(v))}{slider('Bề ngang', Math.round(w * 2) / 2, p.type.minWidth, Math.max(p.type.minWidth, Math.floor(b.x1 - b.x0 - 4)), 0.5, 'm', v => s.setSize(v, d))}{slider('Bề sâu', Math.round(d * 2) / 2, p.type.minDepth, Math.max(p.type.minDepth, Math.floor(b.z1 - b.z0 - 5)), 0.5, 'm', v => s.setSize(w, v))}
    <button onClick={() => s.turn()}>Xoay 90°</button>
    <dl><dt>{isPublic ? 'Ngân sách trả' : 'Chi phí'}</dt><dd>{cityMoney(f.cost)}</dd><dt>Thời gian xây</dt><dd>{f.minutes} phút</dd>{f.people > 0 && <><dt>Chỗ ở</dt><dd>{count(f.people)} người</dd></>}{f.jobs > 0 && <><dt>Việc làm</dt><dd>{count(f.jobs)}</dd></>}<dt>Nhà ở trong phường</dt><dd>đã đầy {percent(ward.occupancy)}</dd></dl>
    {isPublic && <Reason value={reason} onInput={setReason} />}{problem ? <p class="error" role="alert">{explain(problem, zone, s)}</p> : <p class="note">Đúng quy hoạch{isPublic ? ', có thể gửi bỏ phiếu.' : '.'}</p>}
    <div class="row commit"><button disabled={busy} onClick={() => s.cancel()}>Thôi</button><button class="primary" disabled={busy || s.dragging || !!problem || balance < need} onClick={send}>{balance < need ? `Còn thiếu ${money(need - balance)}` : isPublic ? `Gửi đề xuất${need ? `, lệ phí ${money(need)}` : ''}` : `Khởi công, trả ${money(f.cost)}`}</button></div></>;
}

function Wards({ s, city, api, id, busy, balance, act }: Common) {
  const [w, setW] = useState(s.lot?.ward ?? city.wards.reduce((a, q, i) => (q.quality < city.wards[a].quality ? i : a), 0)), v: WardView = city.wards[w], may = city.me.rank !== 'resident';
  return <><label>Khu phố<select value={w} onChange={e => setW(Number((e.target as HTMLSelectElement).value))}>{city.wards.map((q, i) => <option key={i} value={i}>{q.name}, {q.district}</option>)}</select></label>
    <dl><dt>Dân số</dt><dd>{count(v.population)}{v.housing > 0 && ` / ${count(v.housing)} chỗ ở`}</dd><dt>Việc làm</dt><dd>{count(v.jobs)}</dd><dt>Chất lượng sống</dt><dd>{percent(v.quality)}</dd><dt>Giá đất so với gốc</dt><dd>{percent(v.value)}</dd></dl>
    <h3>Hạ tầng đáp ứng</h3>{Object.keys(SERVICES).map(k => <Bar key={k} label={SERVICES[k]} part={v.coverage[k] ?? 0}>{NETWORKS.includes(k) && <div class="row"><small>Cấp {v.levels[k]}, đủ cho {count(v.levels[k] * v.capacity)} người dùng, đang có {count(v.users)}</small>{may && <button disabled={busy || balance < city.fee} onClick={() => act(() => api.propose(id, { kind: 'service', ward: w, service: k, reason: '' }, crypto.randomUUID()), `Đã đề xuất nâng cấp ${SERVICES[k].toLowerCase()} cho ${v.name}.`)}>Đề xuất nâng</button>}</div>}</Bar>)}
    <p class="why">{may ? `Mỗi đề xuất tốn ${money(city.fee)} lệ phí. Nếu được thông qua, ngân sách trả ${cityMoney(city.levelCost)} cho một cấp mạng lưới.` : 'Có đất riêng trong thành phố thì bạn mới được đề xuất nâng cấp.'} Cây xanh, trường học và bệnh viện tăng khi có thêm công trình.</p></>;
}

function Votes({ s, city, api, busy, act }: Common) {
  const loaded = useRef(0), [, tick] = useReducer((n: number) => n + 1, 0); useEffect(() => { loaded.current = performance.now(); const t = setInterval(() => tick(0), 1000); return () => clearInterval(t); }, [city]); const gone = loaded.current ? (performance.now() - loaded.current) / 1000 : 0;
  const open = city.proposals.filter(p => p.status === 'open'), done = city.proposals.filter(p => p.status !== 'open'), see = (p: ProposalView) => { const l = s.map.lots.find(q => q.parcelId === p.parcelId); if (l) s.choose(l); };
  const card = (p: ProposalView) => <li key={p.id}><b>{p.title}</b><small>{city.wards[p.ward]?.name}. {p.office ? 'Văn phòng thành phố' : p.proposer ?? 'Một người dân'} đề xuất{p.cost > 0 && `, tốn ${cityMoney(p.cost)} ngân sách`}.</small>{p.reason && <p class="why">{p.reason}</p>}
    <p>{p.status === 'open' ? `${p.yes + p.no ? `Người chơi: ${p.yes} thuận, ${p.no} chống. ` : ''}Còn ${left(p.closesIn - gone)}.` : p.outcome || `${STATUS[p.status] ?? p.status}.`}</p>
    {p.status === 'open' && (p.vote === null ? <div class="row"><button class="primary" disabled={busy} onClick={() => act(() => api.vote(p.id, true), 'Bạn đã bỏ phiếu thuận.')}>Đồng ý</button><button disabled={busy} onClick={() => act(() => api.vote(p.id, false), 'Bạn đã bỏ phiếu chống.')}>Phản đối</button></div> : <p class="note">Bạn đã {p.vote ? 'đồng ý' : 'phản đối'}.</p>)}
    {(p.parcelId || (p.status === 'open' && city.me.rank === 'manager')) && <div class="row">{p.parcelId && <button onClick={() => see(p)}>Xem trên bản đồ</button>}{p.status === 'open' && city.me.rank === 'manager' && <button disabled={busy} onClick={() => act(() => api.veto(p.id), 'Đã bác đề xuất.')}>Bác</button>}</div>}</li>;
  return <><p>Hết giờ, phiếu của người chơi được cộng với ý kiến của {city.asked} cư dân trong phường. Bên nào nhiều hơn thì thắng.</p><h3>Đang bỏ phiếu</h3>{open.length ? <ul class="votes">{open.map(card)}</ul> : <p>Lúc này không có đề xuất nào.</p>}{done.length > 0 && <><h3>Đã quyết định</h3><ul class="votes">{done.slice(0, 12).map(card)}</ul></>}</>;
}

function Standing({ city }: { city: CityView }) {
  const m = city.me; return <div class="works"><p><b>{RANKS[m.rank]}</b></p><p>{m.rank === 'resident' ? 'Mua một lô đất để thành nhà đầu tư. Lúc đó bạn được xây trên đất mình và gửi đề xuất.' : m.rank === 'investor' ? `Xây xong ${m.needBuilt} công trình và đầu tư ${cityMoney(m.needInvested)} để thành nhà phát triển đô thị. Bạn đã có ${m.built} công trình, ${cityMoney(m.invested)}.` : m.rank === 'developer' ? 'Bạn được đề xuất công viên, trường học, bệnh viện trên đất thành phố.' : 'Bạn bác được đề xuất và không mất lệ phí. Mọi việc vẫn được ghi lại.'}</p></div>;
}
function Growth({ s, city }: Common) {
  const days = city.days; return <><dl><dt>Ngày thứ</dt><dd>{city.day}</dd><dt>Dân số</dt><dd>{count(city.population)} / {count(city.housing)} chỗ ở</dd><dt>Việc làm</dt><dd>{count(city.jobs)}, đủ cho {percent(Math.min(1, city.employment))} người đi làm</dd><dt>Chất lượng sống</dt><dd>{percent(city.quality)}</dd><dt>Ngân sách</dt><dd>{cityMoney(city.treasury)}</dd></dl><Standing city={city} />
    {days.length > 1 ? <><LineChart title="Dân số" points={days.map(d => [d.day, d.population])} format={count} /><LineChart title="Chất lượng sống" points={days.map(d => [d.day, d.quality])} format={percent} /><LineChart title="Ngân sách" points={days.map(d => [d.day, d.treasury])} format={cityMoney} /></> : <p>Biểu đồ hiện ra khi thành phố qua ngày thứ hai.</p>}
    <h3>Tin thành phố</h3>{city.news.length ? <ol class="rows news">{city.news.map(n => { const l = n.parcelId && s.map.lots.find(q => q.parcelId === n.parcelId); return <li key={n.id}><span>{n.body}<small>{new Date(n.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</small></span>{l && <button onClick={() => s.choose(l)}>Xem</button>}</li>; })}</ol> : <p>Chưa có tin.</p>}</>;
}
