import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { Icon } from './mobile/icons';
import type { AppName } from './phone';
import type { Talk } from '../net/socket';

export type Page = Extract<AppName, 'health' | 'bank' | 'shop' | 'work' | 'sos' | 'events' | 'bag' | 'business' | 'property' | 'map' | 'friends' | 'messages' | 'taxi'> | 'city' | 'path' | 'home';
/** The pages people speak of, with the words on the button. */
const PAGES: Record<Page, string> = { health: 'Xem sức khỏe', bank: 'Mở ngân hàng', shop: 'Xem hàng', work: 'Xem việc làm', sos: 'Mở Khẩn cấp', events: 'Xem lịch sự kiện', bag: 'Mở túi đồ', business: 'Mở Kinh doanh', property: 'Xem nhà đất', map: 'Mở bản đồ', friends: 'Mở danh bạ', messages: 'Đọc tin nhắn', taxi: 'Gọi taxi', city: 'Mở Thành phố', path: 'Xem lộ trình', home: 'Xem nhà của bạn' };

/** Someone to talk to, and the talk itself. */
export function Conversation({ game, onOpen }: { game: Game; onOpen: (page: Page) => void }) {
  const [near, setNear] = useState<{ id: number; name: string; key?: string } | null>(null), [talk, setTalk] = useState<Talk | null>(null);
  useEffect(() => { const off = [game.on('near', setNear), game.on('talk', setTalk)]; return () => off.forEach(f => f()); }, []);
  if (!talk) return near && <button class="greet" onClick={() => game.greet()}><kbd>T</kbd><Icon name={near.key ? 'wave' : 'talk'} />{near.key ? 'Gặp' : 'Nói chuyện với'} {near.name}</button>;
  const to = talk.goto, page = talk.open && talk.open in PAGES ? talk.open as Page : null;
  return <section class="talk" aria-label={`Trò chuyện với ${talk.name}`}><button class="close" aria-label="Kết thúc trò chuyện" onClick={() => game.ask('bye')}>×</button><h3>{talk.name} <small>{talk.role}</small></h3><p aria-live="polite">{talk.text}</p>
    {(to || page) && <div class="row">{to && <button class="primary" onClick={() => { game.guide(to); game.emitTarget(to); game.ask('bye'); }}>Chỉ đường tới đó</button>}{page && <button class={to ? '' : 'primary'} onClick={() => onOpen(page)}>{PAGES[page]}</button>}</div>}
    <div class="topics">{talk.topics.map(t => <button key={t.id} onClick={() => game.ask(t.id)}>{t.label}</button>)}</div></section>;
}
