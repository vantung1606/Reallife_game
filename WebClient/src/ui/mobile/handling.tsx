import { useState } from 'preact/hooks';
import { CONTROL_RANGE, DEFAULT_CONTROLS, GROUPS, type Controls } from '../../game/controls';
import type { Game } from '../../game/game';

/** Applies size and strength of the buttons to the page. */
export function dressControls(c: Controls) { const s = document.documentElement.style; s.setProperty('--grow', String(c.size)); s.setProperty('--solid', String(c.solid)); document.documentElement.classList.toggle('mirror', c.mirror); const lying = matchMedia('(orientation: landscape)').matches; for (const g of GROUPS) { const at = c.moved[lying ? 'lying' : 'upright'][g]; s.setProperty('--at-' + g, at ? `${(at[0] * 100).toFixed(2)}vw ${(at[1] * 100).toFixed(2)}dvh` : '0px'); } }
/** The player's choices about sticks and buttons. */
export function Handling({ game, onArrange }: { game: Game; onArrange?: () => void }) {
  const [c, setC] = useState(game.controls), change = (next: Controls) => { game.controls = next; setC(next); dressControls(next); dispatchEvent(new Event('resize')); };
  return <fieldset class="camera"><legend>Điều khiển cảm ứng</legend>{(Object.entries(CONTROL_RANGE) as [keyof typeof CONTROL_RANGE, readonly [number, number, number, string]][]).map(([k, [min, max, step, name]]) => <label class="slider" key={k}><span>{name}</span><output>{Math.round(c[k] * 100)}%</output><input type="range" min={min} max={max} step={step} value={c[k]} onInput={e => change({ ...c, [k]: Number(e.currentTarget.value) })} /></label>)}
    <label class="check"><input type="checkbox" checked={c.float} onChange={e => change({ ...c, float: e.currentTarget.checked })} />Cần điều khiển hiện dưới ngón tay</label><label class="check"><input type="checkbox" checked={c.mirror} onChange={e => change({ ...c, mirror: e.currentTarget.checked })} />Dành cho người thuận tay trái</label>{onArrange && <button onClick={onArrange}>Sắp xếp vị trí nút</button>}<button onClick={() => change(DEFAULT_CONTROLS)}>Đặt lại điều khiển</button></fieldset>;
}
