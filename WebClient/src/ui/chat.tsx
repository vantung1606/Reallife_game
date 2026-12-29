import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Api } from '../net/api';
import { EMOTES } from './labels';
import { Icon, PATHS } from './mobile/icons';
import type { AppName } from './phone';
import { showRoom } from './social';
import { Window } from './window/window';

type Channel = 'city' | 'near';
interface Said { key: string; channel: Channel; name: string; text: string; who?: string; system?: boolean; at: number }
/** What the whole city says and what is said close by, for the small box on the screen. Older words are in Messages. */
function useTalk(game: Game, api: Api, id: string) {
  const [lines, setLines] = useState<Said[]>([]), [fresh, setFresh] = useState(0), [last, setLast] = useState<Said | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let gone = false; const add = (l: Said) => { setLines(a => [...a.slice(-79), l]); setLast(l); if (!l.system) setFresh(n => n + 1); };
    api.room(id, 'city').then(old => { if (!gone) setLines(a => [...old.slice(-20).map(l => ({ key: `c${l.id}`, channel: 'city' as const, name: l.name, text: l.text, who: l.mine ? undefined : l.who, at: 0 })), ...a]); }, () => {});
    const off = [game.on('chat', l => add({ key: `n${l.id}`, channel: 'near', name: l.name, text: l.text, system: l.system, at: performance.now() })), game.on('said', m => { if (m.room === 'city') add({ key: `c${m.id}`, channel: 'city', name: m.name, text: m.text, who: m.who, at: performance.now() }); })]; return () => { gone = true; off.forEach(f => f()); };
  }, [id]);
  const say = async (channel: Channel, text: string) => { setError(''); if (channel === 'near') { game.chat(text); return true; } try { const l = await api.say(id, 'city', text); setLines(a => [...a.slice(-79), { key: `c${l.id}`, channel, name: l.name, text: l.text, at: performance.now() }]); return true; } catch (e) { setError((e as Error).message); return false; } };
  return { lines, fresh, last, error, say, read: () => setFresh(0) };
}
const Lines = ({ list, onPerson }: { list: Said[]; onPerson?: (p: { key: string; name: string }) => void }) => <>{list.map(l => <p key={l.key} class={l.system ? 'system' : ''}>{l.name && (l.who && onPerson ? <button class="speaker" onClick={() => onPerson({ key: l.who!, name: l.name })}>{l.name}</button> : <b>{l.name}</b>)} {l.text}</p>)}</>;

