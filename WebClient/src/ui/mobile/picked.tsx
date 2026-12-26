import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { Picked } from '../../game/pick';
import { Star, type Favourites } from '../favourites';
import { Icon, type IconName } from './icons';

const ICONS: Record<Picked['kind'], IconName> = { person: 'person', car: 'car', lot: 'home', spot: 'pin' };
/** Who or what was touched, how far away it is, and what can be done with it now. */
export function PickedCard({ game, favourites, onParcel }: { game: Game; favourites: Favourites; onParcel: (id: string) => void }) {
  const [p, setP] = useState<Picked | null>(null), [, tick] = useState(0); useEffect(() => game.on('picked', setP), []); useEffect(() => { if (!p) return; const t = setInterval(() => tick(n => n + 1), 400); return () => clearInterval(t); }, [p]);
  if (!p || p.kind === 'spot') return null; const away = Math.round(Math.hypot(p.x - game.player.x, p.z - game.player.z)), close = p.kind === 'car' ? 3 : 3.2, drop = () => game.pickUp(null);
  return <section class="plate picked" aria-label={`Đang chọn ${p.name}`}><Icon name={ICONS[p.kind]} /><p><b>{p.name}</b><small>{p.note && `${p.note}, `}{away < 2 ? 'ngay cạnh bạn' : `cách ${away} m`}</small></p>{p.kind === 'lot' && <Star favourites={favourites} parcel={p.lot!.parcelId} />}<button class="drop" aria-label="Bỏ chọn" onClick={drop}><Icon name="close" /></button>
    <div class="row">{p.key ? <button class="primary" onClick={() => { game.address(p); drop(); }}>Xem người này</button> : p.talks ? <button class="primary" onClick={() => { game.address(p); drop(); }}>{away <= close ? 'Hỏi chuyện' : 'Tới hỏi chuyện'}</button> : null}{p.kind === 'lot' && <button class="primary" onClick={() => { onParcel(p.lot!.parcelId); drop(); }}>Xem nhà đất</button>}{p.kind === 'car' && p.mine && away <= 5 && <button class="primary" onClick={() => { game.toggleLock(); drop(); }}>{p.locked ? 'Mở khóa' : 'Khóa xe'}</button>}{away > close && !game.room && <button onClick={() => { game.approach(p); drop(); }}>Tự đi tới</button>}</div></section>;
}
