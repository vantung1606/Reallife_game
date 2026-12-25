import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game, Line, QualityName } from '../game/game';
import { savedQuality } from '../game/game';
import { clockText } from '../world/daylight';
import { money, type Api, type CharacterDetail, type Parcel, type Wallet } from '../net/api';
import type { Rect } from '../world/types';
import { Clothes } from './creator';
import { EMOTES, ZONES } from './labels';
import { Conversation } from './talk';
import { Activity, Energy } from './work';

/** A place the player is being shown the way to. */
interface Target { label: string; position: { x: number; z: number } }

const PRIVATE = 'Cá nhân, không công khai tên';
type Panel = 'none' | 'search' | 'wardrobe' | 'wallet' | 'settings';
const COLORS: Record<string, string> = { tower: '#7f9fae', shophouse: '#d3a86f', house: '#c98566', apartment: '#a99a86', industrial: '#8c979d', civic: '#e3d6b8', hospital: '#7fc0c2', school: '#e2c566', mall: '#b9707c' };

export function Hud({ game, api, me, items, onItems, onLeave }: { game: Game; api: Api; me: CharacterDetail; items: string[]; onItems: (i: string[]) => void; onLeave: () => void }) {
  const [panel, setPanel] = useState<Panel>('none'), [parcel, setParcel] = useState<string | null>(null), [place, setPlace] = useState(''), [clock, setClock] = useState(clockText(game.minute)), [online, setOnline] = useState(1), [state, setState] = useState('connecting'), [wallet, setWallet] = useState<Wallet | null>(null), [target, setTarget] = useState<Target | null>(null), [help, setHelp] = useState(!localStorage.getItem('realm.help'));
  const id = me.character.id, refresh = () => api.wallet(id).then(setWallet, () => {}), toggle = (p: Panel) => setPanel(q => (q === p ? 'none' : p));
  const guide = (p: Parcel | null) => { setTarget(p && { label: p.placeName ?? p.address.split(',')[0], position: p.position }); game.guide(p?.position ?? null); };
  useEffect(() => { void refresh(); const off = [game.on('place', setPlace), game.on('clock', setClock), game.on('online', setOnline), game.on('money', refresh), game.on('target', p => setTarget({ label: p.label, position: p })), game.on('state', setState), game.on('parcel', l => setParcel(l.parcelId)), game.on('key', c => { if (c === 'Enter') document.querySelector<HTMLInputElement>('.chat input')?.focus(); else if (c === 'KeyE') game.use(); else if (c === 'KeyT') game.greet(); else if (c === 'KeyF') toggle('search'); else if (c === 'KeyO') toggle('wardrobe'); else if (c === 'Escape') { setPanel('none'); setParcel(null); game.ask('bye'); } else if (/^Digit[1-6]$/.test(c)) game.playEmote(EMOTES[+c.slice(5) - 1][0]); })]; return () => off.forEach(f => f()); }, []);
  return <div class="hud">
    <header class="who"><b>{me.character.name}</b><span><time>{clock}</time> {place || 'NOVA CITY'}</span><Energy game={game} /></header>
    <Conversation game={game} />
    <Activity game={game} api={api} id={id} />
    <div class="top"><button class="cash" onClick={() => toggle('wallet')} aria-expanded={panel === 'wallet'}>{wallet ? money(wallet.balance) : '…'}</button><button onClick={() => toggle('search')} aria-expanded={panel === 'search'}>Tìm địa chỉ <kbd>F</kbd></button><button onClick={() => toggle('wardrobe')} aria-expanded={panel === 'wardrobe'}>Tủ đồ <kbd>O</kbd></button><button onClick={() => toggle('settings')} aria-expanded={panel === 'settings'}>Cài đặt</button></div>
    <Minimap game={game} target={target} online={online} onClear={() => guide(null)} />
    {state !== 'online' && <div class="banner" role="status">{state === 'replaced' ? <>Nhân vật vừa vào từ một cửa sổ khác. <button onClick={() => location.reload()}>Vào lại tại đây</button></> : 'Đang kết nối thành phố…'}</div>}
    {panel === 'search' && <Search api={api} onPick={p => { setParcel(p.parcelId); guide(p); setPanel('none'); }} onClose={() => setPanel('none')} />}
    {panel === 'wallet' && wallet && <aside class="panel"><Owned api={api} id={id} onPick={p => { setParcel(p.parcelId); setPanel('none'); }} /><h2>Ví của bạn</h2><p class="big">{money(wallet.balance)}</p><ul class="rows">{wallet.entries.map(e => <li key={e.id}><span>{e.description}<small>{new Date(e.createdAt).toLocaleString('vi-VN')}</small></span><b class={e.amount < 0 ? 'out' : 'in'}>{e.amount > 0 ? '+' : ''}{money(e.amount)}</b></li>)}</ul></aside>}
    {panel === 'wardrobe' && <Wardrobe game={game} api={api} id={id} items={items} onSave={async i => { await api.wear(id, 'Mặc hằng ngày', i); onItems(i); await game.wear(api, id, { gender: me.character.displayGender, appearance: me.appearance, items: i }); }} />}
    {panel === 'settings' && <Settings game={game} onLeave={onLeave} />}
    {parcel && <ParcelCard key={parcel} api={api} id={parcel} me={me} balance={wallet?.balance ?? 0} onGuide={guide} onChange={refresh} onClose={() => setParcel(null)} />}
    <Chat game={game} />
    <div class="emotes" aria-label="Cử chỉ">{EMOTES.map(([k, n], i) => <button key={k} onClick={() => game.playEmote(k)}><kbd>{i + 1}</kbd>{n}</button>)}</div>
    {help && <div class="help"><p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> đi lại, giữ <kbd>Shift</kbd> để chạy nhanh, <kbd>C</kbd> đổi sang đi bộ.</p><p>Kéo chuột để nhìn quanh. Lăn chuột từ gương mặt lên tới toàn thành phố.</p><p>Bấm vào một tòa nhà để xem địa chỉ và mua bán. Đứng trước cửa nhấn <kbd>E</kbd> để vào trong; nhiều nơi đang tuyển người làm. Gặp cư dân thì nhấn <kbd>T</kbd> để hỏi chuyện.</p><button class="primary" onClick={() => { localStorage.setItem('realm.help', '1'); setHelp(false); }}>Đã hiểu</button></div>}
  </div>;
}

