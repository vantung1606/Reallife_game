import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money } from '../net/api';
import { Empty } from './window/states';

export interface Notice { id: number; at: string; text: string; /** An app of the phone that shows more. */ app?: 'friends' | 'messages' | 'feats' | 'bank' | 'events' | 'quests' | 'city' }
/** Everything the city told this player since they came in, newest first. */
export function useNotices(game: Game) {
  const [list, setList] = useState<Notice[]>([]), [seen, setSeen] = useState(0);
  useEffect(() => {
    let n = 0, festival = ''; const add = (text: string, app?: Notice['app']) => setList(l => [{ id: ++n, at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), text, app }, ...l].slice(0, 40));
    const off = [
      game.on('social', m => { if (m.kind === 'request') add(`${m.name} muốn kết bạn với bạn.`, 'friends'); else if (m.kind === 'accepted') add(`${m.name} đã đồng ý kết bạn.`, 'friends'); else if (m.kind === 'message') add(`${m.name}: ${m.more?.text ?? ''}`, 'messages'); else if (m.kind === 'invite') add(`${m.name} mời bạn tới nhà chơi.`, 'friends'); }),
      game.on('feat', f => add(`Thành tựu mới: ${f.name}.`, 'feats')), game.on('reward', r => add(`+${money(r.amount)}, ${r.from?.toLowerCase() ?? 'quà của khu phố'}: ${r.title}.`, 'quests')), game.on('paid', p => { if (p.gross) add(`Lương ${money(p.gross - p.tax)} sau thuế, xong ${p.done} trên ${p.total} việc.`, 'bank'); }),
      game.on('city', n => { if (n) add(n.text, 'city'); }), game.on('chat', l => { if (l.system) add(l.text); }), game.on('festival', f => { const now = f.paused ? '' : f.now?.title ?? ''; if (now && now !== festival) add(`${now} vừa bắt đầu${f.now!.place ? ` ở ${f.now!.place.address}` : ''}.`, 'events'); festival = now; })
    ]; return () => off.forEach(f => f());
  }, []);
  return { list, fresh: (list[0]?.id ?? 0) - seen, read: () => setSeen(list[0]?.id ?? 0) };
}
export function Notices({ notices, onOpen }: { notices: ReturnType<typeof useNotices>; onOpen: (app: NonNullable<Notice['app']>) => void }) {
  useEffect(() => notices.read(), [notices.list]);
  if (!notices.list.length) return <Empty>Chưa có tin nào từ lúc bạn vào thành phố.</Empty>;
  return <ul class="rows notices">{notices.list.map(n => <li key={n.id}><span>{n.text}<small>{n.at}</small></span>{n.app && <button onClick={() => onOpen(n.app!)}>Xem</button>}</li>)}</ul>;
}
