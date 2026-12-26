import { useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { AFTER_RELOAD, type Graphics, LIMITS, PRESETS, presetOf, type PresetName, readMachine, recommend } from '../game/graphics';

const PRESET_NAMES: Record<PresetName, string> = { low: 'Nhẹ máy', medium: 'Vừa', high: 'Đẹp', ultra: 'Cao nhất' }, percent = (v: number) => `${Math.round(v * 100)}%`;
const SLIDERS: [keyof typeof LIMITS, string, (v: number) => string][] = [['scale', 'Độ nét', percent], ['shadows', 'Bóng đổ', v => ['Tắt', 'Thấp', 'Vừa', 'Cao'][v]], ['textures', 'Bề mặt', v => ['Nhỏ', 'Vừa', 'Sắc nét'][v]], ['view', 'Tầm nhìn chi tiết', percent], ['people', 'Người ở xa', percent], ['cars', 'Xe ở xa', percent], ['effects', 'Cỏ và mưa', v => (v ? percent(v) : 'Tắt')]];
const FLAGS = [['smooth', 'Làm mịn cạnh'], ['corners', 'Tạo bóng ở góc khuất'], ['steady', 'Tự giảm độ nét khi giật']] as const;

/** The player's choices about the picture: four ready mixes, and every part on its own. */
export function Picture({ game }: { game: Game }) {
  const [g, setG] = useState(game.graphics), [begun] = useState(game.graphics), [best] = useState(() => recommend(readMachine())), [open, setOpen] = useState(presetOf(g) === null), [cap, setCap] = useState(game.cap), change = (next: Graphics) => { game.graphics = next; setG(next); }, now = presetOf(g);
  return <fieldset class="camera picture"><legend>Hình ảnh</legend><div class="choice" role="radiogroup" aria-label="Chất lượng hình">{(Object.keys(PRESETS) as PresetName[]).map(k => <button key={k} role="radio" aria-checked={now === k} onClick={() => change({ ...PRESETS[k] })}>{PRESET_NAMES[k]}</button>)}</div>
    <p class="fps">{game.fps} khung hình/giây, đang vẽ {percent(game.diagnostics.ratio / Math.min(devicePixelRatio, g.scale))} độ nét đã chọn. {now === best ? 'Đây là mức hợp với máy này.' : <>Máy này hợp với mức {PRESET_NAMES[best]}. {now !== null && <button onClick={() => change({ ...PRESETS[best] })}>Dùng mức đó</button>}</>}</p>
    <label class="check"><input type="checkbox" checked={cap === 30} onChange={e => { game.cap = e.currentTarget.checked ? 30 : 0; setCap(game.cap); }} />Giữ đều 30 hình/giây, máy mát và đỡ hao pin</label>
    {AFTER_RELOAD.some(k => g[k] !== begun[k]) && <p class="note" role="status">Bề mặt và làm mịn cạnh đổi sau khi tải lại trang. <button onClick={() => location.reload()}>Tải lại</button></p>}
    <button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Ẩn từng mục' : 'Chỉnh từng mục'}</button>
    {open && <>{SLIDERS.map(([k, name, text]) => <label class="slider" key={k}><span>{name}</span><output>{text(g[k])}</output><input type="range" min={LIMITS[k][0]} max={LIMITS[k][1]} step={LIMITS[k][2]} value={g[k]} onChange={e => change({ ...g, [k]: Number(e.currentTarget.value) })} /></label>)}
      {FLAGS.map(([k, name]) => <label class="check" key={k}><input type="checkbox" checked={g[k]} onChange={e => change({ ...g, [k]: e.currentTarget.checked })} />{name}</label>)}</>}</fieldset>;
}
