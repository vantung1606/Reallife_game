import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api } from '../net/api';
import { Empty } from './window/states';

export interface Notice { id: number; at: string; text: string; /** An app of the phone that shows more. */ app?: 'friends' | 'messages' | 'feats' | 'bank' | 'events' | 'quests' | 'city' | 'market' | 'business' }
const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
/** Everything the city told this player — hydrated from the database and updated live while playing. */
export function useNotices(game: Game, api: Api, id: string) {
  const [list, setList] = useState<Notice[]>([]), [fresh, setFresh] = useState(0), reading = useRef(false);
  useEffect(() => {
    let gone = false, live = 0, festival = '';
    api.notices(id).then(r => {
      if (gone) return;
      const saved = r.items.map(n => ({ id: n.id, at: fmtTime(n.createdAt), text: n.text, app: n.app ?? undefined }));
      setList(cur => [...cur.filter(x => x.id < 0), ...saved].slice(0, 40));
      if (!reading.current) setFresh(cur => cur + r.unread);
    }, () => {});
    const add = (text: string, app?: Notice['app']) => {
      setList(l => [{ id: --live, at: fmtTime(), text, app }, ...l].slice(0, 40));
      if (!reading.current) setFresh(n => Math.min(99, n + 1));
    };
    const off = [
      game.on('social', m => { if (m.kind === 'request') add(`${m.name} muốn kết bạn với bạn.`, 'friends'); else if (m.kind === 'accepted') add(`${m.name} đã đồng ý kết bạn.`, 'friends'); else if (m.kind === 'message') add(`${m.name}: ${m.more?.text ?? ''}`, 'messages'); else if (m.kind === 'invite') add(`${m.name} mời bạn tới nhà chơi.`, 'friends'); }),
      game.on('feat', f => add(`Thành tựu mới: ${f.name}.`, 'feats')), game.on('reward', r => add(`+${money(r.amount)}, ${r.from?.toLowerCase() ?? 'quà của khu phố'}: ${r.title}.`, 'quests')), game.on('paid', p => { if (p.gross) add(`Lương ${money(p.gross - p.tax)} sau thuế, xong ${p.done} trên ${p.total} việc.`, 'bank'); }),
      game.on('city', n => { if (n) add(n.text, 'city'); }), game.on('chat', l => { if (l.system) add(l.text); }), game.on('festival', f => { const now = f.paused ? '' : f.now?.title ?? ''; if (now && now !== festival) add(`${now} vừa bắt đầu${f.now!.place ? ` ở ${f.now!.place.address}` : ''}.`, 'events'); festival = now; })
    ]; return () => { gone = true; off.forEach(f => f()); };
  }, [id]);
  const read = () => {
    reading.current = true;
    setFresh(0);
    void api.readNotices(id).catch(() => {});
  };
  const close = () => { reading.current = false; };
  return { list, fresh, read, close };
}
export function Notices({ notices, onOpen }: { notices: ReturnType<typeof useNotices>; onOpen: (app: NonNullable<Notice['app']>) => void }) {
  useEffect(() => () => notices.close(), []);
  useEffect(() => { notices.read(); }, [notices.list[0]?.id]);
  if (!notices.list.length) return <Empty>Chưa có thông báo nào.</Empty>;
  return <ul class="rows notices">{notices.list.map(n => <li key={n.id}><span>{n.text}<small>{n.at}</small></span>{n.app && <button onClick={() => onOpen(n.app!)}>Xem</button>}</li>)}</ul>;
}
