import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Api, Parameter } from '../net/api';
import { facesOf, sexOf, type Gender } from '../people/look';
import { Clothes } from './clothes';
import { BUILDS, LABELS } from './labels';

const TABS = [['face', 'Khuôn mặt'], ['wear', 'Trang phục'], ['body', 'Vóc dáng']] as const;
const FIRST: Record<'female' | 'male', string> = { female: 'fit_f04', male: 'fit_m05' };
const SIZES = { female: { 'body.height_cm': 160, 'body.weight_kg': 51 }, male: { 'body.height_cm': 171, 'body.weight_kg': 65 } };
const near = (p: Parameter, v: number) => Math.min(p.max, Math.max(p.min, +(Math.round(v / p.step) * p.step).toFixed(4)));
const any = (n: number) => Math.floor(Math.random() * n), kindOf = (g: Gender) => (g === 'male' ? 'male' : 'female');

const CHIBI_HAIR = ['#4c3024', '#5b3a2b', '#3f281f', '#6c4734', '#2e2629', '#7d5039', '#4a3531', '#69402e'];
const CHIBI_SKIN = ['#ffe9dc', '#ffd9c0', '#f6c8a8', '#e5b08a', '#ffe3d2', '#f3c19e'];
function ChibiThumb({ i, male }: { i: number; male: boolean }) {
  const hair = CHIBI_HAIR[i % CHIBI_HAIR.length]!, skin = CHIBI_SKIN[i % CHIBI_SKIN.length]!, shirt = male ? ['#2c68b8', '#f8fafc', '#2b2f38', '#eab308'][i % 4]! : ['#4b82c4', '#f6a6b8', '#ffffff', '#f9d257'][i % 4]!;
  return <svg viewBox="0 0 96 96" width="92" height="92" aria-hidden="true" style={{ display: 'block', borderRadius: '14px', background: male ? '#e8f3ff' : '#fff0f5' }}>
    {!male && <><circle cx="72" cy="30" r="14" fill={hair} /><circle cx="62" cy="24" r="6" fill="#fff0d2" /></>}
    <rect x="30" y="68" width="36" height="24" rx="10" fill={shirt} />
    <circle cx="48" cy="46" r="26" fill={skin} />
    <path d="M22 44c0-18 11-28 26-28s26 10 26 28c-6-10-12-14-18-8-4-7-10-7-16 0-6-6-12-2-18 8Z" fill={hair} />
    <circle cx="38" cy="50" r="5" fill="#3a2018" /><circle cx="58" cy="50" r="5" fill="#3a2018" />
    <circle cx="36.5" cy="48.3" r="1.8" fill="#fff" /><circle cx="56.5" cy="48.3" r="1.8" fill="#fff" />
    <ellipse cx="31" cy="56" rx="4.5" ry="2.6" fill="#ff8aa0" opacity="0.55" /><ellipse cx="65" cy="56" rx="4.5" ry="2.6" fill="#ff8aa0" opacity="0.55" />
    <path d="M43 59q5 5 10 0" stroke="#7a3236" strokeWidth="2.4" fill="none" strokeLinecap="round" />
  </svg>;
}

