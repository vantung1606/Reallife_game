import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { type Api, type Garage, type Good, money, type Voucher, type Wallet } from '../../net/api';
import { hasAura } from '../../people/effects';
import { ITEMS } from '../../people/wardrobe';
import { GoodIcon } from '../good-art';
import { Feel } from '../goods';
import type { Target } from '../map';
import { Empty, Failed, Loading } from '../window/states';
import { Art, badgeOf } from './art';
import type { Seasons } from './events';
import { Paints } from './mall';
import { celebrate, Stage, type StageTab } from './stage';

export type BagTab = 'things' | 'wear' | 'ride' | 'event';
const small = (code: string) => `/assets/chibi/small/${code}.webp`;
/** What belongs to the player: pictures only, and the words for the one that was touched. */
export function BagHub({ game, api, id, start, seasons, wallet, gems, onShop, onWardrobe, onCars, onEvents, onGuide, onChange, onClose }: { game: Game; api: Api; id: string; start?: BagTab; seasons: Seasons; wallet: Wallet | null; gems: number | null; onShop: () => void; onWardrobe: () => void; onCars: () => void; onEvents: () => void; onGuide: (t: Target) => void; onChange: () => void; onClose: () => void }) {
  const [tab, setTab] = useState<BagTab>(start ?? 'things'), vouchers = seasons.view?.vouchers ?? [], tabs: StageTab<BagTab>[] = [{ key: 'things', name: 'Vật phẩm', art: 'bag' }, { key: 'wear', name: 'Quần áo', art: 'shirt' }, { key: 'ride', name: 'Xe', art: 'car', dot: vouchers.length > 0 }, { key: 'event', name: 'Sự kiện', art: badgeOf(seasons.view?.seasons.find(s => s.open)?.code ?? 'tet') }];
  return <Stage id="bag" title="Túi đồ" tone="mint" tabs={tabs} tab={tab} onTab={setTab} onClose={onClose} cash={wallet?.balance} gems={gems}>
    {tab === 'things' && <Things game={game} api={api} id={id} onShop={onShop} />}{tab === 'wear' && <Closet api={api} id={id} only={() => true} onWardrobe={onWardrobe} />}
    {tab === 'ride' && <Rides game={game} api={api} id={id} vouchers={vouchers} onCars={onCars} onShop={onShop} onGuide={t => { onGuide(t); onClose(); }} onDone={async () => { await seasons.load(); onChange(); }} />}
    {tab === 'event' && <><ul class="st-tiles slim">{(seasons.view?.seasons ?? []).filter(s => s.open || s.balance > 0).map(s => <li key={s.code}><button type="button" class="st-tile" aria-label={`${s.badge}: ${s.balance}`} onClick={onEvents}><Art name={badgeOf(s.code)} size={70} /><i class="st-n">×{s.balance}</i></button></li>)}</ul><Closet api={api} id={id} only={c => ITEMS.get(c)?.of.way === 'event' || hasAura(c)} onWardrobe={onWardrobe} empty="Chưa có đồ sự kiện." /><div class="row"><button type="button" class="primary" onClick={onEvents}>Tới sự kiện</button></div></>}
  </Stage>;
}
function Things({ game, api, id, onShop }: { game: Game; api: Api; id: string; onShop: () => void }) {
  const [goods, setGoods] = useState<Good[] | null>(null), [pick, setPick] = useState(''), [error, setError] = useState(''), load = () => api.bag(id).then(g => setGoods(g), e => setError((e as Error).message)); useEffect(() => { void load(); return game.on('bag', () => void load()); }, []);
  if (!goods) return error ? <Failed text={error} /> : <Loading />; const mine = goods.filter(g => g.quantity), on = mine.find(g => g.code === pick);
  return <div class="st-bag"><div>{mine.length ? <ul class="st-tiles slim">{mine.map(g => <li key={g.code}><button type="button" class="st-tile" aria-pressed={pick === g.code} aria-label={`${g.name}, ${g.quantity} cái`} onClick={() => setPick(g.code)}><GoodIcon code={g.code} kind={g.kind} size={66} /><i class="st-n">×{g.quantity}</i></button></li>)}</ul> : <Empty>Túi đang trống.</Empty>}</div>
    <aside>{on ? <><GoodIcon code={on.code} kind={on.kind} size={78} /><h3>{on.name}</h3><small>{on.about}</small>{on.raw ? <small>Nấu ở bếp nhà bạn.</small> : <button type="button" class="primary" onClick={() => game.take(on.code)}>{on.kind === 'food' ? 'Ăn' : on.kind === 'drink' ? 'Uống' : 'Dùng'}</button>}</> : <Feel game={game} />}<button type="button" onClick={onShop}>Mua thêm</button></aside></div>;
}
function Closet({ api, id, only, onWardrobe, empty = 'Tủ đồ đang trống.' }: { api: Api; id: string; only: (code: string) => boolean; onWardrobe: () => void; empty?: string }) {
  const [items, setItems] = useState<string[] | null>(null); useEffect(() => { api.wardrobe(id).then(w => setItems(w.items), () => setItems([])); }, []); if (!items) return <Loading />; const mine = items.filter(c => ITEMS.has(c) && only(c));
  return mine.length ? <ul class="st-tiles slim">{mine.map(c => <li key={c}><button type="button" class={`st-tile${hasAura(c) ? ' rare' : ''}`} title={ITEMS.get(c)!.name} aria-label={`${ITEMS.get(c)!.name}. Mở tủ đồ`} onClick={onWardrobe}><img src={small(c)} width={78} height={78} alt="" loading="lazy" /></button></li>)}</ul> : <Empty>{empty}</Empty>;
}
function Rides({ game, api, id, vouchers, onCars, onShop, onGuide, onDone }: { game: Game; api: Api; id: string; vouchers: Voucher[]; onCars: () => void; onShop: () => void; onGuide: (t: Target) => void; onDone: () => Promise<void> }) {
  const [g, setG] = useState<Garage | null>(null), [open, setOpen] = useState<Voucher | null>(null), [color, setColor] = useState(4), [error, setError] = useState(''), [busy, setBusy] = useState(false), load = () => api.garage(id).then(v => { setG(v); game.parked = v.car?.position ?? null; }, e => setError((e as Error).message)); useEffect(() => { void load(); }, []);
  if (!g) return error ? <Failed text={error} /> : <Loading />; const own = [g.car, g.moto, g.bike].filter(v => !!v), taken = open && (open.category === 'car' ? g.car : open.category === 'motorbike' ? g.moto : g.bike);
  const fetch = async () => { if (!open) return; setBusy(true); setError(''); try { await api.fetchVoucher(id, open.id, color); celebrate('Xe về nhà rồi!', [{ wear: `ride-${open.code}`, text: open.name }]); setOpen(null); await Promise.all([load(), onDone()]); } catch (e) { setError((e as Error).message); } setBusy(false); };
  return <div>{vouchers.length > 0 && <><h4>Xe chưa nhận</h4><ul class="st-tiles wide">{vouchers.map(v => <li key={v.id}><button type="button" class="st-tile rare" aria-label={`Nhận xe ${v.name}`} onClick={() => { setOpen(v); setError(''); }}><img src={small(`ride-${v.code}`)} width={120} height={120} alt="" /><span class="st-price">Nhận xe</span></button></li>)}</ul></>}
    <h4>Xe của tôi</h4>{own.length ? <ul class="st-tiles wide">{own.map(v => <li key={v!.model}><button type="button" class="st-tile" aria-label={`${v!.name}. Chỉ đường tới xe`} disabled={!v!.position} onClick={() => onGuide({ label: v!.name, position: v!.position!, exact: true })}><img src={small(`ride-${v!.model}`)} width={120} height={120} alt="" /><span class="st-price">{v!.inUse ? 'Đang chạy' : 'Tới xe'}</span></button></li>)}</ul> : <Empty>Chưa có xe nào.</Empty>}
    <div class="row"><button type="button" onClick={onCars}>Gọi xe, sơn, bán</button><button type="button" onClick={onShop}>Mua xe</button></div>
    {open && <div class="st-ask" role="dialog" aria-label={open.name} onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}><div class="st-sheet"><img src={small(`ride-${open.code}`)} width={150} height={150} alt="" /><h3>{open.name}</h3>{taken ? <small>Bạn đang có {taken.name}. Bán xe đó ({money(taken.resale)}) thì mới nhận được xe này; phiếu không hết hạn.</small> : <Paints category={open.category} value={color} onPick={setColor} />}{error && <p class="st-wrong" role="alert">{error}</p>}<div class="row">{taken ? <button type="button" class="primary" onClick={onCars}>Tới chỗ bán</button> : <button type="button" class="primary" disabled={busy} onClick={() => void fetch()}>Nhận xe</button>}<button type="button" onClick={() => setOpen(null)}>Để sau</button></div></div></div>}</div>;
}
