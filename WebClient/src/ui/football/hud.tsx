import { useEffect, useRef, useState } from 'preact/hooks';
import { TEAM_HUES, teamColor } from '../../football/kit';
import { LENSES } from '../../football/lens';
import type { Button, MatchHud } from '../../football/session';
import type { Game } from '../../game/game';
import { type Api } from '../../net/api';
import { Icon } from '../mobile/icons';
import { useLayer } from '../window/window';
import './football.css';
import { useFootball } from './parts';
import { Report } from './report';
import { clockOf, MODE_WORDS } from './words';

const ICONS: Record<Button | 'run', string> = {
  shoot: 'M5 19 14 10M14 10h-5M14 10v5M17.500 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6', pass: 'M4 12h13M17 12l-4-4M17 12l-4 4M20 6v12', skill: 'M5 18c0-5 4-4 4-8s4-4 5-1-1 5 2 6 4-2 4-5M20 10l-2.500 2M20 10l1 3', switch: 'M7 7h11l-3-3M17 17H6l3 3', run: 'M14 5.500a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400M7 9l4-2 3 1.500-2 5 3 2.500v5M12 13.500l-2 3.500H5.500M14 8.500l2 3h3.500'
};
const KEYS: Record<Button, string> = { shoot: 'Space', pass: 'E', skill: 'F', switch: 'Q' };
/** What each button does at this moment. */
function words(h: MatchHud): Record<Button, string> {
  const mine = h.carrying || h.taker && h.phase === 0, own = h.attacking || h.free; return { shoot: mine ? h.held ? 'Ném xa' : 'Sút' : own ? 'Đón bóng' : 'Cướp', pass: mine ? h.held ? 'Ném' : 'Chuyền' : own ? 'Gọi bóng' : 'Áp sát', skill: h.carrying ? 'Lừa bóng' : h.keeper ? 'Bay người' : 'Xoạc', switch: 'Đổi người' };
}
const RESTARTS: Record<MatchHud['restart'], string> = { KickOff: 'Giao bóng', KickIn: 'Đá biên', Corner: 'Phạt góc', Clearance: 'Phát bóng', FreeKick: 'Đá phạt', Penalty: 'Phạt đền', Shootout: 'Luân lưu' };

/** Everything over the picture while the player is on a pitch, and what comes after the match. */
export function MatchScreen({ game, api, id, mobile, onArrange }: { game: Game; api: Api; id: string; mobile: boolean; onArrange: () => void }) {
  const f = useFootball(game), [h, setH] = useState<MatchHud | null>(null); useEffect(() => game.on('match', setH), []); const [report, setReport] = useState<string | null>(null), ended = f?.ended;
  // Whoever has won wants to see the paper fall first.
  useEffect(() => { if (!ended) { setReport(null); return; } const t = setTimeout(() => setReport(ended.match), f!.me ? 3000 : 0); return () => clearTimeout(t); }, [ended?.match]);
  useLayer('match-end', !!report, () => f?.seen(), { outside: false });
  if (!f) return null; return <>{f.me && h && <Match game={game} h={h} mobile={mobile} onArrange={onArrange} />}{report && <section class="match-end" aria-label="Kết quả trận đấu"><div class="sheet"><button class="shut" aria-label="Đóng" title="Đóng (Esc)" onClick={() => f.seen()}><Icon name="close" /></button><Report api={api} id={id} match={report} xp={ended?.xp} /><div class="row">{f.room?.host === id && !f.room.playing && <button class="primary" onClick={() => f.start()}>Đá trận nữa</button>}<button onClick={() => f.seen()}>{f.room ? 'Về phòng' : 'Đóng'}</button>{f.room && <button onClick={() => { f.seen(); f.leave(); }}>Rời sân</button>}</div></div></section>}</>;
}

