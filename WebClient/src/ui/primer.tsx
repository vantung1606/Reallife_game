import { useEffect, useState } from 'preact/hooks';
import type { Api } from '../net/api';
import { GUIDES } from './guides';
import './primer.css';

/** Asked for again in the handbook. */ const again = new Set<string>();
/** What was read or closed since the page was loaded, so that it does not come back before the server knows. */ const seen = new Set<string>();
export const readAgain = (code: string) => { again.add(code); seen.delete(code); };
export const waits = (code: string) => again.has(code);
/** A short guide at the top of a page, the first time it is opened. It can be skipped at once and read again in the handbook. */
export function Primer({ code, api, id }: { code: string; api: Api; id: string }) {
  const [step, setStep] = useState<number | null>(null), guide = GUIDES.find(g => g.code === code);
  useEffect(() => { let gone = false; setStep(null); if (again.delete(code)) { setStep(0); return; } if (!seen.has(code)) api.guides(id).then(list => { const row = list.find(g => g.code === code); if (!gone && row && row.status !== 'done' && row.status !== 'skipped') setStep(Math.min(row.step, (guide?.steps.length ?? 1) - 1)); }, () => {}); return () => { gone = true; }; }, [code]);
  if (step === null || !guide) return null; const last = step === guide.steps.length - 1, at = guide.steps[step], close = (status: 'done' | 'skipped') => { seen.add(code); setStep(null); void api.markGuide(id, code, status, step).catch(() => {}); };
  return <section class="primer" aria-label={`Hướng dẫn: ${guide.title}`}><h3>{at.title}</h3><p aria-live="polite">{at.text}</p><div><span aria-label={`Bước ${step + 1} trên ${guide.steps.length}`}>{guide.steps.map((_, i) => <i key={i} class={i === step ? 'on' : ''} />)}</span><button onClick={() => close('skipped')}>BỎ QUA</button><button class="primary" onClick={() => { if (last) close('done'); else { setStep(step + 1); void api.markGuide(id, code, 'active', step + 1).catch(() => {}); } }}>{last ? 'Đã hiểu' : 'Tiếp'}</button></div></section>;
}
