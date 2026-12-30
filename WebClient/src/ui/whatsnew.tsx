import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Target } from './map';
import { Icon } from './mobile/icons';
import type { AppName } from './phone';
import './whatsnew.css';

/** Version marker for the latest announcement set; bump when adding a new top item. */
export const NEWS_VERSION = '2026-12-snow-festival';
const SEEN_KEY = 'realm.whatsnew.seen';

/** One new thing. To tell of something new, add it on top; take the oldest away when there are more than eight. */
export interface Item { title: string; text: string; /** The words on the button. */ go: string; /** A picture from the running game in assets/news (Tools/news-pictures.mjs), or a drawing on a coloured ground. */ picture?: string; draws?: { icon: string; color: string }; /** Opens a page, shows a way, or does it at once. */ open?: AppName; act?: (game: Game, guide: (t: Target) => void) => void }
export const NEWS: readonly Item[] = [
  { title: 'Lễ hội mùa đông', text: 'Làm nhiệm vụ kiếm bông tuyết, đổi lấy bộ Ông già Noel, đôi cánh có tuyết bay quanh, xe máy và cả siêu xe. Vào mỗi ngày còn có quà điểm danh.', go: 'Vào sự kiện', picture: 'season', open: 'events' },
  { title: 'Cửa hàng và túi đồ mới', text: 'Mở ra là đầy màn hình: gói quà, quần áo, xe, đồ ăn giao tận nơi, nhà đất, kim cương. Túi đồ chia ngăn, nhìn hình là biết.', go: 'Vào cửa hàng', picture: 'mall', open: 'shop' },
  { title: 'Xuống nước là bơi', text: 'Sông và biển đều bơi được. Nhảy cao hơn, mỗi lần một kiểu. Đứng yên thì nhân vật tự múa may.', go: 'Ra bến sông', draws: { icon: 'M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0M6 12l5-4 4 4M17 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4', color: '#3f9fd4' }, act: (game, guide) => { const q = game.map.piers?.find(o => o.kind === 'river'); if (q) guide({ label: 'Chỗ bơi', position: { x: q.x, z: q.z }, exact: true }); } },
  { title: 'Thành phố dễ thương', text: 'Nhà cửa phồng tròn như kẹo: chung cư kẹo bông, khách sạn bánh kem, cao ốc đội kem, trung tâm thương mại thắt nơ. Trời dịu, cây hoa hồng, nắng chiều màu đào.', go: 'Đi xem khách sạn', picture: 'cute', act: (game, guide) => { const l = game.map.lots.find(o => o.building?.style === 'hotel'), f = l?.building?.footprint; if (l && f) guide({ label: l.name ?? 'Khách sạn', position: { x: (f.x0 + f.x1) / 2, z: l.building!.facing > 0 ? f.z1 + 2 : f.z0 - 2 } }); } },
  { title: 'CLB Bi-a 4 tầng', text: '13 bàn 8-bi chơi được ở cả 4 tầng (Sảnh Bar, Phổ thông, Đấu hạng, VIP). Lại gần bàn chọn chơi ngay: đấu online, xem trực tiếp hoặc đánh với máy 3 mức.', go: 'Chơi bi-a', draws: { icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 10.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M12 14.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4', color: '#1f7a5c' }, open: 'billiards' },
  { title: 'Đánh bài Tiến lên', text: 'Chơi 2 đến 4 người ngay trong điện thoại, đang ở đâu cũng được. Mời bạn bè, thiếu người thì máy ngồi vào.', go: 'Chơi thử', draws: { icon: 'M4 7.500l8-3.500 5 11.500-8 3.500zM14 5.500h5.500V17l-2 .5M9.500 9.200l2.800 1-1.300 2.700-2.800-1z', color: '#246650' }, open: 'cards' },
  { title: 'Cầu lông chơi đã tay hơn', text: 'Nhảy lên đập cầu, chạy nhanh hơn, góc nhìn cao thấy trọn sân. Lúc giao cầu không còn bị chặn.', go: 'Ra sân', draws: { icon: 'M6 4l9 9M15 13l1-6M15 13l-6 1M17 17a2 2 0 1 0 .01 0', color: '#2f7d5b' }, act: (game, guide) => { const s = game.map.park?.stations.find(q => q.action === 'gear'); if (s) guide({ label: 'Sân cầu lông', position: { x: s.x, z: s.z }, exact: true }); } },
  { title: 'Chat chung cả thành phố', text: 'Nói chuyện với mọi người đang chơi. Trong Tin nhắn có thêm liên kết tùy chọn tới nhóm Zalo cộng đồng bên ngoài để hỏi đáp, rủ nhau vào chơi.', go: 'Vào trò chuyện', draws: { icon: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5', color: '#4a7396' }, open: 'messages' },
];
/** False when tests turn it off or when the player already dismissed this version. */
export const newsAtDoor = () => {
  try {
    if (localStorage.getItem('realm.whatsnew') === 'off') return false;
    return localStorage.getItem(SEEN_KEY) !== NEWS_VERSION;
  } catch { return true; }
};
/** Tests turn off what opens by itself. */
export const newsOff = () => { try { return localStorage.getItem('realm.whatsnew') === 'off'; } catch { return false; } };
export const markNewsSeen = () => {
  try { localStorage.setItem(SEEN_KEY, NEWS_VERSION); } catch { /* ignore storage restrictions */ }
};
/** Does what the button promised, once the player is in the city. */
export const tryOut = (item: Item, game: Game, guide: (t: Target) => void, open: (app: AppName) => void) => { item.act?.(game, guide); if (item.open) open(item.open); };

/** What is new in the game: shown only after entering the city (or opened on demand from Choose / Phone). */
export function WhatsNew({ onTry, onClose, remember = true }: { onTry: (item: Item) => void; onClose: () => void; /** Whether to show the 'do not show again for this version' toggle. */ remember?: boolean }) {
  const list = NEWS, [at, setAt] = useState(0), [mute, setMute] = useState(true), box = useRef<HTMLDivElement>(null), swipe = useRef<{ id: number; x: number } | null>(null);
  const done = useRef(() => {}); done.current = () => { if (remember && mute) markNewsSeen(); onClose(); };
  const close = () => done.current();
  useLayoutEffect(() => { const from = document.activeElement as HTMLElement | null; box.current?.focus({ preventScroll: true }); return () => from?.isConnected && from !== document.body ? from.focus({ preventScroll: true }) : undefined; }, []);
  const turn = (by: number) => setAt(i => Math.min(list.length - 1, Math.max(0, i + by)));
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); else if (e.key === 'Tab') { const all = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')], k = all.indexOf(document.activeElement as HTMLElement); e.preventDefault(); all[(k + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus(); } else if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); return; } e.stopPropagation(); if (e.key !== 'Tab') e.preventDefault(); }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, []);
  const item = list[at], many = list.length > 1, last = at === list.length - 1;
  return <div class="fresh-veil" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div class="fresh" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Có gì mới"
      onPointerDown={e => { if (!(e.target as Element).closest('button, label, input')) swipe.current = { id: e.pointerId, x: e.clientX }; }}
      onPointerUp={e => { const s = swipe.current; swipe.current = null; if (s?.id !== e.pointerId) return; const d = e.clientX - s.x; if (Math.abs(d) > 40) turn(d < 0 ? 1 : -1); }}
      onPointerCancel={() => { swipe.current = null; }}>
      <button class="shut" aria-label="Đóng thông báo" title="Đóng" onClick={close}><Icon name="close" /></button>
      <div class="shot">
        {item.picture ? <img key={item.picture} src={`/assets/news/${item.picture}.webp`} alt="" width="960" height="600" draggable={false} /> : <div class="drawn" style={{ background: item.draws!.color }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.draws!.icon} /></svg></div>}
        <b class="flag">Mới</b>
      </div>
      <div class="words" aria-live="polite"><h2>{item.title}</h2><p>{item.text}</p></div>
      <button class="primary" onClick={() => { if (remember && mute) markNewsSeen(); onTry(item); }}>{item.go}</button>
      {remember && <label class="fresh-mute"><input type="checkbox" checked={mute} onChange={e => setMute(e.currentTarget.checked)} /><span>Không hiện lại cho tới bản cập nhật mới</span></label>}
      {many && <div class="steps"><button aria-label="Tin trước" disabled={at === 0} onClick={() => turn(-1)}>Trước</button><span role="img" aria-label={`Tin ${at + 1} trên ${list.length}`}>{list.map((n, i) => <i key={n.title} class={i === at ? 'on' : ''} />)}</span><button onClick={() => (last ? close() : turn(1))}>{last ? 'Đóng' : 'Tin sau'}</button></div>}
    </div>
  </div>;
}
