import { useEffect, useRef, useState } from 'preact/hooks';
import { arrange, beats, hints, nameOf, RANKS, rank, read, red, suit, SUITS, wordsOf } from '../../cards/rules';
import { WORDS, type SeatView, type TableView } from '../../cards/session';
import type { Game } from '../../game/game';
import type { Contact } from '../../net/api';
import { InviteList } from '../invite';
import { RoomCode } from '../room-code';
import { Pick } from '../football/parts';
import { useLayer } from '../window/window';
import './cards.css';
import { useCards } from './page';

const PLACES = ['', 'Nhất', 'Nhì', 'Ba', 'Bét'], short = (n: string) => n.replace(' (máy)', '');
export const CardFace = ({ c, small }: { c: number; small?: boolean }) => <span class={`tl-card${red(c) ? ' is-red' : ''}${small ? ' is-small' : ''}`} role="img" aria-label={nameOf(c)}><b>{RANKS[rank(c)]}</b><i>{SUITS[suit(c)]}</i>{!small && <em>{SUITS[suit(c)]}</em>}</span>;

/** The table over the whole screen while the player sits at it, and a small button when it was put aside. */
export function CardTableScreen({ game, id, contacts }: { game: Game; id: string; contacts: Contact[] }) {
  const c = useCards(game), r = c.room, on = !!r && !c.small; useLayer('card-table', on, () => c.show(false), { layer: 'dialog', outside: false }); useEffect(() => { game.resting = on; return () => { game.resting = false; }; }, [on]);
  if (!r) { const i = c.invite; return i ? <section class="fb-invite tl-invite" role="alertdialog" aria-label="Lời mời đánh bài"><p><b>{i.from}</b> mời bạn đánh Tiến lên.</p><div class="row"><button class="primary" onClick={() => c.join(i.room)}>Vào bàn</button><button onClick={() => c.dismiss()}>Để sau</button></div></section> : null; }
  if (c.small) return <button class={`tl-back${c.mine ? ' is-turn' : ''}`} onClick={() => c.show(true)}>{c.mine ? 'Tới lượt bạn!' : 'Về bàn bài'}</button>; return <Table game={game} id={id} contacts={contacts} r={r} />;
}
function Table({ game, id, contacts, r }: { game: Game; id: string; contacts: Contact[]; r: TableView }) {
  const c = game.cards, host = r.host === id, n = r.seats.length, others = r.seats.map((s, k) => ({ s, k, at: (k - r.me + n) % n })).filter(q => q.at > 0).sort((a, b) => a.at - b.at), spots = n === 2 ? ['top'] : n === 3 ? ['right', 'left'] : ['right', 'top', 'left'], on = r.pile.length ? read(r.pile) : null;
  const [picked, setPicked] = useState<number[]>([]), [grouped, setGrouped] = useState(true), [now, tick] = useState(performance.now() / 1000), [talk, setTalk] = useState(false), [quit, setQuit] = useState(false), [panel, setPanel] = useState(false), nth = useRef(0), key = r.hand.join();
  useEffect(() => { const t = setInterval(() => tick(performance.now() / 1000), 250); return () => clearInterval(t); }, []); useEffect(() => { setPicked(p => p.filter(q => r.hand.includes(q))); nth.current = 0; }, [key, r.pile.join()]); useEffect(() => { setQuit(false); setPanel(false); }, [r.phase]);
  const hand = arrange(r.hand, grouped), mine = c.mine, what = picked.length ? read(picked) : null, fits = !!what && (!on || beats(what, on)) && (r.must < 0 || picked.includes(r.must)), left = Math.max(0, Math.ceil(c.ends - now)), said = (k: number) => { const s = c.said.get(k); return s && now - s.at < 2.6 ? s.text : ''; }, offers = mine ? hints(r.hand, on, r.must) : [];
  // Sliding a finger over the hand picks several cards at once.
  const slide = useRef<{ on: boolean; last: number } | null>(null), touch = (x: number, y: number) => { const e = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-card]'); return e ? Number(e.dataset.card) : -1; }, put = (card: number, up: boolean) => setPicked(p => (up ? (p.includes(card) ? p : [...p, card]) : p.filter(q => q !== card)));
  const me = r.seats[r.me], down = (e: PointerEvent) => { const k = touch(e.clientX, e.clientY); if (k < 0) return; e.preventDefault(); if (me?.away) c.here(); const up = !picked.includes(k); slide.current = { on: up, last: k }; put(k, up); }, move = (e: PointerEvent) => { const s = slide.current; if (!s) return; const k = touch(e.clientX, e.clientY); if (k >= 0 && k !== s.last) { s.last = k; put(k, s.on); } }, end = () => { slide.current = null; };
  const hint = () => { if (!offers.length) return; setPicked(offers[nth.current++ % offers.length]); }, play = () => { if (!picked.length) return; c.play(picked); }, clock = r.phase === 'play' ? Math.min(1, Math.max(0, (c.ends - now) / r.limit)) : 0;
  const seat = (s: SeatView, k: number, spot: string) => <div key={k} class={`tl-seat at-${spot}${r.turn === k ? ' is-turn' : ''}${s.passed ? ' is-passed' : ''}`} style={{ '--left': clock }}>
    <span class="tl-face" style={{ '--hue': `${(s.name.charCodeAt(0) * 47 + s.name.length * 83) % 360}` }}>{short(s.name).split(' ').pop()?.[0]?.toUpperCase()}{r.turn === k && <u>{left}</u>}</span><b>{short(s.name)}</b><small>{s.bot ? 'Máy, ' : s.away ? 'Vắng mặt, ' : ''}{s.score} điểm</small>
    {r.phase === 'play' && s.plays && (s.count > 0 && !s.stuck ? <span class={`tl-count${s.count === 1 ? ' is-last' : ''}`} aria-label={`còn ${s.count} lá`}>{s.count}</span> : <span class="tl-count is-done">{s.stuck ? 'Cóng' : PLACES[s.place]}</span>)}{said(k) && <q>{said(k)}</q>}{host && !s.bot && s.who && r.phase !== 'play' && <button class="tl-out" aria-label={`Mời ${s.name} rời bàn`} onClick={() => c.out(s.who!)}>×</button>}</div>;
  const shout = c.shout && now - c.shout.at < 2.2 ? c.shout : null;
  return <section class={`tl-table is-${r.phase}`} aria-label="Bàn Tiến lên">
    <div class="tl-bar"><button aria-label="Thu nhỏ bàn bài" onClick={() => c.show(false)}>Thu nhỏ</button><button aria-label="Rời bàn" onClick={() => (r.phase === 'play' ? setQuit(true) : c.leave())}>Rời bàn</button></div>
    <div class="tl-talk"><button aria-expanded={talk} onClick={() => setTalk(!talk)}>Nói</button>{talk && <div>{WORDS.map((w, k) => <button key={k} onClick={() => { c.say(k); setTalk(false); }}>{w}</button>)}</div>}</div>
    {others.map(({ s, k, at }) => seat(s, k, spots[at - 1]))}
    {r.phase === 'wait' || panel ? <div class="tl-panel"><h2>{host ? 'Bàn của bạn' : `Bàn của ${r.seats.find(s => s.who === r.host)?.name ?? ''}`}</h2><RoomCode code={r.code} /><InviteList game={game} contacts={contacts} inside={r.seats.map(s => s.who ?? '')} onAsk={who => c.ask(who)} find={r.open ? 'Ai mở mục Đánh bài cũng thấy và vào được phòng này.' : 'Phòng đang khóa: ai có mã hoặc được mời mới vào được.'} />
      {host ? <><h3>Cược mỗi điểm</h3><Pick label="Cược mỗi điểm" value={r.stake} of={r.stakes.map(q => [q, q ? `${q} chip` : 'Chơi vui'] as const)} onPick={q => c.stake(q)} /></> : <p>{r.stake ? `Cược ${r.stake} chip mỗi điểm.` : 'Chơi vui, không cược.'}</p>}{r.stake > 0 && <small>Bạn có {r.chips === null ? '…' : r.chips.toLocaleString('vi-VN')} chip. Một ván thua nhiều nhất {r.held} chip. Chip tặng miễn phí mỗi ngày, không đổi ra RC.</small>}
      {host && <><label class="check"><input type="checkbox" checked={r.bots} onChange={e => c.bots(e.currentTarget.checked)} />Máy ngồi vào chỗ trống</label><label class="check"><input type="checkbox" checked={!r.open} onChange={e => c.lock(e.currentTarget.checked)} />Khóa phòng, vào bằng mã</label></>}
      <div class="row">{r.phase === 'wait' ? host ? <button class="primary" disabled={r.dealing || !r.bots && n < 2} onClick={() => c.start()}>{!r.bots && n < 2 ? 'Đợi thêm một người' : r.dealing ? 'Đang chia…' : 'Chia bài'}</button> : <p>Chờ chủ bàn chia bài…</p> : <button class="primary" onClick={() => setPanel(false)}>Xong</button>}</div></div>
      : <div class="tl-middle" aria-live="polite">{r.phase === 'over' ? <Result r={r} left={left} host={host} onNext={() => c.start()} onAsk={() => setPanel(true)} /> : r.pile.length ? <><div class="tl-pile" key={r.pile.join()}>{r.pile.map(q => <CardFace key={q} c={q} />)}</div><small>{r.owner === r.me ? 'Bạn' : short(r.seats[r.owner]?.name ?? '')}: {on && wordsOf(on)}</small></> : <p>{mine ? r.must >= 0 ? `Bạn đi trước. Phải có lá ${nameOf(r.must)}.` : 'Vòng mới, bạn đi trước.' : `${short(r.seats[r.turn]?.name ?? '')} đi trước.`}</p>}</div>}
    {shout && <p class={`tl-shout${shout.good ? '' : ' is-bad'}`} key={shout.at} role="status">{shout.text}</p>}
    <div class={`tl-me${mine ? ' is-turn' : ''}`} style={{ '--left': clock }}><b>Bạn</b><small>{r.stake && r.chips !== null ? `${r.chips.toLocaleString('vi-VN')} chip` : `${me?.score ?? 0} điểm`}</small>{r.stake > 0 && <small>cược {r.stake}</small>}{said(r.me) && <q>{said(r.me)}</q>}{me?.away && r.phase === 'play' && <small>Máy đang đánh thay bạn. Bấm một lá để đánh tiếp.</small>}</div>
    {r.phase === 'play' && me?.plays && (me.stuck || !r.hand.length ? <p class="tl-wait">{me.stuck ? 'Bạn bị cóng. Đợi ván sau nhé.' : `Bạn về ${PLACES[me.place].toLowerCase()}! Đợi mọi người đánh xong.`}</p> : <>
      <div class="tl-acts"><button onClick={() => setGrouped(!grouped)}>Xếp bài</button>{mine && <button disabled={!offers.length} onClick={hint}>{offers.length ? 'Gợi ý' : 'Không có bài'}</button>}{mine && on && <button class="tl-pass" onClick={() => { c.pass(); setPicked([]); }}>Bỏ lượt</button>}<button class="tl-play" disabled={mine ? !fits : !(what && on && what.kind === 5 && what.count >= 8 && beats(what, on))} onClick={play}>{mine ? `Đánh${left <= 10 ? ` (${left})` : ''}` : 'Chờ lượt'}</button></div>
      <div class="tl-hand" role="group" aria-label="Bài của bạn" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>{hand.map(q => <button key={q} data-card={q} aria-pressed={picked.includes(q)} class={picked.includes(q) ? 'is-up' : ''} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); put(q, !picked.includes(q)); } }}><CardFace c={q} /></button>)}</div></>)}
    {r.phase === 'play' && !me?.plays && <p class="tl-wait">Ván này đã chia rồi. Bạn vào từ ván sau.</p>}
    {quit && <div class="tl-ask" role="alertdialog" aria-label="Rời bàn"><p>Rời bàn bây giờ thì máy đánh tiếp bài của bạn.</p><div class="row"><button class="primary" onClick={() => setQuit(false)}>Đánh tiếp</button><button onClick={() => c.leave()}>Rời bàn</button></div></div>}
  </section>;
}
function Result({ r, left, host, onNext, onAsk }: { r: TableView; left: number; host: boolean; onNext: () => void; onAsk: () => void }) {
  const rows = r.seats.map((s, k) => ({ ...s, k })).filter(s => s.plays).sort((a, b) => a.place - b.place);
  return <div class="tl-result"><h2>{r.white ? `Tới trắng: ${r.white}` : rows[0]?.k === r.me ? 'Bạn về nhất!' : `${short(rows[0]?.name ?? '')} về nhất`}</h2><ol>{rows.map(s => <li key={s.k} class={s.k === r.me ? 'is-me' : ''}><i>{s.stuck ? 'Cóng' : r.white && s.place > 1 ? 'Thua' : PLACES[s.place]}</i><b>{s.k === r.me ? 'Bạn' : short(s.name)}</b><span>{(s.rest ?? []).map(c => <CardFace key={c} c={c} small />)}</span><strong>{((q: number) => (q > 0 ? `+${q}` : q))(r.stake ? s.net : s.won!)}</strong></li>)}</ol><div class="row">{host && <button class="primary" onClick={onNext}>Ván mới ({left})</button>}<button onClick={onAsk}>{host ? 'Mời bạn, đổi cược' : 'Mời thêm bạn'}</button></div>{!host && <small>Ván mới sau {left} giây</small>}</div>;
}
