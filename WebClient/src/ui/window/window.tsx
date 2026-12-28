import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { sending } from '../../net/api';
import { Icon } from '../mobile/icons';
import { useLandscape, useMobile } from '../mobile/layout';
import { windows, type Layer, type Mark } from './manager';
import './window.css';

/** Follows the manager. */
export function useWindows() { const [, draw] = useReducer((n: number) => n + 1, 0); useEffect(() => windows.listen(() => draw(0)), []); return windows; }

/** Share of a phone's screen a sheet takes at first, and when it is pulled up. */
export const HALF = 0.56, FULL = 0.86;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Words the player typed and has not sent. Boxes to search in lose nothing. */
const unsent = (el: HTMLElement | null) => !!el && [...el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('form input, form textarea')].some(i => !/^(range|checkbox|radio|search|hidden)$/.test(i.type) && i.value.trim() !== '' && i.value !== i.defaultValue && i.dataset.typed === '1');
/** Where the player has put the floating window, from the middle of the screen, and how large; kept until the page is closed. */
const spots = new Map<string, { x: number; y: number; w?: number; h?: number }>();

export interface WindowProps {
  id: string; title: string; mark: Mark; layer?: Layer; /** A line under the title. */ status?: ComponentChildren; tabs?: ComponentChildren; footer?: ComponentChildren;
  /** An extra class. */ kind?: string; /** Opens at full height on a phone. */ tall?: boolean; /** More room on a large screen. */ wide?: boolean;
  onClose: () => void; onBack?: () => void; backName?: string; /** Can be put aside as a chip. */ foldable?: boolean; /** Begins as a chip. */ folded?: boolean; /** false: a touch beside it does not close it. */ outside?: boolean;
  onCover?: (bottom: number, right: number) => void; children: ComponentChildren;
}

