import { useEffect, useState } from 'preact/hooks';
import type { Stroke } from '../../badminton/protocol';
import type { Game } from '../../game/game';
import { Icon } from '../mobile/icons';
import { useLayer } from '../window/window';
import '../football/football.css';
import './court.css';
import { keepTips, seenTips, useBadminton } from './parts';

const ICONS = { jump: 'M12 19V6M6 12l6-6 6 6M6 21h12', smash: 'M6 4l9 9M15 13l1-6M15 13l-6 1M17 17a2 2 0 1 0 .01 0', clear: 'M4 18C6 8 12 4 20 9M20 9l-5-1M20 9l-3 4', drop: 'M4 14c4-7 9-7 11 0v5M15 19l-3-3M15 19l3-3' };
const short = (n: string | null) => (n ?? '').replace(/\s*\(.*\)$/, '');

/** Everything over the picture while the player is on a badminton court, and the result after the match. */
export function CourtScreen({ game, id, mobile }: { game: Game; id: string; mobile: boolean }) {
  const b = useBadminton(game), s = b?.state, me = b?.me, [menu, setMenu] = useState(false), [tips, setTips] = useState(!seenTips()), [left, setLeft] = useState(0), over = s?.phase === 'over', on = !!b?.playing;
  useEffect(() => game.on('key', c => { if (c === 'Escape' && game.badminton?.playing) setMenu(m => !m); }), []); useEffect(() => { if (!on) setMenu(false); }, [on]);
  useEffect(() => { if (!s || !(s.phase === 'ready' || s.phase === 'rest')) return; const end = performance.now() + s.left * 1000, tick = () => setLeft(Math.max(0, Math.ceil((end - performance.now()) / 1000))); tick(); const t = setInterval(tick, 200); return () => clearInterval(t); }, [s?.phase, s?.left]); useLayer('court-end', over && on, () => b?.act('leave'), { outside: false });
  if (!b || !s || !me || !on) return null; const other = 1 - me.side, won = s.won === me.side, stop = () => { keepTips(true); setTips(false); }, points = s.points ?? [0, 0], games = s.games ?? [0, 0], shout = b.shout, serve = b.serves;
  const hint = s.phase === 'ready' ? `Trận bắt đầu sau ${left}` : s.phase === 'rest' ? `Nghỉ giữa ván, còn ${left} giây` : s.phase === 'serve' ? (serve ? 'Tới lượt bạn giao cầu' : `${short(s.names[other])} giao cầu`) : '';
  return <section class={`match court${mobile ? ' touch' : ''}`} aria-label="Trận cầu lông">
    <div class="score"><b class="team mine-side">{'Bạn'}{s.server === me.side && <i class="shuttle" aria-label="đang giao cầu" />}</b><strong><span>{points[me.side]}</span>{s.best > 1 && <small>{games[me.side]} : {games[other]}</small>}<span>{points[other]}</span></strong><b class="team away">{s.server === other && <i class="shuttle" aria-label="đang giao cầu" />}{short(s.names[other])}</b></div>
    {shout && !over && <p class={`shout${shout.good === null ? '' : ' big'}`} key={shout.at} role="status" style={{ '--hue': shout.good ? '#ffd66b' : shout.good === false ? '#ffb1a3' : '#fff8e9' }}><b>{shout.text}</b>{shout.sub && <span>{shout.sub}</span>}</p>}
    {hint && !shout && <p class="match-tip" role="status">{hint}</p>}
    {tips && !over && (s.phase === 'ready' || s.phase === 'serve' && points[0] + points[1] === 0) && !(mobile && shout) && <div class="match-help"><p>{mobile ? <>Kéo cần trái để chạy tới vòng tròn. Nút nào <b>sáng lên</b> thì bấm nút đó. <b>Nhảy</b> rồi <b>Đập</b> để đập mạnh hơn! Xoay ngang máy sẽ dễ nhìn hơn.</> : <><kbd>A</kbd><kbd>D</kbd> chạy tới vòng tròn, <kbd>W</kbd> nhảy. Nút nào <b>sáng lên</b> thì bấm: <kbd>Q</kbd> bỏ nhỏ, <kbd>E</kbd> cao sâu, <kbd>Space</kbd> đập.</>}</p><button onClick={stop}>Đã hiểu</button></div>}
    {!over && s.phase !== 'paused' && <div class={`kicks${mobile ? '' : ' keys'}${serve ? ' serving' : b.cue ? ` now-${b.cue}` : ''}`}>{serve ? <><Hit game={game} n={0} icon="clear" word="Giao dài" k="E" touch={mobile} place="pass" /><Hit game={game} n={1} icon="drop" word="Giao ngắn" k="Q" touch={mobile} place="shoot" /></> : <><Hit game={game} n={1} icon="drop" word="Bỏ nhỏ" k="Q" touch={mobile} place="skill" /><Hit game={game} n={0} icon="clear" word="Cao sâu" k="E" touch={mobile} place="pass" /><Hit game={game} n={-1} icon="jump" word="Nhảy" k="W" touch={mobile} place="run" /><Hit game={game} n={2} icon="smash" word="Đập" k="Space" touch={mobile} place="shoot" /></>}</div>}
    {s.phase === 'paused' && <div class="match-help paused"><p>{s.paused === id ? 'Bạn đang tạm nghỉ. Nghỉ quá 1 phút trận sẽ tự tiếp tục.' : `${short(s.names[other])} xin tạm nghỉ một chút.`}</p>{s.paused === id && <button class="primary" onClick={() => b.act('go')}>Đánh tiếp</button>}</div>}
    <div class="match-menu"><button class="round" aria-label="Tùy chọn trận đấu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="gear" /></button>{menu && <div class="plate" role="menu">{s.phase !== 'paused' && !over && <button onClick={() => { b.act('pause'); setMenu(false); }}>Tạm nghỉ</button>}<button onClick={() => { keepTips(false); setTips(true); setMenu(false); }}>Xem lại cách chơi</button><button class="leave" onClick={() => { setMenu(false); b.act('leave'); }}>{over ? 'Rời sân' : 'Bỏ cuộc, rời sân'}</button><button onClick={() => setMenu(false)}>Đánh tiếp</button></div>}</div>
    {over && <div class="match-end court-end"><div class="sheet" role="dialog" aria-label="Kết quả trận cầu lông"><h2 class={won ? 'won' : ''}>{won ? 'Bạn thắng!' : 'Bạn thua trận này'}</h2><p>{s.givenUp ? (won ? `${short(s.names[other])} đã bỏ cuộc.` : 'Bạn đã rời trận sớm.') : `Đấu với ${s.names[other]}.`}</p><ul class="sets">{(s.past ?? []).map((g, i) => <li key={i}><small>Ván {i + 1}</small><b class={g[me.side] > g[other] ? 'won' : ''}>{g[me.side]}</b><span>:</span><b class={g[other] > g[me.side] ? 'won' : ''}>{g[other]}</b></li>)}</ul><p>Lượt cầu dài nhất: {s.longest} lần đánh.{b.xp ? ` Bạn được ${b.xp} điểm cầu lông.` : ''}</p>{s.again[other] && <p class="note">{short(s.names[other])} muốn chơi thêm trận nữa.</p>}<div class="row"><button class="primary" disabled={s.again[me.side]} onClick={() => b.act('again')}>{s.again[me.side] ? 'Đang chờ đối thủ…' : 'Chơi trận nữa'}</button><button onClick={() => b.act('leave')}>Rời sân</button></div></div></div>}
  </section>;
}
function Hit({ game, n, icon, word, k, touch, place }: { game: Game; n: Stroke | -1; icon: keyof typeof ICONS; word: string; k: string; touch: boolean; place: string }) {
  return <button class={`kick ${place}`} aria-label={word} onPointerDown={e => { e.preventDefault(); if (n < 0) game.spring(); else game.swing(n as Stroke); }} onContextMenu={e => e.preventDefault()}><svg class="ic" viewBox="0 0 24 24"><path d={ICONS[icon]} /></svg><span>{word}</span>{!touch && <kbd>{k}</kbd>}</button>;
}
/** Waiting on a court for somebody to come, and invitations from others. */
export function CourtNote({ game, onOpen }: { game: Game; onOpen: () => void }) {
  const b = useBadminton(game); if (!b) return null; const wait = b.me && b.state?.phase === 'wait' ? b.me.court + 1 : 0, i = b.invite;
  return <>{i && !b.me && <section class="fb-invite" role="alertdialog" aria-label="Lời mời đánh cầu lông"><p><b>{i.from}</b> mời bạn đánh cầu lông ở Sân {i.court + 1}, Công viên Cổng Bắc.</p><div class="row"><button class="primary" onClick={() => { if (game.toPark === 0) b.join(i.court); else onOpen(); if (game.toPark === 0) b.dismiss(); }}>{game.toPark === 0 ? 'Vào chơi' : 'Xem đường tới'}</button><button onClick={() => b.dismiss()}>Để sau</button></div></section>}
    {wait > 0 && <section class="fb-invite waiting" role="status"><p>Đang chờ người vào chơi ở <b>Sân {wait}</b>.</p><div class="row"><button onClick={onOpen}>Mời bạn bè</button><button onClick={() => b.act('leave')}>Thôi không chờ</button></div></section>}</>;
}
/** The clock of a run round the park. */
export function LapClock({ game }: { game: Game }) {
  const [lap, setLap] = useState(game.lap), [, tick] = useState(0); useEffect(() => game.on('lap', setLap), []); useEffect(() => { if (!lap) return; const t = setInterval(() => tick(n => n + 1), 200); return () => clearInterval(t); }, [lap]); if (!lap) return null; const now = performance.now() / 1000, fresh = lap.time && now - lap.told < 5;
  return <p class={`lap${fresh ? ' done' : ''}`} role="status">{fresh ? <><b>{lap.time!.toFixed(1)} giây một vòng</b><span>{lap.record ? 'Kỷ lục mới của bạn!' : `Tốt nhất: ${lap.best!.toFixed(1)} giây`}</span></> : <><b>{Math.max(0, now - lap.at).toFixed(1)}</b><span>Chạy hết vòng quanh công viên</span><i>{[0, 1, 2, 3].map(k => <em key={k} class={k < lap.done ? 'on' : ''} />)}</i></>}</p>;
}