/** On a phone: one small button with the number of new words, the last words for a moment, and a low box when it is touched. */
export function TalkButton({ game, api, id, waiting, onApp, onPerson, onCover }: { game: Game; api: Api; id: string; /** Private messages that wait. */ waiting: number; onApp: (a: AppName) => void; onPerson: (p: { key: string; name: string }) => void; onCover: (bottom: number, right: number) => void }) {
  const t = useTalk(game, api, id), [open, setOpen] = useState(false), [channel, setChannel] = useState<Channel>('city'), [shown, setShown] = useState<Said | null>(null), [text, setText] = useState(''), [moves, setMoves] = useState(false), log = useRef<HTMLDivElement>(null), list = t.lines.filter(l => l.channel === channel);
  useEffect(() => { if (!t.last) return; setShown(t.last); const q = setTimeout(() => setShown(null), t.last.channel === 'city' ? 4000 : 6000); return () => clearTimeout(q); }, [t.last]); useEffect(() => { if (open) t.read(); }, [open, t.lines]); useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [open, channel, list.length]);
  const count = t.fresh + waiting, send = async (e: Event) => { e.preventDefault(); const w = text.trim(); if (!w) return; setText(''); if (!await t.say(channel, w)) setText(w); };
  if (!open) return <><button class="say-near" aria-label={count ? `Trò chuyện, ${count} tin mới` : 'Trò chuyện và cử chỉ'} onClick={() => setOpen(true)}><Icon name="chat" />{count > 0 && <b class="badge">{Math.min(99, count)}</b>}</button>{shown && <p class={`whisper${shown.system ? ' system' : shown.channel === 'city' ? ' city' : ''}`} role="log">{shown.name && <b>{shown.name}</b>} {shown.text}</p>}</>;
  return <Window id="near" layer="card" title="Trò chuyện" kind="near" mark={{ d: PATHS.chat, color: '#3a7ca5' }} onClose={() => setOpen(false)} onCover={onCover}>
    <div class="channels" role="tablist"><button role="tab" aria-selected={channel === 'city'} onClick={() => setChannel('city')}>Chung</button><button role="tab" aria-selected={channel === 'near'} onClick={() => setChannel('near')}>Gần đây</button><button onClick={() => { setOpen(false); showRoom('friends'); onApp('messages'); }}>Riêng{waiting > 0 && <b class="badge">{waiting}</b>}</button></div>
    <div class="log" role="log" ref={log}>{list.length ? <Lines list={list} onPerson={p => { setOpen(false); onPerson(p); }} /> : <p>{channel === 'city' ? 'Chưa ai nói gì. Bạn mở lời nhé.' : 'Người đứng gần bạn sẽ nghe thấy lời bạn viết ở đây.'}</p>}</div>
    {moves && <div class="gestures" aria-label="Cử chỉ">{EMOTES.map(([k, n]) => <button key={k} onClick={() => { game.playEmote(k); setOpen(false); }}>{n}</button>)}</div>}{t.error && <p class="error" role="alert">{t.error}</p>}
    <form onSubmit={e => void send(e)}><button type="button" class="moves" aria-label="Cử chỉ" aria-expanded={moves} onClick={() => setMoves(!moves)}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8.500 10h.01M15.500 10h.01M8 14c1.200 1.700 2.500 2.500 4 2.500s2.800-.8 4-2.500" /></svg></button><input name="text" value={text} maxLength={200} autocomplete="off" enterkeyhint="send" aria-label={channel === 'city' ? 'Nói với mọi người' : 'Nói với người ở gần'} placeholder={channel === 'city' ? 'Nói với mọi người' : 'Nói với người ở gần'} onInput={e => setText(e.currentTarget.value)} /><button class="primary" disabled={!text.trim()}>Gửi</button></form></Window>;
}

/** On a computer: one line in the corner. The last words stand above it for a moment, the rest while one writes. */
export function Chat({ game, api, id, onPerson }: { game: Game; api: Api; id: string; onPerson: (p: { key: string; name: string }) => void }) {
  const t = useTalk(game, api, id), [channel, setChannel] = useState<Channel>('city'), [writes, setWrites] = useState(false), [, tick] = useState(0), log = useRef<HTMLDivElement>(null); useEffect(() => { const q = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(q); }, []);
  const now = performance.now(), list = writes ? t.lines.filter(l => l.channel === channel).slice(-30) : t.lines.filter(l => l.at && now - l.at < 9000).slice(-3); useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [list.length, writes, channel]);
  const send = async (e: Event) => { e.preventDefault(); const i = (e.currentTarget as HTMLFormElement).elements.namedItem('text') as HTMLInputElement, w = i.value.trim(); i.value = ''; i.blur(); if (w && !await t.say(channel, w)) i.value = w; };
  return <div class={writes ? 'chat writes' : 'chat'} onFocusIn={() => setWrites(true)} onFocusOut={e => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setWrites(false); }}><div class="log" role="log" ref={log}><Lines list={list} onPerson={writes ? onPerson : undefined} /></div>{t.error && <p class="error" role="alert">{t.error}</p>}
    <form onSubmit={e => void send(e)}><button type="button" class="channel" title="Đổi giữa cả thành phố và người ở gần" onClick={() => setChannel(channel === 'city' ? 'near' : 'city')}>{channel === 'city' ? 'Chung' : 'Gần'}</button><input name="text" maxLength={200} autocomplete="off" placeholder={channel === 'city' ? 'Nhấn Enter để nói với mọi người' : 'Nhấn Enter để nói với người ở gần'} onKeyDown={e => e.key === 'Escape' && e.currentTarget.blur()} /></form></div>;
}
