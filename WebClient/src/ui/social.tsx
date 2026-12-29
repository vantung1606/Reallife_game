import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game, Person } from '../game/game';
import type { Api, Contact, Letter } from '../net/api';
import type { SocialNews } from '../net/socket';
import type { Target } from './map';
import { Room } from './community';
import { PATHS } from './mobile/icons';
import { Window } from './window/window';
import { Empty } from './window/states';

export const REASONS = [['insult', 'Xúc phạm, quấy rối'], ['spam', 'Gửi tin rác'], ['cheating', 'Gian lận'], ['name', 'Tên không phù hợp'], ['other', 'Việc khác']] as const;
const when = (at: string) => { const d = new Date(at), same = d.toDateString() === new Date().toDateString(); return d.toLocaleString('vi-VN', same ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }); };
/** Friends, requests and blocked people, kept fresh while the world tells of changes. */
export function useContacts(game: Game, api: Api, id: string) {
  const [list, setList] = useState<Contact[]>([]), [error, setError] = useState(''), load = () => api.contacts(id).then(l => { setList(l); setError(''); }, e => setError((e as Error).message));
  useEffect(() => { void load(); const off = [game.on('social', () => void load()), game.on('contacts', () => void load())], t = setInterval(() => void load(), 60000); return () => { off.forEach(f => f()); clearInterval(t); }; }, []);
  return { list, error, load, waiting: list.reduce((n, c) => n + (c.state === 'incoming' ? 1 : c.unread), 0) };
}
type Contacts = ReturnType<typeof useContacts>;
interface Props { game: Game; api: Api; id: string; contacts: Contacts; onOpen: (p: Person) => void }

/** Runs something, tells what went wrong, and lets the lists reload. */
function useDeed(game: Game) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  return { note, busy, setNote, run: async (deed: () => Promise<unknown>, done = '') => { setBusy(true); setNote(''); try { await deed(); setNote(done); game.changedContacts(); } catch (e) { setNote((e as Error).message); } setBusy(false); } };
}

export function Friends({ game, api, id, contacts, onOpen }: Props) {
  const { list, error } = contacts, [name, setName] = useState(''), [found, setFound] = useState<{ id: string; name: string }[] | null>(null), { note, busy, setNote, run } = useDeed(game), of = (s: Contact['state']) => list.filter(c => c.state === s), friends = of('friend').sort((a, b) => Number(b.online) - Number(a.online));
  const find = async (e: Event) => { e.preventDefault(); if (name.trim().length < 2) { setNote('Hãy nhập đủ tên nhân vật.'); return; } setNote(''); try { setFound(await api.findPeople(id, name.trim())); } catch (x) { setNote((x as Error).message); } };
  return <>{of('incoming').length > 0 && <><h3>Muốn kết bạn với bạn</h3><ul class="rows">{of('incoming').map(c => <li key={c.id}><span>{c.name}</span><span class="pair"><button class="use" disabled={busy} onClick={() => run(() => api.befriend(id, c.id), `Bạn và ${c.name} đã là bạn.`)}>Đồng ý</button><button disabled={busy} onClick={() => run(() => api.part(id, c.id))}>Từ chối</button></span></li>)}</ul></>}
    <h3>Bạn bè {friends.length > 0 && `(${friends.length})`}</h3>{error && <p class="error">{error}</p>}
    {friends.length ? <ul class="rows">{friends.map(c => <li key={c.id}><button class="contact" onClick={() => onOpen({ key: c.id, name: c.name })}><i class={c.online ? 'dot on' : 'dot'} /><span>{c.name}<small>{c.online ? 'Đang chơi' : 'Không trực tuyến'}</small></span>{c.unread > 0 && <b class="badge">{c.unread}</b>}</button></li>)}</ul> : <p>Chưa có ai. Lại gần một người chơi khác rồi {matchMedia('(pointer: coarse)').matches ? 'chạm nút tên họ' : 'nhấn T'}, hoặc tìm theo tên.</p>}
    <form class="find" onSubmit={find}><label>Tìm theo tên đầy đủ<input value={name} maxLength={40} autocomplete="off" onInput={e => { setName(e.currentTarget.value); setFound(null); }} /></label><button>Tìm</button></form>
    {found && (found.length ? <ul class="rows">{found.map(f => <li key={f.id}><button class="contact" onClick={() => onOpen({ key: f.id, name: f.name })}><span>{f.name}</span><small>Xem</small></button></li>)}</ul> : <p>Không có nhân vật nào tên như vậy.</p>)}{note && <p class="note" role="status">{note}</p>}
    {of('outgoing').length > 0 && <><h3>Đang chờ trả lời</h3><ul class="rows">{of('outgoing').map(c => <li key={c.id}><span>{c.name}</span><button class="use" disabled={busy} onClick={() => run(() => api.part(id, c.id))}>Rút lại</button></li>)}</ul></>}
    {of('blocked').length > 0 && <><h3>Đang chặn</h3><ul class="rows">{of('blocked').map(c => <li key={c.id}><span>{c.name}</span><button class="use" disabled={busy} onClick={() => run(() => api.unblock(id, c.id))}>Bỏ chặn</button></li>)}</ul></>}</>;
}

