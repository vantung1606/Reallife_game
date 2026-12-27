import { useEffect, useRef, useState } from 'preact/hooks';
import { type Controls, GROUPS, type Group, type Moved } from '../../game/controls';
import type { Game } from '../../game/game';
import { dressControls } from './handling';

const NAMES: Record<Group, [string, string]> = { stick: ['Cần điều khiển', '.stick'], acts: ['Nhảy, chạy', '.acts-right'], say: ['Trò chuyện', '.say-near'], map: ['Bản đồ nhỏ', '.radar'], dock: ['Thanh chức năng', '.dock'], kicks: ['Nút đá bóng', '.kicks'] };
interface Box { left: number; top: number; width: number; height: number }
/** Puts the groups of buttons where the player's hands want them; upright and lying down are kept apart. */
export function Arrange({ game, onClose }: { game: Game; onClose: () => void }) {
  const [c, setC] = useState(game.controls), [boxes, setBoxes] = useState<Partial<Record<Group, Box>>>({}), held = useRef<{ group: Group; x: number; y: number; from: readonly [number, number]; box: Box } | null>(null), lying = innerWidth > innerHeight, way = lying ? 'lying' : 'upright';
  const measure = () => setBoxes(Object.fromEntries(GROUPS.flatMap(g => { const r = document.querySelector(NAMES[g][1])?.getBoundingClientRect(); return r?.width && getComputedStyle(document.querySelector(NAMES[g][1])!).visibility !== 'hidden' ? [[g, { left: r.left, top: r.top, width: r.width, height: r.height }]] : []; }))); useEffect(() => { measure(); const t = () => setTimeout(measure, 60); addEventListener('resize', t); return () => removeEventListener('resize', t); }, []);
  const save = (next: Controls) => { game.controls = next; setC(next); dressControls(next); }, put = (group: Group, at: readonly [number, number]) => { const moved: Moved = { ...c.moved, [way]: { ...c.moved[way], [group]: at } }; save({ ...c, moved }); };
  const drag = (e: PointerEvent) => { const h = held.current; if (!h) return; const { box: b } = h, clear = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v)), dx = clear(e.clientX - h.x, 4 - b.left, innerWidth - 4 - b.left - b.width), dy = clear(e.clientY - h.y, 4 - b.top, innerHeight - 4 - b.top - b.height); put(h.group, [h.from[0] + dx / innerWidth, h.from[1] + dy / innerHeight]); setBoxes(q => ({ ...q, [h.group]: { ...b, left: b.left + dx, top: b.top + dy } })); };
  const done = () => { dispatchEvent(new Event('resize')); onClose(); };
  return <div class="arrange" onPointerMove={drag} onPointerUp={() => { held.current = null; }} onPointerCancel={() => { held.current = null; }}>{GROUPS.map(g => { const b = boxes[g]; return b && <button key={g} class="handle" style={{ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` }} onPointerDown={e => { e.currentTarget.parentElement!.setPointerCapture(e.pointerId); held.current = { group: g, x: e.clientX, y: e.clientY, from: c.moved[way][g] ?? [0, 0], box: b }; }}>{NAMES[g][0]}</button>; })}
    <section class="plate"><p>Kéo từng nhóm nút tới chỗ vừa tay. {lying ? 'Đang chỉnh cho màn hình ngang.' : 'Đang chỉnh cho màn hình dọc.'}</p><div class="row"><button onClick={() => { save({ ...c, moved: { ...c.moved, [way]: {} } }); requestAnimationFrame(measure); }}>Về mặc định</button><button class="primary" onClick={done}>Xong</button></div></section></div>;
}
