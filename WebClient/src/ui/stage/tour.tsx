import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game, TourStop } from '../../game/game';
import type { Home } from '../../net/api';
import { useLayer } from '../window/window';
import { Art, type ArtName, Cloud } from './art';

interface Stop extends TourStop { name: string; text: string; art: ArtName }
/** The sights a newcomer flies over, in one round through the city. Places the city does not have are left out. */
export function sights(game: Game, home: Home | null): Stop[] {
  const m = game.map, list: Stop[] = [], add = (name: string, text: string, art: ArtName, at: { x: number; z: number } | null | undefined, distance = 62, yaw = 0.6, pitch = 0.42) => { if (at) list.push({ name, text, art, x: at.x, z: at.z, distance, yaw, pitch }); };
  const middle = (b: { x0: number; z0: number; x1: number; z1: number } | undefined) => b && { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }, lot = (test: (l: (typeof m.lots)[number]) => boolean) => { const l = m.lots.find(q => q.building && test(q)); return l && middle(l.building!.footprint); }, own = home && m.lots.find(l => l.parcelId === home.parcelId);
  add('Nhà của bạn', 'Mảnh đất đầu tiên. Xây, sơn, bày đồ tùy thích.', 'house', own ? middle(own.bounds) : home?.gate, 34, 0.5, 0.4);
  add('Trung tâm', 'Việc làm, ngân hàng, bệnh viện, tòa thị chính.', 'coin', lot(l => !!l.name?.startsWith('Tòa thị chính')) ?? middle(m.wards[0]?.bounds), 66, 0.7, 0.42);
  add('Phố mua sắm', 'Quần áo, đồ ăn, quán cà phê, khách sạn.', 'shirt', lot(l => l.building!.style === 'mall' || l.kind === 'mall' || l.building!.style === 'hotel'), 64, -0.6, 0.4);
  add(m.park?.name ?? 'Công viên', 'Cầu lông, đu quay, hồ sen và tập thể dục.', 'music', m.park && middle(m.park.bounds), 58, 0.4, 0.5);
  add(m.sports?.name ?? 'Sân bóng', 'Đá bóng với bạn bè hoặc với máy.', 'paw', m.sports && middle(m.sports.bounds), 66, -0.5, 0.5);
  add(m.racing?.name ?? 'Đua xe', 'Đường đua uốn lượn, siêu xe chờ bạn cầm lái.', 'car', m.racing && middle(m.racing.bounds), 160, 0.8, 0.5);
  const sea = m.piers?.find(p => p.kind === 'sea'); add('Biển Nova', 'Bơi, câu cá, ngắm hoàng hôn.', 'wings', sea, 60, Math.PI + 0.5, 0.32);
  add(m.farm?.name ?? 'Nông trại', 'Trồng rau, thu hoạch, mang ra chợ bán.', 'food', m.farm && { x: m.farm.bounds.x1 - 75, z: (m.farm.gate[0] + m.farm.gate[1]) / 2 }, 60, -0.7, 0.45); return list;
}
/** Bông the cloud shows the city. A touch anywhere goes on, so it is as quick as the player likes. */
export function Tour({ game, home, onEnd }: { game: Game; home: Home | null; onEnd: () => void }) {
  const stops = useMemo(() => sights(game, home), []), [at, setAt] = useState(0), done = useRef(false), s = stops[at], pressed = useRef(0);
  const end = () => { if (done.current) return; done.current = true; game.endTour(); onEnd(); }, next = () => { const now = performance.now(); if (now - pressed.current < 220) return; pressed.current = now; game.sound.click(); if (at + 1 < stops.length) setAt(at + 1); else end(); }; useLayer('tour', true, end, { layer: 'dialog', outside: false });
  useEffect(() => { if (!s) end(); else game.flyTo(s); }, [at]); useEffect(() => () => { game.endTour(); }, []);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); next(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [at]);
  if (!s) return null;
  return <div class="tour" role="dialog" aria-modal="true" aria-label="Giới thiệu thành phố" onClick={next}><button type="button" class="tour-skip" onClick={e => { e.stopPropagation(); end(); }}>Bỏ qua</button><section key={at} aria-live="polite"><Cloud size={92} /><div><h2><Art name={s.art} size={34} />{s.name}</h2><p>{s.text}</p><small>{at + 1 < stops.length ? 'Chạm bất kỳ để tiếp tục' : 'Chạm để bắt đầu chơi'}</small></div></section><ol aria-hidden="true">{stops.map((q, k) => <li key={q.name} class={k === at ? 'on' : k < at ? 'past' : ''} />)}</ol></div>;
}