type RoomName = 'friends' | 'city' | 'club';
let first: RoomName = 'city';
/** Which talk Messages shows when it is opened next. */
export const showRoom = (r: RoomName) => { first = r; }, firstRoom = () => { const r = first; first = 'city'; return r; };
/** The players' group outside the game. */
const ZALO = 'https://zalo.me/g/nz36avpoho4ujjsocnvi';
export function Messages({ room, onRoom, ...p }: Props & { room: RoomName; onRoom: (r: RoomName) => void }) {
  const [askExt, setAskExt] = useState(false);
  return <>
    <div class="zalo-box">
      <button type="button" class="zalo" onClick={() => setAskExt(v => !v)} aria-expanded={askExt}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5" /></svg>
        <span>Nhóm Zalo cộng đồng<small>Liên kết ngoài ứng dụng · Không chia sẻ mật khẩu</small></span>
        <b>Mở ↗</b>
      </button>
      {askExt && <div class="zalo-confirm" role="region" aria-label="Xác nhận mở liên kết ngoài">
        <p>Bạn sắp rời REALM để mở <strong>Zalo</strong> (ứng dụng bên ngoài). Không cung cấp mật khẩu hay thông tin cá nhân cho người lạ.</p>
        <div class="row">
          <a class="primary" href={ZALO} target="_blank" rel="noopener noreferrer" onClick={() => setAskExt(false)}>Tiếp tục mở Zalo</a>
          <button type="button" onClick={() => setAskExt(false)}>Đóng</button>
        </div>
      </div>}
    </div>
    <div class="tabs" role="tablist">{([['city', 'Thành phố'], ['club', 'Hội'], ['friends', 'Bạn bè']] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={room === k} onClick={() => onRoom(k)}>{n}</button>)}</div>{room === 'friends' ? <Dialogues contacts={p.contacts} onOpen={p.onOpen} /> : <Room game={p.game} api={p.api} id={p.id} room={room} onPerson={p.onOpen} />}</>;
}
function Dialogues({ contacts, onOpen }: Pick<Props, 'contacts' | 'onOpen'>) {
  const friends = contacts.list.filter(c => c.state === 'friend'); if (!friends.length) return <Empty>Bạn nhắn tin được với bạn bè. Hãy kết bạn với ai đó trước.</Empty>;
  return <ul class="rows">{friends.map(c => <li key={c.id}><button class="contact" onClick={() => onOpen({ key: c.id, name: c.name, chat: true })}><i class={c.online ? 'dot on' : 'dot'} /><span>{c.name}<small>{c.lastText ? `${c.lastMine ? 'Bạn: ' : ''}${c.lastText}` : 'Chưa có tin nhắn'}</small></span>{c.unread > 0 ? <b class="badge">{c.unread}</b> : c.lastAt && <small>{when(c.lastAt)}</small>}</button></li>)}</ul>;
}

export function Letters({ game, api, id, person }: { game: Game; api: Api; id: string; person: Person }) {
  const [letters, setLetters] = useState<Letter[]>([]), [more, setMore] = useState(false), [text, setText] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), end = useRef<HTMLDivElement>(null), down = () => requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'end' }));
  const load = () => api.letters(id, person.key).then(l => { setLetters(l); setMore(l.length === 40); game.changedContacts(); down(); }, e => setError((e as Error).message));
  useEffect(() => { void load(); return game.on('social', n => { if (n.kind === 'message' && n.from === person.key) void load(); }); }, [person.key]);
  const send = async (e: Event) => { e.preventDefault(); const t = text.trim(); if (!t || busy) return; setBusy(true); setError(''); try { const l = await api.write(id, person.key, t); setLetters(a => [...a, l]); setText(''); down(); } catch (x) { setError((x as Error).message); } setBusy(false); };
  return <div class="letters"><div class="sheet" role="log">{more && <button onClick={() => api.letters(id, person.key, letters[0].id).then(l => { setLetters(a => [...l, ...a]); setMore(l.length === 40); })}>Xem tin cũ hơn</button>}{letters.map(l => <p key={l.id} class={l.mine ? 'mine' : ''}>{l.text}<small>{when(l.at)}</small></p>)}{!letters.length && !error && <p class="none">Hãy gửi lời chào đầu tiên.</p>}<div ref={end} /></div>{error && <p class="error">{error}</p>}<form onSubmit={send}><input value={text} maxLength={300} autocomplete="off" aria-label="Tin nhắn" placeholder={`Nhắn cho ${person.name}`} onInput={e => setText(e.currentTarget.value)} /><button class="primary" disabled={busy || !text.trim()}>Gửi</button></form></div>;
}

