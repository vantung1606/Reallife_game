import { useEffect, useState } from 'preact/hooks';
import { metres } from '../../game/fare';
import type { Game } from '../../game/game';
import type { Api, Contact, RacingInfo } from '../../net/api';
import { LACQUER } from '../../racing/models';
import type { RaceMode } from '../../racing/protocol';
import type { Racing } from '../../racing/session';
import { loadRacing } from '../../racing/place';
import type { TrackData } from '../../racing/track';
import type { Target } from '../map';
import { Pick } from '../football/parts';
import { InviteList } from '../invite';
import { FindRoom, RoomCode } from '../room-code';
import './racing.css';
import { Failed, Loading } from '../window/states';
import { Garage } from './garage';
import { CarPicture, LEVELS, MODES, lapTime, useRacing } from './parts';

export type RacingTab = 'race' | 'garage' | 'shop' | 'board' | 'help';
/** The counters of Racing World and the page each of them opens. */
export const tabOf = (station: string): RacingTab => (({ rent: 'shop', shop: 'shop', garage: 'garage', tune: 'garage', fix: 'garage', board: 'board', help: 'help', snack: 'help' }) as Record<string, RacingTab>)[station] ?? 'race';
export interface RacingProps { game: Game; api: Api; id: string; start?: RacingTab; contacts: Contact[]; onGuide: (t: Target) => void; onTaxi: () => void; onChange: () => void; onClose: () => void }
export interface Inner extends RacingProps { info: RacingInfo; setInfo: (i: RacingInfo) => void; here: boolean; onTab: (t: RacingTab) => void; r: Racing }
const TABS: [RacingTab, string][] = [['race', 'Đua'], ['garage', 'Garage'], ['shop', 'Mua, thuê'], ['board', 'Xếp hạng'], ['help', 'Cách lái']], LAST = 'realm.racing.car';

