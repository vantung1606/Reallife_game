import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { showFirst } from './cars';
import type { Target } from './map';
import { Icon } from './mobile/icons';
import type { AppName } from './phone';
import './whatsnew.css';

/** Version marker for the latest announcement set; bump when adding a new top item. */
export const NEWS_VERSION = '2026-12-badminton';
const SEEN_KEY = 'realm.whatsnew.seen';

/** One new thing. To tell of something new, add it on top; take the oldest away when there are more than eight. */
export interface Item { title: string; text: string; /** The words on the button. */ go: string; /** A picture from the running game in assets/news (Tools/news-pictures.mjs), or a drawing on a coloured ground. */ picture?: string; draws?: { icon: string; color: string }; /** Opens a page, shows a way, or does it at once. */ open?: AppName; act?: (game: Game, guide: (t: Target) => void) => void }
export const NEWS: readonly Item[] = [
  { title: 'Cầu lông chơi đã tay hơn', text: 'Nhảy lên đập cầu, chạy nhanh hơn, góc nhìn cao thấy trọn sân. Lúc giao cầu không còn bị chặn.', go: 'Ra sân', draws: { icon: 'M6 4l9 9M15 13l1-6M15 13l-6 1M17 17a2 2 0 1 0 .01 0', color: '#2f7d5b' }, act: (game, guide) => { const s = game.map.park?.stations.find(q => q.action === 'gear'); if (s) guide({ label: 'Sân cầu lông', position: { x: s.x, z: s.z }, exact: true }); } },
  { title: 'Chat chung cả thành phố', text: 'Nói chuyện với mọi người đang chơi. Trong Tin nhắn có thêm liên kết tùy chọn tới nhóm Zalo cộng đồng bên ngoài để hỏi đáp, rủ nhau vào chơi.', go: 'Vào trò chuyện', draws: { icon: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5', color: '#4a7396' }, open: 'messages' },
  { title: 'Xe máy đã về thành phố', text: 'Ba mẫu, tám màu, giá từ 145 RC. Dừng xe là bạn bè ngồi sau được.', go: 'Xem xe máy', picture: 'moto', open: 'cars', act: () => showFirst('motorbike') },
  { title: 'Chở khách kiếm tiền', text: 'Lên ô tô hoặc xe máy của bạn, bấm nút chở khách. Đón đúng chỗ, tới đúng giờ có thêm tiền thưởng.', go: 'Lấy xe', picture: 'fares', open: 'cars', act: () => showFirst('motorbike') },
  { title: 'Khu vui chơi công viên', text: 'Cầu trượt, bập bênh, đu quay đều chơi được. Bập bênh vui nhất khi có hai người.', go: 'Chỉ đường tới đó', picture: 'park', act: (game, guide) => { const s = game.map.park?.stations.find(q => q.label === 'Chơi cầu trượt'); if (s) guide({ label: 'Khu vui chơi', position: { x: s.x, z: s.z }, exact: true }); } },
  { title: 'Nhảy chung', text: 'Ai nhảy gần nhau thì đúng nhịp với nhau. Có thêm Cúi chào và Ăn mừng trong mục cử chỉ.', go: 'Nhảy thử', picture: 'dance', act: game => game.playEmote('together') },
  { title: 'Hội nhóm', text: 'Lập hội với bạn bè: phòng trò chuyện riêng, quỹ chung và mục tiêu tuần có thưởng.', go: 'Mở hội nhóm', draws: { icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2-5 5-5s5 2 5 5M13 15c3-2 8-.5 8 4', color: '#7a6394' }, open: 'clubs' },
  { title: 'Chợ người chơi', text: 'Bán cá, nông sản, đồ dùng cho người khác, hoặc tặng quà cho bạn bè.', go: 'Ra chợ', draws: { icon: 'M4 9l2-5h12l2 5M4 9v11h16V9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M9 20v-6h6v6', color: '#a86b3a' }, open: 'market' },
  { title: 'Bảng xếp hạng tuần', text: 'Sáu bảng, từ đua xe tới nhà đẹp. Ba người đầu mỗi bảng nhận 300, 200, 100 RC.', go: 'Xem bảng', draws: { icon: 'M4 20V12h5v8M9 20V6h6v14M15 20v-6h5v6M3 20h18', color: '#b58d3e' }, open: 'rankings' }
];
/** False when tests turn it off or when the player already dismissed this version. */
export const newsAtDoor = () => {
  try {
    if (localStorage.getItem('realm.whatsnew') === 'off') return false;
    return localStorage.getItem(SEEN_KEY) !== NEWS_VERSION;
  } catch { return true; }
};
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
