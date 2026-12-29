import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Contact } from '../net/api';

/** Seconds until somebody who was asked can be asked again. */
const AGAIN = 10;
export interface Guest { key: string; name: string; note: string }
/** Who can be asked, and what became of the others: friends who are in already, and friends who do not play now. One person is named once. */
export function sortGuests(contacts: readonly Contact[], around: readonly { key: string; name: string }[], inside: readonly string[]) {
  const friends = contacts.filter(c => c.state === 'friend'), known = new Set(friends.map(c => c.id)), out = new Set(inside);
  const ask: Guest[] = [...friends.filter(c => c.online && !out.has(c.id)).map(c => ({ key: c.id, name: c.name, note: around.some(p => p.key === c.id) ? 'bạn bè, ở ngay đây' : 'bạn bè đang chơi' })), ...around.filter(p => !known.has(p.key) && !out.has(p.key)).map(p => ({ key: p.key, name: p.name, note: 'ở gần đây' }))];
  return { ask, inside: friends.filter(c => out.has(c.id)).map(c => c.name), away: friends.filter(c => !c.online && !out.has(c.id)).map(c => c.name) };
}
/** The list for asking people into a room or onto a court. It is asked for anew every few seconds, so that a friend who has just come online is there at once. */
export function InviteList({ game, contacts, inside, onAsk, find }: { game: Game; contacts: readonly Contact[]; inside: readonly string[]; onAsk: (who: string) => void; /** Where others find the room by themselves. */ find: string }) {
  const [asked, setAsked] = useState<Record<string, number>>({}), [now, tick] = useState(Date.now());
  useEffect(() => { game.changedContacts(); const t = setInterval(() => tick(Date.now()), 1000), load = setInterval(() => game.changedContacts(), 5000); return () => { clearInterval(t); clearInterval(load); }; }, []);
  const g = sortGuests(contacts, game.around, inside);
  return <div class="ask-list">{g.ask.length > 0 && <ul>{g.ask.map(p => { const wait = now - (asked[p.key] ?? 0) < AGAIN * 1000; return <li key={p.key}><span><b>{p.name}</b><small>{p.note}</small></span><button disabled={wait} onClick={() => { const at = Date.now(); setAsked(a => ({ ...a, [p.key]: at })); tick(at); onAsk(p.key); }}>{wait ? 'Đã mời' : asked[p.key] ? 'Mời lại' : 'Mời'}</button></li>; })}</ul>}
    {g.inside.length > 0 && <p class="in">{g.inside.join(', ')} đã ở trong phòng.</p>}
    {!g.ask.length && <p>{g.inside.length ? 'Không còn bạn bè nào khác đang chơi.' : 'Chưa có bạn bè nào khác đang chơi.'} {find}</p>}
    {g.away.length > 0 && <p class="off">Chưa vào game: {g.away.slice(0, 6).join(', ')}{g.away.length > 6 ? ` và ${g.away.length - 6} người nữa` : ''}.</p>}</div>;
}