function Match({ game, h, mobile, onArrange }: { game: Game; h: MatchHud; mobile: boolean; onArrange: () => void }) {
  const f = game.football!, [menu, setMenu] = useState(false), [tips, setTips] = useState(!localStorage.getItem('realm.football.tips')), shout = f.shout, say = words(h), ready = h.phase === 0 && !h.free, over = h.phase === 3, stop = () => { localStorage.setItem('realm.football.tips', '1'); setTips(false); };
  useEffect(() => game.on('key', c => { if (c === 'Escape') setMenu(m => !m); }), []); useEffect(() => { if (h.phase === 1 && tips) { const t = setTimeout(stop, 14000); return () => clearTimeout(t); } }, [h.phase, tips]);
  const hint = h.replay ? '' : ready ? h.taker ? h.restart === 'Penalty' || h.restart === 'Shootout' ? 'Chọn góc rồi giữ Sút' : h.restart === 'Clearance' ? 'Chọn hướng rồi Ném' : 'Chọn hướng rồi Chuyền hoặc Sút' : `${RESTARTS[h.restart]}: ${h.takerName}` : '';
  return <section class={`match${mobile ? ' touch' : ''}${h.replay ? ' replaying' : ''}${h.along ? ' along' : ''}`} aria-label="Trận đấu">
    <div class="score">{h.free ? <><b class="team solo" style={{ '--hue': teamColor(h.hues[0]) }}>{h.mode === 'training' ? 'Luyện sút' : 'Đá tự do'}</b><strong>{h.score[0] + h.score[1]} bàn</strong></> : <><b class="team" style={{ '--hue': teamColor(h.hues[0]) }}>{TEAM_HUES[h.hues[0]].name}</b><strong><span>{h.score[0]}</span><time class={h.left < 15 && h.phase !== 3 ? 'last' : ''}>{h.spots ? 'PEN' : clockOf(h.left)}</time><span>{h.score[1]}</span></strong><b class="team away" style={{ '--hue': teamColor(h.hues[1]) }}>{TEAM_HUES[h.hues[1]].name}</b></>}
      {h.spots && <p class="spots" aria-label={`Luân lưu ${h.spots[0]} : ${h.spots[2]}`}>{[0, 1].map(t => <span key={t}>{Array.from({ length: Math.max(5, h.spots![t * 2 + 1]) }, (_, k) => <i key={k} class={k < h.spots![t * 2] ? 'in' : k < h.spots![t * 2 + 1] ? 'miss' : ''} />)}</span>)}</p>}</div>
    {shout && !h.replay && <p class={shout.big ? 'shout big' : 'shout'} key={shout.at} role="status" style={{ '--hue': shout.color }}><b>{shout.text}</b>{shout.sub && <span>{shout.sub}</span>}</p>}{h.replay && <p class="again" role="status">Xem lại</p>}
    {hint && !shout?.big && <p class="match-tip" role="status">{hint}</p>}
    {tips && !over && <div class="match-help"><p>{mobile ? <>Cần trái để chạy. Giữ <b>Sút</b> hoặc <b>Chuyền</b> lâu hơn thì bóng đi mạnh hơn. Đổi hướng cần lúc giữ Sút để bóng xoáy.</> : <><kbd>WASD</kbd> chạy, <kbd>Shift</kbd> tăng tốc. Giữ <kbd>Space</kbd> để sút, <kbd>E</kbd> chuyền, <kbd>Q</kbd> đổi người, <kbd>F</kbd> lừa hoặc xoạc, <kbd>C</kbd> đổi góc nhìn.</>}</p><button onClick={stop}>Đã hiểu</button></div>}
    {!h.free && <Radar h={h} />}
    <div class="mine"><b>{h.number}</b><span>{h.name}</span><i class="breath" role="meter" aria-label="Sức chạy" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(h.breath * 100)}><i style={{ transform: `scaleX(${h.breath.toFixed(3)})` }} class={h.breath < 0.25 ? 'low' : ''} /></i></div>
    {!over && <div class={mobile ? 'kicks' : 'kicks keys'}>{(['switch', 'skill', 'pass', 'shoot'] as const).filter(b => !(h.free && b === 'switch')).map(b => <Kick key={b} game={game} b={b} word={say[b]} power={h.charge?.what === b ? h.charge.power : 0} tired={b === 'skill' && h.rest > 0} touch={mobile} />)}{mobile && <Run game={game} breath={h.breath} />}</div>}
    <div class="match-menu"><button class="round" aria-label="Tùy chọn trận đấu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="gear" /></button>{menu && <div class="plate" role="menu"><fieldset><legend>Góc nhìn</legend>{LENSES.map(([m, n]) => <button key={m} role="menuitemradio" aria-checked={h.lens === m} onClick={() => f.lens.use(m)}>{n}</button>)}</fieldset><label class="check"><input type="checkbox" checked={f.follows} onChange={e => { f.follows = e.currentTarget.checked; }} />Tự chuyển sang người có bóng</label>{mobile && <button onClick={() => { setMenu(false); onArrange(); }}>Sắp xếp nút bấm</button>}<button class="leave" onClick={() => { setMenu(false); f.leave(); }}>Rời sân</button><button onClick={() => setMenu(false)}>Đá tiếp</button></div>}</div>
    <small class="sr">{MODE_WORDS[h.mode as keyof typeof MODE_WORDS]?.[0]}</small>
  </section>;
}

