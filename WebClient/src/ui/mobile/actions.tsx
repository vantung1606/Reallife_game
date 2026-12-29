import { useEffect, useState } from 'preact/hooks';
import type { CameraMode } from '../../game/camera';
import type { Game } from '../../game/game';
import { useLayer } from '../window/window';
import { Icon, type IconName } from './icons';
import { usePress } from './press';

const VIEWS: [CameraMode, string, IconName][] = [['follow', 'Theo sau', 'behind'], ['eyes', 'Mắt nhìn', 'eye'], ['cinema', 'Điện ảnh', 'film'], ['sky', 'Bay ngắm', 'fly']];
/** Under the small map: how the city is seen, and the way back. */
export function Lens({ game, onPhoto, onHide }: { game: Game; onPhoto: () => void; onHide: () => void }) {
  const [open, setOpen] = useState(false), [view, setView] = useState<CameraMode>('follow'); useEffect(() => game.on('view', setView), []); useLayer('lens', open, () => setOpen(false));
  return <div class="lens">{view !== 'follow' && !open ? <button class="round back" onClick={() => game.resetView()} aria-label="Về sau lưng nhân vật"><Icon name="behind" /></button> : <button class="round" aria-label="Máy quay" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="camera" /></button>}
    {open && <div class="plate lenses" role="menu" aria-label="Máy quay">{VIEWS.map(([m, n, i]) => <button key={m} role="menuitemradio" aria-checked={view === m} onClick={() => { if (m === 'follow') game.resetView(); else game.watch(m); setOpen(false); }}><Icon name={i} />{n}</button>)}<button role="menuitem" onClick={() => { setOpen(false); onPhoto(); }}><Icon name="photo" />Chụp ảnh</button><button role="menuitem" onClick={() => { setOpen(false); onHide(); }}><Icon name="hide" />Ẩn giao diện</button></div>}</div>;
}
/** What the right thumb always finds: jumping and a punch. Both work while the other thumb steers. Things to do here appear above them. */
export function Actions({ game }: { game: Game }) {
  const [view, setView] = useState<CameraMode>('follow'); useEffect(() => game.on('view', setView), []); const jump = usePress(() => game.jump()), punch = usePress(() => game.punch()); if (view === 'sky') return null;
  return <div class="acts-right"><button class={jump.down ? 'act jump down' : 'act jump'} aria-label="Nhảy" {...jump.on}><Icon name="jump" /><span aria-hidden="true">Nhảy</span></button><button class={punch.down ? 'act punch down' : 'act punch'} aria-label="Đấm" {...punch.on}><Icon name="fist" /><span aria-hidden="true">Đấm</span></button></div>;
}
