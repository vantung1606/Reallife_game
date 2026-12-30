import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiError, money, type Api, type Diamonds, type GemOrder } from '../net/api';
import type { Game } from '../game/game';
import { Failed, Loading } from './window/states';

const WHY: Record<string, string> = { weekly: 'Nhiệm vụ tuần', daily: 'Nhiệm vụ ngày', top_up: 'Nạp tiền', exchange: 'Đổi lấy RC', outfit: 'Mua trang phục', speed: 'Tăng tốc xây dựng', login: 'Quà đăng nhập', season: 'Đổi huy hiệu' }, TABS = [['quests', 'Nhiệm vụ tuần'], ['spend', 'Đổi và mua'], ['buy', 'Nạp']] as const;
/** These are counted in cents. */
export const dongs = (n: number) => `${n.toLocaleString('vi-VN')}đ`;
const inMoney = new Set(['wages', 'saving']), count = (n: number) => n.toLocaleString('vi-VN'), dong = (n: number) => `${count(n)} đ`;
export const Gem = () => <svg class="gem" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10l4 6-9 11L3 10z" /><path class="cut" d="M3 10h18M9 10l3 11 3-11-3-6z" /></svg>;
/** Tells the whole game when asking has found a paid order that no message spoke of. */
export const noticePaid = (game: Game, before: Diamonds | null, now: Diamonds) => { const o = before && now.topUp?.orders.find(q => q.paidAt && before.topUp?.orders.some(p => p.code === q.code && !p.paidAt)); if (o) game.orderPaid(o.code); };
const left = (until: string) => { const h = Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 3_600_000)); return h >= 24 ? `${Math.floor(h / 24)} ngày` : h ? `${h} giờ` : 'chưa đầy một giờ'; };

/** The diamonds of the account: how to earn them this week, what they buy, and topping up. */
export function Diamonds({ game, api, id, start = 'quests', onChange, onWardrobe, onVip }: { game: Game; start?: (typeof TABS)[number][0]; api: Api; onVip: () => void; id: string; onChange: () => void | Promise<void>; onWardrobe: () => void }) {
  const [d, setD] = useState<Diamonds | null>(null), [tab, setTab] = useState<(typeof TABS)[number][0]>(start), [error, setError] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(''), [amount, setAmount] = useState(10), key = useRef(crypto.randomUUID());
  const was = useRef<Diamonds | null>(null), load = () => api.diamonds(id).then(v => { noticePaid(game, was.current, v); was.current = v; setD(v); }, e => setError((e as Error).message)); useEffect(() => { void load(); return game.on('order', () => void load()); }, []);
  // While an order waits for its transfer, the bank's answer is looked for now and then.
  const waiting = !!d?.topUp?.orders.some(o => !o.paidAt); useEffect(() => { if (tab !== 'buy' || !waiting) return; const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [tab, waiting]);
  // Topping up is switched off: the weekly tasks take the place of that tab.
  useEffect(() => { if (d && !d.topUp && tab === 'buy') setTab('quests'); }, [d, tab]);
  if (!d) return error ? <Failed text={error} /> : <Loading />;
  const act = async (what: string, run: () => Promise<string>) => {
    setBusy(what); setError(''); setNote(''); try { const said = await run(); key.current = crypto.randomUUID(); await Promise.all([load(), onChange()]); setNote(said); } catch (e) { setError((e as Error).message); if (!(e instanceof ApiError && e.status === 0)) key.current = crypto.randomUUID(); } setBusy('');
  };
  const open = d.quests.filter(q => !q.claimed).reduce((n, q) => n + q.gems, 0);
  return <><div class="treasure"><Gem /><b>{count(d.balance)}</b><span>kim cương</span></div>
    <div class="tabs" role="tablist">{TABS.filter(([k]) => k !== 'buy' || d.topUp).map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => { setTab(k); setError(''); setNote(''); }}>{n}</button>)}</div>
    {note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    {tab === 'quests' && <><p>{open ? `Còn ${count(open)} kim cương để nhận. ` : 'Bạn đã nhận hết thưởng tuần này. '}Nhiệm vụ đổi sau {left(d.weekEnds)}.</p><ul class="weekly">{d.quests.map(q => { const done = q.value >= q.goal, show = (n: number) => (inMoney.has(q.code) ? count(Math.floor(n / 100)) : count(n)); return <li key={q.code} class={q.claimed ? 'claimed' : ''}><div><b>{q.name}</b><small>{q.about}</small><div class="meter"><i style={{ transform: `scaleX(${q.value / q.goal})` }} /></div></div>
      {q.claimed ? <span class="got">Đã nhận</span> : done ? <button class="primary" disabled={!!busy} onClick={() => void act(q.code, async () => `Bạn nhận được ${await api.claimWeekly(id, q.code)} kim cương.`)}>Nhận {q.gems} <Gem /></button> : <span class="goal"><b>{q.gems} <Gem /></b><small>{show(q.value)}/{show(q.goal)}</small></span>}</li>; })}</ul></>}
    {tab === 'spend' && <><form class="pay" onSubmit={e => { e.preventDefault(); void act('exchange', async () => { await api.exchangeGems(id, amount, key.current); return `Đã đổi ${count(amount)} kim cương lấy ${money(amount * d.rate)}.`; }); }}><label>Số kim cương muốn đổi<input type="number" min={1} max={Math.min(d.most, Math.max(1, d.balance))} step={1} required value={amount} onInput={e => setAmount(Math.floor(Number(e.currentTarget.value)))} /></label><button class="primary" disabled={!!busy || amount < 1 || amount > d.balance}>Đổi lấy {money(Math.max(0, amount) * d.rate)}</button></form><small>1 kim cương đổi được {money(d.rate)}. RC không đổi ngược lại thành kim cương.</small>
      <button onClick={onVip}>Bộ sưu tập VIP</button><button onClick={onWardrobe}>Mua trang phục</button>{d.history.length > 0 && <><h3>Gần đây</h3><ul class="rows">{d.history.map((h, i) => <li key={i}><span>{WHY[h.kind] ?? h.kind}<small>{new Date(h.createdAt).toLocaleString('vi-VN')}</small></span><b class={h.amount < 0 ? 'out' : 'in'}>{h.amount > 0 ? '+' : ''}{count(h.amount)}</b></li>)}</ul></>}</>}
    {tab === 'buy' && d.topUp && (<><div class="packs">{d.topUp.packs.map(p => <button key={p.code} disabled={!!busy} onClick={() => void act(p.code, async () => { await api.orderGems(id, p.code); return 'Chuyển khoản đúng số tiền và lời nhắn bên dưới.'; })}><b>{count(p.gems)} <Gem /></b><span>{dong(p.price)}</span></button>)}</div>{d.topUp.orders.map(o => <Order key={o.code} o={o} byHand={d.topUp!.byHand} name={d.topUp!.bundles.find(b => b.code === o.pack)?.name} />)}</>)}
  </>;
}

