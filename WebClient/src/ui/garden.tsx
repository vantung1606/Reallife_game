import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { type Api, type CropRow, type GardenInfo, money } from '../net/api';
import type { BedView } from '../world/gardens';
import { Portrait } from './fishing/parts';
import './fishing/fishing.css';
import './garden.css';
import type { Target } from './map';
import { Primer, readAgain } from './primer';
import { Failed, Loading } from './window/states';

type Tab = 'beds' | 'seeds' | 'sell';
interface Props { game: Game; api: Api; id: string; onGuide: (t: Target) => void; onChange: () => void; onClose: () => void }
interface Inner extends Props { data: GardenInfo; load: () => Promise<void>; /** Shows the way to the own garden or walks straight to a specific bed. */ toGarden: (bed?: number, label?: string) => void }
const TABS: [Tab, string][] = [['beds', 'Luống'], ['seeds', 'Hạt giống'], ['sell', 'Nông sản']], LAST = 'realm.seed';
/** A length of time in the words people use. */
export const lasting = (seconds: number) => { const m = Math.max(1, Math.ceil(seconds / 60)); return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`; };
/** What a bed needs, in a few words. */
export const wants = (v: BedView | null) => !v ? 'Đang trống' : v.ripe ? 'Chín rồi' : v.moist <= 0 ? 'Đất khô, cần tưới' : v.thirsty ? 'Nên tưới thêm' : `Còn ${lasting(v.left)}`;

/** The garden behind the own house: its beds, the seeds and what was picked. */
export function GardenPage(p: Props) {
  const { game, api, id } = p, [data, setData] = useState<GardenInfo | null>(null), [error, setError] = useState(''), [, turn] = useState(0), [guideKey, setGuideKey] = useState(0), load = () => api.garden(id).then(d => { setData(d); setError(''); }, e => setError((e as Error).message)), [tab, setTab] = useState<Tab>(emptyHere(game) ? 'seeds' : 'beds');
  useEffect(() => { void load(); const off = [game.on('bag', () => void load()), game.on('garden', () => turn(n => n + 1))], t = setInterval(() => turn(n => n + 1), 1000); return () => { off.forEach(f => f()); clearInterval(t); }; }, []);
  if (!data) return error ? <Failed text={error} /> : <Loading />;
  const toGarden = (bed?: number, label?: string) => {
    const at = bed !== undefined ? game.bedPlace(bed) : game.gardenPlace;
    if (!at) return;
    const text = label ?? 'Vườn sau nhà';
    p.onGuide({ label: text, position: at, exact: true });
    if (game.inGarden && !game.room && !game.car && !game.bikeId) game.walkTo(at, text, 0.45);
    p.onClose();
  };
  const inner: Inner = { ...p, data, load, toGarden }, carried = data.crops.reduce((n, c) => n + c.quantity, 0);
  return <>
    <Primer key={guideKey} code="garden" api={api} id={id} />
    <div class="rank angler-level garden-level"><b>Cấp làm vườn {data.level}</b><span>{data.next === null ? `${data.xp} điểm` : `${data.xp}/${data.next} điểm`}</span><div class="meter"><i style={{ transform: `scaleX(${data.next === null ? 1 : (data.xp - data.from) / (data.next - data.from)})` }} /></div></div>
    <div class="groups" role="tablist" aria-label="Vườn nhà">{TABS.map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{n}{k === 'sell' && carried > 0 ? ` ${carried}` : ''}</button>)}<button type="button" onClick={() => { readAgain('garden'); setGuideKey(k => k + 1); }}>Hướng dẫn</button></div>
    {error && <p class="error" role="alert">{error}</p>}{tab === 'beds' ? <Beds {...inner} /> : tab === 'seeds' ? <Seeds {...inner} /> : <Produce {...inner} />}
  </>;
}
/** Whether the player stands before a bed with nothing in it. */
const emptyHere = (game: Game) => { const at = game.ownBed; return at !== null && !game.ownBeds.find(b => b.number === at)?.view; };

function Beds({ game, toGarden }: Inner) {
  const beds = game.ownBeds, here = game.ownBed, planted = beds.filter(b => b.view).length, dry = beds.filter(b => b.view?.thirsty).length, ripe = beds.filter(b => b.view?.ripe).length;
  if (!beds.length) return <p>Bạn chưa có nhà nên chưa có vườn.</p>;
  const freeBed = beds.find(b => !b.view), dryBed = beds.find(b => b.view?.thirsty), ripeBed = beds.find(b => b.view?.ripe);
  const targetBed = freeBed ?? ripeBed ?? dryBed, goLabel = freeBed ? (game.inGarden ? 'Đi tới luống trống' : 'Chỉ đường ra vườn sau nhà') : game.inGarden ? 'Đi tới luống cần chăm' : 'Chỉ đường tới vườn sau nhà';
  return <>
    <p class="garden-hint">{planted ? `Đang trồng ${planted} trong ${beds.length} luống.${ripe ? ` ${ripe} luống đã chín.` : ''}${dry ? ` ${dry} luống cần tưới.` : ''}` : 'Vườn nằm ngay ở sân sau nhà (đi vòng qua lối hông ra hàng rào sau). Chạm vào một luống để đi thẳng tới đó.'}</p>
    {!emptyHere(game) && <button class="primary garden-go" onClick={() => toGarden(targetBed?.number, freeBed ? 'Luống đất trống' : 'Vườn sau nhà')}>{goLabel}</button>}
    <ul class="garden-beds">{beds.map(({ number, view: v }, i) => {
      const action = !v ? 'Chạm để gieo' : v.ripe ? 'Thu hoạch' : v.thirsty ? 'Cần tưới' : 'Xem luống';
      return <li key={number} class={`${v?.ripe ? 'ripe' : v?.thirsty ? 'dry' : ''}${number === here ? ' here' : ''}`}>
        <button type="button" class="garden-bed" onClick={() => toGarden(number, v ? v.crop.name : `Luống trống ${i + 1}`)}>
          {v ? <Portrait game={game} code={v.crop.code} /> : <span class="soil" aria-hidden="true" />}
          <b>{v?.crop.name ?? `Luống ${i + 1}`}</b>
          <small>{wants(v)}</small>
          {v && !v.ripe && <div class="meter"><i style={{ transform: `scaleX(${v.part})` }} /></div>}
          <span class="bed-tap">{number === here ? 'Đang đứng ở đây' : action}</span>
        </button>
      </li>;
    })}</ul>
    <h3>Cách trồng</h3>
    <ol class="howto">
      <li>Từ cửa chính, đi vòng qua hông nhà (lối đỗ xe) ra hàng rào phía sau là thấy 6 luống đất.</li>
      <li>Đứng sát một luống trống rồi chạm “Gieo hạt” (hoặc mở mục Hạt giống để chọn cây).</li>
      <li>Tưới nước thì cây mới lớn. Đất khô cây chỉ tạm dừng chứ không héo, trời mưa thì khỏi tưới.</li>
      <li>Có ngôi sao vàng là chín, chạm “Thu hoạch”. Nông sản để ăn, nấu bếp hoặc bán cho xe thu mua.</li>
    </ol>
  </>;
}

function Seeds({ game, data, toGarden, onClose }: Inner) {
  const last = localStorage.getItem(LAST), beds = game.ownBeds, free = emptyHere(game), freeBed = beds.find(b => !b.view);
  const hereBed = game.ownBed !== null ? beds.find(b => b.number === game.ownBed) : null;
  const list = [...data.crops].sort((a, b) => Number(b.code === last) - Number(a.code === last));
  const sow = (c: CropRow) => { localStorage.setItem(LAST, c.code); game.sow(c.code); onClose(); };
  const reason = !freeBed ? 'Cả 6 luống đều đang có cây. Hãy tưới nước hoặc thu hoạch bớt trước khi gieo mới.' : hereBed?.view ? `Luống trước mặt đang trồng ${hereBed.view.crop.name.toLowerCase()}. Hãy đi sang một luống trống để gieo.` : game.inGarden ? 'Bạn đang ở sân nhà nhưng chưa đứng sát luống đất trống ở sát hàng rào sau.' : 'Vườn nằm ở sân sau nhà. Bấm nút bên dưới để đi vòng qua hông nhà tới luống đất trống.';
  return <>
    {free ? <p class="garden-hint ready">Bạn đang đứng trước luống trống. Chọn hạt bên dưới để gieo ngay.</p> : <div class="garden-callout" role="status"><p>{reason}</p>{freeBed && <button class="primary garden-go" onClick={() => toGarden(freeBed.number, 'Luống đất trống')}>{game.inGarden ? 'Đi tới luống trống' : 'Chỉ đường tới vườn sau nhà'}</button>}</div>}
    <ul class="shop-list garden-seeds">{list.map(c => {
      const low = data.level < c.minLevel;
      const hint = low ? `Cần cấp ${c.minLevel}` : !free ? (freeBed ? 'Cần đứng sát luống' : 'Hết luống trống') : '';
      return <li key={c.code}><Portrait game={game} code={c.code} /><span class="seed-meta"><b>{c.name}</b><small>Lớn trong {lasting(c.seconds)}, tưới một lần ẩm {lasting(c.moist)}</small><small>Được {c.least}–{c.most}, bán {money(c.price)}/phần</small></span><span class="gear-do"><button class="primary sown" disabled={!free || low} onClick={() => sow(c)}>Gieo {money(c.seedPrice)}</button>{hint && <small class={`seed-note${low ? ' error' : ''}`}>{hint}</small>}</span></li>;
    })}</ul>
  </>;
}

function Produce({ game, api, id, data, load, toGarden, onChange }: Inner) {
  const [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(''), [keys] = useState(() => new Map<string, string>()), list = data.crops.filter(c => c.quantity > 0), left = data.market - data.sold;
  const sell = async (c: CropRow, n: number) => { const what = `${c.code} ${n}`, key = keys.get(what) ?? crypto.randomUUID(); keys.set(what, key); setBusy(c.code); setNote(''); setError(''); try { const paid = await api.sellProduce(id, c.code, n, key); keys.delete(what); game.sound.cash(); setNote(`Đã bán ${n} ${c.name.toLowerCase()}, nhận ${money(paid)}.`); onChange(); await load(); } catch (e) { setError((e as Error).message); if ((e as { code?: string }).code !== 'offline') keys.delete(what); } setBusy(''); };
  return <><p>Xe thu mua dừng ở vườn nhà bạn. Hôm nay đã trả bạn {money(data.sold)}, nhiều nhất {money(data.market)} một ngày.</p>{note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    {list.length ? <ul class="shop-list garden-seeds">{list.map(c => { const n = Math.min(c.quantity, Math.floor(left / c.price)); return <li key={c.code}><Portrait game={game} code={c.code} /><span class="seed-meta"><b>{c.name} × {c.quantity}</b><small>{c.about}</small><small>{money(c.price)} mỗi phần</small></span><span class="gear-do"><button class="primary" disabled={!game.inGarden || n < 1 || !!busy} onClick={() => void sell(c, n)}>{busy === c.code ? 'Đang bán…' : n < 1 ? 'Mai bán tiếp' : `Bán ${n}, ${money(n * c.price)}`}</button>{!game.inGarden && <small class="seed-note">Về sân nhà để bán</small>}</span></li>; })}</ul> : <p>Chưa có gì để bán. Thu hoạch xong thì nông sản nằm trong túi đồ và ở đây.</p>}
    {list.length > 0 && !game.inGarden && <button class="primary garden-go" onClick={() => toGarden(undefined, 'Vườn sau nhà')}>Về vườn để bán</button>}</>;
}
