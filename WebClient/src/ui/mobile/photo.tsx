import { useEffect, useState } from 'preact/hooks';
import { FILTERS } from '../../game/filters';
import type { Game } from '../../game/game';
import { EMOTES } from '../labels';
import { Icon } from './icons';

/** The camera: the whole screen is the picture; filters show at once and end up in the saved file. */
export function PhotoMode({ game, onClose }: { game: Game; onClose: () => void }) {
  const [filter, setFilter] = useState(FILTERS[0]), [thirds, setThirds] = useState(false), [shot, setShot] = useState<{ url: string; file: File } | null>(null), [flash, setFlash] = useState(0), [note, setNote] = useState('');
  useEffect(() => { game.posing = true; return () => { game.posing = false; }; }, []); useEffect(() => { const c = game.renderer.domElement.style; c.filter = filter.matrix ? 'url(#photo-filter)' : ''; return () => { c.filter = ''; }; }, [filter]); useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);
  const take = async () => { setNote(''); setFlash(n => n + 1); game.sound.shutter(); try { const blob = await game.photo(filter.matrix), stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'); setShot({ url: URL.createObjectURL(blob), file: new File([blob], `nova-city-${stamp}.jpg`, { type: 'image/jpeg' }) }); } catch { setNote('Chưa chụp được. Hãy thử lại.'); } };
  const share = shot && navigator.canShare?.({ files: [shot.file] }) ? () => void navigator.share({ files: [shot.file], title: 'NOVA CITY' }).catch(() => {}) : null;
  return <div class="photo"><svg class="none" aria-hidden="true"><filter id="photo-filter" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values={(filter.matrix ?? []).join(' ')} /></filter></svg>{thirds && <div class="thirds" aria-hidden="true" />}{flash > 0 && <div class="flash" key={flash} aria-hidden="true" />}
    {shot ? <section class="plate print" aria-label="Ảnh vừa chụp"><img src={shot.url} alt="Ảnh vừa chụp" /><div class="row"><a class="primary" href={shot.url} download={shot.file.name}>Lưu ảnh</a>{share && <button onClick={share}>Chia sẻ</button>}<button onClick={() => setShot(null)}>Chụp tiếp</button></div></section>
      : <><button class="round leave" aria-label="Thoát chụp ảnh" onClick={onClose}><Icon name="close" /></button>{note && <p class="plate" role="alert">{note}</p>}<div class="shelf"><div class="strip" role="radiogroup" aria-label="Bộ lọc màu">{FILTERS.map(f => <button key={f.id} role="radio" aria-checked={f === filter} onClick={() => setFilter(f)}>{f.name}</button>)}</div><div class="strip" aria-label="Dáng đứng">{EMOTES.map(([k, n]) => <button key={k} onClick={() => game.playEmote(k)}>{n}</button>)}</div>
        <div class="shutter"><button class="round" aria-label="Lưới bố cục" aria-pressed={thirds} onClick={() => setThirds(!thirds)}><Icon name="grid" /></button><button class="trigger" aria-label="Chụp" onClick={() => void take()} /><button class="round" aria-label="Xoay về mặt nhân vật" onClick={() => game.zoomTo(1.7)}><Icon name="person" /></button></div></div></>}</div>;
}
