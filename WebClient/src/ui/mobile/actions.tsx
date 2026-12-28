import { useEffect, useState } from 'preact/hooks';
import type { CameraMode } from '../../game/camera';
import type { Game, Line } from '../../game/game';
import { EMOTES } from '../labels';
import type { AppName } from '../phone';
import { useLayer, Window } from '../window/window';
import { Icon, PATHS, type IconName } from './icons';
import { usePress } from './press';

const VIEWS: [CameraMode, string, IconName][] = [['follow', 'Theo sau', 'behind'], ['eyes', 'Mắt nhìn', 'eye'], ['cinema', 'Điện ảnh', 'film'], ['sky', 'Bay ngắm', 'fly']];
/** Under the small map: how the city is seen, and the way back. */
export function Lens({ game, onPhoto, onHide }: { game: Game; onPhoto: () => void; onHide: () => void }) {
  const [open, setOpen] = useState(false), [view, setView] = useState<CameraMode>('follow'); useEffect(() => game.on('view', setView), []); useLayer('lens', open, () => setOpen(false));
  return <div class="lens">{view !== 'follow' && !open ? <button class="round back" onClick={() => game.resetView()} aria-label="Về sau lưng nhân vật"><Icon name="behind" /></button> : <button class="round" aria-label="Máy quay" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="camera" /></button>}
    {open && <div class="plate lenses" role="menu" aria-label="Máy quay">{VIEWS.map(([m, n, i]) => <button key={m} role="menuitemradio" aria-checked={view === m} onClick={() => { if (m === 'follow') game.resetView(); else game.watch(m); setOpen(false); }}><Icon name={i} />{n}</button>)}<button role="menuitem" onClick={() => { setOpen(false); onPhoto(); }}><Icon name="photo" />Chụp ảnh</button><button role="menuitem" onClick={() => { setOpen(false); onHide(); }}><Icon name="hide" />Ẩn giao diện</button></div>}</div>;
}
/** What the right thumb always finds: jumping and a punch. Both work while the other thumb steers. Things to do here appear above them. */
export function Actions({ game }: { game: Game }) {
  const [view, setView] = useState<CameraMode>('follow'); useEffect(() => game.on('view', setView), []); const jump = usePress(() => game.jump()), punch = usePress(() => game.punch()); if (view === 'sky') return null;
  return <div class="acts-right"><button class={jump.down ? 'act jump down' : 'act jump'} aria-label="Nhảy" {...jump.on}><Icon name="jump" /><span aria-hidden="true">Nhảy</span></button><button class={punch.down ? 'act punch down' : 'act punch'} aria-label="Đấm" {...punch.on}><Icon name="fist" /><span aria-hidden="true">Đấm</span></button></div>;
}

/** Near talk kept small: the last words fade away, a tap opens the rest. */
export function TalkButton({ game, waiting, onApp, onCover }: { game: Game; waiting: number; onApp: (a: AppName) => void; onCover: (bottom: number, right: number) => void }) {
  const [lines, setLines] = useState<Line[]>([]), [open, setOpen] = useState(false), [unread, setUnread] = useState(0), [shown, setShown] = useState<Line | null>(null), [text, setText] = useState('');
  useEffect(() => game.on('chat', l => { setLines(a => [...a.slice(-49), l]); setShown(l); setUnread(n => n + (l.system ? 0 : 1)); }), []); useEffect(() => { if (!shown) return; const t = setTimeout(() => setShown(null), 6000); return () => clearTimeout(t); }, [shown]); useEffect(() => { if (open) setUnread(0); }, [open, lines]);
  const count = unread + waiting, send = (e: Event) => { e.preventDefault(); const t = text.trim(); if (t) game.chat(t); setText(''); };
  return <>{!open && <button class="say-near" aria-label={count ? `Trò chuyện, ${count} tin mới` : 'Trò chuyện và cử chỉ'} onClick={() => setOpen(true)}><Icon name="chat" />{count > 0 && <b class="badge">{Math.min(99, count)}</b>}</button>}{!open && shown && <p class={shown.system ? 'whisper system' : 'whisper'} role="log">{shown.name && <b>{shown.name}</b>} {shown.text}</p>}
    {open && <Window id="near" layer="card" title="Trò chuyện" kind="near" mark={{ d: PATHS.chat, color: '#3a7ca5' }} onClose={() => setOpen(false)} onCover={onCover}><div class="gestures" aria-label="Cử chỉ">{EMOTES.map(([k, n]) => <button key={k} onClick={() => { game.playEmote(k); setOpen(false); }}>{n}</button>)}</div>
      <div class="log" role="log">{lines.length ? [...lines].reverse().map(l => <p key={l.id} class={l.system ? 'system' : ''}>{l.name && <b>{l.name}</b>} {l.text}</p>) : <p>Người đứng gần bạn sẽ nghe thấy lời bạn viết ở đây.</p>}</div>
      <div class="row"><button onClick={() => { setOpen(false); onApp('messages'); }}>Tin nhắn riêng{waiting > 0 && ` (${waiting})`}</button><button onClick={() => { setOpen(false); onApp('friends'); }}>Bạn bè</button></div>
      <form onSubmit={send}><input name="text" value={text} maxLength={200} autocomplete="off" enterkeyhint="send" aria-label="Nói với người ở gần" placeholder="Nói với người ở gần" onInput={e => setText(e.currentTarget.value)} /><button class="primary" disabled={!text.trim()}>Nói</button></form></Window>}</>;
}
