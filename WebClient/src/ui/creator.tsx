import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Gender } from '../character/shape';
import type { Game } from '../game/game';
import type { Api, Parameter } from '../net/api';
import { HAIR_NAMES, LABELS } from './labels';

const TABS = [['body', 'Cơ thể'], ['face', 'Khuôn mặt'], ['skin', 'Da'], ['hair', 'Tóc'], ['wear', 'Đồ mặc']] as const;
const SLOTS = [['top', 'Áo'], ['bottom', 'Quần và váy'], ['footwear', 'Giày'], ['hat', 'Mũ']] as const;
const DEFAULT: Record<string, string[]> = { female: ['top_blouse', 'bottom_jeans_f', 'shoes_02'], male: ['top_polo', 'bottom_jeans', 'shoes_02'] };
const near = (p: Parameter, v: number) => Math.min(p.max, Math.max(p.min, +(Math.round(v / p.step) * p.step).toFixed(4)));

export function Creator({ game, api, starters, onDone, onCancel }: { game: Game; api: Api; starters: string[]; onDone: (id: string) => void; onCancel?: () => void }) {
  const [parameters, setParameters] = useState<Parameter[]>([]), [gender, setGender] = useState<Gender>('female'), [tab, setTab] = useState<string>('body'), [values, setValues] = useState<Record<string, number>>({}), [items, setItems] = useState(DEFAULT.female), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api.parameters().then(p => { setParameters(p); setValues({ ...Object.fromEntries(p.map(k => [k.key, k.default])), 'body.height_cm': 162, 'body.weight_kg': 53, 'hair.style': 6 }); }, e => setError(e.message)); }, []);
  useEffect(() => { if (parameters.length) void game.showStudio({ gender, appearance: values, items }, tab === 'face' || tab === 'hair' || tab === 'skin'); }, [values, items, gender, tab, parameters]);
  const shown = useMemo(() => parameters.filter(p => p.category === tab && LABELS[p.key] && !(gender === 'female' && /beard|moustache/.test(p.key))), [parameters, tab, gender]);
  const choose = (g: Gender) => { setGender(g); setItems(DEFAULT[g === 'male' ? 'male' : 'female']); setValues(v => ({ ...v, 'body.height_cm': g === 'male' ? 172 : 162, 'body.weight_kg': g === 'male' ? 66 : 53, 'hair.style': g === 'male' ? 0 : 6, 'hair.beard_style': 0, 'hair.moustache_style': 0 })); };
  const surprise = () => { const bell = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1; setValues(v => Object.fromEntries(parameters.map(p => { const mid = p.key === 'body.height_cm' ? (gender === 'male' ? 172 : 160) : p.key === 'body.weight_kg' ? (gender === 'male' ? 68 : 54) : p.default, span = p.key === 'body.height_cm' ? 14 : p.key === 'body.weight_kg' ? 18 : (p.max - p.min) * (p.category === 'face' ? 0.42 : 0.28); if (p.key === 'body.posture') return [p.key, 0]; if (p.key === 'hair.style') return [p.key, Math.floor(Math.random() * 10)]; if (/beard|moustache/.test(p.key)) return [p.key, gender === 'male' && Math.random() < 0.35 ? 1 : 0]; if (p.key === 'hair.color_value' || p.key === 'skin.freckles' || p.key === 'skin.ageing') return [p.key, near(p, Math.random() ** 2 * 0.7 * p.max)]; if (p.key === 'hair.color_hue') return [p.key, near(p, 12 + Math.random() * 28)]; return [p.key, near(p, mid + bell() * span)]; })) as typeof v); };
  const save = async (e: Event) => {
    e.preventDefault(); const f = new FormData(e.currentTarget as HTMLFormElement); setBusy(true); setError('');
    try { const c = await api.createCharacter({ name: String(f.get('name')).trim(), age: Number(f.get('age')), displayGender: gender, appearance: values }); await api.wear(c.character.id, 'Mặc hằng ngày', items); onDone(c.character.id); } catch (x) { setError((x as Error).message); setBusy(false); }
  };
  return <section class="creator" aria-label="Tạo nhân vật">
    <header><h2>Tạo nhân vật</h2><button onClick={surprise}>Ngẫu nhiên</button></header>
    <div class="choice" role="radiogroup" aria-label="Dáng người">{([['female', 'Nữ'], ['male', 'Nam'], ['unspecified', 'Không nêu']] as const).map(([g, n]) => <button role="radio" aria-checked={gender === g} onClick={() => choose(g)}>{n}</button>)}</div>
    <div class="tabs" role="tablist">{TABS.map(([k, n]) => <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
    <div class="fields">
      {tab === 'wear' ? <Clothes game={game} owned={starters} items={items} onChange={setItems} /> : shown.map(p => p.key === 'hair.style' ? <div class="grid" key={p.key}>{HAIR_NAMES.map((n, i) => <button aria-pressed={values[p.key] === i} onClick={() => setValues(v => ({ ...v, [p.key]: i }))}>{n}</button>)}</div>
        : <label class={`slider ${p.key.replace('.', '-')}`} key={p.key}><span>{LABELS[p.key]}</span><output>{p.key.startsWith('body.') && p.max > 3 ? values[p.key] : /style/.test(p.key) ? ['Không', 'Mỏng', 'Vừa', 'Rậm'][values[p.key]] : ''}</output><input type="range" min={p.min} max={p.max} step={p.step} value={values[p.key]} onInput={e => { const n = Number(e.currentTarget.value); setValues(v => ({ ...v, [p.key]: n })); }} onDblClick={() => setValues(v => ({ ...v, [p.key]: p.default }))} /></label>)}
    </div>
    <form onSubmit={save}><label>Tên nhân vật<input name="name" minLength={2} maxLength={40} required placeholder="Nguyễn Minh Anh" /></label><label class="age">Tuổi<input name="age" type="number" min={18} max={100} defaultValue="25" required /></label>{error && <p class="error" role="alert">{error}</p>}<button class="primary" disabled={busy || !parameters.length}>Bắt đầu cuộc sống</button>{onCancel && <button type="button" onClick={onCancel}>Quay lại</button>}</form>
  </section>;
}
export function Clothes({ game, owned, items, onChange }: { game: Game; owned: string[]; items: string[]; onChange: (items: string[]) => void }) {
  const all = game.pack.info.clothes; return <>{SLOTS.filter(([s]) => s !== 'hat' || all.some(c => c.slot === s && owned.includes(c.code))).map(([slot, title]) => <fieldset key={slot}><legend>{title}</legend><div class="grid">{slot === 'hat' && <button type="button" aria-pressed={!items.some(i => all.find(a => a.code === i)?.slot === 'hat')} onClick={() => onChange(items.filter(i => all.find(a => a.code === i)?.slot !== 'hat'))}>Để đầu trần</button>}{all.filter(c => c.slot === slot && owned.includes(c.code)).map(c => <button type="button" aria-pressed={items.includes(c.code)} onClick={() => onChange([...items.filter(i => all.find(a => a.code === i)?.slot !== slot), c.code])}>{c.name}</button>)}</div></fieldset>)}</>;
}