/** The one frame for every window: a sheet from below on a phone, a panel at the side when the phone lies down, a floating window on a large screen. */
export function Window({ id, title, mark, layer = 'page', status, tabs, footer, kind = '', tall = false, wide = false, onClose, onBack, backName = 'Quay lại', foldable = false, folded = false, outside, onCover, children }: WindowProps) {
  const mobile = useMobile(), landscape = useLandscape(), shape = mobile ? landscape ? 'side' : 'rise' : 'float', el = useRef<HTMLElement>(null), all = useWindows(), aside = all.isFolded(id) || folded && !el.current;
  const [full, setFull] = useState(tall), [away, setAway] = useState(false), [shake, setShake] = useState(0), leaving = useRef(false), last = useRef({ onClose, title, mark }); last.current = { onClose, title, mark };
  /** By hand the window glides away; when another takes its place it is simply gone. */
  const close = () => { if (leaving.current) return; if (still() || shape === 'float') return last.current.onClose(); leaving.current = true; setAway(true); setTimeout(() => { leaving.current = false; setAway(false); last.current.onClose(); }, 170); };
  useLayoutEffect(() => windows.open({ id, layer, get title() { return last.current.title; }, get mark() { return last.current.mark; }, close: () => last.current.onClose(), busy: () => sending() || unsent(el.current), outside, nudge: () => setShake(n => n + 1) }, folded), [id]);
  useEffect(() => { if (tall) setFull(true); }, [tall]);

  // Whoever works with the keyboard goes on inside the window, and later where they were before.
  useEffect(() => {
    if (aside) return; const from = document.activeElement as HTMLElement | null, keys = !!from?.matches?.(':focus-visible') && from !== document.body, box = el.current!; if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
    return () => { if (box.contains(document.activeElement) || document.activeElement === document.body) { (document.activeElement as HTMLElement | null)?.blur?.(); if (keys && from!.isConnected) from!.focus({ preventScroll: true }); } };
  }, [aside]);
  const trap = (e: KeyboardEvent) => { if (layer !== 'dialog' || e.key !== 'Tab') return; const list = [...el.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, a[href]')].filter(b => b.offsetParent); if (!list.length) return; const first = list[0], end = list.at(-1)!, at = document.activeElement; if (e.shiftKey && (at === first || at === el.current)) { e.preventDefault(); end.focus(); } else if (!e.shiftKey && at === end) { e.preventDefault(); first.focus(); } };

  // The player stays in what is left of the picture.
  useLayoutEffect(() => {
    if (aside || !onCover) return; const box = el.current!, tell = () => { if (shape === 'rise') onCover(box.offsetHeight + 8, 0); else if (shape === 'side') onCover(0, box.offsetWidth + 8); else { const l = box.getBoundingClientRect().left; onCover(0, l > innerWidth * 0.24 ? (innerWidth - l) * 0.55 : 0); } };
    cover.current = tell; tell(); const watch = new ResizeObserver(tell); watch.observe(box); addEventListener('resize', tell); return () => { watch.disconnect(); removeEventListener('resize', tell); onCover(0, 0); };
  }, [aside, shape]); const cover = useRef(() => {});

  // --- moving it
  const spot = useRef(spots.get(id) ?? { x: 0, y: 0 }), [, redraw] = useReducer((n: number) => n + 1, 0), drag = useRef<{ id: number; x: number; y: number; at: number; t: number; from: { x: number; y: number; w: number; h: number }; size: boolean } | null>(null), [pull, setPull] = useState<number | null>(null);
  /** The head with its button never leaves the screen. */
  const keep = () => { const s = spot.current, box = el.current; if (!box) return; if (s.w) s.w = Math.min(s.w, innerWidth - 24); if (s.h) s.h = Math.min(s.h, innerHeight - 24); const w = s.w ?? box.offsetWidth, h = s.h ?? box.offsetHeight, fx = Math.max(0, (innerWidth - w) / 2 - 8), fy = Math.max(0, (innerHeight - h) / 2 - 8); s.x = Math.min(fx, Math.max(-fx, s.x)); s.y = Math.min(fy, Math.max(-fy, s.y)); };
  useEffect(() => { if (shape !== 'float' || aside) return; const fit = () => { keep(); redraw(0); }; fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, [shape, aside]);
  const grab = (e: PointerEvent, size = false) => { if (shape === 'side' || !size && (e.target as Element).closest('button')) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const box = el.current!; drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.clientY, t: e.timeStamp, from: { x: spot.current.x, y: spot.current.y, w: box.offsetWidth, h: box.offsetHeight }, size }; };
  const move = (e: PointerEvent) => {
    const d = drag.current; if (d?.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (shape === 'float') { const s = spot.current; if (d.size) { s.w = Math.max(300, d.from.w + dx); s.h = Math.max(220, d.from.h + dy); keep(); s.x = d.from.x + ((s.w ?? d.from.w) - d.from.w) / 2; s.y = d.from.y + ((s.h ?? d.from.h) - d.from.h) / 2; } else { s.x = d.from.x + dx; s.y = d.from.y + dy; } keep(); spots.set(id, s); redraw(0); return; }
    if (e.timeStamp - d.t > 60) { d.at = e.clientY; d.t = e.timeStamp; } setPull(Math.max(-24, dy));
  };
  const drop = (e: PointerEvent) => {
    const d = drag.current; if (d?.id !== e.pointerId) return; drag.current = null; if (shape === 'float') { cover.current(); return; } setPull(null); const by = e.clientY - d.y, to = by + (e.clientY - d.at) / Math.max(1, e.timeStamp - d.t) * 140;
    if (Math.abs(by) < 6) { if (e.type === 'pointerup') setFull(!full); return; } if (to < -40) setFull(true); else if (to > 60) { if (full && to < innerHeight * 0.5) setFull(false); else close(); }
  };
  const s = spot.current, style = shape === 'float' ? { translate: `calc(-50% + ${Math.round(s.x)}px) calc(-50% + ${Math.round(s.y)}px)`, ...(s.w && { width: `${s.w}px` }), ...(s.h && { height: `${s.h}px`, maxHeight: 'none' }) } : pull !== null ? { translate: `0 ${pull}px` } : {};
  return <section ref={el} id={`win-${id}`} class={`win ${shape} ${layer} ${kind}${mobile ? ' drawer' : ''}${full ? ' full' : ''}${wide ? ' wide' : ''}${pull !== null ? ' held' : ''}${away ? ' away' : ''}`} role="dialog" aria-modal={layer === 'dialog'} aria-label={title} tabIndex={-1} hidden={aside} style={style} onKeyDown={trap} onInput={e => { (e.target as HTMLElement).dataset.typed = '1'; }}>
    <div class="win-body" key={shake} data-shake={shake > 0}>
      <header onPointerDown={e => grab(e)} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
        {shape === 'rise' && <i class="grip" aria-hidden="true" />}
        {onBack ? <button class="back" aria-label={backName} title={backName} onClick={onBack}><svg class="ic" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button> : <i class="win-mark" aria-hidden="true" style={{ background: mark.color }}><svg class="ic" viewBox="0 0 24 24"><path d={mark.d} /></svg></i>}
        <div class="win-title"><h2>{title}</h2>{status && <div class="status">{status}</div>}</div>
        {foldable && <button class="fold-away" aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => windows.fold(id)}><svg class="ic" viewBox="0 0 24 24"><path d="M6 17h12" /></svg></button>}
        <button class="shut" aria-label="Đóng" title="Đóng (Esc)" onClick={close}><Icon name="close" /></button>
      </header>
      {tabs}
      <div class="inner">{children}</div>
      {footer && <footer class="win-foot">{footer}</footer>}
    </div>
    {shape === 'float' && layer !== 'dialog' && <i class="win-size" aria-hidden="true" onPointerDown={e => grab(e, true)} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} />}
  </section>;
}

/** Tabs that are pushed sideways when they do not fit. */
export function Tabs<T extends string>({ list, value, onPick, label }: { list: readonly (readonly [T, string])[]; value: T; onPick: (t: T) => void; label: string }) {
  const row = useRef<HTMLDivElement>(null); useEffect(() => { const b = row.current?.querySelector<HTMLElement>('[aria-selected=true]'); if (b) row.current!.scrollTo({ left: b.offsetLeft - (row.current!.clientWidth - b.offsetWidth) / 2 }); }, [value]);
  const step = (e: KeyboardEvent) => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!by) return; e.preventDefault(); e.stopPropagation(); const at = list.findIndex(t => t[0] === value), to = list[(at + by + list.length) % list.length][0]; onPick(to); requestAnimationFrame(() => row.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus()); };
  return <div class="tabs win-tabs" role="tablist" aria-label={label} ref={row} onKeyDown={step}>{list.map(([k, n]) => <button key={k} role="tab" aria-selected={value === k} tabIndex={value === k ? 0 : -1} onClick={() => onPick(k)}>{n}</button>)}</div>;
}

