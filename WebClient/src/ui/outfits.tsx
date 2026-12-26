import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiError, money, type Api, type OutfitForSale } from '../net/api';
import { Gem } from './gems';

/** Work clothes and suits, paid for with the city's money or with diamonds. */
export function OutfitShop({ api, id, onBought }: { api: Api; id: string; onBought: (code: string) => void }) {
  const [list, setList] = useState<OutfitForSale[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false), key = useRef(crypto.randomUUID()), load = () => api.outfitShop(id).then(setList, e => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  const buy = async (o: OutfitForSale, withGems: boolean) => {
    setBusy(true); setError(''); try { await api.buyOutfit(id, o.code, withGems, withGems ? o.gems : o.price, key.current); key.current = crypto.randomUUID(); onBought(o.code); await load(); }
    catch (e) { setError((e as Error).message); if (!(e instanceof ApiError && e.status === 0)) key.current = crypto.randomUUID(); } setBusy(false);
  };
  if (!list.length) return error ? <p class="error" role="alert">{error}</p> : null;
  return <section class="tailor"><h3>Mua thêm</h3>{error && <p class="error" role="alert">{error}</p>}<ul>{list.map(o => <li key={o.code}><img src={`/assets/people/small/${o.code.slice(4)}_fit.webp`} width={48} height={84} alt="" loading="lazy" /><b>{o.name}</b><span><button disabled={busy} onClick={() => void buy(o, false)}>{money(o.price)}</button><button disabled={busy} aria-label={`${o.gems} kim cương`} onClick={() => void buy(o, true)}>{o.gems} <Gem /></button></span></li>)}</ul></section>;
}
