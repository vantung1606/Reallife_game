import { useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { Target } from '../map';
import type { AppName } from '../phone';
import { Art, type ArtName, Cloud } from './art';
import { Stage } from './stage';

export interface Tip { code: string; group: Group; art: ArtName; title: string; text: string; go: { page?: AppName | 'wardrobe' | 'build' | 'tour'; act?: (game: Game, guide: (t: Target) => void) => void } }
type Group = 'move' | 'earn' | 'live' | 'fun';
const GROUPS = [{ key: 'move', name: 'Đi lại', art: 'moto' }, { key: 'earn', name: 'Kiếm tiền', art: 'coin' }, { key: 'live', name: 'Sinh hoạt', art: 'house' }, { key: 'fun', name: 'Vui chơi', art: 'music' }] as const;
export const TIPS: readonly Tip[] = [
  { code: 'jump', group: 'move', art: 'wings', title: 'Nhảy', text: 'Chạm nút nhảy (hoặc phím cách). Nhảy liền mấy lần sẽ thấy các kiểu khác nhau: xoay vòng, dang tay, tai thỏ.', go: { act: game => { game.jump(); setTimeout(() => game.jump(), 1050); setTimeout(() => game.jump(), 2100); } } },
  { code: 'swim', group: 'move', art: 'snow', title: 'Bơi', text: 'Đi thẳng xuống sông hoặc biển là bơi. Lên bờ chỗ nào cũng được.', go: { act: (game, guide) => { const p = game.map.piers?.find(q => q.kind === 'river') ?? game.map.piers?.find(q => q.kind === 'sea'); if (p) guide({ label: 'Chỗ bơi', position: { x: p.x, z: p.z }, exact: true }); } } },
  { code: 'taxi', group: 'move', art: 'car', title: 'Taxi', text: 'Muốn tới đâu thì gọi taxi, chọn chỗ là tới ngay trước cửa.', go: { page: 'taxi' } },
  { code: 'ride', group: 'move', art: 'moto', title: 'Có xe riêng', text: 'Xe đạp rẻ nhất, chạy nhanh gấp đôi đi bộ. Đứng cạnh xe rồi bấm nút lên xe.', go: { page: 'cars' } },
  { code: 'login', group: 'earn', art: 'calendar', title: 'Quà mỗi ngày', text: 'Vào game là có quà: tiền và kim cương. Lỡ một ngày không mất gì.', go: { page: 'events' } },
  { code: 'quests', group: 'earn', art: 'check', title: 'Nhiệm vụ', text: 'Mỗi ngày vài việc nhỏ, xong thì bấm nhận thưởng.', go: { page: 'quests' } },
  { code: 'work', group: 'earn', art: 'coin', title: 'Đi làm', text: 'Chọn việc, bấm chỉ đường, tới nơi thì vào ca. Làm đúng ngay lần đầu được thưởng thêm.', go: { page: 'work' } },
  { code: 'farm', group: 'earn', art: 'food', title: 'Làm nông', text: 'Gieo hạt, tưới nước, thu hoạch rồi bán. Vắng nhà cây vẫn lớn.', go: { page: 'farm' } },
  { code: 'eat', group: 'live', art: 'food', title: 'Ăn uống', text: 'Đói và khát làm lương giảm. Mua đồ giao tận nơi, rồi ăn trong túi đồ.', go: { page: 'shop' } },
  { code: 'home', group: 'live', art: 'house', title: 'Sửa nhà', text: 'Kê đồ, sơn tường, nâng tầng. Kéo thả bằng tay.', go: { page: 'build' } },
  { code: 'wear', group: 'live', art: 'shirt', title: 'Thay đồ', text: 'Mặc thử thoải mái, ưng mới mua.', go: { page: 'wardrobe' } },
  { code: 'help', group: 'live', art: 'check', title: 'Khi gặp chuyện', text: 'Ốm, cháy nhà hay bị giật đồ thì gọi 113, 114, 115.', go: { page: 'sos' } },
  { code: 'friends', group: 'fun', art: 'paw', title: 'Kết bạn', text: 'Chạm vào người khác để chào và kết bạn. Nhắn tin chung cả thành phố cũng được.', go: { page: 'messages' } },
  { code: 'play', group: 'fun', art: 'music', title: 'Chơi gì đây', text: 'Cầu lông, bóng đá, bi-a, đua xe, câu cá, đánh bài.', go: { page: 'fun' } },
  { code: 'tour', group: 'fun', art: 'wings', title: 'Bay ngắm thành phố', text: 'Xem lại chuyến bay qua từng khu.', go: { page: 'tour' } }
];
const KEY = 'realm.tips', read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } }, write = (l: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* shown again next time */ } };
/** How many things a newcomer has not looked at yet. */
export const tipsLeft = () => { const seen = read(); return TIPS.filter(t => !seen.includes(t.code)).length; };
/** The book of the newcomer: what there is, with a button that does it at once and a cross for whoever knows already. */
export function Guidebook({ onTry, onClose }: { onTry: (t: Tip) => void; onClose: () => void }) {
  const [seen, setSeen] = useState(read), first = GROUPS.find(g => TIPS.some(t => t.group === g.key && !seen.includes(t.code)))?.key ?? 'move', [tab, setTab] = useState<Group>(first), mark = (code: string) => { const l = [...new Set([...seen, code])]; write(l); setSeen(l); }, page = TIPS.filter(t => t.group === tab), open = page.filter(t => !seen.includes(t.code));
  return <Stage id="guidebook" title="Cẩm nang người mới" tone="rose" tabs={GROUPS.map(g => ({ ...g, dot: TIPS.some(t => t.group === g.key && !seen.includes(t.code)) }))} tab={tab} onTab={setTab} onClose={onClose}>
    <div class="st-guide"><div class="st-hello"><Cloud size={84} book /><p>{open.length ? 'Mình là Bông. Chọn một mục rồi thử ngay nhé!' : 'Bạn biết hết mục này rồi, giỏi quá!'}</p>{!open.length && <button type="button" onClick={() => { const l = seen.filter(c => !page.some(t => t.code === c)); write(l); setSeen(l); }}>Xem lại</button>}</div>
      <ul>{open.map(t => <li key={t.code}><button type="button" class="st-x" aria-label={`Bỏ qua: ${t.title}`} onClick={() => mark(t.code)}><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17" /></svg></button><Art name={t.art} size={54} /><div><h3>{t.title}</h3><p>{t.text}</p><button type="button" class="primary" onClick={() => { mark(t.code); onTry(t); }}>Thử ngay</button></div></li>)}</ul></div>
  </Stage>;
}
