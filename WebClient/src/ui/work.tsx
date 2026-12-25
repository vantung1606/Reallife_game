import { useEffect, useState } from 'preact/hooks';
import type { Events, Game } from '../game/game';
import { money, type Api, type Work } from '../net/api';
import type { Shift } from '../net/socket';
import type { Room } from '../world/interior';

const touch = matchMedia('(pointer: coarse)').matches;
/** Doors, the work card, the progress of the current task and the payslip. */
export function Activity({ game, api, id }: { game: Game; api: Api; id: string }) {
  const [prompt, setPrompt] = useState(''), [room, setRoom] = useState<Room | null>(null), [shift, setShift] = useState<Shift | null>(null), [act, setAct] = useState<Events['act'] & { key: number }>({ seconds: 0, label: '', sleep: false, key: 0 }), [paid, setPaid] = useState<Events['paid'] | null>(null), [work, setWork] = useState<Work | null>(null);
  const refresh = () => api.work(id).then(setWork, () => {});
  useEffect(() => { let n = 0; void refresh(); const off = [game.on('prompt', setPrompt), game.on('room', r => { setRoom(r); if (r) setPaid(null); }), game.on('shift', setShift), game.on('act', a => setAct({ ...a, key: ++n })), game.on('paid', p => { setPaid(p); void refresh(); })]; return () => off.forEach(f => f()); }, []);
  useEffect(() => { if (!paid) return; const t = setTimeout(() => setPaid(null), 7000); return () => clearTimeout(t); }, [paid]);
  useEffect(() => { if (!act.seconds) return; const t = setTimeout(() => setAct(a => ({ ...a, seconds: 0 })), act.seconds * 1000 + 300); return () => clearTimeout(t); }, [act.key]);
  const job = room?.job ? work?.jobs.find(j => j.code === room.job) : undefined, full = work && work.shiftsToday >= work.maxShifts;
  return <>
    {act.sleep && act.seconds > 0 && <div class="sleep" />}
    {act.seconds > 0 ? <div class="doing" role="status"><span>{act.sleep ? 'Đang ngủ…' : act.label}</span><i key={act.key} style={{ animationDuration: `${act.seconds}s` }} /></div> : prompt && <button class="prompt" onClick={() => game.use()}><kbd>E</kbd>{prompt}</button>}
    {shift ? <aside key="shift" class="job"><h3>{shift.title}</h3><p>Việc {shift.done + 1} trên {shift.total}: <b>{shift.label}</b>. Tới chỗ có vòng vàng rồi {touch ? 'chạm nút vàng' : 'nhấn E'}.</p><ol class="steps" aria-hidden="true">{Array.from({ length: shift.total }, (_, k) => <li key={k} class={k < shift.done ? 'done' : ''} />)}</ol><button onClick={() => game.work('stop')}>{shift.done ? 'Nghỉ sớm, nhận tiền phần đã làm' : 'Thôi, không làm nữa'}</button></aside>
      : paid ? <aside key="paid" class="job" aria-live="polite"><h3>{paid.gross ? `+${money(paid.gross - paid.tax)}` : 'Ca làm kết thúc'}</h3><p>{paid.gross ? `Xong ${paid.done} trên ${paid.total} việc. Lương ${money(paid.gross)}, thuế ${money(paid.tax)}. Bậc nghề ${paid.level}.` : 'Bạn chưa làm xong việc nào nên không có lương.'}</p></aside>
      : job && work && <aside key="offer" class="job"><h3>Tuyển {job.title.toLowerCase()}</h3><p>{money(job.wage)} một ca, gồm {job.tasks} việc, trừ thuế {work.taxBps / 100}%. Tốn {job.energyCost} thể lực.</p><button class="primary" disabled={!!full} onClick={() => game.work('start')}>{full ? 'Hôm nay đã làm đủ ca' : 'Vào ca'}</button><small>Bậc nghề {work.level}. Hôm nay {work.shiftsToday}/{work.maxShifts} ca.</small></aside>}
  </>;
}
export function Energy({ game }: { game: Game }) {
  const [value, setValue] = useState(100); useEffect(() => game.on('energy', setValue), []);
  return <span class={value < 20 ? 'energy low' : 'energy'} title={value < 20 ? 'Quá mệt: không chạy nhanh được, lương ca làm giảm còn 60%. Hãy ăn hoặc ngủ ở nhà mình.' : 'Thể lực'}><i style={{ transform: `scaleX(${value / 100})` }} /><b>Thể lực {Math.round(value)}</b></span>;
}
