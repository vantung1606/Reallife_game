import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money } from '../net/api';
import type { Quest } from '../net/socket';

const touch = matchMedia('(pointer: coarse)').matches;
/** Hints name the action key; on a touch screen that is the yellow button. */
const forTouch = (s: string) => s.replace(/nhấn E\b/g, 'chạm nút vàng').replace(/Nhấn P mở điện thoại/g, 'Chạm Điện thoại');

/** The guide's card: who speaks, what to do now, and how far the mission has come. */
export function QuestCard({ game, quest }: { game: Game; quest: Quest }) {
  const [amount, setAmount] = useState(quest.amount), [small, setSmall] = useState(false), [asking, setAsking] = useState(false); useEffect(() => { setAmount(quest.amount); setAsking(false); }, [quest]); useEffect(() => game.on('step', setAmount), []);
  useEffect(() => { if (quest.step === 0) setSmall(false); }, [quest.mission]);
  if (quest.status !== 'active') return null;
  const line = [quest.praise, quest.say].filter(Boolean).join(' '), count = quest.count ?? 1;
  return <aside class={small ? 'quest small' : 'quest'} aria-label="Nhiệm vụ hướng dẫn">
    <button class="fold" aria-label={small ? 'Mở rộng nhiệm vụ' : 'Thu gọn nhiệm vụ'} aria-expanded={!small} onClick={() => setSmall(!small)}><svg viewBox="0 0 24 24"><path d={small ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} /></svg></button>
    <h3>{quest.title}</h3>
    <ol class="steps" aria-label={`Bước ${quest.step + 1} trên ${quest.steps}`}>{Array.from({ length: quest.steps ?? 0 }, (_, k) => <li key={k} class={k < quest.step ? 'done' : k === quest.step ? 'now' : ''} />)}</ol>
    {!small && line && <div class="says" key={quest.mission}><i aria-hidden="true">{quest.guide[0]}</i><p><b>{quest.guide}, {quest.role}</b>{line}</p></div>}
    <p class="task" aria-live="polite"><b>{quest.text}</b>{count > 1 && <span> {Math.min(amount, count)}/{count} m</span>}</p>
    {!small && <p class="hint">{touch ? forTouch(quest.touch ?? '') : quest.hint}</p>}
    {!small && (asking ? <div class="row"><button onClick={() => game.quest('skip')}>Bỏ nhiệm vụ này</button><button onClick={() => game.quest('stop')}>Bỏ hết</button><button onClick={() => setAsking(false)}>Thôi</button></div> : <button class="skip" onClick={() => setAsking(true)}>Bỏ qua</button>)}
  </aside>;
}

/** Every mission with its steps, to continue, repeat or drop. */
export function Quests({ game, quest, onClose }: { game: Game; quest: Quest | null; onClose: () => void }) {
  if (!quest) return <p>Đang tải…</p>;
  const done = quest.missions.filter(m => m.done).length;
  return <><p>{done === quest.missions.length ? 'Bạn đã xong mọi bài hướng dẫn. Muốn làm lại bài nào cũng được, quà chỉ nhận một lần.' : `Đã xong ${done} trên ${quest.missions.length} bài hướng dẫn.`}</p>
    <ul class="rows missions">{quest.missions.map(m => { const now = quest.status === 'active' && quest.mission === m.id; return <li key={m.id} class={now ? 'now' : ''}><div><b>{m.id}. {m.title}</b>{now ? <ol>{m.steps.map((s, k) => <li key={k} class={k < quest.step ? 'done' : k === quest.step ? 'now' : ''}>{s}</li>)}</ol> : <small>{m.done ? 'Đã xong' : `${m.steps.length} bước${m.reward ? `, quà ${money(m.reward)}` : ''}`}</small>}</div>{!now && <button onClick={() => { game.quest('start', m.id); onClose(); }}>{m.done ? 'Làm lại' : 'Bắt đầu'}</button>}</li>; })}</ul>
    {quest.status === 'active' && <button onClick={() => game.quest('stop')}>Dừng hướng dẫn</button>}
    <button onClick={() => { game.playEmote('wave'); onClose(); }}>Vẫy tay chào</button></>;
}
