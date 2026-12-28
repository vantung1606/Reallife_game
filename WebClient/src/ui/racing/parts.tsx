import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { Dress } from '../../racing/pictures';
import type { Racing } from '../../racing/session';

/** Racing as it is now; the page is drawn again when a room, a race or an invitation changes. */
export function useRacing(game: Game): Racing | null { const [, tick] = useState(0); useEffect(() => game.on('racing', () => tick(n => n + 1)), []); return game.racing; }
/** A picture drawn from the real model. */
export function CarPicture({ game, dress, name }: { game: Game; dress: Dress; name: string }) { const [url, setUrl] = useState(''), key = JSON.stringify(dress); useEffect(() => { let live = true; game.carPicture(dress).then(u => live && setUrl(u), () => {}); return () => { live = false; }; }, [key]); return url ? <img class="car-picture" src={url} alt={name} /> : <span class="car-picture" role="img" aria-label={name} />; }
export const Bar = ({ name, value, most, text }: { name: string; value: number; most: number; text: string }) => <div class="fact"><span>{name}</span><div class="meter"><i style={{ transform: `scaleX(${Math.min(1, value / most)})` }} /></div><b>{text}</b></div>;
export const MODES = { race: ['Đua', 'Ai về đích trước thắng, có thưởng'], drift: ['Drift', 'Trượt càng đẹp điểm càng cao'], time: ['Tính giờ', 'Một mình phá kỷ lục'], free: ['Đua tự do', 'Chạy thoải mái, không tính giờ'] } as const;
export const LEVELS = ['Tập sự', 'Thường', 'Chuyên nghiệp', 'Bậc thầy'];
export const lapTime = (ms: number) => `${Math.floor(ms / 60000)}:${(ms % 60000 / 1000).toFixed(2).padStart(5, '0')}`;
