import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money } from '../net/api';
import { Icon, type IconName } from './mobile/icons';
import type { Quest } from '../net/socket';
import { QuestNoteIcon } from './game-hud';
import { Loading } from './window/states';

/** One picture for each mission: walking, the house, the neighbourhood, work, money, clothes, people. */
const SIGNS: IconName[] = ['run', 'home', 'map', 'work', 'coins', 'shirt', 'person'];
const touch = matchMedia('(pointer: coarse)').matches;
/** Hints name the action key; on a touch screen that is the yellow button. */
const forTouch = (s: string) => s.replace(/nhấn E\b/g, 'chạm nút vàng').replace(/Nhấn P mở Menu/g, 'Chạm Quản lý').replace(/\bMenu\b/g, 'Quản lý');

/** The guide's card: transparent text + pinned notepad when folded; cream card background only when opened. */
export function QuestCard({ game, quest, brief = false }: { /** On a small screen only the task itself is shown until it is touched. */ brief?: boolean; game: Game; quest: Quest }) {
  const [amount, setAmount] = useState(quest.amount), [small, setSmall] = useState(() => brief || (quest.mission ?? 1) > 1), [asking, setAsking] = useState(false); useEffect(() => { setAmount(quest.amount); setAsking(false); }, [quest]); useEffect(() => game.on('step', setAmount), []);
  useEffect(() => { if (quest.step === 0) setSmall(brief || (quest.mission ?? 1) > 1); }, [quest.mission, brief]);
  // On a small screen the open card would hide the street, so it folds again by itself.
  useEffect(() => { if (!brief || small || asking) return; const t = setTimeout(() => setSmall(true), 12000); return () => clearTimeout(t); }, [brief, small, asking, quest]);
  if (quest.status !== 'active') return null;
  const line = [quest.praise, quest.say].filter(Boolean).join(' '), count = quest.count ?? 1, here = quest.missions.find(m => m.id === quest.mission), prize = here && !here.done ? here.reward : 0;
  const walk = quest.target ? () => { const t = quest.target!; game.guide({ x: t.x, z: t.z, label: t.label, place: null }); game.walkTo({ x: t.x, z: t.z }, t.label); if (brief) setSmall(true); } : null;
  if (small) {
    return <aside class="quest-pin" aria-label="Nhiệm vụ hướng dẫn">
      <div class="qnote-row">
        <button type="button" class="qnote-btn" aria-label="Mở rộng nhiệm vụ" aria-expanded={false} title="Mở nhiệm vụ" onClick={() => setSmall(false)}>
          <QuestNoteIcon />
          <span class="qnote-words">
            <b>{quest.title}</b>
            <small>{quest.text}{count > 1 ? ` ${Math.min(amount, count)}/${count} m` : ` ${quest.step + 1}/${quest.steps}`}</small>
          </span>
        </button>
        {walk && <button type="button" class="qnote-auto" aria-label={`Tự đi tới ${quest.target!.label}`} title={`Tự đi tới ${quest.target!.label}`} onClick={walk}>Tự đi</button>}
      </div>
    </aside>;
  }
  return <aside class="quest is-open" aria-label="Nhiệm vụ hướng dẫn">
    <button class="fold" aria-label="Thu gọn nhiệm vụ" aria-expanded={true} onClick={() => setSmall(true)}><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg></button>
    <h3><Icon name={SIGNS[(quest.mission ?? 1) - 1] ?? 'map'} />{quest.title}</h3>
    <ol class="steps" aria-label={`Bước ${quest.step + 1} trên ${quest.steps}`}>{Array.from({ length: quest.steps ?? 0 }, (_, k) => <li key={k} class={k < quest.step ? 'done' : k === quest.step ? 'now' : ''} />)}</ol>
    {line && <div class="says" key={quest.mission}><i aria-hidden="true">{quest.guide[0]}</i><p><b>{quest.guide}, {quest.role}</b>{line}</p></div>}
    <p class="task" aria-live="polite"><b>{quest.text}</b>{count > 1 && <span> {Math.min(amount, count)}/{count} m</span>}</p>
    {prize > 0 && <p class="prize"><Icon name="gift" />Xong bài này nhận {money(prize)}</p>}
    <p class="hint">{touch ? forTouch(quest.touch ?? '') : (quest.hint ?? '').replace(/\bMenu\b/g, 'Quản lý')}</p>
    <div class="quest-acts">
      {walk && <button type="button" class="primary quest-auto" onClick={walk}><Icon name="pin" />Tự đi tới {quest.target!.label}</button>}
      {asking ? <div class="row"><button onClick={() => game.quest('skip')}>Bỏ nhiệm vụ này</button><button onClick={() => game.quest('stop')}>Bỏ hết</button><button onClick={() => setAsking(false)}>Thôi</button></div> : <button class="skip" onClick={() => setAsking(true)}>Bỏ qua</button>}
    </div>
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
