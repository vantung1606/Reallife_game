import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { money, type Wallet } from '../../net/api';
import { Feel } from '../goods';
import { levelPart, useLevel } from '../growth';
import type { AppName } from '../phone';
import { Sky } from '../weather';
import { Icon, type IconName } from './icons';
import { useLayer } from '../window/window';
import { FillButton } from './screen-help';

/** The time of day in a word. */
const partOf = (clock: string) => { const h = parseInt(clock); return h < 5 || h >= 22 ? 'Đêm' : h < 11 ? 'Sáng' : h < 14 ? 'Trưa' : h < 18 ? 'Chiều' : 'Tối'; };
/** Short enough for a narrow bar: 12.3 nghìn instead of 12.345,67. */
const short = (cents: number) => { const v = cents / 100; return v < 100000 ? money(Math.floor(v) * 100).replace(',00', '') : `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: v < 1e7 ? 2 : 1 })} tr`; };
interface Props { game: Game; name: string; clock: string; place: string; online: number; state: string; wallet: Wallet | null; bank: number | null; fresh: number; onApp: (a: AppName) => void }
/** Who plays, what they have, and the hour. The rest opens under the face. */
export function TopBar({ game, name, clock, place, online, state, wallet, bank, fresh, onApp }: Props) {
  const level = useLevel(game), [face, setFace] = useState(''), [open, setOpen] = useState(false), [energy, setEnergy] = useState(100); useEffect(() => { let live = true; void game.face().then(f => live && setFace(f)); const off = game.on('energy', setEnergy); return () => { live = false; off(); }; }, []);
  useLayer('state', open, () => setOpen(false));
  const [needs, setNeeds] = useState(game.needs); useEffect(() => game.on('needs', setNeeds), []); const worst = needs.some(n => n < 20);
  return <><header class="topbar">
    <button class="who" aria-expanded={open} aria-label={`${name}, cấp ${level?.level ?? 1}. Thể lực ${Math.round(energy)}${worst ? ', có nhu cầu đang thấp' : ''}. Xem tình trạng`} onClick={() => setOpen(!open)}>
      <span class="face">{face ? <img src={face} alt="" width={40} height={40} /> : <Icon name="person" />}<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.500" /><circle class="full" cx="18" cy="18" r="16.500" pathLength={1} stroke-dasharray={`${level ? levelPart(level) : 0} 1`} /></svg><b>{level?.level ?? 1}</b></span>
      <span class="me"><b>{name}</b><span class={energy < 20 || worst ? 'vital low' : 'vital'}><i style={{ transform: `scaleX(${energy / 100})` }} /></span></span></button>
    <button class="cash" title="Tiền mặt" onClick={() => onApp('bank')} aria-label={`Tiền mặt ${wallet ? money(wallet.balance) : ''}`}><Icon name="coins" />{wallet ? short(wallet.balance) : '…'}</button>
    <div class="hour"><Sky game={game} /><span class="part">{partOf(clock)}</span><time>{clock}</time></div>
    <button class="bell" title="Thông báo" onClick={() => onApp('notices')} aria-label={fresh > 0 ? `Thông báo, ${fresh} tin mới` : 'Thông báo'}><Icon name="bell" />{fresh > 0 && <b class="badge">{Math.min(99, fresh)}</b>}</button><FillButton><Icon name="full" /></FillButton></header>
    {open && <section class="plate state" aria-label="Tình trạng của bạn"><button class="shut" aria-label="Đóng" onClick={() => setOpen(false)}><Icon name="close" /></button><p><b>{place || 'NOVA CITY'}</b>, {state === 'online' ? `${online} người đang chơi` : 'đang nối lại'}</p><div class="meter power"><i style={{ transform: `scaleX(${energy / 100})` }} /></div><p>Thể lực {Math.round(energy)}/100{energy < 20 && '. Hãy ăn hoặc ngủ.'}</p><Feel game={game} /><dl><dt>Tiền mặt</dt><dd>{wallet ? money(wallet.balance) : '…'}</dd><dt>Ngân hàng</dt><dd>{bank === null ? '…' : money(bank)}</dd>{level && <><dt>Cấp {level.level}</dt><dd>{level.next === null ? `${level.xp} điểm` : `${level.xp}/${level.next} điểm`}</dd></>}</dl><div class="row"><button class="primary" onClick={() => onApp('bag')}>Túi đồ</button><button onClick={() => onApp('settings')}>Cài đặt</button></div></section>}</>;
}

const DOCK: [AppName, string, IconName][] = [['build', 'Xây dựng', 'build'], ['map', 'Bản đồ', 'map'], ['bag', 'Túi đồ', 'bag'], ['quests', 'Nhiệm vụ', 'flag'], ['home', 'Quản lý', 'grid']];
/** The five main shortcuts on touch screens; everything used less often is behind the last one. */
export function Dock({ app, waiting, won, onApp }: { app: AppName | null; waiting: number; /** Rewards that can be taken. */ won: number; onApp: (a: AppName) => void }) {
  return <nav class="dock" aria-label="Chức năng">{DOCK.map(([id, name, icon]) => <button key={id} aria-expanded={app === id} onClick={() => onApp(id)}><Icon name={icon} /><span>{name}</span>{(n => n > 0 && <b class="badge">{n}</b>)(id === 'home' ? waiting : id === 'quests' ? won : 0)}</button>)}</nav>;
}
