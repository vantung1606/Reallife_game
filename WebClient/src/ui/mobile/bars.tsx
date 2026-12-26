import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { money, type Wallet } from '../../net/api';
import { Feel } from '../goods';
import { levelPart, useLevel } from '../growth';
import type { AppName } from '../phone';
import { Sky } from '../weather';
import { Icon, type IconName } from './icons';
import { FillButton } from './screen-help';

/** Short enough for a narrow bar: 12.3 nghìn instead of 12.345,67. */
const short = (cents: number) => { const v = cents / 100; return v < 100000 ? money(Math.floor(v) * 100).replace(',00', '') : `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: v < 1e7 ? 2 : 1 })} tr`; };
interface Props { game: Game; name: string; clock: string; place: string; online: number; state: string; wallet: Wallet | null; bank: number | null; fresh: number; app: AppName | null; onApp: (a: AppName) => void }
/** Who plays, what they have, and the hour. The rest opens under the face. */
export function TopBar({ game, name, clock, place, online, state, wallet, bank, fresh, app, onApp }: Props) {
  const level = useLevel(game), [face, setFace] = useState(''), [open, setOpen] = useState(false), [energy, setEnergy] = useState(100); useEffect(() => { let live = true; void game.face().then(f => live && setFace(f)); const off = game.on('energy', setEnergy); return () => { live = false; off(); }; }, []);
  useEffect(() => { if (app) setOpen(false); }, [app]);
  const [needs, setNeeds] = useState(game.needs); useEffect(() => game.on('needs', setNeeds), []); const worst = needs.some(n => n < 20);
  return <><header class="topbar">
    <button class="who" aria-expanded={open} aria-label={`${name}, cấp ${level?.level ?? 1}. Xem tình trạng`} onClick={() => setOpen(!open)}>
      <span class="face">{face ? <img src={face} alt="" width={40} height={40} /> : <Icon name="person" />}<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.500" /><circle class="full" cx="18" cy="18" r="16.500" pathLength={1} stroke-dasharray={`${level ? levelPart(level) : 0} 1`} /></svg><b>{level?.level ?? 1}</b></span>
      <span class="me"><b>{name}</b><small><i class={state === 'online' ? 'lamp on' : 'lamp'} />{state === 'online' ? `${online} người` : 'Đang nối lại'}</small></span></button>
    <div class="purse"><button class="cash" onClick={() => onApp('bank')} aria-label={`Tiền mặt ${wallet ? money(wallet.balance) : ''}`}><Icon name="coins" />{wallet ? short(wallet.balance) : '…'}</button><button class="saved" onClick={() => onApp('bank')} aria-label={`Trong ngân hàng ${bank === null ? '' : money(bank)}`}><Icon name="bank" />{bank === null ? '…' : short(bank)}</button>
      <button class={energy < 20 || worst ? 'power low' : 'power'} onClick={() => setOpen(!open)} aria-label={`Thể lực ${Math.round(energy)}${worst ? ', có nhu cầu đang thấp' : ''}`}><Icon name="bolt" />{Math.round(energy)}</button><button class="bell" onClick={() => onApp('notices')} aria-label={fresh > 0 ? `Thông báo, ${fresh} tin mới` : 'Thông báo'}><Icon name="bell" />{fresh > 0 && <b class="badge">{Math.min(99, fresh)}</b>}</button></div>
    <div class="hour"><Sky game={game} /><time>{clock}</time></div><FillButton><Icon name="full" /></FillButton><button class="gear" aria-label="Cài đặt" onClick={() => onApp('settings')}><Icon name="gear" /></button></header>
    {open && <section class="plate state" aria-label="Tình trạng của bạn"><p>{place || 'NOVA CITY'}</p><div class="meter power"><i style={{ transform: `scaleX(${energy / 100})` }} /></div><p>Thể lực {Math.round(energy)}/100{energy < 20 && '. Hãy ăn hoặc ngủ.'}</p><Feel game={game} /><dl><dt>Tiền mặt</dt><dd>{wallet ? money(wallet.balance) : '…'}</dd><dt>Ngân hàng</dt><dd>{bank === null ? '…' : money(bank)}</dd>{level && <><dt>Cấp {level.level}</dt><dd>{level.next === null ? `${level.xp} điểm` : `${level.xp}/${level.next} điểm`}</dd></>}</dl><div class="row"><button class="primary" onClick={() => onApp('bag')}>Túi đồ</button><button onClick={() => setOpen(false)}>Đóng</button></div></section>}</>;
}

const DOCK: [AppName | 'build' | 'plan', string, IconName][] = [['quests', 'Nhiệm vụ', 'flag'], ['home', 'Menu', 'grid'], ['bag', 'Túi đồ', 'bag'], ['fun', 'Đi chơi', 'fun'], ['map', 'Bản đồ', 'map'], ['build', 'Xây dựng', 'build'], ['plan', 'Thành phố', 'city']];
/** The seven ways into everything else. */
export function Dock({ app, waiting, won, onApp, onBuild, onCity }: { app: AppName | null; waiting: number; /** Rewards that can be taken. */ won: number; onApp: (a: AppName) => void; onBuild: () => void; onCity: () => void }) {
  return <nav class="dock" aria-label="Chức năng">{DOCK.map(([id, name, icon]) => <button key={id} aria-expanded={app === id} onClick={() => (id === 'build' ? onBuild() : id === 'plan' ? onCity() : onApp(id))}><Icon name={icon} /><span>{name}</span>{(n => n > 0 && <b class="badge">{n}</b>)(id === 'home' ? waiting : id === 'quests' ? won : 0)}</button>)}</nav>;
}
