import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api, type Good, type Wallet } from '../net/api';
import { placeName } from '../world/types';
import { GoodIcon } from './good-art';
import type { Target } from './map';
import { HealthLine } from './health';
import { Empty, Failed, Loading } from './window/states';

const NEEDS = [
  { name: 'No', low: 'Đói — lương -15%', icon: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M16 3c-2 2-2.5 5-2.5 8H16v10' },
  { name: 'Nước', low: 'Khát — lương -15%', icon: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z' },
  { name: 'Sạch', low: 'Cần tắm — lương -5%', icon: 'M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM7 12V6a2 2 0 0 1 4 0' },
  { name: 'Vui', low: 'Buồn — nghỉ ngơi nhé', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8.5 14c1 1.5 2.2 2 3.5 2s2.5-.5 3.5-2M9 9.5h.01M15 9.5h.01' }
];
const LOW = 20;
function useNeeds(game: Game) { const [v, setV] = useState(game.needs); useEffect(() => game.on('needs', setV), []); return v; }
/** The four needs beside the energy bar; opens the bag. */
export function NeedsBar({ game, onOpen }: { game: Game; onOpen: () => void }) {
  const v = useNeeds(game);
  return <button class="needs" onClick={onOpen} aria-label={`Mở túi đồ. ${NEEDS.map((n, i) => `${n.name} ${Math.round(v[i])}`).join(', ')}`}>{NEEDS.map((n, i) => <span key={n.name} class={v[i] < LOW ? 'low' : ''} title={`${n.name} ${Math.round(v[i])}`}><svg viewBox="0 0 24 24"><path d={n.icon} /></svg><i><i style={{ transform: `scaleX(${v[i] / 100})` }} /></i></span>)}</button>;
}

function StatChips({ g }: { g: Good }) {
  if (g.raw) return <span class="stat-chip raw">Nấu ở bếp</span>;
  const list = [
    g.satiety && `No +${g.satiety}`,
    g.hydration && `Nước +${g.hydration}`,
    g.hygiene && `Sạch +${g.hygiene}`,
    g.mood && `Vui +${g.mood}`,
    g.energy && `TL +${g.energy}`
  ].filter(Boolean) as string[];
  return <div class="stat-chips">{list.slice(0, 3).map(s => <span class="stat-chip" key={s}>{s}</span>)}</div>;
}

const shortPrice = (cents: number) => `${Math.round(cents / 100).toLocaleString('vi-VN')} RC`;
const Price = ({ g }: { g: Good }) => <>{g.usual !== null && g.usual > g.price && <s class="was">{shortPrice(g.usual)}</s>}{shortPrice(g.price)}</>;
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
  return <div class="bag-view">
    {onWardrobe && <div class="tabs bag-tabs" role="tablist" aria-label="Túi đồ và tủ đồ">
      <button type="button" role="tab" aria-selected="true">Vật phẩm</button>
      <button type="button" role="tab" aria-selected="false" onClick={onWardrobe}>Tủ đồ</button>
    </div>}
    <HealthLine game={game} />
    <Feel game={game} />
    {error && <p class="error">{error}</p>}
    {goods && (mine.length ? (
      <ul class="good-grid">
        {mine.map(g => (
          <li class="good-card" key={g.code}>
            <div class="good-thumb">
              <GoodIcon code={g.code} kind={g.kind} size={62} />
              <b class="good-qty">×{g.quantity}</b>
            </div>
            <b class="good-name">{g.name}</b>
            <StatChips g={g} />
            {!g.raw && (
              <button type="button" class="good-act" onClick={() => game.take(g.code)}>
                {g.kind === 'food' ? 'Ăn' : g.kind === 'drink' ? 'Uống' : 'Dùng'}
              </button>
            )}
          </li>
        ))}
      </ul>
    ) : <Empty>Túi đang trống.</Empty>)}
    <button type="button" class="primary shop-go-btn" onClick={onShop}>Mua thêm đồ</button>
  </div>;
}

const SHOP_FILTERS = [['all', 'Tất cả'], ['food', 'Đồ ăn'], ['drink', 'Đồ uống'], ['care', 'Tiện ích']] as const;

/** Visual product-card store outside or inside a counter. */
export function Shop({ game, api, id, wallet, onChange, onGuide, onClose }: { game: Game; api: Api; id: string; wallet: Wallet | null; onChange: () => void; onGuide: (t: Target) => void; onClose: () => void }) {
  const { goods, error, load } = useBag(game, api, id), [room, setRoom] = useState(game.room), [basket, setBasket] = useState<Record<string, number>>({}), [filter, setFilter] = useState<(typeof SHOP_FILTERS)[number][0]>('all'), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [key, setKey] = useState(crypto.randomUUID());
  useEffect(() => game.on('room', r => { setRoom(r); setBasket({}); }), []);
  if (!goods) return error ? <Failed text={error} /> : <Loading />;
  const style = room?.style, isHotelShop = style === 'hotel' || style === 'hotelroom', owned = goods.some(g => g.stock !== null), here = goods.filter(g => g.stock !== 0 && ((style === 'cafe' && g.inCafe) || (style === 'mall' && g.inShop) || (style === 'bar' && g.inBar) || (isHotelShop && (g.inCafe || g.inShop || g.inBar)))), shownHere = isHotelShop && filter !== 'all' ? here.filter(g => g.kind === filter) : here, total = here.reduce((s, g) => s + g.price * (basket[g.code] ?? 0), 0);
  const go = (kinds: string[], label: string) => { const { x, z } = game.player, l = game.map.lots.filter(q => q.building && (q.shop ? kinds.includes(q.shop.style) : kinds.includes(q.kind))).map(q => { const f = q.building!.footprint, at = { x: (f.x0 + f.x1) / 2, z: q.building!.facing > 0 ? f.z1 + 1.5 : f.z0 - 1.5 }; return { at, name: placeName(q), d: Math.hypot(at.x - x, at.z - z) }; }).sort((a, b) => a.d - b.d)[0]; if (l) { onGuide({ label: l.name ?? label, position: l.at }); onClose(); } };
  if (!here.length && owned) return <><h3>{room?.name}</h3><Empty>Quầy đang hết hàng.</Empty></>;
  if (!here.length) {
    const shown = goods.filter(g => (g.inShop || g.inCafe || g.inBar) && (filter === 'all' || g.kind === filter));
    return <div class="shop-view">
      <div class="shop-nav" role="group" aria-label="Tìm nơi mua">
        <button type="button" class="primary" onClick={() => go(['shop', 'mall'], 'Cửa hàng')}>Cửa hàng</button>
        <button type="button" onClick={() => go(['cafe'], 'Quán cà phê')}>Cà phê</button>
        <button type="button" onClick={() => go(['bar'], 'Quán bar')}>Quán bar</button>
      </div>
      <div class="shop-cats" role="tablist" aria-label="Danh mục">
        {SHOP_FILTERS.map(([k, n]) => <button type="button" role="tab" key={k} aria-selected={filter === k} onClick={() => setFilter(k)}>{n}</button>)}
      </div>
      <ul class="good-grid">
        {shown.map(g => (
          <li class="good-card" key={g.code}>
            <div class="good-thumb"><GoodIcon code={g.code} kind={g.kind} size={62} /></div>
            <b class="good-name">{g.name}</b>
            <StatChips g={g} />
            <span class="good-price"><Price g={g} /></span>
          </li>
        ))}
      </ul>
    </div>;
  }
  const change = (code: string, by: number) => { setKey(crypto.randomUUID()); setNote(''); setBasket(b => ({ ...b, [code]: Math.max(0, Math.min(20, goods.find(g => g.code === code)?.stock ?? 20, (b[code] ?? 0) + by)) })); };
  const pay = async () => { setBusy(true); setNote(''); try { await api.buyGoods(id, here.filter(g => basket[g.code]).map(g => ({ code: g.code, quantity: basket[g.code] })), total, key); setBasket({}); setKey(crypto.randomUUID()); setNote('Đã mua xong.'); game.sound.cash(); onChange(); void load(); } catch (e) { setNote((e as Error).message); } setBusy(false); };
  return <div class={`shop-view${isHotelShop ? ' hotel-boutique' : ''}`}>
    {isHotelShop ? (
      <div class="boutique-head">
        <div>
          <span class="boutique-tag">{style === 'hotelroom' ? 'Minibar & Room Service' : 'Boutique Khách Sạn'}</span>
          <h3 class="shop-room">{room!.name}</h3>
        </div>
        <div class="shop-cats" role="tablist" aria-label="Danh mục">
          {SHOP_FILTERS.map(([k, n]) => <button type="button" role="tab" key={k} aria-selected={filter === k} onClick={() => setFilter(k)}>{n}</button>)}
        </div>
      </div>
    ) : <h3 class="shop-room">{room!.name}</h3>}
    <ul class="good-grid">
      {shownHere.map(g => {
        const qty = basket[g.code] ?? 0;
        return (
          <li class={`good-card${qty > 0 ? ' picked' : ''}`} key={g.code}>
            <div class="good-thumb">
              <GoodIcon code={g.code} kind={g.kind} size={62} />
              {g.quantity > 0 && <b class="good-qty">Có {g.quantity}</b>}
            </div>
            <b class="good-name">{g.name}</b>
            <StatChips g={g} />
            <span class="good-price"><Price g={g} /></span>
            <span class="good-step">
              <button type="button" aria-label={`Bớt ${g.name}`} disabled={!qty} onClick={() => change(g.code, -1)}>−</button>
              <output>{qty}</output>
              <button type="button" aria-label={`Thêm ${g.name}`} onClick={() => change(g.code, 1)}>+</button>
            </span>
          </li>
        );
      })}
    </ul>
    {note && <p class="note" role="status">{note}</p>}
    <button type="button" class="primary paynow" disabled={!total || busy || (wallet?.balance ?? 0) < total} onClick={pay}>
      {!total ? 'Chọn món' : (wallet?.balance ?? 0) < total ? `Cần ${money(total)}` : `Trả ${money(total)}`}
    </button>
  </div>;
}
