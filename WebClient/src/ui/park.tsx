import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Api } from '../net/api';
import { drawPark } from '../park/place';
import { Primer } from './primer';
import './badminton/court.css';
import type { Target } from './map';

const PLACES: [string, string, string, (g: Game) => { x: number; z: number } | undefined][] = [
  ['Sân cầu lông', 'Hai sân đơn, đấu với máy hoặc với người. Thuê vợt ở quầy mái xanh.', '#5fae82', g => at(g, 'gear')], ['Khu tập thể dục', 'Xà đơn, máy đi bộ, ghế gập bụng, thảm yoga. Tập xong vui hơn và khỏe hơn.', '#9cc9e6', g => at(g, 'move')],
  ['Đường chạy', 'Một vòng khoảng 257 m. Chạy hết bốn cạnh, đồng hồ tự tính giờ cho bạn.', '#ee8a6a', g => { const p = g.map.park!; return { x: p.x - 13, z: p.track.z0 }; }], ['Hồ và cầu gỗ', 'Cầu bắc qua hồ sen, dẫn tới nhà nghỉ mát.', '#7fcfd6', g => { const p = g.map.park!; return { x: (p.bridge.x0 + p.bridge.x1) / 2, z: p.bridge.z1 + 1 }; }],
  ['Khu vui chơi trẻ em', 'Cầu trượt lâu đài, xích đu, bập bênh, đu quay.', '#ffd98a', g => { const p = g.map.park!; return { x: p.playground[0] - p.playground[2] + 1, z: p.playground[1] + 8 }; }], ['Nhà vệ sinh', 'Rửa mặt, rửa tay cho sạch sẽ, không mất tiền.', '#6fa8dc', g => at(g, 'wash')], ['Vòi nước', 'Uống nước miễn phí cạnh đài phun.', '#58b7b4', g => at(g, 'drink')]
];
const at = (g: Game, action: string) => g.map.park?.stations.find(s => s.action === action);

/** What there is in the park, on a map and in words, each with the way to it. */
export function ParkPage({ game, api, id, onGuide, onCourts, onClose }: { game: Game; api?: Api; id?: string; onGuide: (t: Target) => void; onCourts: () => void; onClose: () => void }) {
  const c = useRef<HTMLCanvasElement>(null), p = game.map.park; useEffect(() => { const e = c.current; if (!e || !p) return; const draw = () => { const w = e.clientWidth, r = Math.min(2, devicePixelRatio), h = Math.round(w * 1.05); e.width = w * r; e.height = h * r; const g = e.getContext('2d')!; g.scale(r, r); const { X, Y } = drawPark(g, p, 0, 0, w, h), me = game.player; if (game.toPark === 0) { g.fillStyle = '#c9341f'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(X(me.x), Y(me.z), 7, 0, 7); g.fill(); g.stroke(); } }; draw(); const t = setInterval(draw, 700); return () => clearInterval(t); }, []);
  if (!p) return <p>Thành phố này chưa có công viên.</p>; return <div class="park-page">{api && id && <Primer code="park" api={api} id={id} />}<p>{p.name} mở cửa cả ngày. Buổi tối 18:30 có nhạc ở sân khấu phía nam.</p><canvas ref={c} role="img" aria-label={`Bản đồ ${p.name}`} /><ul class="rows">{PLACES.map(([name, about, color, where]) => { const w = where(game); return <li key={name}><span><b><i class="dot" style={{ background: color }} />{name}</b><small>{about}</small></span>{w && <button onClick={() => { onGuide({ label: name, position: { x: w.x, z: w.z }, exact: true }); onClose(); }}>Chỉ đường</button>}</li>; })}</ul><button class="primary" onClick={onCourts}>Chơi cầu lông</button></div>;
}
/** A short welcome for whoever comes to the park for the first time. */
export function ParkWelcome({ game, onOpen }: { game: Game; onOpen: () => void }) {
  const key = 'realm.park.seen', [show, setShow] = useState(false); useEffect(() => { let seen = true; try { seen = !!localStorage.getItem(key); } catch { /* then it is not shown */ } if (seen || !game.map.park) return; const t = setInterval(() => { if (game.toPark === 0 && !game.badminton?.playing) { setShow(true); clearInterval(t); } }, 1000); return () => clearInterval(t); }, []); if (!show) return null; const done = () => { try { localStorage.setItem(key, '1'); } catch { /* shown again next time */ } setShow(false); };
  return <section class="fb-invite park-welcome" role="dialog" aria-label="Chào mừng tới công viên"><p><b>{game.map.park!.name}</b><br />Chạy bộ, tập thể dục, ngồi ghế nghỉ, đánh cầu lông. Tới gần món nào sẽ hiện nút của món đó.</p><div class="row"><button class="primary" onClick={() => { done(); onOpen(); }}>Xem bản đồ</button><button onClick={done}>Bỏ qua</button></div></section>;
}
