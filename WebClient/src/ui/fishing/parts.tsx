import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { Api, Fishing } from '../../net/api';
import { RARITY } from './words';

/** A picture of the real model. dark: only the outline of something nobody has caught yet. */
export function Portrait({ game, code, dark = false, large = false, name = '' }: { game: Game; code: string; dark?: boolean; large?: boolean; name?: string }) {
  const [url, setUrl] = useState(''); useEffect(() => { let live = true; void game.fishPicture(code, dark, large).then(u => live && setUrl(u)); return () => { live = false; }; }, [code, dark, large]);
  return url ? <img class="fish-picture" src={url} alt={name} width={large ? 288 : 144} height={large ? 288 : 144} /> : <span class="fish-picture" aria-hidden="true" />;
}
export const Stars = ({ n }: { n: number }) => <span class={`stars r${n}`} aria-label={RARITY[n]}><i>{'★'.repeat(n)}</i>{RARITY[n]}</span>;

/** Tackle, basket and book, kept up to date while the player fishes. */
export function useFishing(game: Game, api: Api, id: string) {
  const [data, setData] = useState<Fishing | null>(null), [error, setError] = useState(''), load = () => api.fishing(id).then(d => { setData(d); setError(''); }, e => setError((e as Error).message));
  useEffect(() => { void load(); return game.on('tackle', () => void load()); }, []);
  useEffect(() => {
    if (!data) return; const { angler } = game, have = (code: string) => data.gear.some(g => g.code === code && g.quantity > 0), bait = data.gear.find(g => g.kind === 'bait' && g.quantity > 0)?.code;
    // Whoever has used up a bait goes on with another one.
    if (!have(angler.choice.rod)) angler.choose({ rod: 'can_truc' }); if (!have(angler.choice.bait) && bait) angler.choose({ bait }); angler.reach = data.gear.find(g => g.code === angler.choice.rod)?.reach ?? 6.5;
  }, [data]);
  return { data, error, load };
}
