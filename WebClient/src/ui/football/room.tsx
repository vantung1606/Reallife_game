import { InviteList } from '../invite';
import { TEAM_HUES, teamColor } from '../../football/kit';
import { ROLES, type RoomView } from '../../football/protocol';
import type { Football } from '../../football/session';
import type { Inner } from './page';
import { Good, Hues, Pick } from './parts';
import { LEVELS, MODE_WORDS } from './words';

/** Before the match: who stands where, and what is played. The host decides; everybody else says when they are ready. */
export function WaitingRoom({ game, id, info, contacts, room: r, f, onTab, onWay, here, onClose }: Inner & { f: Football; room: RoomView; onWay: () => void }) {
  const host = r.host === id, me = r.seats.find(s => s.who === id), counts = r.mode === 'ai' || r.mode === 'friendly' || r.mode === 'pvp', open = (place: number) => (r.mode === 'ai' ? place < 5 : r.mode === 'training' || r.mode === 'free' ? place < 8 : true), late = r.seats.filter(s => !s.ready && s.who !== r.host);
  const balls = info.goods.filter(g => g.kind === 'ball' && (g.code === 'bong_tieu_chuan' || g.owned || g.until)), people = r.seats.length;
  return <div class="waiting"><header><h3>{host ? 'Phòng của bạn' : `Phòng của ${r.seats.find(s => s.who === r.host)?.name ?? ''}`}</h3><small>{MODE_WORDS[r.mode][0]}{counts ? `, ${r.minutes} phút` : ''}. {people} người{counts ? ', còn lại máy đá thay' : ''}.</small></header>
    <InviteList game={game} contacts={contacts} inside={r.seats.map(q => q.who)} onAsk={who => f.ask(who)} find={r.open ? 'Ai tới sân bóng cũng thấy và vào được phòng này.' : 'Phòng đang khóa: chỉ người được mời mới vào được.'} />
    {counts ? <div class="lineup">{[0, 1].map(t => <section key={t} aria-label={`Đội ${TEAM_HUES[r.hues[t]].name}`} style={{ '--hue': teamColor(r.hues[t]) }}><h4>Đội {TEAM_HUES[r.hues[t]].name.toLowerCase()}</h4><ul>{ROLES.map((role, k) => { const place = t * 5 + k, s = r.seats.find(q => q.place === place); return <li key={role}><button class={s ? s.who === id ? 'seat me' : 'seat taken' : 'seat'} disabled={!!s || !open(place) || r.playing} onClick={() => f.take(place)}><span><b>{s ? s.name : open(place) ? 'Máy đá' : 'Máy'}</b><small>{role}</small></span>{s && <i class={s.ready || s.who === r.host ? 'ok' : ''} title={s.ready ? 'Sẵn sàng' : 'Đang chuẩn bị'} />}</button>{host && s && s.who !== id && !r.playing && <button class="off" aria-label={`Mời ${s.name} rời phòng`} onClick={() => f.out(place)}>×</button>}</li>; })}</ul></section>)}</div>
      : <ul class="rows">{r.seats.map(s => <li key={s.who}><span>{s.name}</span><b>Số {s.number}</b></li>)}</ul>}
    {host && !r.playing && <details class="setup"><summary>Tùy chỉnh trận đấu</summary>
      {counts && <><h4>Thời gian</h4><Pick label="Thời gian" value={r.minutes} of={[3, 5, 8, 10, 15].map(m => [m, `${m} phút`] as const)} onPick={m => f.set('minutes', m)} /></>}
      {r.mode !== 'free' && <><h4>Sức của máy</h4><Pick label="Sức của máy" value={r.level} of={LEVELS.map((n, k) => [k, n] as const)} onPick={k => f.set('level', k)} /></>}
      <h4>Màu áo đội nhà</h4><Hues label="Màu áo đội nhà" value={r.hues[0]} taken={r.hues[1]} onPick={k => f.set('home', k)} />{counts && <><h4>Màu áo đội khách</h4><Hues label="Màu áo đội khách" value={r.hues[1]} taken={r.hues[0]} onPick={k => f.set('away', k)} /></>}
      {balls.length > 1 && <><h4>Bóng</h4><ul class="balls">{balls.map(g => <li key={g.code}><button aria-pressed={r.ball === g.code} onClick={() => f.set(`ball:${g.code}`)}><Good game={game} code={g.code} /><span>{g.name}</span></button></li>)}</ul></>}
      <label class="check"><input type="checkbox" checked={r.open} onChange={e => f.set('open', e.currentTarget.checked ? 1 : 0)} />Ai cũng vào được</label><button onClick={() => onTab('kit')}>Đổi đồ</button></details>}
    <div class="row sticky">{host ? <button class="primary" disabled={r.playing || counts && late.length > 0} onClick={() => { if (!here) return onWay(); f.start(); onClose(); }}>{r.playing ? 'Đang đá' : late.length && counts ? `Đợi ${late[0].name}` : 'Vào sân'}</button> : <button class="primary" disabled={r.playing} aria-pressed={me?.ready} onClick={() => f.ready(!me?.ready)}>{r.playing ? 'Đang đá' : me?.ready ? 'Đã sẵn sàng, chờ chủ phòng' : 'Sẵn sàng'}</button>}<button onClick={() => f.leave()}>Rời phòng</button></div></div>;
}