/** What to write into the bank transfer; the picture code holds the same. */
export function Order({ o, byHand, name }: { o: GemOrder; byHand: boolean; /** The bundle it is for. */ name?: string }) {
  const [picture, setPicture] = useState(''); useEffect(() => { if (o.paidAt) return; let live = true; void import('qrcode-generator').then(({ default: qrcode }) => { const q = qrcode(0, 'M'); q.addData(o.qr); q.make(); if (live) setPicture(q.createDataURL(6, 12)); }); return () => { live = false; }; }, [o.qr, o.paidAt]);
  if (o.paidAt) return <p class="note">Đã nhận {dong(o.price)}. {name ? `${name} đã vào tủ đồ và túi xe` : `Cộng ${count(o.gems)} kim cương`}. Mã {o.code}.</p>;
  return <section class="gem-order" aria-label={name ? `${name}, đơn ${o.code}` : `Đơn ${o.code}`}>{picture && <img src={picture} width={200} height={200} alt="Mã QR chuyển khoản" />}<dl><dt>Ngân hàng</dt><dd>{o.bank}</dd><dt>Số tài khoản</dt><dd>{o.account}</dd><dt>Chủ tài khoản</dt><dd>{o.holder}</dd><dt>Số tiền</dt><dd>{dong(o.price)}</dd><dt>Lời nhắn</dt><dd><b>{o.code}</b></dd></dl><p class="gem-wait" role="status"><i aria-hidden="true" />{byHand ? 'Đang chờ chủ game xác nhận' : 'Đang chờ tiền về'}</p><small>Quét mã bằng ứng dụng ngân hàng, giữ nguyên số tiền và lời nhắn. {byHand ? 'Chủ game xem tài khoản rồi duyệt đơn, quà tự vào sau khi duyệt.' : 'Tiền tới là quà tự vào ngay, không cần tải lại trang.'}</small></section>;
}
