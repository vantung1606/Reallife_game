import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api, type Good, type Wallet } from '../net/api';
import { placeName } from '../world/types';
import type { Target } from './map';
import { HealthLine } from './health';
import { Empty, Failed, Loading } from './window/states';

const NEEDS = [
  { name: 'No bụng', low: 'Bạn đang đói, lương ca giảm 15%.', icon: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M16 3c-2 2-2.500 5-2.500 8H16v10' }, { name: 'Đủ nước', low: 'Bạn đang khát, lương ca giảm 15%.', icon: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z' },
  { name: 'Vệ sinh', low: 'Bạn cần tắm, lương ca giảm 5%.', icon: 'M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM7 12V6a2 2 0 0 1 4 0' }, { name: 'Tinh thần', low: 'Bạn đang buồn. Nói chuyện, xem tivi hay đọc sách sẽ khá hơn.', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8.500 14c1 1.500 2.200 2 3.500 2s2.500-.5 3.500-2M9 9.500h.01M15 9.500h.01' }
];
const LOW = 20;
function useNeeds(game: Game) { const [v, setV] = useState(game.needs); useEffect(() => game.on('needs', setV), []); return v; }
/** The four needs beside the energy bar; opens the bag. */
export function NeedsBar({ game, onOpen }: { game: Game; onOpen: () => void }) {
  const v = useNeeds(game);
  return <button class="needs" onClick={onOpen} aria-label={`Mở túi đồ. ${NEEDS.map((n, i) => `${n.name} ${Math.round(v[i])}`).join(', ')}`}>{NEEDS.map((n, i) => <span key={n.name} class={v[i] < LOW ? 'low' : ''} title={`${n.name} ${Math.round(v[i])}`}><svg viewBox="0 0 24 24"><path d={n.icon} /></svg><i><i style={{ transform: `scaleX(${v[i] / 100})` }} /></i></span>)}</button>;
}

const gains = (g: Good) => g.raw ? 'Nấu ở bếp nhà mình thành một bữa ngon.' : [g.satiety && `no +${g.satiety}`, g.hydration && `nước +${g.hydration}`, g.hygiene && `sạch +${g.hygiene}`, g.mood && `vui +${g.mood}`, g.energy && `thể lực +${g.energy}`].filter(Boolean).join(', ');
const Price = ({ g }: { g: Good }) => <>{g.usual !== null && g.usual > g.price && <s class="was">{money(g.usual)}</s>}{money(g.price)}</>;
function useBag(game: Game, api: Api, id: string) {
  const [goods, setGoods] = useState<Good[] | null>(null), [error, setError] = useState(''), load = () => api.bag(id).then(g => { setGoods(g); setError(''); }, e => setError((e as Error).message));
  useEffect(() => { void load(); return game.on('bag', () => void load()); }, []); return { goods, error, load };
}
/** The four needs with words and numbers. */
export function Feel({ game }: { game: Game }) {
  const v = useNeeds(game); return <dl class="feel">{NEEDS.map((n, i) => <div key={n.name} class={v[i] < LOW ? 'low' : ''}><dt><svg viewBox="0 0 24 24"><path d={n.icon} /></svg>{n.name}</dt><dd>{Math.round(v[i])}</dd><i class="meter"><i style={{ transform: `scaleX(${v[i] / 100})` }} /></i>{v[i] < LOW && <small>{n.low}</small>}</div>)}</dl>;
}
export function Bag({ game, api, id, onShop, onWardrobe }: { game: Game; api: Api; id: string; onShop: () => void; onWardrobe?: () => void }) {
  const { goods, error } = useBag(game, api, id), mine = goods?.filter(g => g.quantity) ?? [];
  return <>
    {onWardrobe && <div class="tabs bag-tabs" role="tablist" aria-label="Túi đồ và tủ đồ">
      <button type="button" role="tab" aria-selected="true">Vật phẩm</button>
      <button type="button" role="tab" aria-selected="false" onClick={onWardrobe}>Tủ đồ</button>
    </div>}
    <HealthLine game={game} /><Feel game={game} />
    {error && <p class="error">{error}</p>}{goods && (mine.length ? <ul class="rows">{mine.map(g => <li key={g.code}><span>{g.name} <b>× {g.quantity}</b><small>{gains(g)}</small></span>{!g.raw && <button class="use" onClick={() => game.take(g.code)}>{g.kind === 'food' ? 'Ăn' : g.kind === 'drink' ? 'Uống' : 'Dùng'}</button>}</li>)}</ul> : <Empty>Túi đang trống.</Empty>)}
    <button class="primary" onClick={onShop}>Mua thêm đồ</button><small>Các chỉ số này chỉ giảm khi bạn đang chơi. Ở nhà có thể tắm, uống nước, nấu ăn, xem tivi và đọc sách.</small></>;
}

/** The counter of the place the player stands in, or where the nearest one is. */
export function Shop({ game, api, id, wallet, onChange, onGuide, onClose }: { game: Game; api: Api; id: string; wallet: Wallet | null; onChange: () => void; onGuide: (t: Target) => void; onClose: () => void }) {
  const { goods, error, load } = useBag(game, api, id), [room, setRoom] = useState(game.room), [basket, setBasket] = useState<Record<string, number>>({}), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [key, setKey] = useState(crypto.randomUUID());
  useEffect(() => game.on('room', r => { setRoom(r); setBasket({}); }), []);
  if (!goods) return error ? <Failed text={error} /> : <Loading />;
  const style = room?.style, owned = goods.some(g => g.stock !== null), here = goods.filter(g => g.stock !== 0 && ((style === 'cafe' && g.inCafe) || (style === 'mall' && g.inShop) || (style === 'bar' && g.inBar))), total = here.reduce((s, g) => s + g.price * (basket[g.code] ?? 0), 0);
  const go = (kinds: string[], label: string) => { const { x, z } = game.player, l = game.map.lots.filter(q => q.building && (q.shop ? kinds.includes(q.shop.style) : kinds.includes(q.kind))).map(q => { const f = q.building!.footprint, at = { x: (f.x0 + f.x1) / 2, z: q.building!.facing > 0 ? f.z1 + 1.5 : f.z0 - 1.5 }; return { at, name: placeName(q), d: Math.hypot(at.x - x, at.z - z) }; }).sort((a, b) => a.d - b.d)[0]; if (l) { onGuide({ label: l.name ?? label, position: l.at }); onClose(); } };
  if (!here.length && owned) return <><h3>{room?.name}</h3><p>Cửa hàng đang hết hàng. Chủ quán chưa nhập thêm.</p></>;
  if (!here.length) return <><p>Hãy vào một cửa hàng hoặc quán để mua. Hàng được trả tiền và lấy ngay tại quầy.</p><div class="row"><button class="primary" onClick={() => go(['shop', 'mall'], 'Cửa hàng')}>Tới cửa hàng gần nhất</button><button onClick={() => go(['cafe'], 'Quán cà phê')}>Tới quán gần nhất</button><button onClick={() => go(['bar'], 'Quán bar')}>Tới quán bar</button></div><ul class="rows">{goods.filter(g => g.inShop || g.inCafe || g.inBar).map(g => <li key={g.code}><span>{g.name}<small>{gains(g)}. {[g.inShop && 'Cửa hàng', g.inCafe && 'quán', g.inBar && 'quán bar'].filter(Boolean).join(', ')}</small></span><b><Price g={g} /></b></li>)}</ul></>;
  const change = (code: string, by: number) => { setKey(crypto.randomUUID()); setNote(''); setBasket(b => ({ ...b, [code]: Math.max(0, Math.min(20, goods.find(g => g.code === code)?.stock ?? 20, (b[code] ?? 0) + by)) })); };
  const pay = async () => { setBusy(true); setNote(''); try { await api.buyGoods(id, here.filter(g => basket[g.code]).map(g => ({ code: g.code, quantity: basket[g.code] })), total, key); setBasket({}); setKey(crypto.randomUUID()); setNote('Đã mua. Đồ nằm trong túi của bạn.'); game.sound.cash(); onChange(); void load(); } catch (e) { setNote((e as Error).message); } setBusy(false); };
  return <><h3>{room!.name}</h3><ul class="rows">{here.map(g => <li key={g.code}><span>{g.name}<small><Price g={g} />. {gains(g)}{g.stock !== null && `. Còn ${g.stock}`}{g.quantity ? `. Đang có ${g.quantity}.` : ''}</small></span><span class="count"><button aria-label={`Bớt ${g.name}`} disabled={!basket[g.code]} onClick={() => change(g.code, -1)}>−</button><output>{basket[g.code] ?? 0}</output><button aria-label={`Thêm ${g.name}`} onClick={() => change(g.code, 1)}>+</button></span></li>)}</ul>{note && <p class="note" role="status">{note}</p>}<button class="primary paynow" disabled={!total || busy || (wallet?.balance ?? 0) < total} onClick={pay}>{!total ? 'Chọn món cần mua' : (wallet?.balance ?? 0) < total ? `Thiếu tiền: cần ${money(total)}` : `Trả ${money(total)}`}</button></>;
}