/** A button that counts how long it is held. */
function Kick({ game, b, word, power, tired, touch }: { game: Game; b: Button; word: string; power: number; tired: boolean; touch: boolean }) {
  const down = useRef(false), lift = () => { if (down.current) { down.current = false; game.football?.release(b); } }; useEffect(() => lift, []);
  return <button class={`kick ${b}${tired ? ' tired' : ''}`} style={{ '--full': power.toFixed(2) }} aria-label={word} onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); down.current = true; game.football?.press(b); }} onPointerUp={lift} onPointerCancel={lift} onContextMenu={e => e.preventDefault()}><svg class="ic" viewBox="0 0 24 24"><path d={ICONS[b]} /></svg><span>{word}</span>{!touch && <kbd>{KEYS[b]}</kbd>}</button>;
}
function Run({ game, breath }: { game: Game; breath: number }) {
  const [on, setOn] = useState(false), set = (v: boolean) => { game.running = v; setOn(v); }; useEffect(() => () => { game.running = false; }, []);
  return <button class={`kick run${on ? ' held' : ''}${breath < 0.1 ? ' tired' : ''}`} aria-label="Chạy nhanh" onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); set(true); }} onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onContextMenu={e => e.preventDefault()}><svg class="ic" viewBox="0 0 24 24"><path d={ICONS.run} /></svg><span>Chạy</span></button>;
}
/** The pitch from above, turned the way the camera sees it. */
function Radar({ h }: { h: MatchHud }) {
  const k = h.way; return <svg class="pitch-map" viewBox={h.along ? '-11 -21 22 42' : '-21 -11 42 22'} aria-hidden="true"><g transform={h.along ? 'rotate(-90)' : undefined}><rect x="-20" y="-10" width="40" height="20" rx="1" /><path d="M0-10V10M-20-3.600h5v7.200h-5M20-3.600h-5v7.200h5" /><circle r="3" class="line" />{h.dots.map((d, i) => <circle key={i} cx={d.x * k} cy={d.z * k} r={d.own ? 1.25 : 0.95} class={d.own ? 'own' : ''} fill={teamColor(h.hues[d.team])} />)}<circle cx={h.ball.x * k} cy={h.ball.z * k} r="0.62" class="ball" /></g></svg>;
}
/** Somebody asks the player to come and play. */
export function FootballInvite({ game, onGo }: { game: Game; onGo: () => void }) {
  const f = useFootball(game), i = f?.invite; if (!f || !i || f.me) return null; const far = game.toGround > 6;
  return <section class="fb-invite" role="alertdialog" aria-label="Lời mời đá bóng"><p><b>{i.from}</b> rủ bạn đá bóng ở Sân {i.pitch + 1} ({MODE_WORDS[i.mode][0].toLowerCase()}).</p><div class="row"><button class="primary" onClick={() => { if (far) { f.decline(); onGo(); } else f.join(i.pitch); }}>{far ? 'Tới sân' : 'Vào đá'}</button><button onClick={() => f.decline()}>Để sau</button></div></section>;
}
