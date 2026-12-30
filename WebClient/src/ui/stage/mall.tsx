import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { type Api, type BundleView, type Diamonds as DiamondsView, type Fashion, type Garage, type LotRow, money, type MySuites, type OutfitForSale, type VehicleCategory, type Wallet } from '../../net/api';
import { auraOf, hasAura } from '../../people/effects';
import { ITEMS, type Slot } from '../../people/wardrobe';
import { BIKE_PAINTS } from '../../world/bicycle';
import type { Lot } from '../../world/types';
import { PAINTS } from '../../world/vehicles';
import { Diamonds, dongs, Order } from '../gems';
import { shortCash } from '../game-hud';
import { Shop } from '../goods';
import type { Target } from '../map';
import { PetsMenu } from '../pets';
import { Failed, Loading } from '../window/states';
import { Art } from './art';
import { celebrate, Stage, type StageTab } from './stage';

export type MallTab = 'hot' | 'wear' | 'ride' | 'food' | 'land' | 'pets' | 'gems';
const TABS: readonly StageTab<MallTab>[] = [{ key: 'hot', name: 'Gói quà', art: 'gift' }, { key: 'wear', name: 'Quần áo', art: 'shirt' }, { key: 'ride', name: 'Xe', art: 'car' }, { key: 'food', name: 'Ăn uống', art: 'food' }, { key: 'land', name: 'Nhà đất', art: 'house' }, { key: 'pets', name: 'Thú cưng', art: 'paw' }, { key: 'gems', name: 'Kim cương', art: 'gem' }];
interface Common { game: Game; api: Api; id: string; wallet: Wallet | null; onChange: () => void; onClose: () => void; onGuide: (t: Target) => void }
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`, small = (code: string) => `/assets/chibi/small/${code}.webp`;

/** Everything money can buy, on one page that fills the screen. */
export function Mall({ start, girl, gems, onWardrobe, onParcel, onSuites, onBag, ...c }: Common & { start?: MallTab; girl: boolean; gems: number | null; onWardrobe: (vip?: boolean) => void; onParcel: (id: string) => void; onSuites: () => void; onBag: () => void }) {
  const [tab, setTab] = useState<MallTab>(start ?? 'hot');
  return <Stage id="mall" title="Cửa hàng" tone="sky" tabs={TABS} tab={tab} onTab={setTab} onClose={c.onClose} cash={c.wallet?.balance} gems={gems}>
    {tab === 'hot' && <Hot {...c} onGems={() => setTab('gems')} onVip={() => onWardrobe(true)} onBag={onBag} />}
    {tab === 'wear' && <Clothes {...c} girl={girl} gems={gems ?? 0} onTry={onWardrobe} />}
    {tab === 'ride' && <Rides {...c} onBag={onBag} />}
    {tab === 'food' && <div class="st-plain page"><Shop {...c} /></div>}
    {tab === 'land' && <Land {...c} onParcel={onParcel} onSuites={onSuites} />}
    {tab === 'pets' && <div class="st-plain page"><PetsMenu {...c} /></div>}
    {tab === 'gems' && <div class="st-plain page"><Diamonds start="buy" api={c.api} id={c.id} onChange={c.onChange} onWardrobe={() => onWardrobe()} onVip={() => onWardrobe(true)} /></div>}
  </Stage>;
}

/** Bundles for one transfer, and the orders that wait for it. */
function Hot({ api, id, onChange, onGems, onVip, onBag }: Common & { onGems: () => void; onVip: () => void; onBag: () => void }) {
  const [d, setD] = useState<DiamondsView | null>(null), [sets, setSets] = useState<Fashion | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [pay, setPay] = useState(''), paid = useRef<Set<string> | null>(null);
  const load = () => api.diamonds(id).then(v => { const done = (v.topUp?.orders ?? []).filter(o => o.paidAt); if (paid.current) for (const o of done) if (!paid.current.has(o.code)) { const b = v.topUp!.bundles.find(q => q.code === o.pack); celebrate(b ? b.name : 'Nạp thành công', b ? prizes(b) : [{ art: 'gem', text: `${o.gems} kim cương` }]); onChange(); } paid.current = new Set(done.map(o => o.code)); setD(v); }, e => setError((e as Error).message));
  useEffect(() => { void load(); api.fashion(id).then(setSets, () => {}); }, []); const open = d?.topUp?.orders.filter(o => !o.paidAt) ?? [], waiting = open.length > 0; useEffect(() => { if (!waiting) return; const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [waiting]);
  if (!d) return error ? <Failed text={error} /> : <Loading />; const order = async (b: BundleView) => { setBusy(true); setError(''); try { const o = await api.orderGems(id, b.code); await load(); setPay(o.code); } catch (e) { setError((e as Error).message); } setBusy(false); }, now = open.find(o => o.code === pay), all = d.topUp?.bundles ?? [];
  return <div class="st-hot">{error && <p class="st-wrong" role="alert">{error}</p>}
    {!d.topUp && <p class="st-lead">Gói quà mở khi chủ game bật phần nạp. Trong lúc chờ, bộ VIP bên dưới mua được bằng kim cương.</p>}
    <div class="st-bundles">{all.map(b => <article key={b.code} class={b.car?.code === 'apex0' ? 'gold' : ''}><i class="st-off">-{Math.round((1 - b.price / b.worth) * 100)}%</i><h3>{b.name}</h3><div class="st-pics">{b.wear.slice(0, 4).map(w => <img key={w.code} src={small(w.code)} width={70} height={70} alt={w.name} />)}{b.car && <img class="big" src={small(`ride-${b.car.code}`)} width={118} height={118} alt={b.car.name} />}{b.gems > 0 && <span class="st-gems"><Art name="gem" size={52} /><b>{b.gems}</b></span>}</div>{b.wear.some(w => hasAura(w.code)) && <span class="st-glow">Mặc vào có sao bay quanh</span>}<div class="st-buy"><span><s title="Tổng giá khi mua lẻ từng món">{dongs(b.worth)}</s><b>{dongs(b.price)}</b><small>so với mua lẻ từng món</small></span><button type="button" class="primary" disabled={busy} onClick={() => void order(b)}>Mua ngay</button></div></article>)}</div>
    {now && <div class="st-ask" role="dialog" aria-label="Thanh toán" onClick={e => { if (e.target === e.currentTarget) setPay(''); }}><div class="st-sheet pay"><h3>{all.find(b => b.code === now.pack)?.name ?? 'Kim cương'}</h3><Order o={now} byHand={d.topUp!.byHand} name={all.find(b => b.code === now.pack)?.name} /><button type="button" onClick={() => setPay('')}>Để sau</button></div></div>}
    {open.length > 0 && !now && <p class="st-lead">Có {open.length} đơn chờ thanh toán. <button type="button" onClick={() => setPay(open[0].code)}>Mở mã QR</button></p>}
    <h4>Bộ VIP</h4><ul class="st-tiles">{(sets?.collections ?? []).filter(s => s.open).map(s => { const own = s.items.every(i => i.owned); return <li key={s.code}><button type="button" class={`st-tile tall${auraOf(s.items.map(i => i.code)) ? ' rare' : ''}`} aria-label={`${s.name}, ${own ? 'đã có' : `${s.gems} kim cương`}`} onClick={onVip}><img src={small(`set-${s.code}`)} width={104} height={104} alt="" loading="lazy" /><b>{s.name}</b><span class="st-price">{own ? 'Đã có' : <><Art name="gem" size={20} />{s.gems}</>}</span>{auraOf(s.items.map(i => i.code)) && <i class="st-flag">Hiệu ứng</i>}</button></li>; })}</ul>
    <div class="row"><button type="button" onClick={onGems}>Nạp kim cương</button><button type="button" onClick={onBag}>Phiếu xe của tôi</button></div></div>;
}
const prizes = (b: BundleView) => [...b.wear.map(w => ({ wear: w.code, text: w.name })), ...(b.car ? [{ wear: `ride-${b.car.code}`, text: b.car.name }] : []), ...(b.gems ? [{ art: 'gem' as const, text: `${b.gems} kim cương` }] : [])];

const SLOTS: [Slot | 'all', string][] = [['all', 'Tất cả'], ['top', 'Áo'], ['bottom', 'Quần váy'], ['dress', 'Nguyên bộ'], ['footwear', 'Giày'], ['hat', 'Mũ'], ['glasses', 'Kính'], ['backpack', 'Túi, cánh'], ['jewelry', 'Trang sức'], ['watch', 'Đồng hồ'], ['accessory', 'Phụ kiện']];
function Clothes({ api, id, girl, gems, wallet, onChange, onTry }: Common & { girl: boolean; gems: number; onTry: () => void }) {
  const [list, setList] = useState<OutfitForSale[] | null>(null), [slot, setSlot] = useState<Slot | 'all'>('all'), [pick, setPick] = useState<OutfitForSale | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [most, setMost] = useState(48), key = useRef(crypto.randomUUID()), load = () => api.outfitShop(id).then(setList, e => setError((e as Error).message)); useEffect(() => { void load(); }, []); useEffect(() => { setMost(48); }, [slot]);
  if (!list) return error ? <Failed text={error} /> : <Loading />; const fit = list.filter(o => { const i = ITEMS.get(o.code); return i && (i.of.of === 'all' || (i.of.of === 'girl') === girl) && (slot === 'all' || i.of.slot === slot); });
  const buy = async (o: OutfitForSale, withGems: boolean) => { setBusy(true); setError(''); try { await api.buyOutfit(id, o.code, withGems, withGems ? o.gems : o.price, key.current); key.current = crypto.randomUUID(); setPick(null); celebrate('Đồ mới về tủ!', [{ wear: o.code, text: o.name }]); onChange(); await load(); } catch (e) { setError((e as Error).message); key.current = crypto.randomUUID(); } setBusy(false); };
  return <div><div class="st-chips" role="tablist" aria-label="Loại đồ">{SLOTS.map(([k, n]) => <button type="button" role="tab" key={k} aria-selected={slot === k} onClick={() => setSlot(k)}>{n}</button>)}</div>
    <ul class="st-tiles slim">{fit.slice(0, most).map(o => <li key={o.code}><button type="button" class={`st-tile${hasAura(o.code) ? ' rare' : ''}`} aria-label={`${o.name}, ${o.vip ? `${o.gems} kim cương` : money(o.price)}`} onClick={() => setPick(o)}><img src={small(o.code)} width={84} height={84} alt="" loading="lazy" /><span class="st-price">{o.vip ? <><Art name="gem" size={18} />{o.gems}</> : <><Art name="coin" size={18} />{shortCash(o.price)}</>}</span></button></li>)}</ul>{fit.length > most && <button type="button" class="st-more" onClick={() => setMost(n => n + 48)}>Xem thêm</button>}
    {pick && <div class="st-ask" role="dialog" aria-label={pick.name} onClick={e => { if (e.target === e.currentTarget) setPick(null); }}><div class="st-sheet"><img src={small(pick.code)} width={130} height={130} alt="" /><h3>{pick.name}</h3>{hasAura(pick.code) && <span class="st-glow">Có hiệu ứng quanh người</span>}{error && <p class="st-wrong" role="alert">{error}</p>}<div class="row">{!pick.vip && <button type="button" class="primary" disabled={busy || (wallet?.balance ?? 0) < pick.price} onClick={() => void buy(pick, false)}><Art name="coin" size={22} />{shortCash(pick.price)}</button>}<button type="button" class={pick.vip ? 'primary' : ''} disabled={busy || gems < pick.gems} onClick={() => void buy(pick, true)}><Art name="gem" size={22} />{pick.gems}</button><button type="button" onClick={onTry}>Mặc thử</button></div></div></div>}</div>;
}

const CAR_NAMES = ['Trắng', '', 'Đen', 'Bạc', 'Đỏ', 'Xanh dương', 'Xanh rêu', 'Vàng cát'], BIKE_NAMES = ['Xanh ngọc', 'Đỏ', 'Xanh đen', 'Bạc', 'Cam', 'Xanh rêu', 'Xanh thép', 'Kem'];
/** The colours a vehicle comes in. */
export function Paints({ category, value, onPick }: { category: VehicleCategory; value: number; onPick: (n: number) => void }) { const car = category === 'car', names = car ? CAR_NAMES : BIKE_NAMES, tints = car ? PAINTS : BIKE_PAINTS; return <div class="st-paints" role="group" aria-label="Màu sơn">{names.map((n, k) => n && <button type="button" key={k} aria-label={n} title={n} aria-pressed={value === k} style={{ background: hex(tints[k]) }} onClick={() => onPick(k)} />)}</div>; }
function Rides({ api, id, wallet, onChange, onBag }: Common & { onBag: () => void }) {
  const [g, setG] = useState<Garage | null>(null), [pick, setPick] = useState<Garage['models'][number] | null>(null), [color, setColor] = useState(4), [error, setError] = useState(''), [busy, setBusy] = useState(false), key = useRef(crypto.randomUUID()); useEffect(() => { api.garage(id).then(setG, e => setError((e as Error).message)); }, []);
  if (!g) return error ? <Failed text={error} /> : <Loading />; const has = (k: VehicleCategory) => (k === 'car' ? g.car : k === 'bicycle' ? g.bike : g.moto), cash = wallet?.balance ?? 0;
  const buy = async () => { if (!pick) return; setBusy(true); setError(''); try { setG(await api.buyCar(id, pick.code, color, key.current)); celebrate('Xe mới!', [{ wear: `ride-${pick.code}`, text: pick.name }]); setPick(null); onChange(); } catch (e) { setError((e as Error).message); } key.current = crypto.randomUUID(); setBusy(false); };
  return <div><ul class="st-tiles wide">{[...g.models].filter(m => m.available !== false).sort((a, b) => b.price - a.price).map(m => <li key={m.code}><button type="button" class={`st-tile${m.code === 'apex0' ? ' rare' : ''}`} aria-label={`${m.name}, ${money(m.price)}`} onClick={() => { setPick(m); setError(''); setColor(m.category === 'car' ? 4 : 0); }}><img src={small(`ride-${m.code}`)} width={132} height={132} alt="" /><b>{m.name}</b><span class="st-price"><Art name="coin" size={20} />{shortCash(m.price)}</span><small>{m.topKmh} km/h</small></button></li>)}</ul>
    {pick && <div class="st-ask" role="dialog" aria-label={pick.name} onClick={e => { if (e.target === e.currentTarget) setPick(null); }}><div class="st-sheet"><img src={small(`ride-${pick.code}`)} width={150} height={150} alt="" /><h3>{pick.name}</h3><small>{pick.description}</small><Paints category={pick.category ?? 'car'} value={color} onPick={setColor} />{error && <p class="st-wrong" role="alert">{error}</p>}<div class="row">{has(pick.category ?? 'car') ? <button type="button" class="primary" onClick={onBag}>Bán xe cũ trước đã</button> : <button type="button" class="primary" disabled={busy || cash < pick.price} onClick={() => void buy()}><Art name="coin" size={22} />{cash < pick.price ? `Còn thiếu ${shortCash(pick.price - cash)}` : `Mua ${shortCash(pick.price)}`}</button>}<button type="button" onClick={() => setPick(null)}>Thôi</button></div></div></div>}</div>;
}

const sizeOf = (l: Lot) => Math.round((l.bounds.x1 - l.bounds.x0) * (l.bounds.z1 - l.bounds.z0));
/** Land that is for sale now, and flats and hotel rooms. */
function Land({ game, api, id, onParcel, onSuites }: Common & { onParcel: (id: string) => void; onSuites: () => void }) {
  const [rows, setRows] = useState<LotRow[] | null>(null), [flats, setFlats] = useState<MySuites | null>(null), [near, setNear] = useState(false), [error, setError] = useState(''); useEffect(() => { api.lots().then(setRows, e => setError((e as Error).message)); api.suites(id).then(setFlats, () => {}); }, []);
  if (!rows) return error ? <Failed text={error} /> : <Loading />; const me = game.player, far = (l: Lot) => Math.hypot((l.bounds.x0 + l.bounds.x1) / 2 - me.x, (l.bounds.z0 + l.bounds.z1) / 2 - me.z), list = game.map.lots.map((l, k) => ({ l, r: rows[k] })).filter(q => q.r && q.r[2] !== null && q.r[0] !== 2).sort((a, b) => (near ? far(a.l) - far(b.l) : a.r[2]! - b.r[2]!));
  return <div><h4>Căn hộ, khách sạn <button type="button" class="st-all" onClick={onSuites}>Xem tất cả {flats?.houses.length ?? ''}</button></h4><ul class="st-tiles wide">{(flats?.houses ?? []).slice(0, 4).map(h => <li key={h.parcel}><button type="button" class="st-tile" onClick={onSuites}><Art name="bed" size={64} /><b>{h.name}</b><span class="st-price"><Art name="coin" size={20} />từ {shortCash(h.from)}</span><small>một {h.hotel ? 'đêm' : 'ngày'}, còn {h.free} phòng</small></button></li>)}</ul>
    <h4>Đất và nhà đang bán</h4><div class="st-chips" role="group" aria-label="Sắp xếp"><button type="button" aria-pressed={!near} aria-selected={!near} onClick={() => setNear(false)}>Rẻ nhất</button><button type="button" aria-pressed={near} aria-selected={near} onClick={() => setNear(true)}>Gần nhất</button></div>
    {list.length ? <ul class="st-tiles wide">{list.slice(0, 40).map(({ l, r }) => <li key={l.parcelId}><button type="button" class="st-tile" onClick={() => onParcel(l.parcelId)}><Art name={l.building ? 'house' : 'wings'} size={64} />{!l.building && <i class="st-ground" aria-hidden="true" />}<b>{l.name ?? `${l.number} ${l.street}`}</b><span class="st-price"><Art name="coin" size={20} />{shortCash(r[2]!)}</span><small>{sizeOf(l).toLocaleString('vi-VN')} m², cách {Math.round(far(l))} m</small></button></li>)}</ul> : <p class="st-lead">Hiện chưa có đất nào đang bán.</p>}</div>;
}
