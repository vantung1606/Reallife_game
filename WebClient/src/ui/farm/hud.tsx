import { useEffect, useRef, useState } from 'preact/hooks';
import { DEEDS, type FarmNews, type Square } from '../../farm/session';
import type { Game } from '../../game/game';
import { type Api, type FarmInfo, money } from '../../net/api';
import { Portrait } from '../fishing/parts';
import type { Target } from '../map';
import { Icon } from '../mobile/icons';
import './farm.css';
import type { FarmTab } from './page';
import { lasting, QUALITY, stageName, wants } from './words';

/** The own farm as the server knows it, asked again whenever something changed. */
export function useFarm(game: Game, api: Api, id: string, wanted = true) {
  const [data, setData] = useState<FarmInfo | null>(null), [error, setError] = useState(''), wait = useRef(0), load = () => api.farm(id).then(d => { setData(d); game.farmBrush = d.brush; setError(''); }, e => setError((e as Error).message));
  useEffect(() => { if (!wanted) return; void load(); const off = game.on('farm', () => { clearTimeout(wait.current); wait.current = window.setTimeout(() => void load(), 450); }); return () => { off(); clearTimeout(wait.current); }; }, [wanted]); return { data, error, load, put: (d: FarmInfo) => { setData(d); game.farmBrush = d.brush; } };
}
const Bar = ({ name, part, text, kind }: { name: string; part: number; text: string; kind: string }) => <div class={`gauge ${kind}${part < 0.34 && kind !== 'grown' ? ' low' : ''}`}><span>{name}</span><div class="meter" role="img" aria-label={`${name} ${text}`}><i style={{ transform: `scaleX(${Math.min(1, Math.max(0, part))})` }} /></div><b>{text}</b></div>;

/** What stands on the square the player looks at or has touched, and what can be done with it. */
export function FarmHud({ game, api, id, onPage, onGuide }: { game: Game; api: Api; id: string; onPage: (tab: FarmTab, plot?: number) => void; onGuide: (t: Target) => void }) {
  const [near, setNear] = useState(false), [square, setSquare] = useState<Square | null>(null), [seeds, setSeeds] = useState(false), [placing, setPlacing] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), key = useRef(''), { data, put } = useFarm(game, api, id, near);
  useEffect(() => { const t = setInterval(() => { const f = game.farm, { x, z } = game.player, on = !!f && !game.room && !game.car && !game.bikeId && f.inside(x, z); setNear(on); setSquare(on ? f!.here : null); setPlacing(on ? f!.placing : null); if (!on) setSeeds(false); }, 250); return () => clearInterval(t); }, []);
  const farm = game.farm; if (!farm) return null; const news = <News game={game} data={data} onGuide={onGuide} onPage={onPage} />; if (!near) return news;
  if (placing) {
    const kind = data?.kinds.find(k => k.kind === placing), site = farm.site, have = data?.items[placing] ?? 0, build = async () => { if (!site?.fits || busy) return; key.current ||= crypto.randomUUID(); setBusy(true); setError(''); try { put(await api.farmDo(id, 'works', key.current, { kind: placing, plot: site.plot.id, cell: site.cell })); farm.placing = null; game.sound.success(); key.current = ''; } catch (e) { setError((e as Error).message); if ((e as { code?: string }).code !== 'offline') key.current = ''; } setBusy(false); };
    return <>{news}<section class="field placing" aria-label="Đặt công trình"><b>{kind?.name ?? 'Công trình'}</b><small>{site ? site.fits ? 'Đi lại để chọn chỗ. Ô xanh là đặt được.' : site.why : 'Hãy đứng trong khu đất của bạn.'}</small>{error && <p class="error" role="alert">{error}</p>}<div class="row"><button class="primary" disabled={!site?.fits || busy} onClick={() => void build()}>{busy ? 'Đang xây…' : `Xây ở đây${have > 0 ? ', miễn phí' : kind ? `, ${money(kind.levels[0].price)}` : ''}`}</button><button onClick={() => { farm.placing = null; setPlacing(null); setError(''); }}>Thôi</button></div></section></>;
  }
  if (!square) return news; const v = square.plant, seed = data?.crops.find(c => c.code === farm.seed), left = seed ? data!.items[`seed:${seed.code}`] ?? 0 : 0, bags = data?.items.phan_bon ?? 0;
  if (!square.farm) { const price = farm.priceOf(square.plot); return <>{news}<section class="field" aria-label="Khu đất"><header><span class="soil-mark" /><div><b>{price?.name ?? 'Khu đất'}</b><small>Đất chưa sở hữu · {farm.sizeOf(square.plot)} m²</small></div></header><div class="row"><button class="primary" onClick={() => onPage('land', square.plot.id)}>Xem và mua{price ? `, ${money(price.price)}` : ''}</button></div></section></>; }
  if (!square.mine && !v) return news;
  return <>{news}<section class={`field${square.mine ? '' : ' guest'}`} aria-label="Ô đất">
    <header>{v ? <Portrait game={game} code={`farm:${v.crop.code}`} /> : <span class={`soil-mark s${square.soil}`} />}<div><b>{v ? v.crop.name : ['Đất hoang', 'Đất đã dọn', 'Luống đã cuốc', 'Gốc rạ'][square.soil]}</b><small>{v ? `${v.stage + 1}/8 · ${stageName(v)}` : square.need ? `Cần ${DEEDS[square.need].toLowerCase()}` : ''}</small>{!square.mine && <small>Của {square.farm.owner}</small>}</div>{square.chosen && <button class="shut" aria-label="Đóng" onClick={() => farm.forget()}><Icon name="close" /></button>}</header>
    {v && <div class="gauges"><Bar name="Lớn" kind="grown" part={v.part} text={v.ripe ? 'Chín' : lasting(v.left).replace(/ giây/, 's').replace(/ phút/, 'p').replace(/ giờ/, 'g')} />{square.mine && <><Bar name="Ẩm" kind="wet" part={v.wet} text={`${Math.round(v.wet * 100)}%`} /><Bar name="Khỏe" kind="well" part={v.health / 100} text={`${Math.round(v.health)}%`} /><Bar name="Phân" kind="fed" part={v.fed} text={`${Math.round(v.fed * 100)}%`} /></>}</div>}
    {v && square.mine && <p class={v.ripe ? 'ready' : v.bugs || v.weeds || v.moist <= 0 ? 'alarm-line' : ''}>{v.bugs || v.weeds || v.moist <= 0 ? wants(v) : `${v.yields} phần, ${QUALITY[v.quality].toLowerCase()}${v.crop.harvests > 1 ? `, lứa ${v.harvest + 1}/${v.crop.harvests}` : ''}`}</p>}
    {square.mine && !square.chosen && <div class="row tools">{!v && <button class="seed" aria-expanded={seeds} onClick={() => setSeeds(!seeds)}>{seed ? <><Portrait game={game} code={`farm:${seed.code}`} /><span>{seed.name}<small>{left} hạt</small></span></> : <span>Chọn hạt</span>}</button>}{v && v.hungry && <button disabled={!bags} onClick={() => farm.do('feed')}>Bón ({bags})</button>}{v && <Uproot onDo={() => farm.do('uproot')} />}</div>}
    {seeds && !v && data && <ul class="seed-list" role="menu">{data.crops.filter(c => (data.items[`seed:${c.code}`] ?? 0) > 0).map(c => <li key={c.code}><button role="menuitemradio" aria-checked={c.code === farm.seed} disabled={c.minLevel > data.level} onClick={() => { farm.seed = c.code; setSeeds(false); }}><Portrait game={game} code={`farm:${c.code}`} /><span>{c.name}<small>{data.items[`seed:${c.code}`]} hạt, lớn trong {lasting(c.seconds)}</small></span></button></li>)}<li><button role="menuitem" onClick={() => { setSeeds(false); onPage('shop'); }}>Mua thêm hạt giống</button></li></ul>}
  </section></>;
}
/** Asked twice, because the plant is gone afterwards. */
function Uproot({ onDo }: { onDo: () => void }) { const [sure, setSure] = useState(false); useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t); }, [sure]); return <button class={sure ? 'danger' : ''} onClick={() => { if (sure) onDo(); setSure(!sure); }}>{sure ? 'Nhổ thật?' : 'Nhổ bỏ'}</button>; }

