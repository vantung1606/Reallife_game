import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { Icon } from './mobile/icons';
import type { Talk } from '../net/socket';

/** Someone to talk to, and the talk itself. */
export function Conversation({ game }: { game: Game }) {
  const [near, setNear] = useState<{ id: number; name: string; key?: string } | null>(null), [talk, setTalk] = useState<Talk | null>(null);
  useEffect(() => { const off = [game.on('near', setNear), game.on('talk', setTalk)]; return () => off.forEach(f => f()); }, []);
  if (!talk) return near && <button class="greet" onClick={() => game.greet()}><kbd>T</kbd><Icon name={near.key ? 'wave' : 'talk'} />{near.key ? 'Gặp' : 'Nói chuyện với'} {near.name}</button>;
  const to = talk.goto;
  return <section class="talk" aria-label={`Trò chuyện với ${talk.name}`}><button class="close" aria-label="Kết thúc trò chuyện" onClick={() => game.ask('bye')}>×</button><h3>{talk.name}</h3><p aria-live="polite">{talk.text}</p>
    {to && <button class="primary" onClick={() => { game.guide(to); game.emitTarget(to); game.ask('bye'); }}>Chỉ đường tới đó</button>}
    <div class="topics">{talk.topics.map(t => <button key={t.id} onClick={() => game.ask(t.id)}>{t.label}</button>)}</div></section>;
}
