import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Quest } from '../net/socket';
import { money, type Api, type Go, type JourneyView } from '../net/api';
import { Gem } from './gems';
import { QuestNoteIcon } from './game-hud';
import { Icon, type IconName } from './mobile/icons';
import { Quests } from './quest';
import { Loading } from './window/states';

/** These figures are counted in cents. */
const IN_MONEY = new Set(['saving', 'wages']), count = (n: number) => n.toLocaleString('vi-VN'), touch = matchMedia('(pointer: coarse)').matches;
const amount = (n: number, inMoney: boolean) => (inMoney ? count(Math.floor(n / 100)) : count(n));
/** A picture for each chapter, so the path can be read at a glance. */
const SIGNS: Record<string, IconName> = { arrive: 'run', footing: 'coins', house: 'home', craft: 'work', wheels: 'car', shop: 'bag', land: 'pin', voice: 'talk', developer: 'build', architect: 'city' };
/** Where the button beside a goal leads. Talking has none: it happens in the street. */
const WAYS: Partial<Record<Go, string>> = { work: 'Tìm việc', food: 'Mua đồ ăn', bank: 'Ngân hàng', home: 'Sửa nhà', cars: 'Xem xe', events: 'Xem lịch', business: 'Mở tiệm', city: 'Thành phố', guide: 'Hướng dẫn' };
const left = (until: string) => { const m = Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 60_000)); return m >= 60 ? `${Math.floor(m / 60)} giờ` : `${m} phút`; };
/** How many rewards wait to be taken. */
export const rewards = (j: JourneyView | null) => (j ? j.tasks.filter(t => !t.claimed && t.value >= t.goal).length + (j.bonus.ready && !j.bonus.claimed ? 1 : 0) + (j.path[j.at]?.ready ? 1 : 0) : 0);

/** The tasks of the day and the path, asked for again whenever something was done that may count. */
export function useJourney(game: Game, api: Api, id: string) {
  const [view, setView] = useState<JourneyView | null>(null), timer = useRef(0);
  const load = () => api.journey(id).then(setView, () => { /* asked for again soon */ });
  useEffect(() => {
    void load(); const soon = () => { clearTimeout(timer.current); timer.current = window.setTimeout(() => void load(), 1500); }, every = setInterval(() => { if (!document.hidden) void load(); }, 60_000);
    let talking = false; const off = [game.on('money', soon), game.on('house', soon), game.on('feat', soon), game.on('business', soon), game.on('city', soon), game.on('car', soon), game.on('quest', soon), game.on('talk', t => { if (talking !== !!t) { talking = !!t; soon(); } })];
    return () => { off.forEach(f => f()); clearInterval(every); clearTimeout(timer.current); };
  }, [id]);
  return { view, load };
}
export type JourneyState = ReturnType<typeof useJourney>;

/** What to do next, in plain words over the picture. It takes the place of the guide once the lessons are over. */
export function NextGoal({ journey, onOpen }: { journey: JourneyState; onOpen: () => void }) {
  const j = journey.view, c = j?.path[j.at]; if (!j) return null;
  const waiting = rewards(j), goal = c?.goals.find(g => g.value < g.need), task = j.tasks.find(t => t.value < t.goal);
  const title = waiting ? 'Có thưởng đang chờ' : goal ? `Chương ${j.at + 1}: ${c!.name}` : 'Việc hôm nay', text = waiting ? 'Chạm để nhận' : goal?.text ?? task?.about; if (!text) return null;
  const n = waiting ? null : goal ?? { value: task!.value, need: task!.goal, inMoney: IN_MONEY.has(task!.code) }, inMoney = n && ('inMoney' in n ? n.inMoney : cents(n.need));
  return <aside class={`quest-pin${waiting ? ' won' : ''}`} aria-label="Việc nên làm tiếp">
    <button type="button" class="qnote-btn" aria-label="Mở nhiệm vụ và lộ trình" title="Mở nhiệm vụ (J)" onClick={onOpen}>
      <span class="qnote-ic-wrap">
        <QuestNoteIcon />
        {waiting > 0 && <b class="badge">{waiting}</b>}
      </span>
      <span class="qnote-words">
        <b>{title}</b>
        <small>{touch ? text : text.replace('Chạm', 'Bấm')}{n && n.need > 1 ? ` ${amount(n.value, !!inMoney)}/${amount(n.need, !!inMoney)}` : ''}</small>
      </span>
    </button>
  </aside>;
}
/** Goals in money are far larger than anything that is counted. */
const cents = (need: number) => need >= 10_000;

const TABS = [['day', 'Hôm nay'], ['path', 'Lộ trình'], ['guide', 'Hướng dẫn']] as const;
export type JourneyTab = (typeof TABS)[number][0];
interface Props { journey: JourneyState; tab?: JourneyTab; game: Game; api: Api; id: string; quest: Quest | null; onChange: () => void | Promise<void>; onGo: (g: Go) => void; onGems: () => void; onClose: () => void }
/** Everything there is to do: today, in the long run, and the lessons of the first day. */
export function JourneyPage({ journey, tab: first = 'day', game, api, id, quest, onChange, onGo, onGems, onClose }: Props) {
  const [tab, setTab] = useState<JourneyTab>(first), [busy, setBusy] = useState(''), [note, setNote] = useState(''), [error, setError] = useState(''), j = journey.view; useEffect(() => { void journey.load(); }, []);
  const take = async (what: string, run: () => Promise<string>) => { setBusy(what); setError(''); setNote(''); try { const said = await run(); await Promise.all([journey.load(), onChange()]); setNote(said); } catch (e) { setError((e as Error).message); } setBusy(''); };
  const go = (g: Go) => (g === 'guide' ? setTab('guide') : g === 'talk' ? onClose() : onGo(g));
  return <><div class="tabs" role="tablist">{TABS.map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={() => { setTab(k); setError(''); setNote(''); }}>{n}</button>)}</div>
    {note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    {tab === 'guide' ? <Quests game={game} quest={quest} onClose={onClose} /> : !j ? <Loading /> : tab === 'day'
      ? <Today j={j} busy={busy} onGo={go} onGems={onGems} onTask={(code, name) => void take(code, async () => `${name}: +${money(await api.claimDaily(id, code))}.`)} onBonus={() => void take('bonus', async () => `Xong cả ngày. Bạn nhận ${await api.claimDailyBonus(id)} kim cương.`)} onPath={() => setTab('path')} />
      : <Path j={j} busy={busy} onGo={go} onFinish={c => void take(c.code, async () => { const paid = await api.finishChapter(id, c.code), next = j.path[j.at + 1]; return `Xong chương ${c.name}, +${money(paid)}.${next ? ` Chương tiếp theo: ${next.name}.` : ' Bạn đã là kiến trúc sư trưởng của Nova City.'}`; })} />}
  </>;
}