function Owned({ api, id, onPick }: { api: Api; id: string; onPick: (p: Parcel) => void }) {
  const [list, setList] = useState<Parcel[]>([]); useEffect(() => { api.properties(id).then(setList, () => {}); }, []);
  return list.length ? <><h2>Đất của bạn</h2><ul class="rows">{list.map(p => <li key={p.parcelId}><button onClick={() => onPick(p)}><span>{p.address.split(',')[0]}<small>{p.areaM2.toLocaleString('vi-VN')} m²</small></span>{p.listing && <b>Đang bán</b>}</button></li>)}</ul></> : null;
}

function Minimap({ game, target, online, onClear }: { game: Game; target: Target | null; online: number; onClear: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), [away, setAway] = useState(0);
  useEffect(() => {
    const S = 1.2, base = document.createElement('canvas'), g = base.getContext('2d')!, px = (v: number) => (v + 60) * S; base.width = 2480 * S; base.height = 1080 * S; g.fillStyle = '#93a878'; g.fillRect(0, 0, base.width, base.height);
    const box = (r: Rect, c: string) => { g.fillStyle = c; g.fillRect(px(r.x0), px(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); }; for (const l of game.map.lots) box(l.bounds, l.kind === 'park' ? '#6f9a57' : '#cfccc0'); g.strokeStyle = '#f7f4ea'; for (const r of game.map.roads) { g.lineWidth = r.width * S; g.beginPath(); g.moveTo(px(r.x0), px(r.z0)); g.lineTo(px(r.x1), px(r.z1)); g.stroke(); } for (const l of game.map.lots) if (l.building) box(l.building.footprint, COLORS[l.building.style] ?? '#999');
    const draw = () => { const c = canvas.current; if (!c) return; const o = c.getContext('2d')!, W = c.width, p = game.player, k = 0.85 / S; o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = '#93a878'; o.fillRect(0, 0, W, W); o.translate(W / 2, W / 2); o.rotate(game.heading); o.scale(k, k); o.translate(-px(p.x), -px(p.z)); o.drawImage(base, 0, 0);
      o.setTransform(1, 0, 0, 1, W / 2, W / 2); o.rotate(game.heading); if (target) { let dx = (target.position.x - p.x) * 0.85, dz = (target.position.z - p.z) * 0.85; const l = Math.hypot(dx, dz), m = W / 2 - 12; if (l > m) { dx *= m / l; dz *= m / l; } o.fillStyle = '#e2571c'; o.beginPath(); o.arc(dx, dz, 7, 0, 7); o.fill(); o.lineWidth = 2; o.strokeStyle = '#fff'; o.stroke(); setAway(Math.round(Math.hypot(target.position.x - p.x, target.position.z - p.z))); }
      o.rotate(-p.yaw + Math.PI); o.fillStyle = '#12343b'; o.strokeStyle = '#fff'; o.lineWidth = 2; o.beginPath(); o.moveTo(0, -11); o.lineTo(7, 8); o.lineTo(0, 4); o.lineTo(-7, 8); o.closePath(); o.stroke(); o.fill(); }; const timer = setInterval(draw, 66); return () => clearInterval(timer);
  }, [target]);
  return <div class="map"><canvas ref={canvas} width={208} height={208} aria-label="Bản đồ quanh bạn" /><div class="views"><button onClick={() => game.zoomTo(1.1)}>Mặt</button><button onClick={() => game.zoomTo(4.2)}>Người</button><button onClick={() => game.zoomTo(45)}>Phố</button><button onClick={() => game.zoomTo(1500)}>Toàn cảnh</button></div>{target && <p>{target.label}: còn {away} m <button onClick={onClear}>Bỏ</button></p>}<small>{online} người đang chơi</small></div>;
}

function Search({ api, onPick, onClose }: { api: Api; onPick: (p: Parcel) => void; onClose: () => void }) {
  const [query, setQuery] = useState(''), [page, setPage] = useState(1), [found, setFound] = useState<{ data: Parcel[]; total: number } | null>(null), [error, setError] = useState('');
  useEffect(() => { if (query.trim().length < 2) { setFound(null); return; } let live = true; const t = setTimeout(() => api.search(query.trim(), page).then(r => { if (live) { setFound(r); setError(''); } }, e => live && setError(e.message)), 250); return () => { live = false; clearTimeout(t); }; }, [query, page]);
  return <aside class="panel"><h2>Tìm địa chỉ</h2><input autofocus type="search" placeholder="Số nhà, tên đường, bệnh viện…" value={query} onInput={e => { setQuery(e.currentTarget.value); setPage(1); }} onKeyDown={e => e.key === 'Escape' && onClose()} />{error && <p class="error">{error}</p>}{found && (found.data.length ? <><ul class="rows">{found.data.map(p => <li key={p.parcelId}><button onClick={() => onPick(p)}><span>{p.placeName ?? p.address.split(',').slice(0, 1)}<small>{p.address}</small></span>{p.listing && <b>{money(p.listing.price)}</b>}</button></li>)}</ul><div class="pages"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</button><span>{page} / {Math.ceil(found.total / 8)}</span><button disabled={page * 8 >= found.total} onClick={() => setPage(page + 1)}>Sau</button></div></> : <p>Không có địa chỉ nào khớp. Thử tên đường ngắn hơn.</p>)}</aside>;
}

function ParcelCard({ api, id, me, balance, onGuide, onChange, onClose }: { api: Api; id: string; me: CharacterDetail; balance: number; onGuide: (p: Parcel) => void; onChange: () => void; onClose: () => void }) {
  const [p, setP] = useState<Parcel | null>(null), [past, setPast] = useState<Awaited<ReturnType<Api['history']>>>([]), [asking, setAsking] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), key = useRef(crypto.randomUUID());
  const load = () => Promise.all([api.parcel(id).then(setP), api.history(id).then(setPast)]).catch(e => setError(e.message)); useEffect(() => { void load(); }, [id]);
  if (!p) return <aside class="panel parcel">{error ? <p class="error">{error}</p> : <p>Đang tải…</p>}</aside>;
  const act = async (work: () => Promise<void>, done: string) => { setBusy(true); setError(''); try { await work(); setMessage(done); setAsking(false); key.current = crypto.randomUUID(); await load(); onChange(); } catch (e) { setError((e as Error).message); await load(); } finally { setBusy(false); } };
  const mine = p.owner.mine, listing = p.listing;
  return <aside class="panel parcel"><button class="close" aria-label="Đóng" onClick={onClose}>×</button><h2>{p.placeName ?? p.address.split(',')[0]}</h2><p>{p.address}</p>
    <dl><dt>Mã thửa</dt><dd>{p.parcelCode}</dd><dt>Diện tích</dt><dd>{p.areaM2.toLocaleString('vi-VN')} m²</dd><dt>Quy hoạch</dt><dd>{ZONES[p.zoningCode] ?? p.zoningCode}</dd><dt>Chủ sở hữu</dt><dd>{mine ? 'Bạn' : p.owner.name ?? PRIVATE}</dd><dt>Giá tham khảo</dt><dd>{money(p.referencePrice)}</dd></dl>
    {message && <p class="note" role="status">{message}</p>}{error && <p class="error" role="alert">{error}</p>}
    <div class="row"><button onClick={() => onGuide(p)}>Chỉ đường</button>
      {listing && !mine && !asking && <button class="primary" disabled={balance < listing.price} onClick={() => setAsking(true)}>{balance < listing.price ? `Giá ${money(listing.price)}, chưa đủ tiền` : `Mua với giá ${money(listing.price)}`}</button>}</div>
    {asking && listing && <div class="confirm"><p>Mua thửa đất này với giá {money(listing.price)}? Bạn sẽ còn {money(balance - listing.price)}.</p><div class="row"><button onClick={() => setAsking(false)}>Để sau</button><button class="primary" disabled={busy} onClick={() => act(() => api.buy(listing.id!, me.character.id, listing.price, key.current), 'Đã mua. Giấy chứng nhận đứng tên bạn.')}>Mua đất</button></div></div>}
    {mine && !listing && <form class="row" onSubmit={e => { e.preventDefault(); const v = Number(new FormData(e.currentTarget as HTMLFormElement).get('price')); void act(() => api.sell(p.parcelId, me.character.id, Math.round(v * 100)), 'Đã đăng bán.'); }}><input name="price" type="number" min={1} step="0.01" placeholder="Giá bán (RC)" required /><button class="primary" disabled={busy}>Đăng bán</button></form>}
    <h3>Lịch sử sở hữu</h3><ol class="rows">{past.map(h => <li key={h.certificateNumber}><span>{h.ownerName ?? (mine && !h.releasedAt ? 'Bạn' : PRIVATE)}<small>{h.certificateNumber}, từ {new Date(h.acquiredAt).toLocaleDateString('vi-VN')}</small></span>{h.price !== null && <b>{money(h.price)}</b>}</li>)}</ol></aside>;
}

