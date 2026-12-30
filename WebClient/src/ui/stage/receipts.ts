import { useEffect } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { Api, BundleView, Diamonds } from '../../net/api';
import { celebrate, type Prize } from './stage';

const KEY = 'realm.receipts', seen = (): string[] | null => { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) as string[] : null; } catch { return null; } }, told = new Set<string>();
const prizes = (b: BundleView): Prize[] => [...b.wear.map(w => ({ wear: w.code, text: w.name })), ...(b.car ? [{ wear: `ride-${b.car.code}`, text: b.car.name }] : []), ...(b.gems ? [{ art: 'gem' as const, text: `${b.gems} kim cương` }] : [])];
/** Orders that were paid and not celebrated on this device yet. */
export const unseen = (d: Diamonds, known: readonly string[]) => (d.topUp?.orders ?? []).filter(o => o.paidAt && !known.includes(o.code));
/** Celebrates every paid order once: at the moment the bank reports it, or when the player comes back from the app of the bank, which cuts the connection. */
export function useReceipts(game: Game, api: Api, id: string, onPaid: () => void) {
  useEffect(() => {
    let gone = false, busy = false, again = false;
    const look = async () => {
      if (busy) { again = true; return; } busy = true;
      try { const d = await api.diamonds(id); if (gone) return; const known = seen() ?? [], fresh = unseen(d, [...known, ...told]); for (const o of fresh) { told.add(o.code); const b = d.topUp!.bundles.find(q => q.code === o.pack); celebrate(b ? b.name : 'Nạp thành công!', b ? prizes(b) : [{ art: 'gem', text: `${o.gems} kim cương` }]); } if (fresh.length) { try { localStorage.setItem(KEY, JSON.stringify([...known, ...fresh.map(o => o.code)].slice(-40))); } catch { /* told again next time */ } onPaid(); } } catch { /* the next sign asks again */ }
      busy = false; if (again && !gone) { again = false; void look(); }
    };
    const back = () => { if (!document.hidden) void look(); }, off = [game.on('order', () => void look()), game.on('state', s => { if (s === 'online') void look(); })]; document.addEventListener('visibilitychange', back); void look(); return () => { gone = true; off.forEach(f => f()); document.removeEventListener('visibilitychange', back); };
  }, [id]);
}
