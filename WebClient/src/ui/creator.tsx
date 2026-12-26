import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Gender } from '../character/shape';
import type { Piece } from '../character/pack';
import type { Game } from '../game/game';
import type { Api, Parameter } from '../net/api';
import { BUILDS, FACE_NAMES, HAIR_NAMES, LABELS } from './labels';

const TABS = [['body', 'Cơ thể'], ['face', 'Khuôn mặt'], ['skin', 'Da'], ['hair', 'Tóc'], ['wear', 'Đồ mặc']] as const;
const SLOTS = [['top', 'Áo'], ['bottom', 'Quần và chân váy'], ['dress', 'Đầm liền'], ['footwear', 'Giày'], ['hat', 'Mũ']] as const;
const DEFAULT: Record<string, string[]> = { female: ['top_tee_f_cream', 'bottom_skinny_blue', 'shoes_02'], male: ['top_shirt_sky', 'bottom_worn_khaki', 'shoes_02'] };
const MEN = [0, 1, 3, 11, 12, 13, 14, 15, 16, 17], WOMEN = [5, 6, 7, 18, 19, 20, 21, 22, 23, 24, 25];
/** Rows of buttons in place of a slider. */
const ORDER = Object.keys(LABELS), NAMED: Record<string, string[]> = { 'hair.style': HAIR_NAMES, 'face.type': FACE_NAMES };
const near = (p: Parameter, v: number) => Math.min(p.max, Math.max(p.min, +(Math.round(v / p.step) * p.step).toFixed(4)));

