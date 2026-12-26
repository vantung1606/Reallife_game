import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { StickView } from '../../game/input';

/** Shows the stick; the touches themselves are read from the picture below it, so a swipe over a button never walks. */
export function Stick({ game, off }: { game: Game; /** Changes when the layout may have moved it. */ off: string }) {
  const el = useRef<HTMLDivElement>(null), [held, setHeld] = useState<StickView | null>(null); useEffect(() => game.on('stick', setHeld), []);
  useEffect(() => { const rest = () => { const r = el.current?.getBoundingClientRect(); if (r) game.restStick(r.left + r.width / 2, r.top + r.height / 2); }; rest(); addEventListener('resize', rest); return () => removeEventListener('resize', rest); }, [off]);
  return <><div ref={el} class={held ? 'stick gone' : 'stick'} aria-hidden="true"><i /></div>{held && <div class={held.sprint ? 'stick on sprint' : 'stick on'} aria-hidden="true" style={{ left: `${held.x}px`, top: `${held.y}px` }}><i style={{ transform: `translate(${held.dx}px, ${held.dy}px)` }} /></div>}</>;
}
