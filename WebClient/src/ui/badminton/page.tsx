import { useEffect, useState } from 'preact/hooks';
import { metres } from '../../game/fare';
import type { Game } from '../../game/game';
import { type Api, type BadmintonInfo, type Contact, money, type RacketInfo } from '../../net/api';
import { Pick, useWork } from '../football/parts';
import type { Target } from '../map';
import { InviteList } from '../invite';
import { Primer } from '../primer';
import { Failed, Loading } from '../window/states';
import '../football/football.css';
import './court.css';
import { keepTips, LEVELS, useBadminton } from './parts';

export type CourtTab = 'play' | 'gear' | 'log';
interface Props { game: Game; api: Api; id: string; start?: CourtTab; court?: number; contacts: Contact[]; onGuide: (t: Target) => void; onTaxi: () => void; onChange: () => void; onClose: () => void }
const left = (until: string) => Math.max(1, Math.round((new Date(until).getTime() - Date.now()) / 60000)), hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** The counter of the badminton courts: play, rent a court or a racket, and what was played. */
export function BadmintonPage(p: Props) {
  const { game, api, id } = p, b = useBadminton(game), [info, setInfo] = useState<BadmintonInfo | null>(null), [error, setError] = useState(''), [tab, setTab] = useState<CourtTab>(p.start ?? 'play'), [far, setFar] = useState(game.toPark);
  useEffect(() => { let live = true; api.badminton(id).then(i => live && setInfo(i), e => live && setError((e as Error).message)); const t = setInterval(() => setFar(game.toPark), 800); return () => { live = false; clearInterval(t); }; }, []); useEffect(() => { if (p.start) setTab(p.start); }, [p.start]);
  if (!b) return <p>Thành phố này chưa có sân cầu lông.</p>; if (!info) return error ? <Failed text={error} /> : <Loading />; const here = far === 0, park = game.map.park!, go = () => { const s = park.stations.find(q => q.action === 'gear')!; p.onGuide({ label: 'Sân cầu lông', position: { x: s.x, z: s.z }, exact: true }); p.onClose(); };
  return <div class="football badminton"><Primer code="badminton" api={api} id={id} /><div class="rank football-level"><b>Cấp cầu lông {info.level}</b><span>{info.next === null ? `${info.xp} điểm` : `${info.xp}/${info.next} điểm`}</span><div class="meter"><i style={{ transform: `scaleX(${info.next === null ? 1 : (info.xp - info.from) / (info.next - info.from)})` }} /></div></div>
    {!here && <div class="away-note"><p>Sân nằm trong {park.name}{Number.isFinite(far) ? `, cách bạn ${metres(far)}` : ''}. Tới nơi mới vào chơi được.</p><div class="row"><button class="primary" onClick={go}>Chỉ đường</button><button onClick={p.onTaxi}>Gọi taxi</button></div></div>}
    <div class="groups three" role="tablist" aria-label="Cầu lông">{([['play', 'Chơi'], ['gear', 'Vợt'], ['log', 'Lịch sử']] as const).map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab === 'play' ? <Play {...p} info={info} here={here} onTab={setTab} onWay={go} /> : tab === 'gear' ? <Gear {...p} info={info} setInfo={setInfo} here={here} /> : <Log info={info} />}</div>;
}
interface Inner extends Props { info: BadmintonInfo; here: boolean }
function Play({ game, id, info, here, court: at, contacts, onTab, onWay, onClose }: Inner & { onTab: (t: CourtTab) => void; onWay: () => void }) {
  const b = game.badminton!, [level, setLevel] = useState(info.level > 6 ? 2 : info.level > 2 ? 1 : 0), [to, setTo] = useState(11), [best, setBest] = useState(1), [open, setOpen] = useState(true), racket = info.rackets.find(r => r.code === info.racket);
  if (b.me && b.state?.phase === 'wait') return <><h3>Mời bạn vào chơi</h3><InviteList game={game} contacts={contacts} inside={[id]} onAsk={who => b.ask(who)} find='Ai trong công viên cũng thấy bạn đang tìm người chơi.' /><button onClick={() => b.act('leave')}>Thôi không chờ</button></>;
  const waits = b.courts.filter(c => c.state === 'wait'), full = b.courts.every(c => c.state !== 'free');
  const freeCourt = b.courts.find(c => c.id === (at ?? 0) && c.state === 'free')?.id ?? b.courts.find(c => c.state === 'free')?.id ?? 0;
  /** What is still missing comes first, so that a button is never dead. */
  const go = (then: () => void) => () => (!here ? onWay() : !racket ? onTab('gear') : then()), start = (l: number) => go(() => { b.open(freeCourt, l, to, best, open); if (l >= 0) onClose(); });
  return <>{here && !racket && <button class="primary" onClick={() => onTab('gear')}>Lấy vợt đã: thuê 15 RC</button>}
    {waits.length > 0 && <ul class="rows live-rooms">{waits.map(c => <li key={c.id}><span><b>{c.names[1] ?? c.names[0]}</b><small>đang tìm bạn chơi, {c.to} điểm</small></span>{c.open || b.invite?.court === c.id ? <button class="primary" onClick={go(() => { b.join(c.id); onClose(); })}>Vào đánh cùng</button> : <small>Chỉ người được mời</small>}</li>)}</ul>}
    <Pick label="Sức của máy" value={level} of={LEVELS.map((n, k) => [k, n] as const)} onPick={setLevel} />
    <div class="starts"><button class="start ai" disabled={full} onClick={start(level)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14v10H5zM12 8V4M9 12.500h.01M15 12.500h.01M9.500 16h5" /></svg><b>Đánh với máy</b><small>Vào trận ngay.</small></button><button class="start friendly" disabled={full} onClick={start(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a2.600 2.600 0 1 0 0-5.200M3 19c0-3.200 2.400-5 5.500-5s5.500 1.800 5.500 5M16.500 14c2.600 0 4.500 1.600 4.500 4.500" /></svg><b>Đánh với bạn</b><small>Mở sân rồi mời bạn vào.</small></button></div>
    {full && <p class="note">Các sân đang có người đánh. Chờ trận xong một chút nhé.</p>}
    <details class="setup"><summary>Tùy chỉnh trận đấu</summary><Pick label="Điểm mỗi ván" value={to} of={[[11, '11 điểm'], [21, '21 điểm']] as const} onPick={setTo} /><Pick label="Số ván" value={best} of={[[1, '1 ván'], [3, 'Thắng 2 trong 3']] as const} onPick={setBest} /><label class="check"><input type="checkbox" checked={open} onChange={e => setOpen(e.currentTarget.checked)} />Ai cũng vào được. Bỏ chọn thì chỉ người được mời.</label><button class="link" onClick={() => { keepTips(false); game.badminton!.dismiss(); }}>Hiện lại hướng dẫn trong trận tới</button></details></>;
}
function Gear({ game, api, id, info, setInfo, here, onChange }: Inner & { setInfo: (i: BadmintonInfo) => void }) {
  const { busy, run, said } = useWork(), [sure, setSure] = useState<{ r: RacketInfo; how: 'buy' | 'rent'; price: number; key: string } | null>(null), pay = () => run(async () => { const s = sure!; setInfo(await api.racket(id, s.r.code, s.how, s.key)); setSure(null); game.sound.cash(); onChange(); return `${s.r.name} đã ở trong tay bạn.`; }), ask = (q: Omit<NonNullable<typeof sure>, 'key'>) => setSure({ ...q, key: crypto.randomUUID() });
  return <>{said}{sure && <div class="confirm" role="alertdialog" aria-label="Xác nhận trả tiền"><p>{sure.how === 'rent' ? `Thuê ${sure.r.name} ${sure.r.rentMinutes} phút` : `Mua ${sure.r.name}`}?</p><div class="row"><button class="primary" disabled={busy} onClick={() => void pay()}>{busy ? 'Đang trả…' : `Trả ${money(sure.price)}`}</button><button onClick={() => setSure(null)}>Thôi</button></div></div>}
    <h3>Vợt</h3><ul class="rackets">{info.rackets.map(r => { const held = r.owned || !!r.until, used = info.racket === r.code; return <li key={r.code} class={used ? 'used' : ''}><svg viewBox="0 0 40 84" aria-hidden="true" style={{ color: hex(r.color) }}><ellipse cx="20" cy="22" rx="14" ry="18" /><path class="net" d="M12 10v24M20 5v34M28 10v24M7 16h26M6 24h28M9 32h22" /><path d="M20 40v20" /><path class="grip" d="M20 60v20" /></svg><div><b>{r.name}</b>{used && <em>Đang dùng</em>}<p>{r.about}</p><small>Lực {Math.round(r.power * 100)}, chính xác {Math.round(r.control * 100)}{r.until && !r.owned ? `. Còn thuê ${left(r.until)} phút` : ''}</small><div class="row">{held && !used && <button disabled={busy} onClick={() => void run(async () => { setInfo(await api.racket(id, r.code, 'use', crypto.randomUUID())); })}>Dùng vợt này</button>}{!r.owned && r.rent !== null && <button disabled={busy || !here} onClick={() => ask({ r, how: 'rent', price: r.rent! })}>{r.until ? 'Thuê thêm' : 'Thuê'} {money(r.rent)}</button>}{!r.owned && r.price !== null && <button disabled={busy || !here} onClick={() => ask({ r, how: 'buy', price: r.price! })}>Mua {money(r.price)}</button>}{r.owned && <small>Của bạn</small>}</div></div></li>; })}</ul></>;
}
function Log({ info }: { info: BadmintonInfo }) {
  if (!info.log.length) return <p>Bạn chưa đánh trận nào. Kết quả mỗi trận sẽ được ghi ở đây.</p>;
  return <><p>Đã đánh {info.played} trận, thắng {info.won}.</p><ul class="rows">{info.log.map(m => <li key={m.id}><span><b class={m.won ? 'won' : ''}>{m.won ? 'Thắng' : 'Thua'}</b> {m.other}<small>{m.score.map(g => g.join('-')).join(', ')}{m.givenUp ? ', có người bỏ cuộc' : ''}. Lượt cầu dài nhất {m.longest}. {new Date(m.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></span></li>)}</ul></>;
}
