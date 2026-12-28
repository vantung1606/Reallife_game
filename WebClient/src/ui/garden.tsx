import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { type Api, type CropRow, type GardenInfo, money } from '../net/api';
import type { BedView } from '../world/gardens';
import { Portrait } from './fishing/parts';
import './fishing/fishing.css';
import './garden.css';
import type { Target } from './map';
import { Failed, Loading } from './window/states';

type Tab = 'beds' | 'seeds' | 'sell';
interface Props { game: Game; api: Api; id: string; onGuide: (t: Target) => void; onChange: () => void; onClose: () => void }
interface Inner extends Props { data: GardenInfo; load: () => Promise<void>; /** Shows the way to the own garden. */ toGarden: () => void }
const TABS: [Tab, string][] = [['beds', 'Luống'], ['seeds', 'Hạt giống'], ['sell', 'Nông sản']], LAST = 'realm.seed';
/** A length of time in the words people use. */
export const lasting = (seconds: number) => { const m = Math.max(1, Math.ceil(seconds / 60)); return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`; };
/** What a bed needs, in a few words. */
export const wants = (v: BedView | null) => !v ? 'Đang trống' : v.ripe ? 'Chín rồi' : v.moist <= 0 ? 'Đất khô, cần tưới' : v.thirsty ? 'Nên tưới thêm' : `Còn ${lasting(v.left)}`;

/** The garden behind the own house: its beds, the seeds and what was picked. */
export function GardenPage(p: Props) {
  const { game, api, id } = p, [data, setData] = useState<GardenInfo | null>(null), [error, setError] = useState(''), [, turn] = useState(0), load = () => api.garden(id).then(d => { setData(d); setError(''); }, e => setError((e as Error).message)), [tab, setTab] = useState<Tab>(emptyHere(game) ? 'seeds' : 'beds');
  useEffect(() => { void load(); const off = [game.on('bag', () => void load()), game.on('garden', () => turn(n => n + 1))], t = setInterval(() => turn(n => n + 1), 1000); return () => { off.forEach(f => f()); clearInterval(t); }; }, []);
  if (!data) return error ? <Failed text={error} /> : <Loading />;
  const toGarden = () => { const at = game.gardenPlace; if (at) { p.onGuide({ label: 'Vườn nhà', position: at, exact: true }); p.onClose(); } }, inner: Inner = { ...p, data, load, toGarden }, carried = data.crops.reduce((n, c) => n + c.quantity, 0);
  return <><div class="rank angler-level garden-level"><b>Cấp làm vườn {data.level}</b><span>{data.next === null ? `${data.xp} điểm` : `${data.xp}/${data.next} điểm`}</span><div class="meter"><i style={{ transform: `scaleX(${data.next === null ? 1 : (data.xp - data.from) / (data.next - data.from)})` }} /></div></div>
    <div class="groups" role="tablist" aria-label="Vườn nhà">{TABS.map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{n}{k === 'sell' && carried > 0 ? ` ${carried}` : ''}</button>)}</div>
    {error && <p class="error" role="alert">{error}</p>}{tab === 'beds' ? <Beds {...inner} /> : tab === 'seeds' ? <Seeds {...inner} /> : <Produce {...inner} />}</>;
}
/** Whether the player stands before a bed with nothing in it. */
const emptyHere = (game: Game) => { const at = game.ownBed; return at !== null && !game.ownBeds.find(b => b.number === at)?.view; };

function Beds({ game, toGarden }: Inner) {
  const beds = game.ownBeds, here = game.ownBed, planted = beds.filter(b => b.view).length, dry = beds.filter(b => b.view?.thirsty).length, ripe = beds.filter(b => b.view?.ripe).length; if (!beds.length) return <p>Bạn chưa có nhà nên chưa có vườn.</p>;
  return <><p>{planted ? `Đang trồng ${planted} trong ${beds.length} luống.${ripe ? ` ${ripe} luống đã chín.` : ''}${dry ? ` ${dry} luống cần tưới.` : ''}` : 'Vườn sau nhà đang trống. Gieo hạt là có rau ăn, có hàng bán.'}</p>
    <ul class="garden-beds">{beds.map(({ number, view: v }, i) => <li key={number} class={`${v?.ripe ? 'ripe' : v?.thirsty ? 'dry' : ''}${number === here ? ' here' : ''}`}>{v ? <Portrait game={game} code={v.crop.code} /> : <span class="soil" aria-hidden="true" />}<b>{v?.crop.name ?? `Luống ${i + 1}`}</b><small>{wants(v)}</small>{v && !v.ripe && <div class="meter"><i style={{ transform: `scaleX(${v.part})` }} /></div>}</li>)}</ul>
    {!game.inGarden && <button class="primary" onClick={toGarden}>Chỉ đường tới vườn</button>}
    <h3>Cách trồng</h3><ol class="howto"><li>Đứng trước một luống trống ở sân sau rồi chạm “Gieo hạt”.</li><li>Tưới nước thì cây mới lớn. Đất khô cây chỉ đứng yên chứ không héo, trời mưa thì khỏi tưới.</li><li>Có ngôi sao vàng là chín, chạm “Thu hoạch”.</li><li>Rau củ để ăn, để nấu ở bếp nhà mình hoặc bán cho xe thu mua. Sang vườn hàng xóm thì tưới giúp được.</li></ol></>;
}

function Seeds({ game, data, toGarden, onClose }: Inner) {
  const last = localStorage.getItem(LAST), free = emptyHere(game), list = [...data.crops].sort((a, b) => Number(b.code === last) - Number(a.code === last)), sow = (c: CropRow) => { localStorage.setItem(LAST, c.code); game.sow(c.code); onClose(); };
  return <>{free ? <p>Bạn đang đứng trước luống trống. Chọn hạt để gieo.</p> : <><p>Đứng trước một luống trống trong vườn rồi chọn hạt để gieo.</p>{!game.inGarden && <button class="primary" onClick={toGarden}>Chỉ đường tới vườn</button>}</>}
    <ul class="shop-list">{list.map(c => { const low = data.level < c.minLevel; return <li key={c.code}><Portrait game={game} code={c.code} /><span><b>{c.name}</b><small>Lớn trong {lasting(c.seconds)}, tưới một lần ẩm {lasting(c.moist)}</small><small>Được {c.least} đến {c.most}, bán {money(c.price)} mỗi phần</small>{low && <small class="error">Cần cấp làm vườn {c.minLevel}</small>}</span><span class="gear-do"><button class="primary sown" disabled={!free || low} onClick={() => sow(c)}>Gieo {money(c.seedPrice)}</button></span></li>; })}</ul></>;
}

function Produce({ game, api, id, data, load, toGarden, onChange }: Inner) {
  const [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(''), [keys] = useState(() => new Map<string, string>()), list = data.crops.filter(c => c.quantity > 0), left = data.market - data.sold;
  const sell = async (c: CropRow, n: number) => { const what = `${c.code} ${n}`, key = keys.get(what) ?? crypto.randomUUID(); keys.set(what, key); setBusy(c.code); setNote(''); setError(''); try { const paid = await api.sellProduce(id, c.code, n, key); keys.delete(what); game.sound.cash(); setNote(`Đã bán ${n} ${c.name.toLowerCase()}, nhận ${money(paid)}.`); onChange(); await load(); } catch (e) { setError((e as Error).message); if ((e as { code?: string }).code !== 'offline') keys.delete(what); } setBusy(''); };
  return <><p>Xe thu mua dừng ở vườn nhà bạn. Hôm nay đã trả bạn {money(data.sold)}, nhiều nhất {money(data.market)} một ngày.</p>{note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    {list.length ? <ul class="shop-list">{list.map(c => { const n = Math.min(c.quantity, Math.floor(left / c.price)); return <li key={c.code}><Portrait game={game} code={c.code} /><span><b>{c.name} × {c.quantity}</b><small>{c.about}</small><small>{money(c.price)} mỗi phần</small></span><span class="gear-do"><button class="primary" disabled={!game.inGarden || n < 1 || !!busy} onClick={() => void sell(c, n)}>{busy === c.code ? 'Đang bán…' : n < 1 ? 'Mai bán tiếp' : `Bán ${n}, ${money(n * c.price)}`}</button></span></li>; })}</ul> : <p>Chưa có gì để bán. Thu hoạch xong thì nông sản nằm trong túi đồ và ở đây.</p>}
    {list.length > 0 && !game.inGarden && <button class="primary" onClick={toGarden}>Về vườn để bán</button>}</>;
}
