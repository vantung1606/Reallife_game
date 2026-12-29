import { useEffect, useState } from 'preact/hooks';
import type { Events, Game } from '../game/game';
import { money, type Api, type Work } from '../net/api';
import type { Shift } from '../net/socket';
import { ExamCard } from './health';
import { Icon } from './mobile/icons';
import { Workplace } from './workplace';
import type { Room } from '../world/interior';

const touch = matchMedia('(pointer: coarse)').matches;
/** Doors, the work card, the progress of the current task and the payslip. */
export function Activity({ game, api, id, onShop, onCover }: { game: Game; api: Api; id: string; onShop: () => void; onCover: (bottom: number, right: number) => void }) {
  const [prompt, setPrompt] = useState(game.prompt), [doorOpen, setDoorOpen] = useState<'open' | 'closed' | null>(null), [room, setRoom] = useState<Room | null>(null), [shift, setShift] = useState<Shift | null>(null), [act, setAct] = useState<Events['act'] & { key: number }>({ seconds: 0, label: '', sleep: false, key: 0 }), [paid, setPaid] = useState<Events['paid'] | null>(null), [work, setWork] = useState<Work | null>(null), [exam, setExam] = useState(game.exam), [jobs, setJobs] = useState(false);
  const refresh = () => api.work(id).then(setWork, () => {});
  useEffect(() => { let n = 0; void refresh(); const off = [game.on('prompt', setPrompt), game.on('dooropen', setDoorOpen), game.on('room', r => { setRoom(r); setJobs(false); if (r) setPaid(null); }), game.on('shift', setShift), game.on('exam', setExam), game.on('act', a => setAct({ ...a, key: ++n })), game.on('paid', p => { setPaid(p); void refresh(); })]; return () => off.forEach(f => f()); }, []);
  useEffect(() => { if (!paid) return; const t = setTimeout(() => setPaid(null), 7000); return () => clearTimeout(t); }, [paid]);
  useEffect(() => { if (!act.seconds) return; const t = setTimeout(() => setAct(a => ({ ...a, seconds: 0 })), act.seconds * 1000 + 300); return () => clearTimeout(t); }, [act.key]);
  const [trips, setTrips] = useState(game.trips); useEffect(() => game.on('trips', setTrips), []);
  const job = room?.job ? work?.jobs.find(j => j.code === room.job) : undefined, courier = room && ['cafe', 'mall', 'post'].includes(room.style) ? work?.jobs.find(j => j.code === 'courier') : undefined, sells = room && ['cafe', 'mall', 'bar'].includes(room.style);
  const isDoor = doorOpen !== null && /^(Mở cửa|Đóng cửa)$/.test(prompt);
  return <>
    {act.sleep && act.seconds > 0 && <div class="sleep" />}
    {act.seconds > 0 ? <div class="doing" role="status"><span>{act.sleep ? 'Đang ngủ…' : act.label}</span><i key={act.key} style={{ animationDuration: `${act.seconds}s` }} /></div>
      : isDoor ? <div class="prompt-pair" role="group" aria-label="Cửa nhà">
          <button type="button" class="prompt" onClick={() => game.toggleDoor()}><kbd>E</kbd><Icon name="door" />{doorOpen === 'open' ? 'Đóng cửa' : 'Mở cửa'}</button>
          {doorOpen === 'open' && <button type="button" class="prompt prompt-go" onClick={() => game.stepDoor()}><Icon name={room ? 'bye' : 'home'} />{room ? 'Ra ngoài' : 'Vào nhà'}</button>}
        </div>
      : prompt && <button class="prompt" onClick={() => game.use()}><kbd>E</kbd><Icon name={/^Vào|Ra ngoài|Mở cửa|Đóng cửa/.test(prompt) ? 'door' : /Ngồi|Ngủ/.test(prompt) ? 'chair' : 'hand'} />{prompt}</button>}
    {trips.trip ? <TripCard game={game} trip={trips.trip} stacked={!!(shift || paid)} /> : null}{shift ? <Shifting key="shift" game={game} shift={shift} />
      : paid ? <aside key="paid" class="job" aria-live="polite"><button class="shut" aria-label="Đóng" title="Đóng" onClick={() => setPaid(null)}><Icon name="close" /></button><h3>{paid.gross ? `+${money(paid.gross - paid.tax)}` : 'Ca làm kết thúc'}</h3><p>{paid.gross ? `Xong ${paid.done} trên ${paid.total} việc. Lương ${money(paid.gross)}, thuế ${money(paid.tax)}.${paid.good ? ` ${paid.good} việc làm tốt.` : ''}${paid.extra ? ` ${paid.extra > 0 ? 'Thưởng' : 'Bị trừ'} ${Math.abs(paid.extra)}%.` : ''} Bậc nghề ${paid.level}.` : 'Bạn chưa làm xong việc nào nên không có lương.'}</p></aside>
      : exam && (exam.result || !jobs) ? <ExamCard game={game} exam={exam} work={job && work ? () => setJobs(true) : undefined} onCover={onCover} />
      : room && job && work && <Workplace key={`${room.name} ${room.doorX}`} game={game} api={api} id={id} room={room} work={work} job={job} courier={courier} sells={!!sells} onShop={onShop} onExam={exam ? () => setJobs(false) : undefined} onCover={onCover} />}
  </>;
}
/** A passenger to fetch and bring, or a parcel to carry. */
function TripCard({ game, trip, stacked = false }: { game: Game; trip: NonNullable<Game['trips']['trip']>; stacked?: boolean }) {
  const ride = trip.kind === 'ride', fetch = ride && !trip.aboard, [sure, setSure] = useState(false); useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); }, [sure]);
  return <aside class={stacked ? 'job trip stacked' : 'job trip'} aria-label={ride ? 'Chuyến chở khách' : 'Giao giúp'}><h3>{fetch ? `Đón ${trip.who}` : trip.label}</h3><p>{fetch ? 'Dừng ở cột sáng bên đường cạnh khách.' : ride ? `Chở ${trip.who}, dừng ở cột sáng bên đường.` : 'Mang món đồ tới trước cửa.'} <b>{money(trip.fare)}</b></p><Clock key={`${trip.label}:${fetch ? 'p' : 'd'}`} seconds={trip.seconds} pickup={fetch} /><button class="shut" aria-label={ride ? 'Hủy chuyến' : 'Trả lại món đồ'} title={ride ? 'Hủy chuyến' : 'Trả lại món đồ'} onClick={() => (sure ? game.dropTrip() : setSure(true))}><Icon name="close" /></button>{sure && <p role="status">{ride ? 'Chạm lần nữa để hủy chuyến.' : 'Chạm lần nữa để trả lại món đồ.'}</p>}</aside>;
}
/** How far the shift has come. It covers little and folds to one line. */
function Shifting({ game, shift }: { game: Game; shift: Shift }) {
  const [small, setSmall] = useState(false);
  return <aside class={small ? 'job small' : 'job'} aria-label="Ca làm"><button class="shut" aria-label={small ? 'Mở rộng ca làm' : 'Thu gọn ca làm'} title={small ? 'Mở rộng' : 'Thu gọn'} aria-expanded={!small} onClick={() => setSmall(!small)}><svg class="ic" viewBox="0 0 24 24"><path d={small ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} /></svg></button><h3>{shift.title}</h3><p>Việc {shift.done + 1} trên {shift.total}: <b>{shift.label}</b>.{!small && <> {shift.target ? 'Đi theo cột sáng, tới trước cửa rồi' : 'Tới chỗ có vòng vàng rồi'} {touch ? 'chạm nút vàng' : 'nhấn E'}.</>}</p>{shift.seconds && <Clock key={shift.done} seconds={shift.seconds} />}<ol class="steps" aria-hidden="true">{Array.from({ length: shift.total }, (_, k) => <li key={k} class={k < shift.done ? 'done' : ''} />)}</ol>{!small && <button onClick={() => game.work('stop')}>{shift.done ? 'Nghỉ sớm, nhận tiền phần đã làm' : 'Thôi, không làm nữa'}</button>}</aside>;
}
/** What is left of the time a parcel should take. Late is still paid, only without the bonus. */
function Clock({ seconds, pickup = false }: { seconds: number; pickup?: boolean }) {
  const [end] = useState(() => performance.now() + seconds * 1000), [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(t); }, []); const left = Math.ceil((end - performance.now()) / 1000);
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return <p class={left > 0 ? 'timer' : 'timer late'}>{pickup ? (left > 0 ? `Khách còn đợi ${time}` : 'Khách sắp đi bộ') : (left > 0 ? `Còn ${time} để được thưởng` : 'Đã trễ giờ, vẫn được trả tiền')}</p>;
}
export function Energy({ game }: { game: Game }) {
  const [value, setValue] = useState(100); useEffect(() => game.on('energy', setValue), []);
  return <span class={value < 20 ? 'energy low' : 'energy'} title={value < 20 ? 'Quá mệt: không chạy nhanh được, lương ca làm giảm còn 60%. Hãy ăn hoặc ngủ ở nhà mình.' : 'Thể lực'}><i style={{ transform: `scaleX(${value / 100})` }} /><b>Thể lực {Math.round(value)}</b></span>;
}
