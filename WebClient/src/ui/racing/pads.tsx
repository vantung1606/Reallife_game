import { memo } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';
import { type Action, Fingers } from '../../racing/input';
import type { Racing } from '../../racing/session';

/** Pictures on the buttons, 48 units wide, all drawn upright: nothing turns them, whatever way the phone is held. */
const SHAPES = {
  left: <path d="M29 9 14 24l15 15" />, right: <path d="M19 9l15 15-15 15" />,
  gas: <><path d="M24 40V11" /><path d="M11 23 24 10l13 13" /></>,
  brake: <><circle cx="24" cy="24" r="10.500" /><path d="M9.500 11a19 19 0 0 0 0 26M38.500 11a19 19 0 0 1 0 26" /><path d="M24 18.500v6.500M24 29.500v.2" /></>,
  hand: <><circle cx="24" cy="24" r="10.500" /><path d="M9.500 11a19 19 0 0 0 0 26M38.500 11a19 19 0 0 1 0 26" /><path d="M21.300 29.500V18.500h3.700a3.400 3.400 0 0 1 0 6.800h-3.700" /></>,
  boost: <path d="M27 5 12 27h10l-2 16 16-23H25z" />, camera: <><path d="M6 15h8l4-6h12l4 6h8v23H6z" /><circle cx="24" cy="26" r="7" /></>,
  up: <path d="M24 12v24M12 24h24" />, down: <path d="M12 24h24" />, pause: <path d="M17 11v26M31 11v26" />, back: <><path d="M12 19a14 14 0 1 1-1.500 10" /><path d="M11 8v11h11" /></>
} as const;
export const Sign = ({ name }: { name: keyof typeof SHAPES }) => <svg class="r-sign" viewBox="0 0 48 48" aria-hidden="true">{SHAPES[name]}</svg>;
const Pad = ({ does, name, sign, cls, off = false }: { does: Action; name: string; sign: keyof typeof SHAPES; cls: string; off?: boolean }) => <button class={`r-pad ${cls}`} data-do={does} aria-label={name} tabIndex={-1} disabled={off}><Sign name={sign} /></button>;

/** The controls for fingers. Drawn once and not again while the numbers of the race change. */
export const Pads = memo(({ r, tilt, manual, tank, empty, still }: { r: Racing; tilt: boolean; manual: boolean; tank: boolean; empty: boolean; /** The race is over for this driver. */ still: boolean }) => {
  const root = useRef<HTMLDivElement>(null); useEffect(() => { const f = new Fingers(root.current!, r.cockpit.input); return () => f.dispose(); }, [r]);
  return <div class="r-pads" ref={root}>
    <div class="r-wheel" role="group" aria-label="Lái">{manual && <div class="r-gears"><Pad does="gearDown" name="Xuống số" sign="down" cls="tiny" /><Pad does="gearUp" name="Lên số" sign="up" cls="tiny" /></div>}{tilt ? <span class="tilt">Nghiêng máy để lái</span> : <><Pad does="steerLeft" name="Rẽ trái" sign="left" cls="turn" off={still} /><Pad does="steerRight" name="Rẽ phải" sign="right" cls="turn" off={still} /></>}</div>
    <div class={`r-pedals${tank ? ' tank' : ''}`} role="group" aria-label="Ga và phanh"><Pad does="cameraChange" name="Đổi góc nhìn" sign="camera" cls="view" />{tank && <Pad does="boost" name="Tăng tốc phụ" sign="boost" cls="boost" off={empty || still} />}<Pad does="handbrake" name="Phanh tay" sign="hand" cls="hand" off={still} /><Pad does="brake" name="Phanh" sign="brake" cls="brake" off={still} /><Pad does="accelerate" name="Ga" sign="gas" cls="gas" off={still} /></div>
  </div>;
});
