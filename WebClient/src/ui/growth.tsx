import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Api, Feat, Growth } from '../net/api';
import type { Achieved, LevelInfo } from '../net/socket';
import { Failed, Loading } from './window/states';

const GROUPS: Record<string, string> = { start: 'Những ngày đầu', work: 'Nghề nghiệp', money: 'Tiền bạc', home: 'Nhà và xe', land: 'Đất đai', business: 'Kinh doanh', people: 'Con người', city: 'Thành phố', play: 'Vui chơi' };
const count = (n: number) => n.toLocaleString('vi-VN');
/** These are counted in cents. */
const inMoney = (f: Feat) => f.code === 'saver' || f.code === 'wealth' || f.code === 'sales', far = (f: Feat) => (inMoney(f) ? `${count(Math.floor(f.value / 100))}/${count(f.goal / 100)} RC` : `${count(f.value)}/${count(f.goal)}`);
const Medal = ({ done }: { done: boolean }) => <svg class={done ? 'medal done' : 'medal'} viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3l2.500 6M16 3l-2.500 6" /><circle cx="12" cy="15" r="6" />{done && <path d="M9.500 15l1.800 1.800 3.200-3.600" />}</svg>;
export const levelPart = (l: { xp: number; from: number; next: number | null }) => (l.next === null ? 1 : (l.xp - l.from) / (l.next - l.from));

export function useLevel(game: Game) { const [l, setL] = useState<LevelInfo | null>(game.level); useEffect(() => game.on('level', setL), []); return l; }
/** The level beside the name, with a ring that fills. */
export function LevelBadge({ game, onOpen }: { game: Game; onOpen: () => void }) {
  const l = useLevel(game); if (!l) return null;
  return <button class="level" onClick={onOpen} aria-label={`Cấp ${l.level}. Mở thành tựu`} title={l.next === null ? `Cấp ${l.level}` : `Cấp ${l.level}, còn ${l.next - l.xp} điểm nữa lên cấp`}><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.500" /><circle class="full" cx="18" cy="18" r="15.500" pathLength={1} stroke-dasharray={`${levelPart(l)} 1`} /></svg><b>{l.level}</b></button>;
}

/** Shows new achievements one after the other. */
export function FeatNews({ game, wait, onOpen }: { game: Game; /** Something else is shown in the same place. */ wait: boolean; onOpen: () => void }) {
  const [queue, setQueue] = useState<Achieved[]>([]), now = wait ? undefined : queue[0]; useEffect(() => game.on('feat', f => setQueue(q => [...q, f])), []);
  useEffect(() => { if (!now) return; const t = setTimeout(() => setQueue(q => q.slice(1)), 5500); return () => clearTimeout(t); }, [now]);
  if (!now) return null;
  return <button class="feat" key={now.name} onClick={() => { setQueue([]); onOpen(); }}><Medal done /><span role="status"><b>{now.name}</b><small>{[`+${now.xp} điểm`, now.title && `danh hiệu “${now.title}”`, ...now.gifts].filter(Boolean).join(', ')}</small></span></button>;
}

export function Feats({ game, api, id }: { game: Game; api: Api; id: string }) {
  const [g, setG] = useState<Growth | null>(null), [group, setGroup] = useState<string>('earned'), [error, setError] = useState(''), [busy, setBusy] = useState(false), load = () => api.growth(id).then(setG, e => setError(e.message));
  useEffect(() => { void load(); return game.on('feat', () => void load()); }, []);
  if (!g) return error ? <Failed text={error} /> : <Loading />;
  const earned = g.feats.filter(f => f.earnedAt).sort((a, b) => b.earnedAt!.localeCompare(a.earnedAt!)), titles = earned.filter(f => f.title), list = group === 'earned' ? earned : g.feats.filter(f => f.group === group);
  const wear = async (code: string | null) => { setBusy(true); setError(''); try { await api.wearTitle(id, code); setG({ ...g, title: code }); } catch (e) { setError((e as Error).message); } setBusy(false); };
  return <><div class="rank"><b>Cấp {g.level}</b><span>{g.next === null ? `${count(g.xp)} điểm` : `${count(g.xp)}/${count(g.next)} điểm`}</span><div class="meter"><i style={{ transform: `scaleX(${levelPart(g)})` }} /></div><small>Đi làm, học nghề và đạt thành tựu đều cho điểm.</small></div>
    <label>Danh hiệu dưới tên bạn<select value={g.title ?? ''} disabled={busy || !titles.length} onChange={e => void wear(e.currentTarget.value || null)}><option value="">{titles.length ? 'Không mang danh hiệu' : 'Chưa có danh hiệu nào'}</option>{titles.map(f => <option key={f.code} value={f.code}>{f.title}</option>)}</select></label>
    {error && <p class="error" role="alert">{error}</p>}
    <div class="groups" role="tablist" aria-label="Nhóm thành tựu"><button role="tab" aria-selected={group === 'earned'} onClick={() => setGroup('earned')}>Đã đạt {earned.length}/{g.feats.length}</button>{Object.entries(GROUPS).map(([k, n]) => <button role="tab" key={k} aria-selected={group === k} onClick={() => setGroup(k)}>{n}</button>)}</div>
    {list.length ? <ul class="feats">{list.map(f => <li key={f.code} class={f.earnedAt ? 'done' : ''}><Medal done={!!f.earnedAt} /><div><b>{f.name}</b><small>{f.about}</small>{(f.title || f.gifts.length > 0) && <small class="gift">{[f.title && `Danh hiệu “${f.title}”`, ...f.gifts].filter(Boolean).join(', ')}</small>}{!f.earnedAt && f.goal > 1 && <div class="meter"><i style={{ transform: `scaleX(${f.value / f.goal})` }} /></div>}</div><span>{f.earnedAt ? new Date(f.earnedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : f.goal > 1 ? far(f) : `+${f.xp}`}</span></li>)}</ul> : <p>Chưa có thành tựu nào. Bắt đầu từ bài hướng dẫn đầu tiên nhé.</p>}</>;
}
