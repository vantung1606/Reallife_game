import { useEffect, useState } from 'preact/hooks';
import type { Badminton } from '../../badminton/session';
import type { Game } from '../../game/game';
/** The badminton courts as they are now; the page is drawn again when something about them changes. */
export function useBadminton(game: Game): Badminton | null { const [, tick] = useState(0); useEffect(() => game.on('badminton', () => tick(n => n + 1)), []); return game.badminton; }
export const LEVELS = ['Dễ', 'Vừa', 'Khó'];
export const seenTips = () => { try { return !!localStorage.getItem('realm.badminton.tips'); } catch { return true; } };
export const keepTips = (seen: boolean) => { try { if (seen) localStorage.setItem('realm.badminton.tips', '1'); else localStorage.removeItem('realm.badminton.tips'); } catch { /* shown again next time */ } };
