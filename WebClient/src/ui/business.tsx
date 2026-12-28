import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { ApiError, money, type Api, type Business as Office, type Premises, type ShopView, type Wallet } from '../net/api';
import { LineChart } from './chart';
import type { Target } from './map';
import { Empty, Failed, Loading } from './window/states';

const TRADES = { cafe: 'Quán cà phê', shop: 'Cửa hàng' } as const;
type Act = (work: (key: string) => Promise<unknown>, done: string) => Promise<boolean>;
interface Props { game: Game; api: Api; id: string; wallet: Wallet | null; onChange: () => void; onGuide: (t: Target) => void; onClose: () => void }

/** The shops a player runs: opening one, stock, prices, staff, money and results. */
export function Business({ game, api, id, wallet, onChange, onGuide, onClose }: Props) {
  const [office, setOffice] = useState<Office | null>(null), [open, setOpen] = useState<string | null>(null), [error, setError] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), key = useRef(crypto.randomUUID());
  const load = () => api.business(id).then(setOffice, e => setError((e as Error).message)); useEffect(() => { void load(); return game.on('business', () => void load()); }, []);
  // Without an answer the order may have gone through, so a second try keeps the key and the server counts it once.
  const act: Act = async (work, done) => {
    setBusy(true); setError(''); setNote('');
    try { await work(key.current); key.current = crypto.randomUUID(); setNote(done); await load(); onChange(); return true; } catch (e) { setError((e as Error).message); if (!(e instanceof ApiError && e.status === 0)) key.current = crypto.randomUUID(); return false; } finally { setBusy(false); }
  };
  if (!office) return error ? <Failed text={error} /> : <Loading />;
  const shop = office.shops.find(s => s.id === open) ?? (office.shops.length === 1 && open !== 'new' ? office.shops[0] : null), guide = (label: string, position: { x: number; z: number }, id: string) => { onGuide({ label, position, id }); onClose(); };
  const word = <>{note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}</>;
  if (open === 'new' || (!office.shops.length && open !== null)) return <Opening office={office} cash={wallet?.balance ?? 0} busy={busy} word={word} onBack={() => setOpen(null)} onGuide={guide} onOpen={(p, name, style, capital) => act(k => api.openShop(id, p.parcelId, name, style, capital, office.licence + p.lease + capital, k), 'Đã khai trương. Hãy nhập hàng để đón khách.').then(ok => { if (ok) { game.sound.cash(); setOpen(null); } })} />;
  if (shop) return <Running key={shop.id} {...{ api, office, shop, busy, act, word }} onBack={office.shops.length > 1 ? () => setOpen(null) : null} onNew={office.shops.length < office.maxShops ? () => { setNote(''); setOpen('new'); } : null} onGuide={() => guide(shop.name, shop.position, shop.parcelId)} />;
  return <>{office.closed.map(c => <p class="error" key={c.name}>{c.reason}</p>)}{office.shops.length ? <ul class="rows">{office.shops.map(s => <li key={s.id}><button onClick={() => setOpen(s.id)}><span>{s.name}<small>{s.address}</small></span><b>{money(s.balance)}</b></button></li>)}</ul>
    : <><p>Thuê một mặt bằng, đặt tên, nhập hàng và tự đặt giá. Cư dân ghé mua theo giờ; người chơi khác mua trực tiếp tại quầy.</p><p>Giấy phép {money(office.licence)}. Mở cửa từ {office.opens} đến {office.closes} giờ.</p></>}{word}
    {office.shops.length < office.maxShops && <button class="primary" onClick={() => setOpen('new')}>Tìm mặt bằng</button>}</>;
}

