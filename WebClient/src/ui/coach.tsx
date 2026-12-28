import { useEffect, useState } from 'preact/hooks';
import type { Api, GuideRow } from '../net/api';
import { GUIDES, STATUS_NAMES, type GuideText } from './guides';

const find = (at?: string) => { const e = at ? document.querySelector<HTMLElement>(`[data-coach="${at}"]`) : null, r = e?.getBoundingClientRect(); return e && r && r.width > 0 && r.height > 0 ? e : null; };

/** Leads through one guide: a ring round the thing to press, an arrow and a short card. The screen below stays usable, so every step is tried out for real. */
export function Coach({ guide, from, onTab, onEnd, onStep }: { guide: GuideText; from: number; /** Opens the page a step speaks about. */ onTab: (tab: string) => void; onStep: (step: number) => void; onEnd: (status: 'active' | 'done' | 'skipped', step: number) => void }) {
  const [step, setStep] = useState(Math.min(from, guide.steps.length - 1)), [box, setBox] = useState<DOMRect | null>(null), s = guide.steps[step], last = step === guide.steps.length - 1;
  const go = (to: number) => { if (to >= guide.steps.length) onEnd('done', step); else { setStep(to); onStep(to); } };
  useEffect(() => { if (s.tab) onTab(s.tab); const t = setTimeout(() => find(s.at)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 60); return () => clearTimeout(t); }, [step]);
  // Lists scroll and panels grow, so the ring follows what it points at.
  useEffect(() => { let frame = 0, was = ''; const look = () => { const r = find(s.at)?.getBoundingClientRect() ?? null, key = r ? `${r.x | 0} ${r.y | 0} ${r.width | 0} ${r.height | 0}` : ''; if (key !== was) { was = key; setBox(r); } frame = requestAnimationFrame(look); }; setBox(null); look(); return () => cancelAnimationFrame(frame); }, [step]);
  useEffect(() => { if (!s.press) return; const pressed = (e: Event) => { if ((e.target as Element | null)?.closest?.(`[data-coach="${s.at}"] button, button[data-coach="${s.at}"]`)) setTimeout(() => go(step + 1), 250); }; document.addEventListener('click', pressed, true); return () => document.removeEventListener('click', pressed, true); }, [step]);
  // The part of the ring that can be seen; the card goes where there is more room.
  const ring = box && { l: Math.max(4, box.left - 5), t: Math.max(4, box.top - 5), r: Math.min(innerWidth - 4, box.right + 5), b: Math.min(innerHeight - 4, box.bottom + 5) }, beside = !!ring && ring.l > 330, above = !!ring && !beside && ring.t > innerHeight - ring.b;
  const place = !ring ? { left: '50%', top: '38%', transform: 'translate(-50%, -50%)' } : beside ? { left: `${ring.l - 14}px`, top: `${Math.min(innerHeight - 130, Math.max(130, (ring.t + ring.b) / 2))}px`, transform: 'translate(-100%, -50%)' } : { left: `clamp(.6rem, ${(ring.l + ring.r) / 2}px - 9.5rem, calc(100vw - 19.6rem))`, ...(above ? { bottom: `${innerHeight - ring.t + 14}px` } : { top: `${ring.b + 14}px` }) };
  return <div class="coach">
    {ring && <><i class="ring" style={{ left: `${ring.l}px`, top: `${ring.t}px`, width: `${ring.r - ring.l}px`, height: `${ring.b - ring.t}px` }} /><svg class={`arrow ${beside ? 'right' : above ? 'down' : 'up'}`} viewBox="0 0 24 24" aria-hidden="true" style={beside ? { left: `${ring.l - 20}px`, top: `${(ring.t + ring.b) / 2 - 14}px` } : { left: `${(ring.l + ring.r) / 2 - 14}px`, top: `${above ? ring.t - 24 : ring.b - 4}px` }}><path d="M12 21 3 9h5V3h8v6h5z" /></svg></>}
    <section class="lesson" role="dialog" aria-label={`Hướng dẫn: ${guide.title}`} style={place}>
      <header><small>{guide.title}, bước {step + 1}/{guide.steps.length}</small><button class="shut" aria-label="Đóng hướng dẫn" onClick={() => onEnd('active', step)}><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg></button></header>
      <h3>{s.title}</h3><p aria-live="polite">{s.text}</p><div class="row"><button class="quiet" onClick={() => onEnd('skipped', step)}>Bỏ qua</button><button disabled={!step} onClick={() => go(step - 1)}>Quay lại</button><button class="primary" onClick={() => go(step + 1)}>{last ? 'Xong' : 'Tiếp tục'}</button></div>
    </section></div>;
}

/** All guides with how far the player came, each to be opened again whenever wanted. */
export function Handbook({ api, id, onOpen, onLessons }: { api: Api; id: string; /** Opens the drawing board with this guide. */ onOpen: (code: string) => void; /** The missions of the first days. */ onLessons: () => void }) {
  const [rows, setRows] = useState<GuideRow[] | null>(null), [error, setError] = useState(''); useEffect(() => { api.guides(id).then(setRows, e => setError((e as Error).message)); }, []);
  return <><p>Mỗi hướng dẫn chỉ thẳng vào nút cần bấm trên màn hình thật. Mở lại lúc nào cũng được.</p>{error && <p class="error">{error}</p>}
    <ul class="handbook">{GUIDES.map(g => { const row = rows?.find(r => r.code === g.code), status = row?.status ?? 'new'; return <li key={g.code}><details><summary><span><b>{g.title}</b><small>{g.about}</small></span><em class={status}>{STATUS_NAMES[status]}</em></summary><ol>{g.steps.map(s => <li key={s.title}><b>{s.title}.</b> {s.text}</li>)}</ol></details><button class="primary" onClick={() => onOpen(g.code)}>{status === 'done' || status === 'skipped' ? 'Xem lại' : status === 'active' ? 'Xem tiếp' : 'Bắt đầu'}</button></li>; })}</ul>
    <h3>Những ngày đầu ở thành phố</h3><p>Bảy bài của Hạnh: đi lại, nhà cửa, việc làm, ngân hàng, sửa nhà.</p><button onClick={onLessons}>Mở các bài học</button></>;
}
