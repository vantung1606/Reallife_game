import { useEffect, useState } from 'preact/hooks';
import type { ExamState, Game } from '../game/game';
import { money, type Api, type HealthView } from '../net/api';
import type { Target } from './map';
import { PATHS } from './mobile/icons';
import { Window } from './window/window';
import { Loading } from './window/states';

const touch = matchMedia('(pointer: coarse)').matches;
/** The same limits as Health on the server. */
export const healthState = (v: number) => v >= 80 ? 'Khỏe mạnh' : v >= 60 ? 'Bình thường' : v >= 40 ? 'Hơi yếu' : 'Đang ốm';
export function useHealth(game: Game) { const [v, setV] = useState(game.health); useEffect(() => game.on('health', setV), []); return v; }
const day = (s: string) => new Date(s).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric', year: 'numeric' });

/** One line: how the player is, with a bar. */
export function HealthLine({ game, onOpen }: { game: Game; onOpen?: () => void }) {
  const v = useHealth(game); return <div class={v < 40 ? 'health low' : 'health'}><p><b>Sức khỏe {Math.round(v)}/100</b><span>{healthState(v)}</span></p><div class="meter"><i style={{ transform: `scaleX(${v / 100})` }} /></div>{onOpen && <button onClick={onOpen}>Xem tình trạng sức khỏe</button>}</div>;
}
/** The health page: how one is, what is wrong, when the next checkup is due, and the last ones. */
export function HealthPage({ game, api, id, onGuide, onClose }: { game: Game; api: Api; id: string; onGuide: (t: Target) => void; onClose: () => void }) {
  const [view, setView] = useState<HealthView | null>(null), [error, setError] = useState(''); useEffect(() => { const load = () => api.health(id).then(v => { setView(v); setError(''); }, e => setError((e as Error).message)); void load(); return game.on('exam', load); }, []);
  const go = () => { const { x, z } = game.player, near = game.map.lots.filter(l => l.kind === 'hospital' && l.building).map(l => { const f = l.building!.footprint, at = { x: (f.x0 + f.x1) / 2, z: l.building!.facing > 0 ? f.z1 + 1.5 : f.z0 - 1.5 }; return { l, at, d: Math.hypot(at.x - x, at.z - z) }; }).sort((a, b) => a.d - b.d)[0]; if (near) { onGuide({ label: near.l.name ?? 'Bệnh viện', position: near.at }); onClose(); } };
  return <><HealthLine game={game} />{error && <p class="error" role="alert">{error}</p>}{!view ? !error && <Loading /> : <>
    {view.pay < 0 && <p class="error">Bạn đang ốm, lương ca giảm {-view.pay}%.</p>}
    {view.signs.length ? <ul class="rows">{view.signs.map(s => <li key={s.code}><span>{s.name}<small>{s.advice}</small></span></li>)}</ul> : <p>Không thấy dấu hiệu gì xấu.</p>}
    <h4>Khám định kỳ</h4><p>{view.free ? `Tới kỳ khám rồi, khám miễn phí. Cứ ${view.everyDays} ngày một lần.` : `Kỳ khám miễn phí tới: ${day(view.due!)}. Khám sớm hơn tốn ${money(view.price)}.`}</p>
    <button class="primary" onClick={go}>Chỉ đường tới bệnh viện</button>
    {view.past.length > 0 && <><h4>Những lần khám trước</h4><ul class="rows">{view.past.map(p => <li key={p.at}><span>{day(p.at)}{p.periodic ? ', định kỳ' : ''}<small>Mạch {p.pulse}, huyết áp {p.systolic}/{p.diastolic}</small><small>{p.findings.length ? p.findings.join(', ') : 'Không có bệnh'}</small></span><b>{p.before} → {p.after}</b></li>)}</ul></>}
    <small>Sức khỏe giảm khi bạn để đói, khát, bẩn, buồn hoặc kiệt sức lâu. Sống điều độ thì tự tăng lại, khám bệnh thì tăng ngay.</small></>}</>;
}
/** The way through the hospital, one stop after the other, and the result at the end. */
export function ExamCard({ game, exam, work, onCover }: { game: Game; exam: ExamState; work?: () => void; onCover: (bottom: number, right: number) => void }) {
  const r = exam.result;
  if (r) return <Window key="result" id="exam" layer="card" kind="exam" title="Kết quả khám" mark={{ d: PATHS.cross, color: '#c2414b' }} onClose={() => game.closeExam()} onCover={onCover} footer={<button class="primary" onClick={() => game.closeExam()}>Xong</button>}><p><b>Sức khỏe {r.before} → {r.after}</b>, {r.state.toLowerCase()}. Mạch {r.pulse}, huyết áp {r.systolic}/{r.diastolic}.</p>{r.findings.length ? <ul>{r.findings.map(f => <li key={f.code}><b>{f.name}.</b> {f.advice}</li>)}</ul> : <p>Không có bệnh gì. Cứ giữ vậy nhé.</p>}<small>{r.paid ? `Đã trả ${money(r.paid)}.` : `Miễn phí. Kỳ khám tới: ${day(r.due)}.`}</small></Window>;
  return <aside key="exam" class="job exam"><h3>Khám sức khỏe</h3><ol class="stops">{exam.steps.map((s, k) => <li key={s} class={k < exam.step ? 'done' : k === exam.step ? 'now' : ''} aria-current={k === exam.step ? 'step' : undefined}>{s}</li>)}</ol><p>Tới chỗ có vòng vàng rồi {touch ? 'chạm nút vàng' : 'nhấn E'}.</p>{work && exam.step === 0 && <button onClick={work}>Xem việc làm ở đây</button>}</aside>;
}