/** A new level, the first land, or something ripe: a banner that goes away by itself. */
function News({ game, data, onGuide, onPage }: { game: Game; data: FarmInfo | null; onGuide: (t: Target) => void; onPage: (tab: FarmTab) => void }) {
  const [news, setNews] = useState<(FarmNews & { at: number }) | null>(null); useEffect(() => game.on('farmnews', n => { if (n.kind === 'gift') game.sound.success(); setNews(old => (n.kind === 'ripe' && old && old.kind !== 'ripe' ? old : { ...n, at: performance.now() })); }), []); useEffect(() => { if (!news) return; const t = setTimeout(() => setNews(null), news.kind === 'ripe' ? 5000 : 10000); return () => clearTimeout(t); }, [news?.at]); if (!news) return null; const shut = <button class="shut" aria-label="Đóng" onClick={() => setNews(null)}><Icon name="close" /></button>;
  if (news.kind === 'ripe') return <div class="farm-news ripe" key={news.at} role="status"><i class="star" />{news.name} ở nông trại đã chín.{shut}</div>;
  if (news.kind === 'gift') return <div class="farm-news" key={news.at} role="status"><i class="ray" /><h3>Bạn có nông trại rồi!</h3><p>Thành phố cấp cho bạn khu khởi đầu {news.size} m², kèm hạt rau muống và phân bón. Biển tên “{news.name}” đã dựng trước cổng.</p><div class="row"><button class="primary" onClick={() => { onGuide({ label: news.name, position: { x: news.x, z: news.z }, exact: true }); setNews(null); }}>Chỉ đường tới đất của tôi</button></div>{shut}</div>;
  const crops = news.crops.map(c => data?.crops.find(q => q.code === c)?.name ?? game.farm?.crops.get(c)?.name ?? c); return <div class="farm-news level" key={news.at} role="status"><i class="ray" /><span class="farm-badge">{news.level}</span><h3>Lên cấp nông trại {news.level}</h3><p>{news.title}. Thưởng {money(news.money)} và phân bón.</p>{crops.length > 0 && <div class="unlocked">{news.crops.map((c, i) => <figure key={c}><Portrait game={game} code={`farm:${c}`} /><figcaption>{crops[i]}</figcaption></figure>)}</div>}<div class="row"><button class="primary" onClick={() => { onPage('level'); setNews(null); }}>Xem cấp độ</button></div>{shut}</div>;
}
