import { useEffect, useState } from 'preact/hooks';
import { metres } from '../../game/fare';
import type { Game } from '../../game/game';
import type { Api, Contact, FootballInfo } from '../../net/api';
import type { Target } from '../map';
import './football.css';
import { History } from './history';
import { KitPage } from './kit';
import { useFootball } from './parts';
import { Play } from './play';
import { Rent } from './rent';
import { FootballShop } from './shop';
import { Failed, Loading } from '../window/states';

export type FootballTab = 'play' | 'rent' | 'shop' | 'kit' | 'log';
export interface FootballProps { game: Game; api: Api; id: string; start?: FootballTab; /** The pitch at whose gate the page was opened. */ pitch?: number; contacts: Contact[]; onGuide: (t: Target) => void; onTaxi: () => void; onChange: () => void; onClose: () => void }
export interface Inner extends FootballProps { info: FootballInfo; setInfo: (i: FootballInfo) => void; /** Stands at the ground, where one can buy and play. */ here: boolean; onTab: (t: FootballTab) => void }
const TABS: [FootballTab, string][] = [['play', 'Chơi'], ['rent', 'Thuê sân'], ['shop', 'Cửa hàng'], ['kit', 'Trang phục'], ['log', 'Lịch sử']];

/** Everything around football that is not the match itself. */
export function FootballPage(p: FootballProps) {
  const { game, api, id } = p, [info, setInfo] = useState<FootballInfo | null>(null), [error, setError] = useState(''), [tab, setTab] = useState<FootballTab>(p.start ?? 'play'), [far, setFar] = useState(game.toGround), f = useFootball(game);
  useEffect(() => { let live = true; api.football(id).then(i => live && setInfo(i), e => live && setError((e as Error).message)); const t = setInterval(() => setFar(game.toGround), 800); return () => { live = false; clearInterval(t); }; }, []); useEffect(() => { if (p.start) setTab(p.start); }, [p.start]);
  if (!f) return <p>Thành phố này chưa có sân bóng.</p>; if (!info) return error ? <Failed text={error} /> : <Loading />; const here = far < 3, inner: Inner = { ...p, info, setInfo, here, onTab: setTab };
  const go = () => { const s = game.map.sports!, [x0, x1] = s.south; p.onGuide({ label: s.name, position: { x: (x0 + x1) / 2, z: s.bounds.z1 + 1 }, id: 'sports' }); p.onClose(); };
  return <div class="football"><div class="rank football-level"><b>Cấp bóng đá {info.level}</b><span>{info.next === null ? `${info.xp} điểm` : `${info.xp}/${info.next} điểm`}</span><div class="meter"><i style={{ transform: `scaleX(${info.next === null ? 1 : (info.xp - info.from) / (info.next - info.from)})` }} /></div></div>
    {!here && <div class="away-note"><p>Bạn đang cách sân bóng {metres(far)}. Tới nơi mới vào đá và mua đồ được.</p><div class="row"><button class="primary" onClick={go}>Chỉ đường</button><button onClick={p.onTaxi}>Gọi taxi</button></div></div>}
    <div class="groups" role="tablist" aria-label="Bóng đá">{TABS.map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab === 'play' ? <Play {...inner} f={f} /> : tab === 'rent' ? <Rent {...inner} /> : tab === 'shop' ? <FootballShop {...inner} /> : tab === 'kit' ? <KitPage {...inner} /> : <History {...inner} />}</div>;
}