/** A new person: a Chibi face chosen from cute portraits, an outfit, height, weight and tone of skin. */
export function Creator({ game, api, starters, onDone, onCancel }: { game: Game; api: Api; starters: string[]; onDone: (id: string) => void; onCancel?: () => void }) {
  const [parameters, setParameters] = useState<Parameter[]>([]), [gender, setGender] = useState<Gender>('female'), [tab, setTab] = useState<string>('face'), [values, setValues] = useState<Record<string, number>>({}), [items, setItems] = useState([FIRST.female]), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api.parameters().then(p => { setParameters(p); setValues({ ...Object.fromEntries(p.map(k => [k.key, k.default])), ...SIZES.female, 'face.person': 1, 'skin.tone': 0.35 }); }, e => setError(e.message)); }, []);
  useEffect(() => { if (parameters.length) void game.showStudio({ gender, appearance: values, items }, tab === 'face'); }, [values, items, gender, tab, parameters]);
  const faces = facesOf(game.pack.all, sexOf(gender)), sliders = ['body.height_cm', 'body.weight_kg', 'skin.tone'].map(k => parameters.find(p => p.key === k)).filter(p => !!p), set = (more: Record<string, number>) => setValues(v => ({ ...v, ...more }));
  const choose = (g: Gender) => { setGender(g); setItems([FIRST[kindOf(g)]]); set({ ...SIZES[kindOf(g)], 'face.person': 1 }); };
  const surprise = () => { const fits = game.pack.clothes.filter(c => c.sex === sexOf(gender) && starters.includes(c.code)), size = SIZES[kindOf(gender)], of = (key: string, v: number) => { const p = parameters.find(q => q.key === key); return p ? near(p, v) : v; }; setItems([fits[any(fits.length)].code]); set({ 'face.person': 1 + any(faces.length), 'body.height_cm': of('body.height_cm', size['body.height_cm'] - 8 + Math.random() * 16), 'body.weight_kg': of('body.weight_kg', size['body.weight_kg'] - 7 + Math.random() * 18), 'skin.tone': of('skin.tone', 0.2 + Math.random() * 0.45) }); };
  const save = async (e: Event) => {
    e.preventDefault(); const f = new FormData(e.currentTarget as HTMLFormElement); setBusy(true); setError('');
    try { const c = await api.createCharacter({ name: String(f.get('name')).trim(), age: Number(f.get('age')), displayGender: gender, appearance: values }); await api.wear(c.character.id, 'Mặc hằng ngày', items); onDone(c.character.id); } catch (x) { setError((x as Error).message); setBusy(false); }
  };
  return <section class="creator" aria-label="Tạo nhân vật">
    <header><h2>Tạo nhân vật</h2><button onClick={surprise}>Ngẫu nhiên</button></header>
    <div class="choice" role="radiogroup" aria-label="Dáng người">{([['female', 'Nữ'], ['male', 'Nam'], ['unspecified', 'Không nêu']] as const).map(([g, n]) => <button role="radio" aria-checked={gender === g} onClick={() => choose(g)}>{n}</button>)}</div>
    <div class="tabs" role="tablist">{TABS.map(([k, n]) => <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
    <div class="fields">
      {tab === 'face' && <div class="gallery faces" role="radiogroup" aria-label="Khuôn mặt">{faces.map((m, i) => <button type="button" role="radio" key={m.id} aria-checked={values['face.person'] === i + 1} onClick={() => set({ 'face.person': i + 1 })}><ChibiThumb i={i} male={gender === 'male'} /></button>)}</div>}
      {tab === 'wear' && <Clothes game={game} owned={starters} items={items} gender={gender} onChange={setItems} />}
      {tab === 'body' && <><div class="grid">{BUILDS[kindOf(gender)].map(([n, cm, kg]) => <button type="button" aria-pressed={values['body.height_cm'] === cm && values['body.weight_kg'] === kg} onClick={() => set({ 'body.height_cm': cm, 'body.weight_kg': kg })}>{n}</button>)}</div>
        {sliders.map(p => <label class={`slider ${p.key.replace('.', '-')}`} key={p.key}><span>{LABELS[p.key]}</span><output>{p.key.startsWith('body.') ? values[p.key] : ''}</output><input type="range" min={p.min} max={p.max} step={p.step} value={values[p.key]} onInput={e => set({ [p.key]: Number(e.currentTarget.value) })} /></label>)}</>}
    </div>
    <form onSubmit={save}><label>Tên nhân vật<input name="name" minLength={2} maxLength={40} required placeholder="Nguyễn Minh Anh" /></label><label class="age">Tuổi<input name="age" type="number" min={18} max={100} defaultValue="25" required /></label>{error && <p class="error" role="alert">{error}</p>}<button class="primary" disabled={busy || !parameters.length}>Bắt đầu cuộc sống</button>{onCancel && <button type="button" onClick={onCancel}>Quay lại</button>}</form>
  </section>;
}