function Wardrobe({ game, api, id, items, onSave }: { game: Game; api: Api; id: string; items: string[]; onSave: (i: string[]) => Promise<void> }) {
  const [owned, setOwned] = useState<string[]>([]), [draft, setDraft] = useState(items), [error, setError] = useState(''), [busy, setBusy] = useState(false); useEffect(() => { api.wardrobe(id).then(w => setOwned(w.items), e => setError(e.message)); }, []);
  return <aside class="panel"><h2>Tủ đồ</h2><Clothes game={game} owned={owned} items={draft} onChange={setDraft} />{error && <p class="error">{error}</p>}<button class="primary" disabled={busy || draft.join() === items.join()} onClick={async () => { setBusy(true); setError(''); try { await onSave(draft); } catch (e) { setError((e as Error).message); } setBusy(false); }}>Mặc bộ này</button></aside>;
}
function Settings({ game, onLeave }: { game: Game; onLeave: () => void }) {
  const [quality, setQuality] = useState(savedQuality()), [volume, setVolume] = useState(game.sound.volume), [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t); }, []);
  return <aside class="panel"><h2>Cài đặt</h2><div class="choice" role="radiogroup" aria-label="Chất lượng hình">{([['low', 'Nhẹ máy'], ['medium', 'Vừa'], ['high', 'Đẹp nhất']] as [QualityName, string][]).map(([k, n]) => <button role="radio" aria-checked={quality === k} onClick={() => { setQuality(k); localStorage.setItem('realm.quality', k); }}>{n}</button>)}</div>{quality !== savedQuality() || <p class="note">Chất lượng hình đổi sau khi tải lại trang. <button onClick={() => location.reload()}>Tải lại</button></p>}<label>Âm lượng<input type="range" min={0} max={1} step={0.05} value={volume} onInput={e => { const v = Number(e.currentTarget.value); setVolume(v); game.sound.volume = v; }} /></label><p>{game.fps} khung hình/giây</p><button onClick={onLeave}>Về màn hình chọn nhân vật</button></aside>;
}
function Chat({ game }: { game: Game }) {
  const [lines, setLines] = useState<Line[]>([]), end = useRef<HTMLDivElement>(null); useEffect(() => game.on('chat', l => setLines(a => [...a.slice(-49), l])), []); useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [lines]);
  return <div class="chat"><div class="log" role="log">{lines.map(l => <p key={l.id} class={l.system ? 'system' : ''}>{l.name && <b>{l.name}</b>} {l.text}</p>)}<div ref={end} /></div><form onSubmit={e => { e.preventDefault(); const i = (e.currentTarget as HTMLFormElement).elements.namedItem('text') as HTMLInputElement, t = i.value.trim(); if (t) game.chat(t); i.value = ''; i.blur(); }}><input name="text" maxLength={200} autocomplete="off" placeholder="Nhấn Enter để nói với người ở gần" onKeyDown={e => e.key === 'Escape' && e.currentTarget.blur()} /></form></div>;
}