export function RacingPage(p: RacingProps) {
  const { game, api, id } = p, [info, set] = useState<RacingInfo | null>(null), [error, setError] = useState(''), [tab, setTab] = useState<RacingTab>(p.start ?? 'race'), [far, setFar] = useState(game.toRacing), r = useRacing(game);
  const setInfo = (i: RacingInfo) => { set(i); void game.showGarage(i.cars.filter(c => c.owned)); };
  useEffect(() => { let live = true; api.racing(id).then(i => live && setInfo(i), e => live && setError((e as Error).message)); const t = setInterval(() => setFar(game.toRacing), 800); return () => { live = false; clearInterval(t); }; }, []); useEffect(() => { if (p.start) setTab(p.start); }, [p.start]);
  if (!r) return <p>Thành phố này chưa có khu đua xe.</p>; if (!info) return error ? <Failed text={error} /> : <Loading />; const here = far < 4, inner: Inner = { ...p, info, setInfo, here, onTab: setTab, r }, way = () => { p.onGuide({ label: 'Racing World', position: { x: -60, z: 127 }, id: 'racing' }); p.onClose(); };
  return <div class="racing-page"><div class="rank"><b>Tay đua cấp {info.level}</b><span>{info.next === null ? `${info.xp} điểm` : `${info.xp}/${info.next} điểm`}</span><div class="meter"><i style={{ transform: `scaleX(${info.next === null ? 1 : (info.xp - info.from) / (info.next - info.from)})` }} /></div></div>
    {!here && <div class="away-note"><p>Racing World ở cuối Đại lộ Nova về phía tây, cách bạn {metres(far)}. Tới nơi mới đua và mua xe được.</p><div class="row"><button class="primary" onClick={way}>Chỉ đường</button><button onClick={p.onTaxi}>Gọi taxi</button></div></div>}
    <div class="groups" role="tablist" aria-label="Đua xe">{TABS.map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab === 'race' ? r.room ? <Waiting {...inner} /> : <Choose {...inner} onWay={way} /> : tab === 'garage' ? <Garage {...inner} mine /> : tab === 'shop' ? <Garage {...inner} mine={false} /> : tab === 'board' ? <Boards info={info} /> : <Help r={r} />}</div>;
}
/** The tracks, once they are known. */
export function useTracks() { const [t, set] = useState<TrackData[]>([]); useEffect(() => { let live = true; loadRacing().then(w => live && set(w.tracks.map(q => q.of)), () => {}); return () => { live = false; }; }, []); return t; }
/** A track seen from above. */
export function Plan({ t }: { t: TrackData }) { const x0 = Math.min(...t.x), x1 = Math.max(...t.x), z0 = Math.min(...t.z), z1 = Math.max(...t.z), pad = 14, d = t.x.filter((_, i) => i % 3 === 0).map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(0)} ${t.z[i * 3].toFixed(0)}`).join('') + (t.open ? '' : 'Z'); return <svg class="plan" viewBox={`${x0 - pad} ${z0 - pad - (t.open ? 40 : 0)} ${x1 - x0 + pad * 2} ${z1 - z0 + pad * 2 + (t.open ? 80 : 0)}`} aria-hidden="true"><path d={d} /><circle cx={t.x[Math.round(t.line / t.step)]} cy={t.z[Math.round(t.line / t.step)]} r={(x1 - x0) / 26} /></svg>; }
const usable = (info: RacingInfo) => info.cars.filter(c => c.loan || c.owned || c.until);
export const lastCar = (info: RacingInfo) => { const u = usable(info), l = localStorage.getItem(LAST); return u.find(c => c.code === l)?.code ?? u[u.length - 1].code; };
function Cars({ game, info, value, onPick }: { game: Game; info: RacingInfo; value: string; onPick: (code: string) => void }) { return <ul class="my-cars">{usable(info).map(c => <li key={c.code}><button aria-pressed={value === c.code} onClick={() => { localStorage.setItem(LAST, c.code); onPick(c.code); }}><CarPicture game={game} name={c.name} dress={{ model: info.cars.indexOf(c), color: c.color, rim: c.rim, wing: c.wing, decal: c.decal, charm: c.charm, damage: c.damage }} /><b>{c.name}</b><small>{c.owned ? Math.max(...c.damage) > 45 ? 'Hỏng nặng, nên sửa' : 'Xe của bạn' : c.until ? 'Đang thuê' : 'Miễn phí'}</small></button></li>)}</ul>; }
function Choose({ game, info, here, r, onWay }: Inner & { onWay: () => void }) {
  const tracks = useTracks(), [track, setTrack] = useState('ring'), [mode, setMode] = useState<RaceMode>('race'), [car, setCar] = useState(lastCar(info)), t = tracks.find(q => q.code === track), modes: RaceMode[] = track === 'arena' ? ['drift', 'time', 'free'] : ['race', 'time', 'free'], now = modes.includes(mode) ? mode : modes[0], open = r.rooms.filter(q => q.open && !q.playing);
  return <><FindRoom onFind={q => (here ? r.code(q, car) : onWay())} />{open.length > 0 && <><h3>Phòng đang chờ</h3><ul class="rooms">{open.map(q => <li key={q.id}><span><b>{tracks.find(k => k.code === q.track)?.name ?? q.track}</b><small>{MODES[q.mode][0]}{q.cup ? ', giải có thưởng lớn' : ''}. {q.host}, {q.players}/{q.most} người{q.code ? `, mã ${q.code}` : ''}</small></span><button class="primary" onClick={() => (here ? r.join(q.id, car) : onWay())}>{here ? 'Vào' : 'Chỉ đường'}</button></li>)}</ul></>}
    <h3>Đường đua</h3><ul class="tracks">{tracks.map(q => <li key={q.code}><button aria-pressed={track === q.code} onClick={() => setTrack(q.code)}><Plan t={q} /><b>{q.name}</b><small>{q.open ? `${q.goal} m` : `${(q.length / 1000).toFixed(2)} km`}</small></button></li>)}</ul>{t && <p class="about">{t.about}</p>}
    <h3>Kiểu đua</h3><Pick label="Kiểu đua" value={now} of={modes.map(m => [m, MODES[m][0]] as const)} onPick={setMode} /><small>{MODES[now][1]}.</small><h3>Xe</h3><Cars game={game} info={info} value={car} onPick={setCar} />
    <div class="row"><button class="primary go" disabled={!t} onClick={() => (here ? r.open(track, now, car) : onWay())}>{!here ? 'Tới Racing World đã: chỉ đường' : now === 'time' || now === 'free' ? 'Vào đường đua' : 'Lập phòng đua'}</button></div></>;
}
function Waiting({ game, id, info, r, contacts }: Inner) {
  const v = r.room!, tracks = useTracks(), t = tracks.find(q => q.code === v.track), host = v.host === id, me = v.seats.find(s => s.who === id), [ask, setAsk] = useState(false), rivals = v.mode === 'race' || v.mode === 'drift'; if (!me) return null;
  return <><div class="room-head">{t && <Plan t={t} />}<div><h3>{t?.name}</h3><p>{MODES[v.mode][0]}{t && !t.open ? `, ${v.laps} vòng` : ''}{rivals ? `, ${v.rivals} máy (${LEVELS[v.level].toLowerCase()})` : ''}</p></div></div>
    {v.mode !== 'time' && <RoomCode code={v.code} />}
    <ul class="seats">{v.seats.map(s => <li key={s.who}><i style={{ background: LACQUER[s.color][1] }} /><span><b>{s.name}</b><small>{info.cars.find(c => c.code === s.car)?.name}{s.who === v.host ? ', chủ phòng' : s.ready ? ', sẵn sàng' : ', chưa sẵn sàng'}</small></span>{host && s.who !== id && <button onClick={() => r.out(s.who)}>Mời ra</button>}</li>)}</ul>
    {v.mode !== 'time' && (ask ? <InviteList game={game} contacts={contacts} inside={v.seats.map(q => q.who)} onAsk={who => r.ask(who)} find={v.open ? 'Ai tới Racing World cũng thấy phòng này ở mục Đua, Phòng đang chờ.' : 'Phòng đang khóa: ai có mã hoặc được mời mới vào được.'} /> : <button onClick={() => setAsk(true)}>Mời bạn bè</button>)}
    <h3>Xe của bạn</h3><Cars game={game} info={info} value={me.car} onPick={c => r.pick(c)} />
    {host && <>{t && !t.open && v.mode !== 'free' && <><h3>Số vòng</h3><Pick label="Số vòng" value={v.laps} of={[1, 2, 3, 5, 8].map(n => [n, String(n)] as const)} onPick={n => r.set('laps', n)} /></>}
      {rivals && <><h3>Đối thủ máy</h3><Pick label="Số máy" value={v.rivals} of={Array.from({ length: (t?.most ?? 4) }, (_, n) => [n, String(n), n + v.seats.length > (t?.most ?? 4)] as const)} onPick={n => r.set('rivals', n)} /><Pick label="Trình độ" value={v.level} of={LEVELS.map((n, k) => [k, n] as const)} onPick={k => r.set('level', k)} /><label class="check"><input type="checkbox" checked={v.cup} onChange={e => r.set('cup', e.currentTarget.checked ? 1 : 0)} />Giải đấu: mỗi người góp {info.fee / 100} RC, tiền thưởng gần gấp đôi. Cần ít nhất 4 xe.</label></>}
      {v.mode !== 'time' && <label class="check"><input type="checkbox" checked={v.open} onChange={e => r.set('open', e.currentTarget.checked ? 1 : 0)} />Ai cũng vào được. Bỏ chọn thì cần mã phòng hoặc lời mời.</label>}</>}
    <div class="row">{host ? <button class="primary go" onClick={() => r.start()}>{v.seats.length > 1 ? `Bắt đầu đua, ${v.seats.length} người` : 'Bắt đầu đua'}</button> : <button class="primary go" aria-pressed={me.ready} onClick={() => r.ready(!me.ready)}>{me.ready ? 'Đã sẵn sàng, chờ chủ phòng' : 'Sẵn sàng'}</button>}<button onClick={() => r.leave()}>Rời phòng</button></div></>;
}
function Boards({ info }: { info: RacingInfo }) {
  const tracks = useTracks(), [track, setTrack] = useState('ring'), rows = info.boards.find(b => b.track === track)?.rows ?? [], car = (m: string) => info.cars.find(c => c.code === m)?.name ?? m;
  return <><dl class="career"><div><dt>Cuộc đua</dt><dd>{info.total.races}</dd></div><div><dt>Thắng</dt><dd>{info.total.won}</dd></div><div><dt>Nhanh nhất</dt><dd>{info.total.top} km/h</dd></div><div><dt>Drift cao nhất</dt><dd>{info.total.drift}</dd></div><div><dt>Tiền thưởng</dt><dd>{info.total.earned / 100} RC</dd></div></dl>
    <Pick label="Đường đua" value={track} of={tracks.map(t => [t.code, t.name] as const)} onPick={setTrack} />{rows.length ? <ol class="race-board">{rows.map(r => <li key={r.rank} class={r.mine ? 'mine' : ''}><b>{r.rank}</b><span>{r.name}<small>{car(r.model)}</small></span><strong>{track === 'arena' ? `${r.best} điểm` : lapTime(r.best)}</strong></li>)}</ol> : <p>Chưa ai có thành tích ở đây. Bạn sẽ là người đầu tiên.</p>}
    {info.last.length > 0 && <><h3>Các cuộc đua gần đây</h3><ol class="race-board">{info.last.map((l, i) => <li key={i}><b>{l.place}/{l.cars}</b><span>{tracks.find(t => t.code === l.track)?.name ?? l.track}<small>{car(l.model)}</small></span><strong>{l.timeMs === null ? 'Bỏ cuộc' : l.mode === 'drift' ? `${l.score} điểm` : lapTime(l.timeMs)}{l.reward > 0 && <small>+{l.reward / 100} RC</small>}</strong></li>)}</ol></>}</>;
}
export function Help({ r }: { r: Racing }) {
  const touch = matchMedia('(pointer: coarse)').matches, t = r.cockpit.taste, [denied, setDenied] = useState(false);
  return <><ul class="tips">{touch ? <><li>Hai nút mũi tên bên trái để lái, nút GA và PHANH bên phải.</li><li>Giữ phanh khi xe đã dừng để lùi.</li><li>Nút P là phanh tay: vào cua, nhấn nhẹ rồi thả để đuôi xe văng ra.</li></> : <><li><kbd>W</kbd> ga, <kbd>S</kbd> phanh và lùi, <kbd>A</kbd> <kbd>D</kbd> lái, <kbd>Space</kbd> phanh tay, <kbd>Shift</kbd> tăng tốc phụ.</li><li><kbd>C</kbd> đổi góc nhìn, <kbd>R</kbd> về giữa đường, <kbd>Esc</kbd> tạm dừng. Số tay: <kbd>E</kbd> lên số, <kbd>Q</kbd> xuống số.</li></>}<li>Phanh trước khi vào cua, nhả phanh rồi mới đạp ga khi ra cua.</li><li>Va mạnh làm xe yếu đi. Sửa ở xưởng cạnh garage.</li></ul>
    <fieldset class="camera"><legend>Tùy chọn lái</legend><label class="check"><input type="checkbox" checked={t.manual} onChange={e => r.taste({ manual: e.currentTarget.checked })} />Sang số bằng tay</label>{touch && <><label class="check"><input type="checkbox" checked={t.auto} onChange={e => r.taste({ auto: e.currentTarget.checked })} />Xe tự đạp ga</label><label class="check"><input type="checkbox" checked={t.tilt} onChange={async e => { const on = e.currentTarget.checked; if (on && !await r.cockpit.listen()) { setDenied(true); e.currentTarget.checked = false; return; } r.taste({ tilt: on }); }} />Nghiêng điện thoại để lái</label>{denied && <small>Điện thoại này không cho trang web đọc độ nghiêng.</small>}</>}
      <label class="slider"><span>Độ nhạy lái</span><output>{Math.round(t.steer * 100)}%</output><input type="range" min={0.5} max={1.6} step={0.1} value={t.steer} onInput={e => r.taste({ steer: Number(e.currentTarget.value) })} /></label><label class="slider"><span>Độ rung camera</span><output>{Math.round(t.shake * 100)}%</output><input type="range" min={0} max={1} step={0.1} value={t.shake} onInput={e => r.taste({ shake: Number(e.currentTarget.value) })} /></label></fieldset></>;
}
