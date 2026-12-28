import { useEffect, useState } from 'preact/hooks';
import { AT_STALL, nearestPier } from '../../fishing/water';
import { metres } from '../../game/fare';
import type { Game } from '../../game/game';
import { money, type Api, type BookPage, type FishRank, type Fishing, type Gear } from '../../net/api';
import type { Target } from '../map';
import './fishing.css';
import { Portrait, Stars, useFishing } from './parts';
import { shareTrophy } from './share';
import { feedsNow, heavyText, hoursText, longText, RARITY, seasonText, WATERS, waterText } from './words';
import { Failed, Loading } from '../window/states';

export type FishingTab = 'places' | 'basket' | 'book' | 'stall' | 'ranks';
interface Props { game: Game; api: Api; id: string; name: string; start?: FishingTab; onGuide: (t: Target) => void; onChange: () => void; onClose: () => void }
interface Inner extends Props { data: Fishing; load: () => Promise<void>; near: boolean; toStall: () => void }
const TABS: [FishingTab, string][] = [['places', 'Chỗ câu'], ['basket', 'Giỏ cá'], ['book', 'Sổ cá'], ['stall', 'Quầy'], ['ranks', 'Xếp hạng']];

/** Everything about fishing that is not the fishing itself. */
export function FishingPage(p: Props) {
  const { game, api, id } = p, { data, error, load } = useFishing(game, api, id), [tab, setTab] = useState<FishingTab>(p.start ?? 'places'), [near, setNear] = useState(false);
  useEffect(() => { const look = () => { const at = nearestPier(game.map, game.player.x, game.player.z); setNear(!!at && at.far <= AT_STALL); }; look(); const t = setInterval(look, 1000); return () => clearInterval(t); }, []);
  if (!data) return error ? <Failed text={error} /> : <Loading />;
  const toStall = () => { const at = nearestPier(game.map, game.player.x, game.player.z); if (at) { p.onGuide({ label: at.pier.name, position: { x: at.pier.x, z: at.pier.z } }); p.onClose(); } }, inner: Inner = { ...p, data, load, near, toStall }, kinds = data.book.filter(b => b.caught).length;
  return <><div class="rank angler-level"><b>Cấp câu cá {data.level}</b><span>{data.next === null ? `${data.xp} điểm` : `${data.xp}/${data.next} điểm`}</span><div class="meter"><i style={{ transform: `scaleX(${data.next === null ? 1 : (data.xp - data.from) / (data.next - data.from)})` }} /></div></div>
    <div class="groups" role="tablist" aria-label="Câu cá">{TABS.map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{n}{k === 'basket' && data.basket.length > 0 ? ` ${data.basket.length}` : k === 'book' ? ` ${kinds}/${data.book.length}` : ''}</button>)}</div>
    {tab === 'places' ? <Places {...inner} /> : tab === 'basket' ? <Basket {...inner} /> : tab === 'book' ? <Book {...inner} /> : tab === 'stall' ? <Stall {...inner} /> : <Ranks {...inner} />}</>;
}

function Places({ game, data, onGuide, onClose }: Inner) {
  const me = game.player, hour = Math.floor(game.minute / 60), spots = (game.map.piers ?? []).map(q => ({ q, far: Math.hypot(q.x - me.x, q.z - me.z), here: data.book.filter(b => b.waters.includes(q.kind)) })).sort((a, b) => a.far - b.far);
  return <><ul class="rows spots">{spots.map(({ q, far, here }) => <li key={q.name}><span>{q.name}<small>{WATERS[q.kind]}, cách {metres(far)}. {here.length} loài, đang đi ăn {here.filter(b => feedsNow(b, hour, data.season)).length}, bạn đã câu được {here.filter(b => b.caught).length}.</small></span><button onClick={() => { onGuide({ label: q.name, position: { x: q.x, z: q.z } }); onClose(); }}>Chỉ đường</button></li>)}</ul>
    <h3>Cách câu</h3><ol class="howto"><li>Đứng sát mép nước ở bất cứ ao, hồ, sông, biển nào rồi chạm “Câu cá”.</li><li>Giữ nút “Quăng” để lấy đà, thả tay khi vòng vàng nằm đúng chỗ bạn muốn.</li><li>Phao nhấp nháy là cá đang rỉa. Đợi phao chìm hẳn và hiện dấu chấm than thì giật.</li><li>Giữ “Thu dây” để kéo cá vào. Dây sang màu đỏ thì buông tay một chút, nếu không sẽ đứt.</li></ol><small>Mỗi loài có vùng nước, giờ, mùa và mồi riêng. Mang cá tới quầy ở bến câu để bán.</small></>;
}