export function Creator({ game, api, starters, onDone, onCancel }: { game: Game; api: Api; starters: string[]; onDone: (id: string) => void; onCancel?: () => void }) {
  const [parameters, setParameters] = useState<Parameter[]>([]), [gender, setGender] = useState<Gender>('female'), [tab, setTab] = useState<string>('body'), [values, setValues] = useState<Record<string, number>>({}), [items, setItems] = useState(DEFAULT.female), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api.parameters().then(p => { setParameters(p); setValues({ ...Object.fromEntries(p.map(k => [k.key, k.default])), 'body.height_cm': 162, 'body.weight_kg': 51, 'hair.style': 21 }); }, e => setError(e.message)); }, []);
  useEffect(() => { if (parameters.length) void game.showStudio({ gender, appearance: values, items }, tab === 'face' || tab === 'hair' || tab === 'skin'); }, [values, items, gender, tab, parameters]);
  const shown = useMemo(() => parameters.filter(p => p.category === tab && LABELS[p.key] && !(gender === 'female' && /beard|moustache/.test(p.key))).sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key)), [parameters, tab, gender]);
  const choose = (g: Gender) => { setGender(g); setItems(DEFAULT[g === 'male' ? 'male' : 'female']); setValues(v => ({ ...v, 'body.height_cm': g === 'male' ? 172 : 162, 'body.weight_kg': g === 'male' ? 65 : 51, 'hair.style': g === 'male' ? 14 : 21, 'hair.beard_style': 0, 'hair.moustache_style': 0 })); };
  const surprise = () => { const bell = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1; setValues(v => Object.fromEntries(parameters.map(p => { const mid = p.key === 'body.height_cm' ? (gender === 'male' ? 172 : 160) : p.key === 'body.weight_kg' ? (gender === 'male' ? 68 : 54) : p.default, span = p.key === 'body.height_cm' ? 14 : p.key === 'body.weight_kg' ? 18 : (p.max - p.min) * (p.category === 'face' ? 0.42 : 0.28); if (p.key === 'body.posture') return [p.key, 0]; if (p.key === 'hair.style') return [p.key, (gender === 'male' ? MEN : WOMEN)[Math.floor(Math.random() * (gender === 'male' ? MEN : WOMEN).length)]]; if (p.key === 'face.type') return [p.key, Math.floor(Math.random() * FACE_NAMES.length)]; if (/beard|moustache/.test(p.key)) return [p.key, gender === 'male' && Math.random() < 0.35 ? 1 : 0]; if (p.key === 'hair.color_value' || p.key === 'skin.freckles' || p.key === 'skin.ageing') return [p.key, near(p, Math.random() ** 2 * 0.7 * p.max)]; if (p.key === 'hair.color_hue') return [p.key, near(p, 12 + Math.random() * 28)]; return [p.key, near(p, mid + bell() * span)]; })) as typeof v); };
  const save = async (e: Event) => {
    e.preventDefault(); const f = new FormData(e.currentTarget as HTMLFormElement); setBusy(true); setError('');
    try { const c = await api.createCharacter({ name: String(f.get('name')).trim(), age: Number(f.get('age')), displayGender: gender, appearance: values }); await api.wear(c.character.id, 'Mặc hằng ngày', items); onDone(c.character.id); } catch (x) { setError((x as Error).message); setBusy(false); }
  };
  return <section class="creator" aria-label="Tạo nhân vật">
    <header><h2>Tạo nhân vật</h2><button onClick={surprise}>Ngẫu nhiên</button></header>
    <div class="choice" role="radiogroup" aria-label="Dáng người">{([['female', 'Nữ'], ['male', 'Nam'], ['unspecified', 'Không nêu']] as const).map(([g, n]) => <button role="radio" aria-checked={gender === g} onClick={() => choose(g)}>{n}</button>)}</div>
    <div class="tabs" role="tablist">{TABS.map(([k, n]) => <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
    <div class="fields">
      {tab === 'wear' ? <Clothes game={game} owned={starters} items={items} onChange={setItems} /> : <>{tab === 'body' && <div class="grid" key="builds">{BUILDS[gender === 'male' ? 'male' : 'female'].map(([n, cm, kg, more]) => <button type="button" onClick={() => setValues(v => ({ ...v, ...Object.fromEntries(parameters.filter(p => p.category === 'body').map(p => [p.key, p.default])), ...more, 'body.height_cm': cm, 'body.weight_kg': kg }))}>{n}</button>)}</div>}{shown.map(p => NAMED[p.key] ? <div class="grid" key={p.key}>{NAMED[p.key].filter((_, i) => i <= p.max).map((n, i) => <button aria-pressed={values[p.key] === i} onClick={() => setValues(v => ({ ...v, [p.key]: i }))}>{n}</button>)}</div>
        : <label class={`slider ${p.key.replace('.', '-')}`} key={p.key}><span>{LABELS[p.key]}</span><output>{p.key.startsWith('body.') && p.max > 3 ? values[p.key] : /style/.test(p.key) ? ['Không', 'Mỏng', 'Vừa', 'Rậm'][values[p.key]] : ''}</output><input type="range" min={p.min} max={p.max} step={p.step} value={values[p.key]} onInput={e => { const n = Number(e.currentTarget.value); setValues(v => ({ ...v, [p.key]: n })); }} onDblClick={() => setValues(v => ({ ...v, [p.key]: p.default }))} /></label>)}</>}
    </div>
    <form onSubmit={save}><label>Tên nhân vật<input name="name" minLength={2} maxLength={40} required placeholder="Nguyễn Minh Anh" /></label><label class="age">Tuổi<input name="age" type="number" min={18} max={100} defaultValue="25" required /></label>{error && <p class="error" role="alert">{error}</p>}<button class="primary" disabled={busy || !parameters.length}>Bắt đầu cuộc sống</button>{onCancel && <button type="button" onClick={onCancel}>Quay lại</button>}</form>
  </section>;
}
/** What a person wears after putting on one more piece. A dress takes the place of top and trousers, and the other way round. */
export function putOn(all: Piece[], owned: string[], items: string[], piece: Piece): string[] {
  const slotOf = (code: string) => all.find(a => a.code === code)?.slot, away = piece.slot === 'dress' ? ['dress', 'top', 'bottom'] : piece.slot === 'top' || piece.slot === 'bottom' ? [piece.slot, 'dress'] : [piece.slot];
  const kept = items.filter(i => !away.includes(slotOf(i) ?? '')), other = piece.slot === 'top' ? 'bottom' : piece.slot === 'bottom' ? 'top' : null, rest = other && !kept.some(i => slotOf(i) === other) && all.find(a => a.slot === other && owned.includes(a.code));
  return [...kept, piece.code, ...(rest ? [rest.code] : [])];
}
export function Clothes({ game, owned, items, onChange }: { game: Game; owned: string[]; items: string[]; onChange: (items: string[]) => void }) {
  const all = game.pack.info.clothes, mine = all.filter(c => owned.includes(c.code)), wear = (c: Piece) => onChange(putOn(all, owned, items, c));
  return <>{SLOTS.map(([slot, title]) => {
    const shapes = new Map<string, Piece[]>(); for (const c of mine) if (c.slot === slot) shapes.set(c.shape ?? c.code, [...(shapes.get(c.shape ?? c.code) ?? []), c]); if (!shapes.size) return null;
    const bare = slot === 'hat', chosen = [...shapes.values()].find(s => s.some(c => items.includes(c.code)));
    return <fieldset key={slot}><legend>{title}</legend><div class="grid">{bare && <button type="button" aria-pressed={!chosen} onClick={() => onChange(items.filter(i => all.find(a => a.code === i)?.slot !== 'hat'))}>Để đầu trần</button>}{[...shapes].map(([shape, pieces]) => <button type="button" key={shape} aria-pressed={pieces === chosen} onClick={() => pieces !== chosen && wear(pieces[0])}>{pieces[0].kind ?? pieces[0].name}</button>)}</div>
      {chosen && chosen.length > 1 && <div class="tones" role="radiogroup" aria-label={`Màu ${chosen[0].kind}`}>{chosen.map(c => <button type="button" key={c.code} role="radio" aria-checked={items.includes(c.code)} onClick={() => wear(c)}><i style={{ background: c.tint ?? '#8a7aa8' }} />{c.tone}</button>)}</div>}</fieldset>;
  })}</>;
}
