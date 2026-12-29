import { useEffect, useRef, useState } from 'preact/hooks';
import type { CarInfo, Game } from '../game/game';
import { Fares } from './bike';

const touch = matchMedia('(pointer: coarse)').matches, Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const ICONS = { camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8', horn: 'M4 10v4h3l6 4V6l-6 4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11', locked: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', open: 'M6 11h12v9H6zM9 11V7a3 3 0 0 1 5.800-1', exit: 'M10 4h9v16h-9M14 12H4M8 8l-4 4 4 4' };

/** What someone in a car sees: speed, and on a touch screen the wheel and pedals. */
export function Dashboard({ game }: { game: Game }) {
  const [car, setCar] = useState<CarInfo | null>(null), [speed, setSpeed] = useState(0); useEffect(() => game.on('car', setCar), []);
  useEffect(() => { if (!car) return; const t = setInterval(() => setSpeed(game.carSpeed), 100); return () => clearInterval(t); }, [!!car]);
  const [level, setLevel] = useState(0); useEffect(() => { const t = setInterval(() => setLevel(game.street.level), 500); return () => clearInterval(t); }, []);
  const [fuel, setFuel] = useState(game.fuel); useEffect(() => game.on('fuel', setFuel), []);
  if (!car) return null; const kmh = Math.round(Math.abs(speed) * 3.6), driver = car.seat === 'driver';
  return <section class={driver ? 'drive' : 'drive guest'} aria-label="Trong xe">
    <div class="speed"><b>{kmh}</b><span>km/h</span>{driver && <i aria-label="Số">{speed < -0.1 ? 'R' : kmh ? 'D' : 'P'}</i>}{driver && level > 0 && <span class={`dents l${level}`}>{['', 'Xước nhẹ', 'Hỏng vừa', 'Hỏng nặng', 'Cần kéo xe'][level]}</span>}{driver && fuel && <span class={fuel.left <= (game.map.petrol?.low ?? 15) ? 'gauge low' : 'gauge'} role="img" aria-label={`Xăng còn ${fuel.left}%`} title={`Xăng còn ${fuel.left}%, chạy khoảng ${(fuel.range / 1000).toFixed(1)} km`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V5h8v15M4 20h10M13 11h2a2 2 0 0 1 2 2v3.500a1.500 1.500 0 0 0 3 0V9l-3-3" /></svg><i style={{ '--left': fuel.left / 100 }} /></span>}</div>
    <div class="tools">
      <button aria-label="Đổi góc máy" title="Đổi góc máy (V)" onClick={() => game.nextCarView()}><Icon d={ICONS.camera} /></button>
      {driver && <button aria-label="Bấm còi" title="Còi (H)" onClick={() => game.honk()}><Icon d={ICONS.horn} /></button>}
      {driver && <button aria-label={car.locked ? 'Mở khóa xe' : 'Khóa xe'} aria-pressed={car.locked} title="Khóa (L)" onClick={() => game.toggleLock()}><Icon d={car.locked ? ICONS.locked : ICONS.open} /></button>}
      {driver && <Fares game={game} />}
      <button class="exit" aria-label="Xuống xe" title="Xuống xe (E)" onClick={() => game.use()}><Icon d={ICONS.exit} /><span>Xuống</span></button>
    </div>
    {driver && touch && <><Wheel game={game} /><div class="pedals"><Pedal name="Phanh" class="brake" set={v => game.press('brake', v)} /><Pedal name="Ga" class="gas" set={v => game.press('gas', v)} /></div><Pedal name="P" class="hand" label="Phanh tay" set={v => game.press('hand', v)} /></>}
    {driver && !touch && <p class="keys"><kbd>W</kbd><kbd>S</kbd> ga, phanh <kbd>A</kbd><kbd>D</kbd> lái <kbd>Space</kbd> phanh tay</p>}
  </section>;
}

/** Turned with the thumb like a real wheel; let go and it returns to the middle. */
function Wheel({ game }: { game: Game }) {
  const el = useRef<HTMLDivElement>(null), grip = useRef<{ id: number; at: number; turn: number } | null>(null), [turn, setTurn] = useState(0), FULL = 1.9;
  const angle = (e: PointerEvent) => { const r = el.current!.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); }, put = (t: number) => { setTurn(t); game.press('steer', t / FULL); }; useEffect(() => () => game.press('steer', 0), []);
  const end = (e: PointerEvent) => { if (grip.current?.id !== e.pointerId) return; grip.current = null; put(0); };
  return <div ref={el} class={grip.current ? 'wheel held' : 'wheel'} role="slider" aria-label="Vô lăng" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(turn / FULL * 100)} style={{ '--turn': `${turn}rad` }}
    onPointerDown={e => { if (grip.current) return; e.currentTarget.setPointerCapture(e.pointerId); grip.current = { id: e.pointerId, at: angle(e), turn }; }}
    onPointerMove={e => { const g = grip.current; if (g?.id !== e.pointerId) return; const a = angle(e), d = Math.atan2(Math.sin(a - g.at), Math.cos(a - g.at)), t = Math.min(FULL, Math.max(-FULL, g.turn + d)); grip.current = { ...g, at: a, turn: t }; put(t); }} onPointerUp={end} onPointerCancel={end}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43" /><path d="M9 47h27M64 47h27M50 64v27" /><circle class="hub" cx="50" cy="50" r="15" /></svg></div>;
}
function Pedal({ name, class: kind, label, set }: { name: string; class: string; label?: string; set: (v: number) => void }) {
  const [down, setDown] = useState(false), change = (on: boolean) => { setDown(on); set(on ? 1 : 0); }; useEffect(() => () => set(0), []);
  return <button class={`pedal ${kind}${down ? ' down' : ''}`} aria-label={label ?? name} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); change(true); }} onPointerUp={() => change(false)} onPointerCancel={() => change(false)} onContextMenu={e => e.preventDefault()}>{name}</button>;
}
