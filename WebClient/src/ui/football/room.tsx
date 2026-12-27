import { useState } from 'preact/hooks';
import { TEAM_HUES, teamColor } from '../../football/kit';
import type { CourtMode } from '../../football/place';
import { ROLES, type RoomView } from '../../football/protocol';
import type { Football } from '../../football/session';
import type { Inner } from './page';
import { Good, Hues, Pick } from './parts';
import { hourOf, LEVELS, MODE_WORDS } from './words';

/** Before the match: who stands where, and what is played. The host decides; everybody else says when they are ready. */
export function WaitingRoom({ game, id, info, contacts, room: r, f, here, onTab, onClose }: Inner & { f: Football; room: RoomView }) {
  const host = r.host === id, me = r.seats.find(s => s.who === id), counts = r.mode === 'ai' || r.mode === 'friendly' || r.mode === 'pvp', [ask, setAsk] = useState(false), long = !!r.booked, open = (place: number) => (r.mode === 'ai' ? place < 5 : r.mode === 'training' || r.mode === 'free' ? place < 8 : true), waiting = r.seats.filter(s => !s.ready && s.who !== r.host).length;
  const balls = info.goods.filter(g => g.kind === 'ball' && (g.code === 'bong_tieu_chuan' || g.owned || g.until)), near = [...game.around, ...contacts.filter(c => c.state === 'friend' && c.online).map(c => ({ key: c.id, name: c.name }))].filter((q, k, all) => all.findIndex(o => o.key === q.key) === k && !r.seats.some(s => s.who === q.key));
  return <div class="waiting"><header><h3>Sân {r.pitch + 1}, {MODE_WORDS[r.mode][0].toLowerCase()}</h3><small>{r.booked ? `Đã thuê tới ${hourOf(r.booked)}.` : 'Trận nhanh, chưa thuê sân.'} {host ? 'Bạn là chủ phòng.' : `Chủ phòng: ${r.seats.find(s => s.who === r.host)?.name ?? ''}.`}</small></header>
    {counts ? <div class="lineup">{[0, 1].map(t => <section key={t} aria-label={`Đội ${TEAM_HUES[r.hues[t]].name}`} style={{ '--hue': teamColor(r.hues[t]) }}><h4>Đội {TEAM_HUES[r.hues[t]].name.toLowerCase()}</h4><ul>{ROLES.map((role, k) => { const place = t * 5 + k, s = r.seats.find(q => q.place === place); return <li key={role}><button class={s ? s.who === id ? 'seat me' : 'seat taken' : 'seat'} disabled={!!s || !open(place) || r.playing} onClick={() => f.take(place)}><span><b>{s ? s.name : open(place) ? 'Máy đá' : 'Máy'}</b><small>{role}{s ? `, số ${s.number}` : ''}</small></span>{s && <i class={s.ready || s.who === r.host ? 'ok' : ''} title={s.ready ? 'Sẵn sàng' : 'Đang chuẩn bị'} />}</button>{host && s && s.who !== id && !r.playing && <button class="off" aria-label={`Mời ${s.name} rời phòng`} onClick={() => f.out(place)}>×</button>}</li>; })}</ul></section>)}</div>
      : <ul class="rows">{r.seats.map(s => <li key={s.who}><span>{s.name}</span><b>Số {s.number}</b></li>)}</ul>}
    {host && !r.playing && <section class="setup"><h4>Kiểu chơi</h4><Pick label="Kiểu chơi" value={r.mode} of={(Object.keys(MODE_WORDS) as CourtMode[]).map(m => [m, MODE_WORDS[m][0]] as const)} onPick={m => f.set(`mode:${m}`)} />
      {counts && <><h4>Thời gian</h4><Pick label="Thời gian" value={r.minutes} of={[3, 5, 8, 10, 15].map(m => [m, `${m} phút`, !long && m > 3] as const)} onPick={m => f.set('minutes', m)} />{!long && <button class="link" onClick={() => onTab('rent')}>Thuê sân để đá lâu hơn</button>}</>}
      {r.mode !== 'free' && <><h4>Sức của máy</h4><Pick label="Sức của máy" value={r.level} of={LEVELS.map((n, k) => [k, n] as const)} onPick={k => f.set('level', k)} /></>}
      <h4>Màu áo đội nhà</h4><Hues label="Màu áo đội nhà" value={r.hues[0]} taken={r.hues[1]} onPick={k => f.set('home', k)} />{counts && <><h4>Màu áo đội khách</h4><Hues label="Màu áo đội khách" value={r.hues[1]} taken={r.hues[0]} onPick={k => f.set('away', k)} /></>}
      <h4>Bóng</h4><ul class="balls">{balls.map(g => <li key={g.code}><button aria-pressed={r.ball === g.code} onClick={() => f.set(`ball:${g.code}`)}><Good game={game} code={g.code} /><span>{g.name}</span></button></li>)}<li><button onClick={() => onTab('shop')}><span>Thêm bóng ở cửa hàng</span></button></li></ul>
      <label class="check"><input type="checkbox" checked={r.open} onChange={e => f.set('open', e.currentTarget.checked ? 1 : 0)} />Ai cũng vào được</label></section>}
    <div class="row"><button aria-expanded={ask} onClick={() => setAsk(!ask)}>Mời thêm người</button><button onClick={() => onTab('kit')}>Đổi đồ</button></div>{ask && (near.length ? <ul class="rows">{near.map(q => <li key={q.key}><span>{q.name}</span><button onClick={() => f.ask(q.key)}>Mời</button></li>)}</ul> : <p>Chưa có bạn bè đang chơi hay người chơi nào ở gần.</p>)}
    <div class="row sticky">{host ? <button class="primary" disabled={r.playing || !here || counts && waiting > 0} onClick={() => { f.start(); onClose(); }}>{r.playing ? 'Đang đá' : waiting && counts ? `Đợi ${waiting} người sẵn sàng` : 'Vào sân'}</button> : <button class="primary" disabled={r.playing} aria-pressed={me?.ready} onClick={() => f.ready(!me?.ready)}>{me?.ready ? 'Đã sẵn sàng' : 'Sẵn sàng'}</button>}<button onClick={() => f.leave()}>Rời phòng</button></div></div>;
}
