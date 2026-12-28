import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money } from '../net/api';
import { Icon, type IconName } from './mobile/icons';
import type { Quest } from '../net/socket';
import { Loading } from './window/states';

/** One picture for each mission: walking, the house, the neighbourhood, work, money, clothes, people. */
const SIGNS: IconName[] = ['run', 'home', 'map', 'work', 'coins', 'shirt', 'person'];
const touch = matchMedia('(pointer: coarse)').matches;
/** Hints name the action key; on a touch screen that is the yellow button. */
const forTouch = (s: string) => s.replace(/nhấn E\b/g, 'chạm nút vàng').replace(/Nhấn P mở Menu/g, 'Chạm Quản lý').replace(/\bMenu\b/g, 'Quản lý');

/** The guide's card: who speaks, what to do now, and how far the mission has come. */
export function QuestCard({ game, quest, brief = false }: { /** On a small screen only the task itself is shown until it is touched. */ brief?: boolean; game: Game; quest: Quest }) {
  const [amount, setAmount] = useState(quest.amount), [small, setSmall] = useState(brief), [asking, setAsking] = useState(false); useEffect(() => { setAmount(quest.amount); setAsking(false); }, [quest]); useEffect(() => game.on('step', setAmount), []);
  useEffect(() => { if (quest.step === 0) setSmall(brief); }, [quest.mission]);
  // On a small screen the open card would hide the street, so it folds again by itself.
  useEffect(() => { if (!brief || small || asking) return; const t = setTimeout(() => setSmall(true), 12000); return () => clearTimeout(t); }, [brief, small, asking, quest]);
  if (quest.status !== 'active') return null;
  const line = [quest.praise, quest.say].filter(Boolean).join(' '), count = quest.count ?? 1, here = quest.missions.find(m => m.id === quest.mission), prize = here && !here.done ? here.reward : 0;
  return <aside class={small ? 'quest small' : 'quest'} aria-label="Nhiệm vụ hướng dẫn">
    <button class="fold" aria-label={small ? 'Mở rộng nhiệm vụ' : 'Thu gọn nhiệm vụ'} aria-expanded={!small} onClick={() => setSmall(!small)}><svg viewBox="0 0 24 24"><path d={small ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} /></svg></button>
    {small && <p class="chapter">{quest.title}</p>}
    <h3><Icon name={SIGNS[(quest.mission ?? 1) - 1] ?? 'map'} />{quest.title}</h3>
    <ol class="steps" aria-label={`Bước ${quest.step + 1} trên ${quest.steps}`}>{Array.from({ length: quest.steps ?? 0 }, (_, k) => <li key={k} class={k < quest.step ? 'done' : k === quest.step ? 'now' : ''} />)}</ol>
    {!small && line && <div class="says" key={quest.mission}><i aria-hidden="true">{quest.guide[0]}</i><p><b>{quest.guide}, {quest.role}</b>{line}</p></div>}
    <p class="task" aria-live="polite"><b>{quest.text}</b>{count > 1 ? <span> {Math.min(amount, count)}/{count} m</span> : small && <span> {quest.step + 1}/{quest.steps}</span>}</p>
    {!small && prize > 0 && <p class="prize"><Icon name="gift" />Xong bài này nhận {money(prize)}</p>}
    {!small && <p class="hint">{touch ? forTouch(quest.touch ?? '') : (quest.hint ?? '').replace(/\bMenu\b/g, 'Quản lý')}</p>}
    {!small && (asking ? <div class="row"><button onClick={() => game.quest('skip')}>Bỏ nhiệm vụ này</button><button onClick={() => game.quest('stop')}>Bỏ hết</button><button onClick={() => setAsking(false)}>Thôi</button></div> : <button class="skip" onClick={() => setAsking(true)}>Bỏ qua</button>)}
  </aside>;
}

/** Every mission with its steps, to continue, repeat or drop. */
export function Quests({ game, quest, onClose }: { game: Game; quest: Quest | null; onClose: () => void }) {
  if (!quest) return <Loading />;
  const done = quest.missions.filter(m => m.done).length;
  return <><p>{done === quest.missions.length ? 'Bạn đã xong mọi bài hướng dẫn. Muốn làm lại bài nào cũng được, quà chỉ nhận một lần.' : `Đã xong ${done} trên ${quest.missions.length} bài hướng dẫn.`}</p>
    <ul class="rows missions">{quest.missions.map(m => { const now = quest.status === 'active' && quest.mission === m.id; return <li key={m.id} class={now ? 'now' : ''}><div><b>{m.id}. {m.title}</b>{now ? <ol>{m.steps.map((s, k) => <li key={k} class={k < quest.step ? 'done' : k === quest.step ? 'now' : ''}>{s}</li>)}</ol> : <small>{m.done ? 'Đã xong' : `${m.steps.length} bước${m.reward ? `, quà ${money(m.reward)}` : ''}`}</small>}</div>{!now && <button onClick={() => { game.quest('start', m.id); onClose(); }}>{m.done ? 'Làm lại' : 'Bắt đầu'}</button>}</li>; })}</ul>
    {quest.status === 'active' && <button onClick={() => game.quest('stop')}>Dừng hướng dẫn</button>}
    <button onClick={() => { game.playEmote('wave'); onClose(); }}>Vẫy tay chào</button></>;
}
