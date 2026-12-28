import { useEffect, useRef, useState } from 'preact/hooks';
import { fareTo, metres, wayTo } from '../game/fare';
import type { Game } from '../game/game';
import { money, type Api, type Home, type Travel } from '../net/api';
import type { Target } from './map';
import { StopMap } from './nav';
import { Search } from './search';
import { Failed, Loading } from './window/states';

interface Props { game: Game; api: Api; id: string; onClose: () => void; onChange: () => void }
/** Goes home at once. Free, but only now and then, and not in the middle of a shift. */
export function GoHome({ game, api, id, onClose }: Omit<Props, 'onChange'>) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''); if (!game.home) return null;
  return <><button class="primary" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { await api.goHome(id); onClose(); } catch (e) { setError((e as Error).message); } setBusy(false); }}>Về nhà ngay</button>{error && <p class="error" role="alert">{error}</p>}</>;
}
/** The quick ways to get about, first thing in the settings. */
export function QuickTravel({ onTaxi, ...p }: Omit<Props, 'onChange'> & { onTaxi: () => void }) {
  return <fieldset class="camera quick"><legend>Đi lại nhanh</legend><p>Về nhà miễn phí, mỗi phút một lần. Muốn tới nơi khác thì gọi taxi.</p><div class="row"><GoHome {...p} /><button onClick={onTaxi}>Gọi taxi</button></div></fieldset>;
}
/** The sea, the piers, the park and the tall houses, with what there is to do. */
function funPlaces(map: Game['map']): Choice[] {
  const stand = map.lots.filter(l => l.building), tower = stand.filter(l => l.building!.style === 'tower').sort((a, b) => b.building!.floors - a.building!.floors)[0], mall = stand.find(l => l.kind === 'mall'), bar = stand.find(l => l.kind === 'bar'), school = stand.find(l => l.kind === 'school'), park = map.lots.find(l => l.kind === 'park');
  return [
    ...(map.farm ? [{ id: 'farm', name: map.farm.name, note: 'trồng cây, mua đất, chợ nông sản' }] : []), ...(map.racing ? [{ id: 'racing', name: map.racing.name, note: 'đua xe, drift, showroom, garage' }] : []), ...(map.bus ? [{ id: 'bus', name: map.bus.name, note: 'xe buýt đi khắp thành phố, vé từ 2 RC' }] : []), ...(map.petrol ? [{ id: 'petrol', name: map.petrol.name, note: 'đổ xăng, mua đồ ăn nhanh' }] : []), ...(map.sports ? [{ id: 'sports', name: map.sports.name, note: 'đá bóng năm người, cửa hàng, khán đài' }] : []), ...(map.piers ?? []).map((p, i) => ({ id: `pier-${i}`, name: p.name, note: p.kind === 'sea' ? 'biển, bãi cát, câu cá biển' : 'câu cá' })),
    ...(bar ? [{ id: bar.parcelId, name: bar.name ?? 'Quán bar', note: 'đồ uống không cồn, sàn nhảy, DJ từ 18 giờ đến 4 giờ sáng' }] : []), ...(tower ? [{ id: tower.parcelId, name: `Tòa tháp ${tower.building!.floors} tầng`, note: 'đi thang máy lên sân thượng ngắm cả thành phố' }] : []), ...(mall ? [{ id: mall.parcelId, name: mall.name ?? 'Trung tâm thương mại', note: 'nhiều tầng: mua sắm, ăn uống, giải trí' }] : []),
    ...stand.filter(l => l.kind === 'hotel' || l.kind === 'casino').map(l => ({ id: l.parcelId, name: l.name ?? (l.kind === 'hotel' ? 'Khách sạn' : 'Casino'), note: l.kind === 'hotel' ? 'thuê phòng theo đêm' : 'chơi bài, roulette bằng chip miễn phí' })),
    ...(park ? [{ id: park.parcelId, name: park.name ?? 'Công viên', note: 'dạo chơi, đêm nhạc, dọn rác nhận quà' }] : []), ...(school ? [{ id: school.parcelId, name: school.name ?? 'Trường học', note: 'lớp học và thư viện trên lầu' }] : [])
  ];
}
interface Choice { id: string; name: string; note: string }
/** Where a taxi can take the player: found by name or picked from the list, then looked at with its price, then paid. */
export function Taxi({ game, api, id, home, target, fun, onGuide, onClose, onChange }: Props & { home: Home | null; target: Target | null; onGuide: (t: Target | null) => void; /** Only places to have fun at, each with what one does there. */ fun?: boolean }) {
  const [t, setT] = useState<Travel | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [chosen, setChosen] = useState<Choice | null>(null), [, tick] = useState(0), key = useRef({ of: '', key: '' }), places = game.places;
  useEffect(() => { let live = true; Promise.all([api.travel(), places.ready()]).then(([q]) => live && setT(q), e => live && setError(e.message)); const timer = setInterval(() => tick(n => n + 1), 1000); return () => { live = false; clearInterval(timer); }; }, []);
  if (!t) return error ? <Failed text={error} /> : <Loading />;
  const me = { x: game.player.x, z: game.player.z }, far = (c: Choice) => { const p = places.find(c.id); return p ? wayTo(me, p.drop) : 0; }, waiting = t.stands.find(s => wayTo(me, s) <= t.atStand), aim = target && (target.place ?? places.near(target.position.x, target.position.z));
  const list: Choice[] = (fun ? [...(game.farm?.mine ? [{ id: `farm-${game.farm.mine.estate}`, name: game.farm.mine.name, note: 'cổng nông trại của bạn' }] : []), ...funPlaces(game.map)] : [...(target && aim ? [{ id: aim.id, name: target.label, note: target.place ? 'nơi đang chỉ đường' : `dừng gần đó, ở ${places.name(aim)}` }] : []), ...(home ? [{ id: home.parcelId, name: 'Nhà của bạn', note: home.address.split(',')[0] }] : []), ...t.stands.map((s, i) => ({ id: `stand-${i}`, name: s.name, note: '' })).sort((a, b) => far(a) - far(b))]).filter(c => far(c) >= t.shortest);
  if (chosen) {
    const place = places.find(chosen.id); if (!place) return <Failed text="Taxi chưa có chỗ dừng hợp lệ ở nơi này." onRetry={() => setChosen(null)} />; const near = far(chosen) < t.shortest, fare = fareTo(t, me, place.drop);
    const ride = async () => {
      // The same press sent twice is one ride.
      if (key.current.of !== place.id) key.current = { of: place.id, key: crypto.randomUUID() }; setBusy(true); setError(''); game.taxiRide({ to: chosen.name }); const from = performance.now();
      try {
        await api.taxi(id, place.id, place.stop ?? 0, fare, key.current.key); key.current.of = ''; onChange(); await new Promise(r => setTimeout(r, Math.max(0, 1500 - performance.now() + from)));
        // From the stop the way finder leads on to the door, or to the spot in the open that was meant.
        if (!target) onGuide({ label: chosen.name, position: place.entrance, id: place.id }); game.taxiRide(null); onClose();
      } catch (e) { game.taxiRide(null); setError((e as Error).message); if ((e as { code?: string }).code !== 'offline') key.current.of = ''; setBusy(false); }
    };
    return <section class="ride"><h3>{chosen.name}</h3><p>{places.address(place)}</p><StopMap game={game} place={place} /><dl><dt><i class="dot drop" />Taxi dừng</dt><dd>{places.stop(place)}</dd><dt><i class="dot door" />Lối vào</dt><dd>{places.entry(place)}</dd><dt>Quãng đường</dt><dd>{metres(far(chosen))}</dd><dt>Giá</dt><dd><b>{money(fare)}</b>{!waiting && `, gồm ${money(t.pickUp)} đón tận nơi`}</dd></dl>
      {place.access === 'foot' && <p><small>Nơi này không có đường xe tới tận chỗ, taxi dừng ở lối đi bộ.</small></p>}{near && <p>Chỗ đó ngay gần đây, bạn đi bộ là tới.</p>}{error && <p class="error" role="alert">{error}</p>}<div class="row"><button class="primary" disabled={busy || near} onClick={() => void ride()}>{busy ? 'Đang đi…' : `Đi ngay, ${money(fare)}`}</button><button disabled={busy} onClick={() => { setChosen(null); setError(''); }}>Chọn nơi khác</button></div></section>;
  }
  return <><p>{fun && 'Chọn chỗ muốn tới. '}{waiting ? `Bạn đang ở ${waiting.name}.` : `Xe tới đón bạn, thêm ${money(t.pickUp)}. Ra trạm thì không mất phí này.`}</p>{error && <p class="error" role="alert">{error}</p>}{!fun && <Search api={api} onPick={p => setChosen({ id: p.parcelId, name: p.placeName ?? p.address.split(',')[0], note: '' })} />}
    <ul class="rows rides">{list.map(c => <li key={c.id + c.name}><span>{c.name}<small>{[c.note, metres(far(c))].filter(Boolean).join(', ')}</small></span><button onClick={() => { setError(''); setChosen(c); }}>{money(fareTo(t, me, places.find(c.id)!.drop))}</button></li>)}</ul></>;
}