function Opening({ office, cash, busy, word, onBack, onGuide, onOpen }: { office: Office; cash: number; busy: boolean; word: preact.ComponentChildren; onBack: () => void; onGuide: (label: string, at: { x: number; z: number }, id: string) => void; onOpen: (p: Premises, name: string, style: 'cafe' | 'shop', capital: number) => void }) {
  const [style, setStyle] = useState<'cafe' | 'shop'>('cafe'), [place, setPlace] = useState<Premises | null>(null), [name, setName] = useState(''), [capital, setCapital] = useState(150);
  const list = [...office.places].sort((a, b) => Number(b.own) - Number(a.own) || b[style] - a[style]).slice(0, 12), total = place ? office.licence + place.lease + Math.round(capital * 100) : 0;
  return <><button class="link" onClick={place ? () => setPlace(null) : onBack}>{place ? 'Chọn mặt bằng khác' : 'Quay lại'}</button>
    <div class="choice" role="radiogroup" aria-label="Loại hình">{(['cafe', 'shop'] as const).map(k => <button key={k} role="radio" aria-checked={style === k} onClick={() => setStyle(k)}>{TRADES[k]}</button>)}</div>
    {!place ? <>{list.length ? <ul class="rows places">{list.map(p => <li key={p.parcelId}><button onClick={() => setPlace(p)}><span>{p.address}<small>{p.ward}, khoảng {p[style]} khách ghé mỗi ngày</small></span><b>{p.own ? 'Nhà của bạn' : `${money(p.lease)}/ngày`}</b></button></li>)}</ul> : <Empty>Hiện không còn mặt bằng trống.</Empty>}</>
      : <form class="pay" onSubmit={e => { e.preventDefault(); onOpen(place, name, style, Math.round(capital * 100)); }}><p><b>{place.address}</b>, {place.ward}. Khoảng {place[style]} khách ghé mỗi ngày khi kệ đủ hàng.</p><button type="button" onClick={() => onGuide(place.address, place.position, place.parcelId)}>Tới xem trước</button>
        <label>Tên trên biển hiệu<input value={name} minLength={3} maxLength={32} required autocomplete="off" onInput={e => setName((e.target as HTMLInputElement).value)} /></label><label>Vốn ban đầu (RC)<input type="number" min={0} step={10} value={capital} required inputMode="decimal" onInput={e => setCapital(Number((e.target as HTMLInputElement).value) || 0)} /></label>
        <dl class="sums"><dt>Giấy phép</dt><dd>{money(office.licence)}</dd><dt>Thuê ngày đầu</dt><dd>{money(place.lease)}</dd><dt>Vốn</dt><dd>{money(Math.round(capital * 100))}</dd><dt>Tổng</dt><dd>{money(total)}</dd></dl>
        <button class="primary" disabled={busy || total > cash}>{total > cash ? `Thiếu tiền mặt: cần ${money(total)}` : 'Khai trương'}</button></form>}{word}</>;
}

