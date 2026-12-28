import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { metres } from '../game/fare';
import type { Game } from '../game/game';
import type { NavState } from '../nav/navigator';
import type { Place } from '../nav/places';
import type { Rect } from '../world/types';
import type { Target } from './map';
import { GRASS } from './cityplan';

/** What the way finder says just now. */
export function useNav(game: Game): NavState | null { const [, draw] = useReducer((n: number) => n + 1, 0); useEffect(() => game.on('nav', () => draw(0)), [game]); return game.navigator?.state ?? null; }
export const minutes = (s: number) => (s < 50 ? 'chưa tới 1 phút' : `${Math.round(s / 60) || 1} phút`);
const SIGNS: Record<NavState['sign'], string> = { straight: 'M12 20V5M6.500 10.500L12 5l5.500 5.500', left: 'M18 20v-7a3 3 0 0 0-3-3H5M9.500 5.500L5 10l4.500 4.500', right: 'M6 20v-7a3 3 0 0 1 3-3h10M14.500 5.500L19 10l-4.500 4.500', 'slight-left': 'M15 20v-6L7 6M7 12V6h6', 'slight-right': 'M9 20v-6l8-8M17 12V6h-6', uturn: 'M17 20V10a5 5 0 0 0-10 0v7M3.500 13.500L7 17l3.500-3.500', 'round-in': 'M12 21v-4M12 17a5 5 0 1 0-5-5M4 9.500L7 12l2.500-3', 'round-out': 'M12 21v-4M12 17a5 5 0 1 1 5-5M17 12V4M13.500 7.500L17 4l3.500 3.500', arrive: 'M12 21s6.500-6 6.500-11A6.500 6.500 0 0 0 5.500 10c0 5 6.500 11 6.500 11zM12 12.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600' };
/** The next turn, and how far it still is. */
export function NavStrip({ game, target }: { game: Game; target: Target }) {
  const s = useNav(game); return <div class={`nav-strip${s?.lost ? ' lost' : ''}`} role="status"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[s?.sign ?? 'arrive']} /></svg><span><b>{s?.text ?? (game.room ? 'Ra ngoài để xem đường' : 'Đang tìm đường…')}</b><small>{target.label}{s && !s.lost && <>, {metres(s.left)}, {minutes(s.seconds)}</>}</small></span></div>;
}
/** What is known about the chosen place: where one gets in, where a taxi stops, and how far it is. */
export function PlaceInfo({ game, target }: { game: Game; target: Target }) {
  const s = useNav(game), p = target.place ?? null, r = game.places; return <section class="place-info" aria-label="Nơi đang chỉ đường"><h3>{target.label}</h3>{p && <p>{r.address(p)}</p>}<dl>{p && <><dt><i class="dot door" />Lối vào</dt><dd>{r.entry(p)}</dd><dt><i class="dot drop" />Taxi dừng</dt><dd>{r.stop(p)}</dd></>}<dt>Quãng đường</dt><dd>{s && !s.lost ? `${metres(s.left)}, ${s.mode === 'car' ? 'lái xe' : 'đi bộ'} ${minutes(s.seconds)}` : s?.lost ? 'Chưa tìm được đường' : game.room ? 'Tính khi bạn ra ngoài' : 'Đang tính…'}</dd></dl></section>;
}
/** A small map of the front of a place, with its entrance and the stop. */
export function StopMap({ game, place }: { game: Game; place: Place }) {
  const canvas = useRef<HTMLCanvasElement>(null); useEffect(() => {
    const c = canvas.current!, o = c.getContext('2d')!, { map } = game, { drop: d, entrance: e } = place, x = (d.x + e.x) / 2, z = (d.z + e.z) / 2, k = Math.min(9, (c.height - 90) / Math.max(1, Math.abs(d.z - e.z)), (c.width - 120) / Math.max(1, Math.abs(d.x - e.x))), w = c.width / 2 / k, h = c.height / 2 / k, near = (r: Rect) => r.x1 > x - w && r.x0 < x + w && r.z1 > z - h && r.z0 < z + h, box = (r: Rect, color: string) => { if (near(r)) { o.fillStyle = color; o.fillRect((r.x0 - x) * k, (r.z0 - z) * k, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); } };
    o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = GRASS; o.fillRect(0, 0, c.width, c.height); o.setTransform(1, 0, 0, 1, c.width / 2, c.height / 2);
    for (const r of map.roads) { const q = r.width / 2; box(r.x0 === r.x1 ? { x0: r.x0 - q, x1: r.x0 + q, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: r.z0 - q, z1: r.z0 + q }, '#fffaf0'); } for (const l of map.lots) { const own = l.parcelId === place.id; box(l.bounds, own ? '#f7e3a8' : '#e6e6c4'); if (l.building) box(l.building.footprint, own ? '#e0793a' : '#d3b48e'); }
    const at = (p: { x: number; z: number }) => [(p.x - x) * k, (p.z - z) * k] as const, corner = { x: e.x, z: d.z }; o.setLineDash([8, 7]); o.lineWidth = 4; o.strokeStyle = '#573a26'; o.beginPath(); o.moveTo(...at(d)); o.lineTo(...at(corner)); o.lineTo(...at(e)); o.stroke(); o.setLineDash([]);
    for (const [p, color, r] of [[e, '#2f6fb0', 9], [d, '#3fa877', 12]] as const) { o.beginPath(); o.arc(...at(p), r, 0, 7); o.fillStyle = color; o.fill(); o.lineWidth = 4; o.strokeStyle = '#fff'; o.stroke(); }
  }, [place]);
  return <canvas ref={canvas} class="stop-map" width={640} height={230} role="img" aria-label="Chỗ taxi dừng và lối vào" />;
}
/** The short ride: the screen closes, a taxi passes, and it opens at the other end. */
export function TaxiTrip({ game }: { game: Game }) {
  const [trip, setTrip] = useState<{ to: string; bus?: boolean; going: boolean } | null>(null); useEffect(() => { let t = 0; const off = game.on('ride', r => { clearTimeout(t); if (r) { setTrip({ to: r.to, bus: r.bus, going: true }); t = window.setTimeout(() => setTrip(null), 15000); } else { setTrip(q => q && { ...q, going: false }); t = window.setTimeout(() => setTrip(null), 420); } }); return () => { clearTimeout(t); off(); }; }, []);
  return trip && <div class={trip.going ? 'taxi-trip' : 'taxi-trip over'} role="status"><div class="road">{trip.bus ? <svg viewBox="0 0 120 56" aria-hidden="true"><path fill="#58b7b4" d="M8 10q0-5 5-5h94q6 0 7 7l2 16v15H8z" /><path fill="#fff6e4" d="M8 32h108v5H8z" /><path fill="#dff3f7" d="M14 11h16v14H14zM34 11h16v14H34zM54 11h16v14H54zM74 11h16v14H74zM94 11h12q3 0 4 3l2 14H94z" /><g fill="#3a2a20"><circle cx="31" cy="44" r="8.500" /><circle cx="92" cy="44" r="8.500" /></g><g fill="#f4f2ea"><circle cx="31" cy="44" r="3.600" /><circle cx="92" cy="44" r="3.600" /></g></svg> : <svg viewBox="0 0 120 56" aria-hidden="true"><path fill="#f4f2ea" d="M50 4h18v8H50z" /><path fill="#3fa877" d="M8 34q0-8 9-9l13-2 11-10q3-2 8-2h22q5 0 8 3l11 10 14 3q8 2 8 9v8H8z" /><path fill="#dff3f7" d="M38 23l8-7q2-1 5-1h7v8zM62 15h9q3 0 5 2l7 6H62z" /><g fill="#3a2a20"><circle cx="31" cy="43" r="9" /><circle cx="90" cy="43" r="9" /></g><g fill="#f4f2ea"><circle cx="31" cy="43" r="4" /><circle cx="90" cy="43" r="4" /></g></svg>}</div><p>{trip.bus ? 'Xe buýt' : 'Taxi'} đang đưa bạn tới <b>{trip.to}</b></p></div>;
}