/** What one can do with another player. */
export function PersonCard({ game, api, id, contacts, person, onChat, onGift, onClose, onCover }: Omit<Props, 'onOpen'> & { person: Person; onCover: (bottom: number, right: number) => void; onChat: () => void; onGift: () => void; onClose: () => void }) {
  const state = contacts.list.find(c => c.id === person.key)?.state, friend = state === 'friend', { note, busy, run } = useDeed(game), [report, setReport] = useState(false), [reason, setReason] = useState<string>('insult'), [detail, setDetail] = useState(''), [sure, setSure] = useState(false), at = { id, key: person.key };
  return <Window id="person" layer="card" kind="person" title={person.name} mark={{ d: PATHS.person, color: '#b04a6b' }} onClose={onClose} onCover={onCover}>
    {report ? <form onSubmit={e => { e.preventDefault(); void run(() => api.report(id, person.key, reason, detail), 'Đã gửi báo cáo. Cảm ơn bạn.').then(() => setReport(false)); }}><label>Lý do<select value={reason} onChange={e => setReason(e.currentTarget.value)}>{REASONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><label>Nói thêm (không bắt buộc)<input value={detail} maxLength={500} onInput={e => setDetail(e.currentTarget.value)} /></label><div class="row"><button class="primary" disabled={busy}>Gửi báo cáo</button><button type="button" onClick={() => setReport(false)}>Thôi</button></div></form>
      : state === 'blocked' ? <><p>Bạn đang chặn người này. Hai bên không nghe thấy và không nhắn tin cho nhau.</p><button disabled={busy} onClick={() => run(() => api.unblock(at.id, at.key))}>Bỏ chặn</button></>
      : <><p>{friend ? 'Bạn bè' : state === 'outgoing' ? 'Đã gửi lời mời kết bạn, đang chờ trả lời.' : state === 'incoming' ? 'Muốn kết bạn với bạn.' : 'Người chơi trong thành phố.'}</p>
        <div class="deeds">{friend ? <><button class="primary" onClick={onChat}>Nhắn tin</button><button onClick={onGift}>Tặng quà</button><button disabled={busy} onClick={() => run(() => api.invite(at.id, at.key), 'Đã mời. Người ấy vào được nhà bạn trong 30 phút.')}>Mời tới nhà</button></> : state !== 'outgoing' && <button class="primary" disabled={busy} onClick={() => run(() => api.befriend(at.id, at.key))}>{state === 'incoming' ? 'Đồng ý kết bạn' : 'Kết bạn'}</button>}
          {state && <button disabled={busy} onClick={() => run(() => api.part(at.id, at.key))}>{friend ? 'Hủy kết bạn' : state === 'outgoing' ? 'Rút lời mời' : 'Từ chối'}</button>}<button onClick={() => setReport(true)}>Báo cáo</button><button class={sure ? 'warn' : ''} disabled={busy} onClick={() => { if (sure) void run(() => api.block(at.id, at.key)); setSure(!sure); }}>{sure ? 'Chặn thật chứ?' : 'Chặn'}</button></div></>}
    {note && <p class="note" role="status">{note}</p>}</Window>;
}

const TEXT: Record<string, (n: SocialNews) => string> = { request: n => `${n.name} muốn kết bạn với bạn.`, accepted: n => `${n.name} đã đồng ý kết bạn.`, message: n => `${n.name}: ${n.more?.text ?? ''}`, invite: n => `${n.name} mời bạn tới nhà chơi.` };
/** News from other people: one at a time, gone after a while. */
export function News({ game, reading, onOpen, onGuide }: { /** Whose messages are on the screen already. */ reading?: string; game: Game; onOpen: (p: Person) => void; onGuide: (t: Target) => void }) {
  const [queue, setQueue] = useState<SocialNews[]>([]), n = queue[0], seen = useRef(reading); seen.current = reading; useEffect(() => game.on('social', m => { if (TEXT[m.kind] && !(m.kind === 'message' && m.from === seen.current)) setQueue(q => [...q.slice(-4), m]); }), []); useEffect(() => { if (!n) return; const t = setTimeout(() => setQueue(q => q.slice(1)), n.kind === 'invite' ? 15000 : 6000); return () => clearTimeout(t); }, [n]);
  if (!n) return null; const done = () => setQueue(q => q.slice(1));
  return <div class="news" role="status"><p>{TEXT[n.kind](n)}</p>{n.kind === 'invite' && n.more?.x !== undefined ? <button class="primary" onClick={() => { onGuide({ label: n.more!.label!, position: { x: n.more!.x!, z: n.more!.z! } }); done(); }}>Chỉ đường</button> : <button onClick={() => { onOpen({ key: n.from!, name: n.name!, chat: n.kind === 'message' }); done(); }}>{n.kind === 'message' ? 'Trả lời' : 'Xem'}</button>}</div>;
}
