import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useLandscape } from './layout';
import { Icon } from './icons';

/** Share of the screen a drawer takes when half open and when pulled up. */
const HALF = 0.56, FULL = 0.92;
/** A panel that comes up from below: pull it up for more, down to put it away. On a wide screen it stands at the side. */
export function Drawer({ title, status, kind = '', tall = false, onClose, onBack, backName = 'Quay lại', onCover, children }: { title: string; /** A thin line above the title. */ status?: ComponentChildren; /** An extra class. */ kind?: string; /** Opens at full height. */ tall?: boolean; onClose: () => void; onBack?: () => void; /** What the way back is called. */ backName?: string; /** How many pixels at the bottom and at the right are covered now. */ onCover?: (bottom: number, right: number) => void; children: ComponentChildren }) {
  const side = useLandscape(), el = useRef<HTMLElement>(null), [full, setFull] = useState(tall), [away, setAway] = useState(false), drag = useRef<{ id: number; y: number; at: number; t: number; from: number } | null>(null), [pull, setPull] = useState<number | null>(null);
  const rest = side || full ? 0 : FULL - HALF, off = `${rest * 100}dvh`, close = () => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose(); setAway(true); setTimeout(onClose, 190); };
  useEffect(() => { if (tall) setFull(true); }, [tall]); useLayoutEffect(() => { onCover?.(side ? 0 : innerHeight * (full ? FULL : HALF), side ? el.current!.offsetWidth : 0); }, [full, side]); useEffect(() => () => onCover?.(0, 0), []);
  const end = (e: PointerEvent) => {
    const d = drag.current; if (d?.id !== e.pointerId) return; drag.current = null; const by = e.clientY - d.y, speed = (e.clientY - d.at) / Math.max(1, e.timeStamp - d.t); setPull(null);
    if (Math.abs(by) < 6) { if (e.type === 'pointerup' && !(e.target as Element).closest('button')) setFull(!full); return; }
    const to = d.from + by + speed * 140, half = (FULL - HALF) * innerHeight; if (to > half + innerHeight * HALF * 0.35) close(); else setFull(to < half / 2);
  };
  return <section ref={el} class={`drawer ${kind}${side ? ' side' : ''}${pull !== null ? ' held' : ''}${away ? ' away' : ''}`} aria-label={title} style={{ '--off': off, ...(pull !== null && { transform: `translateY(${pull}px)` }) }}>
    <header onPointerDown={e => { if (side || (e.target as Element).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: e.pointerId, y: e.clientY, at: e.clientY, t: e.timeStamp, from: rest * innerHeight }; }}
      onPointerMove={e => { const d = drag.current; if (d?.id !== e.pointerId) return; if (e.timeStamp - d.t > 60) { d.at = e.clientY; d.t = e.timeStamp; } setPull(Math.max(0, d.from + e.clientY - d.y)); }} onPointerUp={end} onPointerCancel={end}>
      {status && <div class="status">{status}</div>}{!side && <i class="grip" aria-hidden="true" />}{onBack && <button class="back" aria-label={backName} onClick={onBack}><svg class="ic" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>}<h2>{title}</h2><button class="shut" aria-label="Đóng" onClick={close}><Icon name="close" /></button></header>
    <div class="inner">{children}</div>
  </section>;
}
