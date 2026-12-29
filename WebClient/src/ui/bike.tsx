import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';

const touch = matchMedia('(pointer: coarse)').matches;
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const ICONS = {
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  bell: 'M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6M10 19a2 2 0 0 0 4 0',
  exit: 'M10 4h9v16h-9M14 12H4M8 8l-4 4 4 4',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
};

function compassLabel(yaw: number): string {
  // In REALM +Z is south/north convention matching map; normalize 0..360°
  const deg = ((Math.round(((-yaw * 180) / Math.PI) % 360) + 360) % 360);
  const dirs = ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'];
  return `${dirs[Math.round(deg / 45) % 8]} ${deg}°`;
}

/** Riding HUD for the Urban Sport Bicycle: speed, heading, bell, camera, and adaptive PC/touch controls. */
/** Takes passengers, or stops. */
export function Fares({ game }: { game: Game }) {
  const [on, setOn] = useState(game.trips.duty); useEffect(() => game.on('trips', t => setOn(t.duty)), []);
  return <button class={on ? 'fares on' : 'fares'} aria-pressed={on} aria-label={on ? 'Thôi chở khách' : 'Chở khách'} title={on ? 'Thôi chở khách' : 'Chở khách'} onClick={() => game.takeFares()}><Icon d="M4 16v-4l2-5h12l2 5v4zM9 7V4h6v3M7 19v-3M17 19v-3" /></button>;
}

export function BikeDashboard({ game }: { game: Game }) {
  const [bikeId, setBikeId] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [heading, setHeading] = useState(0);

  useEffect(() => game.on('bike', id => setBikeId(id)), []);
  useEffect(() => {
    if (!bikeId) return;
    const t = setInterval(() => {
      setSpeed(game.bikeSpeed);
      setHeading(game.bikeYaw);
    }, 90);
    return () => clearInterval(t);
  }, [bikeId]);

  if (!bikeId) return null;
  const moto = game.onMoto, kmh = Math.round(Math.abs(speed) * 3.6);
  const gear = speed < -0.1 ? 'Lùi' : kmh === 0 ? 'Đỗ' : kmh < (moto ? 20 : 10) ? 'Chậm' : kmh < (moto ? 40 : 20) ? 'Vừa' : 'Nhanh';

  return (
    <section class="drive bike-hud" aria-label={moto ? 'Đang đi xe máy' : 'Đang đi xe đạp'}>
      <div class="speed bike-speed">
        <b>{kmh}</b>
        <span>km/h</span>
        <i>{gear} · {compassLabel(heading)}</i>
      </div>
      <div class="tools">
        <button aria-label="Đổi góc máy" title="Đổi góc máy (V)" onClick={() => game.nextBikeView()}>
          <Icon d={ICONS.camera} />
        </button>
        <button aria-label={moto ? 'Bấm còi' : 'Rung chuông'} title={moto ? 'Còi xe (H)' : 'Chuông xe đạp (H)'} onClick={() => game.ringBell()}>
          <Icon d={ICONS.bell} />
        </button>
        {moto && game.riding && <Fares game={game} />}
        <button class="exit" aria-label="Xuống xe" title="Xuống xe (E)" onClick={() => game.use()}>
          <Icon d={ICONS.exit} />
          <span>Xuống</span>
        </button>
      </div>
      {touch && game.riding && (
        <>
          <div class="bike-steer" role="group" aria-label="Điều hướng tay lái">
            <PadBtn class="steer-btn" label="Rẽ trái" onChange={v => game.press('steer', v ? -1 : 0)}>
              <Icon d={ICONS.left} />
            </PadBtn>
            <PadBtn class="steer-btn" label="Rẽ phải" onChange={v => game.press('steer', v ? 1 : 0)}>
              <Icon d={ICONS.right} />
            </PadBtn>
          </div>
          <div class="pedals">
            <PadBtn class="pedal brake" label="Phanh" onChange={v => game.press('brake', v)}>Phanh</PadBtn>
            <PadBtn class="pedal gas" label={moto ? 'Ga' : 'Đạp'} onChange={v => game.press('gas', v)}>{moto ? 'Ga' : 'Đạp'}</PadBtn>
          </div>
        </>
      )}
      {!touch && (
        <p class="keys">
          <kbd>W</kbd><kbd>S</kbd> {moto ? 'ga' : 'đạp'}, phanh <kbd>A</kbd><kbd>D</kbd> lái <kbd>Space</kbd> phanh gấp <kbd>H</kbd> {moto ? 'còi' : 'chuông'} <kbd>E</kbd> xuống
        </p>
      )}
    </section>
  );
}

function PadBtn({ class: cls, label, onChange, children }: { class: string; label: string; onChange: (v: number) => void; children: preact.ComponentChildren }) {
  const [down, setDown] = useState(false);
  useEffect(() => () => onChange(0), []);
  const set = (on: boolean) => { setDown(on); onChange(on ? 1 : 0); };
  return (
    <button
      class={`${cls}${down ? ' down' : ''}`}
      aria-label={label}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); set(true); }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onContextMenu={e => e.preventDefault()}
    >
      {children}
    </button>
  );
}

