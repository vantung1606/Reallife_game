import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { PATHS } from './mobile/icons';
import { Window } from './window/window';
import type { Task } from '../net/socket';

/** One thing to do at work: read the request, choose what answers it. The server knows the answer and judges it. */
export function TaskCard({ game, onCover }: { game: Game; onCover: (bottom: number, right: number) => void }) {
  const [task, setTask] = useState<Task | null>(game.task), [picks, setPicks] = useState<number[]>([]), [wrong, setWrong] = useState(0), [waiting, setWaiting] = useState(false);
  useEffect(() => { const off = [game.on('task', t => { setTask(t); setPicks([]); setWrong(0); setWaiting(false); }), game.on('answer', a => { setWaiting(false); if (!a.done) { setPicks(a.right); setWrong(n => n + 1); } })]; return () => off.forEach(f => f()); }, []);
  if (!task) return null;
  const pick = (k: number) => {
    if (waiting) return; const next = picks.includes(k) ? picks.filter(p => p !== k) : [...picks, k]; setPicks(next);
    if (next.length === task.picks) { setWaiting(true); game.answer(next); }
  };
  return <Window id="task" layer="card" kind="workcard" title="Việc đang làm" mark={{ d: PATHS.work, color: '#b8432a' }} outside={false} onClose={() => game.setTask(null)} onCover={onCover}>
    <h3>{task.text}</h3><p>{task.hint}</p>
    <div class="picks" key={wrong} data-wrong={wrong > 0}>{task.options.map((o, k) => { const at = picks.indexOf(k); return <button key={k} aria-pressed={at >= 0} onClick={() => pick(k)}>{task.ordered && at >= 0 && <b>{at + 1}</b>}{o}</button>; })}</div>
    <small role="status">{wrong ? 'Chưa đúng hết. Phần đúng vẫn được giữ, hãy chọn lại phần còn thiếu.' : `Đã chọn ${picks.length} trên ${task.picks}. Đúng ngay lần đầu được thưởng thêm.`}</small>
  </Window>;
}
