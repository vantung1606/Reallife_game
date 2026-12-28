import { useEffect, useState } from 'preact/hooks';
import { frontOf } from '../game/pick';
import type { Game } from '../game/game';
import type { Api } from '../net/api';
import { placeName, type Lot } from '../world/types';
import type { Target } from './map';

export interface Favourites { ids: readonly string[]; error: string; toggle: (parcel: string) => void }
/** The starred places of the player, kept by the server. */
export function useFavourites(api: Api, id: string): Favourites {
  const [ids, setIds] = useState<string[]>([]), [error, setError] = useState(''); useEffect(() => { api.favourites(id).then(setIds, () => {}); }, []);
  const toggle = (parcel: string) => { const on = !ids.includes(parcel), before = ids; setError(''); setIds(on ? [...ids, parcel] : ids.filter(q => q !== parcel)); api.favour(id, parcel, on).catch(e => { setIds(before); setError((e as Error).message); }); };
  return { ids, error, toggle };
}
export function Star({ favourites: f, parcel }: { favourites: Favourites; parcel: string }) {
  const on = f.ids.includes(parcel); return <button class="star" aria-pressed={on} aria-label={on ? 'Bỏ khỏi địa điểm yêu thích' : 'Lưu vào địa điểm yêu thích'} onClick={() => f.toggle(parcel)}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z" /></svg></button>;
}

const NEEDS: [string, (l: Lot) => boolean][] = [['Tạp hóa, siêu thị', l => l.kind === 'shop' || l.kind === 'mall'], ['Quán ăn uống', l => l.kind === 'cafe'], ['Công viên', l => l.kind === 'park'], ['Bệnh viện', l => l.kind === 'hospital']];
const called = (l: Lot) => placeName(l) ?? `${l.number} ${l.street}`;
/** Under the map: home, starred places, and the nearest of what one needs most often. */
export function Places({ game, favourites: f, onGuide, onClose }: { game: Game; favourites: Favourites; onGuide: (t: Target) => void; onClose: () => void }) {
  const { x, z } = game.player, far = (l: Lot) => { const q = frontOf(l); return Math.hypot(q.x - x, q.z - z); }, home = game.map.lots.find(l => l.parcelId === game.home), starred = f.ids.map(i => game.map.lots.find(l => l.parcelId === i)).filter((l): l is Lot => !!l);
  const near = NEEDS.map(([name, fits]) => ({ name, lot: game.map.lots.filter(l => fits(l) && (l.building || l.kind === 'park')).sort((a, b) => far(a) - far(b))[0] })).filter(q => q.lot), onFoot = !game.room && !game.car;
  const row = (l: Lot, title: string, note: string) => <li key={title + l.parcelId}><span>{title}<small>{note}, cách {Math.round(far(l))} m</small></span><button onClick={() => { onGuide({ label: title, position: frontOf(l), id: l.parcelId }); onClose(); }}>Chỉ đường</button>{onFoot && <button onClick={() => { onGuide({ label: title, position: frontOf(l), id: l.parcelId }); game.walkTo(frontOf(l), title); onClose(); }}>Tự đi</button>}</li>;
  return <section class="places">{f.error && <p class="error" role="alert">{f.error}</p>}<h3>Của bạn</h3><ul class="rows">{home && row(home, 'Nhà', `${home.number} ${home.street}`)}{starred.map(l => row(l, called(l), `${l.number} ${l.street}`))}</ul>{!starred.length && <p><small>Chạm ngôi sao ở một địa điểm để lưu nó vào đây.</small></p>}<h3>Gần bạn</h3><ul class="rows">{near.map(q => row(q.lot, called(q.lot), q.name))}</ul></section>;
}