function Today({ j, busy, onGo, onTask, onBonus, onGems, onPath }: { j: JourneyView; busy: string; onGo: (g: Go) => void; onTask: (code: string, name: string) => void; onBonus: () => void; onGems: () => void; onPath: () => void }) {
  const c = j.path[j.at], done = j.tasks.filter(t => t.value >= t.goal).length;
  return <><p>Ba việc mỗi ngày, mỗi việc {money(j.reward)}. Đổi việc mới sau {left(j.dayEnds)}.</p>
    <ul class="weekly">{j.tasks.map(t => <li key={t.code} class={t.claimed ? 'claimed' : ''}><div><b>{t.name}</b><small>{t.about}{t.go === 'talk' && !t.claimed && t.value < t.goal ? '. Lại gần một người rồi chạm nút nói chuyện.' : ''}</small><div class="meter"><i style={{ transform: `scaleX(${t.value / t.goal})` }} /></div></div>
      {t.claimed ? <span class="got">Đã nhận</span> : t.value >= t.goal ? <button class="primary" disabled={!!busy} onClick={() => onTask(t.code, t.name)}>Nhận {money(j.reward)}</button> : <span class="goal"><small>{amount(t.value, IN_MONEY.has(t.code))}/{amount(t.goal, IN_MONEY.has(t.code))}</small>{WAYS[t.go] && <button onClick={() => onGo(t.go)}>{WAYS[t.go]}</button>}</span>}</li>)}
      <li class={j.bonus.claimed ? 'claimed' : ''}><div><b>Xong cả ba việc</b><small>Thưởng thêm {j.bonus.gems} kim cương</small><div class="meter"><i style={{ transform: `scaleX(${done / j.tasks.length})` }} /></div></div>{j.bonus.claimed ? <span class="got">Đã nhận</span> : j.bonus.ready ? <button class="primary" disabled={!!busy} onClick={onBonus}>Nhận {j.bonus.gems} <Gem /></button> : <span class="goal"><small>{done}/{j.tasks.length}</small></span>}</li></ul>
    {c && <button class="toward" onClick={onPath}><Icon name={SIGNS[c.code] ?? 'map'} /><span><b>Chương {j.at + 1} trên {j.path.length}: {c.name}</b><small>{c.ready ? 'Đã xong, vào nhận thưởng' : c.goals.filter(g => g.value < g.need).map(g => g.text).join(', ')}</small></span></button>}
    <button onClick={onGems}>Nhiệm vụ tuần, nhận kim cương</button></>;
}

/** The whole way from the first day to planning the city. Every chapter can be opened and read, also those far ahead. */
function Path({ j, busy, onGo, onFinish }: { j: JourneyView; busy: string; onGo: (g: Go) => void; onFinish: (c: JourneyView['path'][number]) => void }) {
  const [open, setOpen] = useState<string | null>(j.path[j.at]?.code ?? null); useEffect(() => { setOpen(j.path[j.at]?.code ?? null); }, [j.at]);
  return <><p>{j.at === 0 ? 'Từ căn nhà nhỏ đến người quy hoạch cả thành phố, qua 10 chương.' : j.at < j.path.length ? `Bạn đã xong ${j.at} trên ${j.path.length} chương.` : 'Bạn đã đi hết 10 chương và là kiến trúc sư trưởng của Nova City.'} Việc đã làm từ trước vẫn được tính.</p>
    <ol class="path">{j.path.map((c, n) => { const shown = open === c.code, now = n === j.at; return <li key={c.code} class={c.done ? 'done' : now ? 'now' : ''}>
      <button class="head" aria-expanded={shown} onClick={() => setOpen(shown ? null : c.code)}><i aria-hidden="true"><Icon name={SIGNS[c.code] ?? 'map'} /></i><span><b>{n + 1}. {c.name}</b><small>{c.done ? 'Đã xong' : c.opens}</small></span></button>
      {shown && <div class="body"><p>{c.story}</p><ul>{c.goals.map(g => { const got = g.value >= g.need, inMoney = cents(g.need); return <li key={g.text} class={got ? 'got' : ''}><span>{g.text}{!got && g.need > 1 && <small>{amount(g.value, inMoney)}/{amount(g.need, inMoney)}</small>}</span>{!got && now && WAYS[g.go] && <button onClick={() => onGo(g.go)}>{WAYS[g.go]}</button>}</li>; })}</ul>
        <p class="gain"><b>{money(c.reward)}</b> khi xong chương. {c.opens}.</p>{c.ready && <button class="primary" disabled={!!busy} onClick={() => onFinish(c)}>Nhận {money(c.reward)} và sang chương mới</button>}</div>}</li>; })}</ol></>;
}