const TABS = [['stock', 'Hàng hóa'], ['books', 'Sổ sách'], ['people', 'Vận hành']] as const;
function Running({ api, office, shop: s, busy, act, word, onBack, onNew, onGuide }: { api: Api; office: Office; shop: ShopView; busy: boolean; act: Act; word: preact.ComponentChildren; onBack: (() => void) | null; onNew: (() => void) | null; onGuide: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('stock'), [order, setOrder] = useState<Record<string, number>>({}), [ending, setEnding] = useState(false), today = s.days.find(d => d.day === office.day), total = s.goods.reduce((n, g) => n + g.wholesale * (order[g.code] ?? 0), 0);
  const add = (code: string, by: number, stock: number) => setOrder(o => ({ ...o, [code]: Math.max(0, Math.min(office.shelf - stock, (o[code] ?? 0) + by)) })), empty = s.goods.every(g => !g.stock);
  return <>{onBack && <button class="link" onClick={onBack}>Tất cả cửa hàng</button>}<div class="account"><small>{s.name}, {s.address}</small><p class="big">{money(s.balance)}</p><p class="number">Hôm nay {today ? `${today.customers} khách, lãi ${money(today.profit)}` : 'chưa có khách'}</p></div>
    {empty ? <p class="error">Kệ đang trống, khách không mua được gì.</p> : !s.staff && <p class="error">Chưa thuê nhân viên: chỉ bán cho cư dân khi bạn đứng trong cửa hàng.</p>}{word}
    <div class="tabs" role="tablist">{TABS.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab === 'stock' && <><ul class="rows ware">{s.goods.map(g => <li key={g.code}><div><span>{g.name}<small>Còn {g.stock}. Nhập {money(g.wholesale)}, giá thường {money(g.usual)}</small></span><Price value={g.price} max={g.usual * 3} onSet={v => act(() => api.shopPrice(s.id, g.code, v), `Giá bán ${g.name.toLowerCase()} là ${money(v)}.`)} name={g.name} /></div>
      <span class="count"><button aria-label={`Bớt 10 ${g.name}`} disabled={!order[g.code]} onClick={() => add(g.code, -10, g.stock)}>−</button><output>{order[g.code] ?? 0}</output><button aria-label={`Nhập thêm 10 ${g.name}`} disabled={g.stock + (order[g.code] ?? 0) >= office.shelf} onClick={() => add(g.code, 10, g.stock)}>+</button></span></li>)}</ul>
      <button class="primary paynow" disabled={!total || busy || total > s.balance} onClick={async () => { if (await act(k => api.shopOrder(s.id, s.goods.filter(g => order[g.code]).map(g => ({ code: g.code, quantity: order[g.code] })), total, k), 'Hàng đã lên kệ.')) setOrder({}); }}>{!total ? 'Chọn hàng cần nhập' : total > s.balance ? `Quỹ không đủ: cần ${money(total)}` : `Nhập hàng, trả ${money(total)}`}</button></>}
    {tab === 'books' && <>{s.days.length > 1 && <LineChart title="Lãi mỗi ngày" points={s.days.map(d => [d.day, d.profit])} format={money} />}{today ? <dl class="sums"><dt>Doanh thu hôm nay</dt><dd class="in">{money(today.revenue)}</dd><dt>Tiền hàng đã bán</dt><dd>{money(today.goods)}</dd><dt>Lương</dt><dd>{money(today.wages)}</dd><dt>Thuê mặt bằng</dt><dd>{money(today.lease)}</dd><dt>Lãi</dt><dd class={today.profit < 0 ? 'out' : 'in'}>{money(today.profit)}</dd><dt>Khách mua</dt><dd>{today.customers}</dd><dt>Khách ra về tay không</dt><dd>{today.missed}</dd></dl> : <Empty>Hôm nay chưa phát sinh gì.</Empty>}
      {!!today?.missed && <small>Khách bỏ về khi giá cao, món họ cần đã hết hoặc không đủ người phục vụ.</small>}<Cash balance={s.balance} busy={busy} onMove={(v, done) => act(k => api.shopMoney(s.id, v, k), done)} /></>}
    {tab === 'people' && <><div class="rows"><div class="staff"><span>Nhân viên<small>Mỗi người {money(office.wage)} một giờ mở cửa, phục vụ {office.perStaff} khách một giờ</small></span><span class="count"><button aria-label="Bớt nhân viên" disabled={busy || !s.staff} onClick={() => act(() => api.shopStaff(s.id, s.staff - 1), 'Đã cập nhật nhân sự.')}>−</button><output>{s.staff}</output><button aria-label="Thuê thêm nhân viên" disabled={busy || s.staff >= office.maxStaff} onClick={() => act(() => api.shopStaff(s.id, s.staff + 1), 'Đã cập nhật nhân sự.')}>+</button></span></div></div>
      <dl class="sums"><dt>Khách ghé mỗi ngày</dt><dd>khoảng {s.visitors}</dd><dt>Giờ mở cửa</dt><dd>{office.opens} đến {office.closes} giờ</dd><dt>Mặt bằng</dt><dd>{s.leased ? `${money(s.lease)}/ngày` : 'Nhà của bạn'}</dd></dl>
      <button onClick={onGuide}>Chỉ đường tới cửa hàng</button>{onNew && <button onClick={onNew}>Mở thêm cửa hàng</button>}{ending ? <div class="confirm"><p>Đóng {s.name}? Quỹ và một nửa tiền hàng còn lại về ví của bạn. Giấy phép không được hoàn.</p><div class="row"><button class="danger" disabled={busy} onClick={() => act(() => api.closeShop(s.id), 'Đã đóng cửa hàng.')}>Đóng cửa hàng</button><button onClick={() => setEnding(false)}>Giữ lại</button></div></div> : <button class="link" onClick={() => setEnding(true)}>Đóng cửa hàng</button>}</>}</>;
}
function Price({ value, max, name, onSet }: { value: number; max: number; name: string; onSet: (v: number) => void }) {
  return <label class="price">Giá bán<input key={value} type="number" inputMode="decimal" min={0.1} max={max / 100} step={0.1} defaultValue={String(value / 100)} aria-label={`Giá bán ${name}`} onChange={e => { const i = e.target as HTMLInputElement, v = Math.round(Number(i.value) * 100); if (v > 0 && v !== value) onSet(v); else i.value = String(value / 100); }} /></label>;
}
function Cash({ balance, busy, onMove }: { balance: number; busy: boolean; onMove: (amount: number, done: string) => Promise<boolean> }) {
  const [amount, setAmount] = useState(''), cents = Math.round(Number(amount) * 100) || 0, go = async (v: number, done: string) => { if (await onMove(v, done)) setAmount(''); };
  return <form class="pay" onSubmit={e => e.preventDefault()}><label>Số tiền (RC)<input type="number" min={1} step="0.01" inputMode="decimal" value={amount} onInput={e => setAmount((e.target as HTMLInputElement).value)} /></label><div class="row"><button type="button" class="primary" disabled={busy || cents <= 0 || cents > balance} onClick={() => go(-cents, `Đã rút ${money(cents)} về ví.`)}>Rút về ví</button><button type="button" disabled={busy || cents <= 0} onClick={() => go(cents, `Đã góp ${money(cents)} vào quỹ.`)}>Góp thêm vốn</button></div></form>;
}
