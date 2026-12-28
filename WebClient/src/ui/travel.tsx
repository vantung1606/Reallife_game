import { useEffect, useRef, useState } from 'preact/hooks';
import { fareTo, metres, wayTo } from '../game/fare';
import type { Game } from '../game/game';
import { money, type Api, type Home, type Travel } from '../net/api';
import type { Target } from './map';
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
function funPlaces(map: Game['map']) {
  const door = (l: Game['map']['lots'][number]) => { const f = l.building!.footprint; return { x: (f.x0 + f.x1) / 2, z: l.building!.facing > 0 ? f.z1 + 2.2 : f.z0 - 2.2 }; }, stand = map.lots.filter(l => l.building), tower = stand.filter(l => l.building!.style === 'tower').sort((a, b) => b.building!.floors - a.building!.floors)[0], mall = stand.find(l => l.kind === 'mall'), school = stand.find(l => l.kind === 'school'), park = map.lots.find(l => l.kind === 'park');
  return [
    ...(map.racing ? [{ key: 'racing', name: map.racing.name, note: 'đua xe, drift, showroom, garage', at: { x: map.racing.bounds.x1 - 12, z: 126 } }] : []), ...(map.sports ? [{ key: 'football', name: map.sports.name, note: 'đá bóng năm người, cửa hàng, khán đài', at: { x: (map.sports.south[0] + map.sports.south[1]) / 2, z: map.sports.bounds.z1 + 1.2 } }] : []), ...(map.piers ?? []).map(p => ({ key: 'pier ' + p.name, name: p.name, note: p.kind === 'sea' ? 'biển, bãi cát, câu cá biển' : 'câu cá', at: { x: p.x + Math.sin(p.yaw) * 2, z: p.z + Math.cos(p.yaw) * 2 } })),
    ...(tower ? [{ key: 'tower', name: `Tòa tháp ${tower.building!.floors} tầng`, note: 'đi thang máy lên sân thượng ngắm cả thành phố', at: door(tower) }] : []), ...(mall ? [{ key: 'mall', name: mall.name ?? 'Trung tâm thương mại', note: 'nhiều tầng: mua sắm, ăn uống, giải trí', at: door(mall) }] : []),
    ...(park ? [{ key: 'park', name: park.name ?? 'Công viên', note: 'dạo chơi, đêm nhạc, dọn rác nhận quà', at: { x: (park.bounds.x0 + park.bounds.x1) / 2, z: park.bounds.z1 + 3 } }] : []), ...(school ? [{ key: 'school', name: school.name ?? 'Trường học', note: 'lớp học và thư viện trên lầu', at: door(school) }] : [])
  ];
}
/** Where a taxi can take the player, with what it costs from here. */
export function Taxi({ game, api, id, home, target, fun, onClose, onChange }: Props & { home: Home | null; target: Target | null; /** Only places to have fun at, each with what one does there. */ fun?: boolean }) {
  const [t, setT] = useState<Travel | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(''), [, tick] = useState(0), keys = useRef(new Map<string, string>());
  useEffect(() => { api.travel().then(setT, e => setError(e.message)); const timer = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(timer); }, []);
  if (!t) return error ? <Failed text={error} /> : <Loading />;
  const me = { x: game.player.x, z: game.player.z }, far = (p: { x: number; z: number }) => wayTo(me, p), waiting = t.stands.find(s => far(s) <= t.atStand);
  const places = fun ? funPlaces(game.map).filter(p => far(p.at) >= t.shortest) : [...(target ? [{ key: 'target', name: target.label, note: 'nơi đang chỉ đường', at: target.position }] : []), ...(home ? [{ key: 'home', name: 'Nhà của bạn', note: home.address.split(',')[0], at: home.gate }] : []),
    ...t.stands.map(s => ({ key: s.name, name: s.name, note: '', at: { x: s.x - 2.5, z: s.z } })).sort((a, b) => far(a.at) - far(b.at))].filter(p => far(p.at) >= t.shortest);
  const ride = async (p: (typeof places)[number]) => {
    // The same press sent twice is one ride.
    const key = keys.current.get(p.key) ?? crypto.randomUUID(); keys.current.set(p.key, key); setBusy(p.key); setError('');
    try { await api.taxi(id, p.at, fareTo(t, me, p.at), key); keys.current.delete(p.key); onChange(); onClose(); } catch (e) { setError((e as Error).message); if ((e as { code?: string }).code !== 'offline') keys.current.delete(p.key); } setBusy('');
  };
  return <><p>{fun && 'Chọn chỗ muốn tới, taxi đưa bạn đi ngay. '}{waiting ? `Bạn đang ở ${waiting.name}.` : `Xe tới đón bạn, thêm ${money(t.pickUp)}. Ra trạm thì không mất phí này.`}</p>{error && <p class="error" role="alert">{error}</p>}
    <ul class="rows rides">{places.map(p => <li key={p.key}><span>{p.name}<small>{[p.note, metres(far(p.at))].filter(Boolean).join(', ')}</small></span><button disabled={!!busy} onClick={() => void ride(p)}>{busy === p.key ? 'Đang đi…' : money(fareTo(t, me, p.at))}</button></li>)}</ul></>;
}