function Basket({ game, api, id, data, load, near, toStall, onChange }: Inner) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set()), [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [key, setKey] = useState(crypto.randomUUID()), names = new Map(data.book.map(b => [b.code, b]));
  const picked = data.basket.filter(f => chosen.has(f.id)), list = picked.length ? picked : data.basket, worth = list.reduce((s, f) => s + f.price, 0), toggle = (f: string) => { setKey(crypto.randomUUID()); setChosen(s => { const n = new Set(s); if (!n.delete(f)) n.add(f); return n; }); };
  const run = async (what: () => Promise<string>) => { setBusy(true); setError(''); setNote(''); try { setNote(await what()); setChosen(new Set()); setKey(crypto.randomUUID()); await load(); } catch (e) { setError((e as Error).message); } setBusy(false); };
  if (!data.basket.length) return <><p>Giỏ đang trống. Cá câu được sẽ nằm ở đây, chứa được {data.room} con.</p>{note && <p class="note" role="status">{note}</p>}</>;
  return <><p>{data.basket.length}/{data.room} con. Hôm nay quầy đã trả bạn {money(data.sold)}, nhiều nhất {money(data.market)} một ngày.</p>{note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    <ul class="fish-list">{data.basket.map(f => { const b = names.get(f.code); return <li key={f.id}><button role="checkbox" aria-checked={chosen.has(f.id)} onClick={() => toggle(f.id)}><Portrait game={game} code={f.code} /><span>{b?.name ?? f.code}<small>{longText(f.mm)}, {heavyText(f.g)}</small></span><b>{money(f.price)}</b></button></li>; })}</ul>
    <div class="row sticky">{near ? <button class="primary" disabled={busy} onClick={() => void run(async () => { const paid = await api.sellFish(id, list.map(f => f.id), key); game.sound.cash(); game.changedTackle(); onChange(); return `Đã bán, nhận ${money(paid)}.`; })}>{picked.length ? `Bán ${picked.length} con` : 'Bán hết'}, {money(worth)}</button> : <button class="primary" onClick={toStall}>Tới quầy gần nhất để bán</button>}<button disabled={busy || !picked.length} onClick={() => void run(async () => { await api.releaseFish(id, picked.map(f => f.id)); game.changedTackle(); return `Đã thả ${picked.length} con về nước.`; })}>Thả{picked.length ? ` ${picked.length}` : ''}</button></div></>;
}

const FILTERS: [string, string, (b: BookPage) => boolean][] = [['all', 'Tất cả', () => true], ['fresh', 'Nước ngọt', b => b.waters.some(w => w !== 'sea')], ['sea', 'Biển', b => b.waters.includes('sea')], ['rare', 'Hiếm', b => b.rarity >= 3], ['mine', 'Đã có', b => b.caught > 0]];
function Book({ game, api, id, name, data }: Inner) {
  const [filter, setFilter] = useState('all'), [open, setOpen] = useState<string | null>(null), page = data.book.find(b => b.code === open), list = data.book.filter(FILTERS.find(f => f[0] === filter)![2]), have = data.book.filter(b => b.caught).length; if (page) return <Page {...{ game, api, id, name }} page={page} onBack={() => setOpen(null)} />;
  return <><p>{have === data.book.length ? 'Bạn đã câu được đủ mọi loài. Cả thành phố nể bạn!' : `Đã câu được ${have} trong ${data.book.length} loài.`}</p><div class="choice small" role="group" aria-label="Lọc sổ cá">{FILTERS.map(([k, n]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{n}</button>)}</div>
    <ul class="book">{list.map(b => <li key={b.code}><button class={`r${b.rarity}${b.caught ? '' : ' unknown'}`} onClick={() => setOpen(b.code)}><Portrait game={game} code={b.code} dark={!b.caught} /><b>{b.name ?? 'Chưa gặp'}</b><small>{b.caught ? longText(b.bestMm ?? 0) : waterText(b.waters)}</small></button></li>)}</ul>{!list.length && <p>Chưa có loài nào ở mục này.</p>}</>;
}
function Page({ game, api, id, name, page: b, onBack }: { game: Game; api: Api; id: string; name: string; page: BookPage; onBack: () => void }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), run = async (what: () => Promise<string>) => { setBusy(true); try { setNote(await what()); } catch (e) { setNote((e as Error).message); } setBusy(false); }, day = (at: string | null) => (at ? new Date(at).toLocaleDateString('vi-VN') : '');
  return <article class={`fish-page r${b.rarity}`}><button class="to-book" onClick={onBack}>Về sổ cá</button><Portrait game={game} code={b.code} dark={!b.caught} large name={b.name ?? 'Loài chưa gặp'} /><h3>{b.name ?? 'Loài chưa gặp'}</h3><Stars n={b.rarity} /><p>{b.about ?? 'Câu được một con thì trang này sẽ mở ra.'}</p>
    <dl><dt>Sống ở</dt><dd>{waterText(b.waters)}</dd><dt>Đi ăn</dt><dd>{hoursText(b)}</dd><dt>Mùa</dt><dd>{seasonText(b.seasons)}</dd><dt>Dài</dt><dd>{b.minCm} đến {b.maxCm} cm</dd>{b.baits && <><dt>Thích mồi</dt><dd>{b.baits.map(q => BAIT_NAMES[q] ?? q).join(', ')}</dd></>}{b.caught > 0 && <><dt>Dài nhất</dt><dd><b>{longText(b.bestMm ?? 0)}</b></dd><dt>Nặng nhất</dt><dd><b>{heavyText(b.bestG ?? 0)}</b></dd><dt>Đã câu</dt><dd>{b.caught} con</dd><dt>Lần đầu</dt><dd>{day(b.firstAt)}</dd></>}</dl>
    {note && <p class="note" role="status">{note}</p>}{b.caught > 0 && <div class="row"><button class="primary" disabled={busy} onClick={() => void run(async () => { await api.boastFish(id, b.code); return 'Người ở gần đã nghe bạn khoe.'; })}>Khoe với mọi người</button><button disabled={busy} onClick={() => void run(() => shareTrophy(game, { code: b.code, name: b.name!, rarity: b.rarity, mm: b.bestMm ?? 0, g: b.bestG ?? 0 }, name))}>Gửi ảnh</button></div>}</article>;
}
const BAIT_NAMES: Record<string, string> = { giun: 'giun đất', bot: 'bột thơm', tep: 'tép tươi', moi_gia: 'mồi giả' };

function Stall({ game, api, id, data, load, near, toStall, onChange }: Inner) {
  const [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(''), [choice, setChoice] = useState(game.angler.choice), [keys] = useState(() => new Map<string, string>());
  const buy = async (g: Gear) => { const key = keys.get(g.code) ?? crypto.randomUUID(); keys.set(g.code, key); setBusy(g.code); setNote(''); setError(''); try { await api.buyGear(id, g.code, key); keys.delete(g.code); game.sound.cash(); game.changedTackle(); setNote(`Đã mua ${g.name.toLowerCase()}.`); onChange(); await load(); } catch (e) { setError((e as Error).message); if ((e as { code?: string }).code !== 'offline') keys.delete(g.code); } setBusy(''); };
  const wear = (g: Gear) => { game.angler.choose({ [g.kind]: g.code }); if (g.kind === 'rod') game.angler.reach = g.reach; setChoice(game.angler.choice); }, power = (g: Gear) => `Chịu lực ${g.strength.toLocaleString('vi-VN')}, xa ${g.reach.toLocaleString('vi-VN')} m`;
  return <>{near ? <p>Quầy ở bến câu đang mở. Cần mua một lần dùng mãi, mồi thì hết dần.</p> : <><p>Muốn mua thì phải tới một quầy ở bến câu.</p><button class="primary" onClick={toStall}>Tới quầy gần nhất</button></>}{note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    {(['rod', 'bait'] as const).map(kind => <section key={kind}><h3>{kind === 'rod' ? 'Cần câu' : 'Mồi'}</h3><ul class="shop-list">{data.gear.filter(g => g.kind === kind).map(g => { const used = choice[kind] === g.code, low = data.level < g.minLevel; return <li key={g.code}><Portrait game={game} code={g.code} /><span><b>{g.name}</b><small>{g.about}</small><small>{kind === 'rod' ? power(g) : `Đang có ${g.quantity}. Gói ${g.pack} mồi.`}</small>{low && <small class="error">Cần cấp câu cá {g.minLevel}</small>}</span><span class="gear-do">{g.quantity > 0 && <button aria-pressed={used} disabled={used} onClick={() => wear(g)}>{used ? 'Đang dùng' : 'Dùng'}</button>}{(kind === 'bait' || !g.quantity) && <button class="primary" disabled={!near || low || !!busy} onClick={() => void buy(g)}>{busy === g.code ? 'Đang mua…' : g.price ? money(g.price) : 'Nhận'}</button>}</span></li>; })}</ul></section>)}</>;
}

const LISTS: [string, string, (r: FishRank) => string][] = [['count', 'Nhiều cá', r => `${r.value.toLocaleString('vi-VN')} con`], ['size', 'Cá lớn', r => heavyText(r.value)], ['rare', 'Cá hiếm', r => `${r.value.toLocaleString('vi-VN')} con`], ['book', 'Đủ loài', r => `${r.value} loài`]];
function Ranks({ api, id }: Inner) {
  const [by, setBy] = useState('count'), [list, setList] = useState<FishRank[] | null>(null), [error, setError] = useState(''), show = LISTS.find(l => l[0] === by)![2]; useEffect(() => { let live = true; setList(null); api.fishRanks(id, by).then(r => live && setList(r), e => live && setError((e as Error).message)); return () => { live = false; }; }, [by]);
  return <><div class="choice small" role="group" aria-label="Bảng xếp hạng">{LISTS.map(([k, n]) => <button key={k} aria-pressed={by === k} onClick={() => setBy(k)}>{n}</button>)}</div>{error && <p class="error" role="alert">{error}</p>}{list && (list.length ? <ol class="ranks">{list.map((r, i) => <li key={i} class={`p${r.place}${r.mine ? ' mine' : ''}`}><i>{r.place}</i><span>{r.name}{r.species && <small>{r.species}</small>}</span><b>{show(r)}</b></li>)}</ol> : <p>Chưa ai có tên ở đây. Bạn mở hàng nhé!</p>)}{by === 'rare' && <small>Tính cá từ bậc {RARITY[4].toLowerCase()} trở lên.</small>}</>;
}
