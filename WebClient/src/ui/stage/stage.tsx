import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { CashPillIcon, GemPillIcon, shortCash, shortGems } from '../game-hud';
import { useLayer } from '../window/window';
import { Art, type ArtName, Cloud } from './art';
import './stage.css';

export interface StageTab<T extends string> { key: T; name: string; art: ArtName; dot?: boolean }
/** A page of the game that fills the screen: pictures to choose from at the side, everything else beside them. */
export function Stage<T extends string>({ id, title, tone, tabs, tab, onTab, onClose, cash, gems, badge, children }: { id: string; title: string; /** The colours of the sky behind it. */ tone: 'rose' | 'sky' | 'snow' | 'tet' | 'mint'; tabs: readonly StageTab<T>[]; tab: T; onTab: (t: T) => void; onClose: () => void; cash?: number | null; gems?: number | null; badge?: { art: ArtName; n: number } | null; children: ComponentChildren }) {
  useLayer(id, true, onClose, { layer: 'dialog', outside: false }); const body = useRef<HTMLDivElement>(null); useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [tab]);
  return <section class={`stage tone-${tone}`} role="dialog" aria-modal="true" aria-label={title}>
    <i class="st-sky" aria-hidden="true"><i /><i /><i /></i>
    <header class="st-head"><h2>{title}</h2><div class="st-purse">{badge && <span><Art name={badge.art} size={24} />{badge.n}</span>}{gems != null && <span><GemPillIcon />{shortGems(gems)}</span>}{cash != null && <span><CashPillIcon />{shortCash(cash)}</span>}</div><button type="button" class="st-shut shut" aria-label="Đóng" onClick={onClose}><svg viewBox="0 0 24 24"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11" /></svg></button></header>
    <nav class="st-tabs" role="tablist" aria-label={title}>{tabs.map(t => <button type="button" role="tab" key={t.key} aria-selected={t.key === tab} aria-label={t.name} title={t.name} onClick={() => onTab(t.key)}><Art name={t.art} size={38} /><small>{t.name}</small>{t.dot && <i class="st-dot" aria-hidden="true" />}</button>)}</nav>
    <div class="st-body win" ref={body}>{children}</div>
  </section>;
}

export interface Prize { art?: ArtName; /** A small picture of a piece of clothing. */ wear?: string; text: string }
interface Joy { title: string; prizes: Prize[] }
let show: ((j: Joy) => void) | null = null;
/** Something was won: light, bells and paper falling from above. */
export const celebrate = (title: string, prizes: Prize[]) => show?.({ title, prizes });
export function Party({ game }: { game: Game }) {
  const [list, setList] = useState<Joy[]>([]), paper = useRef<HTMLCanvasElement>(null), now = list[0]; useEffect(() => { show = j => setList(l => [...l, j]); return () => { show = null; }; }, []);
  const next = () => setList(l => l.slice(1)); useLayer('party', !!now, next, { layer: 'dialog' });
  useEffect(() => {
    const c = paper.current; if (!now || !c) return; game.sound.fanfare(); game.playEmote('celebrate'); if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const g = c.getContext('2d')!, r = Math.min(2, devicePixelRatio), w = c.width = innerWidth * r, h = c.height = innerHeight * r, tints = ['#ff8fa9', '#ffd35c', '#8fd8ff', '#9be28a', '#c9a5ff', '#ffb36b'], bits = Array.from({ length: 130 }, (_, k) => { const side = k % 2 ? 1 : -1; return { x: w / 2 + side * w * 0.5, y: h * 0.72, vx: -side * (0.25 + Math.random() * 0.75) * w, vy: -(0.7 + Math.random() * 0.75) * h, s: (5 + Math.random() * 7) * r, a: Math.random() * 6, spin: Math.random() * 9 - 4.5, c: tints[k % 6], round: k % 3 === 0 }; }); let last = performance.now(), frame = 0, age = 0;
    const draw = (t: number) => { const dt = Math.min(0.04, (t - last) / 1000); last = t; age += dt; g.clearRect(0, 0, w, h); for (const b of bits) { b.vy += h * 1.25 * dt; b.vx *= 1 - 1.1 * dt; b.vy = Math.min(b.vy, h * 0.32); b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.spin * dt; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c; if (b.round) { g.beginPath(); g.arc(0, 0, b.s * 0.5, 0, 7); g.fill(); } else { g.scale(1, Math.cos(b.a * 2)); g.beginPath(); g.roundRect(-b.s * 0.6, -b.s * 0.35, b.s * 1.2, b.s * 0.7, b.s * 0.2); g.fill(); } g.restore(); } if (age < 4.5) frame = requestAnimationFrame(draw); }; frame = requestAnimationFrame(draw); return () => cancelAnimationFrame(frame);
  }, [now]);
  if (!now) return null; return <div class="party" role="dialog" aria-modal="true" aria-label={now.title} onClick={next}><i class="party-rays" aria-hidden="true" /><canvas ref={paper} aria-hidden="true" /><div class={`party-card${now.prizes.length > 4 ? ' party-many' : ''}`}><Cloud size={92} /><h2>{now.title}</h2><ul>{now.prizes.map((p, k) => <li key={k} style={{ animationDelay: `${0.12 + k * 0.09}s` }}>{p.wear ? <img src={`/assets/chibi/small/${p.wear}.webp`} width={84} height={84} alt="" /> : <Art name={p.art ?? 'gift'} size={64} />}<b>{p.text}</b></li>)}</ul><button type="button" class="primary">Tuyệt quá!</button></div></div>;
}