/** What was put aside; a touch brings it back. */
export function Chips() {
  const all = useWindows(), list = all.folded; if (!list.length) return null;
  return <div class="win-chips" aria-label="Cửa sổ đã thu nhỏ">{list.map(e => <button key={e.id} aria-label={`Mở lại ${e.title}`} title={`Mở lại ${e.title}`} onClick={() => all.unfold(e.id)}><i class="win-mark" style={{ background: e.mark.color }}><svg class="ic" viewBox="0 0 24 24"><path d={e.mark.d} /></svg></i><span>{e.title}</span></button>)}</div>;
}

/** Small things that open over the picture without a frame of their own follow the same rules: Escape, a touch beside them, one at a time. */
export function useLayer(id: string, open: boolean, onClose: () => void, more: { layer?: Layer; outside?: boolean } = {}) {
  const last = useRef(onClose); last.current = onClose; useLayoutEffect(() => { if (open) return windows.open({ id, title: id, mark: { d: '' }, layer: more.layer ?? 'card', outside: more.outside, close: () => last.current() }); }, [open]);
}

/** Ties the windows to the game: Escape, touches on the picture, and what the player may move meanwhile. */
export function useWindowRules(game: Game) {
  useEffect(() => {
    const hold = () => game.holdControls(windows.hold); hold(); const off = windows.listen(hold); // The browser sends a click after the finger has left. By then the window is gone, and the click would press what stood behind it.
    const swallow = () => { const stop = (e: Event) => { e.stopPropagation(); e.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 80); };
    game.aside = () => { const took = windows.outside(); if (took) swallow(); return took; };
    // Before everybody else, and also while a box is being typed in.
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.isComposing || document.querySelector('dialog[open]')) return; const t = e.target as HTMLElement; if (t.matches?.('.chat input')) return; if (windows.escape()) { e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener('keydown', key, true); return () => { off(); removeEventListener('keydown', key, true); game.aside = null; game.holdControls('none'); };
  }, []);
}
