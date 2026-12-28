import { useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { AFTER_RELOAD, EVERYTHING, type Graphics, LIMITS, PRESETS, presetOf, type PresetName, readMachine, recommend } from '../game/graphics';

const PRESET_NAMES: Record<PresetName, string> = { tiny: 'Siêu nhẹ', low: 'Nhẹ máy', medium: 'Vừa', high: 'Đẹp', ultra: 'Cao nhất' }, percent = (v: number) => `${Math.round(v * 100)}%`;
type Choices = readonly (readonly [number, string])[];
const LEVELS: Choices = [[0.5, 'Thấp'], [1, 'Vừa'], [1.5, 'Cao'], [2, 'Rất cao']], OFF: Choices = [[0, 'Tắt'], ...LEVELS.slice(0, 3)];
/** Every part of the picture has its own row, so people may be fine while trees are plain. */
const ROWS: [keyof typeof LIMITS, string, string, Choices][] = [
  ['people', 'Người', 'da, tóc, quần áo và người ở xa', LEVELS], ['reach', 'Tầm nhìn', 'xa hơn thì máy bạn không vẽ, kể cả người ở đó', [[80, 'Quanh mình'], [110, 'Gần'], [260, 'Vừa'], [600, 'Xa'], [EVERYTHING, 'Hết']]], ['view', 'Nhà cửa', 'chi tiết cửa, ban công, biển hiệu', LEVELS], ['trees', 'Cây cối', 'dáng cây và số cây trong vườn', LEVELS], ['street', 'Đường phố', 'đèn, ghế, biển báo', LEVELS],
  ['cars', 'Xe cộ', 'chi tiết xe ở xa', LEVELS], ['grass', 'Cỏ', '', OFF], ['rain', 'Mưa', '', OFF], ['shadows', 'Bóng đổ', 'tốn máy nhất', [[0, 'Tắt'], [1, 'Thấp'], [2, 'Vừa'], [3, 'Cao']]], ['textures', 'Bề mặt', 'tường, mặt đường', [[0, 'Thấp'], [1, 'Vừa'], [2, 'Cao']]]
];
const FLAGS = [['smooth', 'Làm mịn cạnh'], ['corners', 'Tạo bóng ở góc khuất'], ['steady', 'Tự giảm hình khi giật']] as const;

/** The player's choices about the picture: four ready mixes for everything, and every part on its own. */
export function Picture({ game }: { game: Game }) {
  const [g, setG] = useState(game.graphics), [begun] = useState(game.graphics), [best] = useState(() => recommend(readMachine())), [cap, setCap] = useState(game.cap), change = (next: Graphics) => { game.graphics = next; setG(next); }, now = presetOf(g);
  return <fieldset class="camera picture"><legend>Hình ảnh</legend><p class="sub">Mức chung cho mọi thứ{now === null && ' (đang tùy chỉnh riêng)'}</p><div class="choice" role="radiogroup" aria-label="Chất lượng chung">{(Object.keys(PRESETS) as PresetName[]).map(k => <button key={k} role="radio" aria-checked={now === k} onClick={() => change({ ...PRESETS[k] })}>{PRESET_NAMES[k]}</button>)}</div>
    <p class="fps">{game.fps} khung hình/giây, đang vẽ {percent(game.diagnostics.ratio / Math.min(devicePixelRatio, g.scale))} độ nét đã chọn. {now === best ? 'Đây là mức hợp với máy này.' : <>Máy này hợp với mức {PRESET_NAMES[best]}. {now !== null && <button onClick={() => change({ ...PRESETS[best] })}>Dùng mức đó</button>}</>}</p>
    {game.relief > 0 && <p class="note" role="status">Máy đang giật nên game tự {game.relief === 1 ? 'rút ngắn tầm nhìn' : 'rút ngắn tầm nhìn, tắt bóng đổ và cỏ'}. Khi máy chạy êm, hình sẽ tự đẹp lại.</p>}
    <p class="sub">Chỉnh riêng từng thứ</p>
    <div class="parts">{ROWS.map(([k, name, about, choices]) => { const nearest = choices.reduce((a, b) => (Math.abs(b[0] - g[k]) < Math.abs(a[0] - g[k]) ? b : a))[0]; return <div class="part" key={k} role="radiogroup" aria-label={name}><p><b>{name}</b>{about && <small>{about}</small>}</p><div class="levels">{choices.map(([v, text]) => <button key={v} role="radio" aria-checked={v === nearest} onClick={() => change({ ...g, [k]: v })}>{text}</button>)}</div></div>; })}</div>
    <label class="slider"><span>Độ nét</span><output>{percent(g.scale)}</output><input type="range" min={LIMITS.scale[0]} max={LIMITS.scale[1]} step={LIMITS.scale[2]} value={g.scale} onChange={e => change({ ...g, scale: Number(e.currentTarget.value) })} /></label>
    {FLAGS.map(([k, name]) => <label class="check" key={k}><input type="checkbox" checked={g[k]} onChange={e => change({ ...g, [k]: e.currentTarget.checked })} />{name}</label>)}
    <label class="check"><input type="checkbox" checked={cap === 30} onChange={e => { game.cap = e.currentTarget.checked ? 30 : 0; setCap(game.cap); }} />Giữ đều 30 hình/giây, máy mát và đỡ hao pin</label>
    {AFTER_RELOAD.some(k => g[k] !== begun[k]) && <p class="note" role="status">Bề mặt và làm mịn cạnh đổi sau khi tải lại trang. <button onClick={() => location.reload()}>Tải lại</button></p>}</fieldset>;
}
