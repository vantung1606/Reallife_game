import { useEffect, useRef } from 'preact/hooks';
import type { CourtMode } from '../../football/place';
import type { Football } from '../../football/session';
import type { Inner } from './page';
import { WaitingRoom } from './room';
import { clockOf, MODE_WORDS } from './words';

/** One press plays: against the computer at once, or a room to ask friends into. Nobody chooses a pitch: the server takes one that is free. */
export function Play(p: Inner & { f: Football; onWay: () => void }) {
  const { f, here } = p, quick = useRef(false); useEffect(() => { if (f.room && quick.current) { quick.current = false; f.start(); p.onClose(); } }, [f.room]);
  if (f.room) return <WaitingRoom {...p} room={f.room} />; const rooms = f.courts.filter(c => c.state !== 'free' && c.state !== 'show'), full = rooms.length >= f.courts.length;
  const begin = (mode: CourtMode) => { if (!here) return p.onWay(); quick.current = mode !== 'friendly'; f.open(p.pitch ?? 0, mode); }, big = (mode: CourtMode, icon: string) => <button class={`start ${mode}`} disabled={full} onClick={() => begin(mode)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg><b>{MODE_WORDS[mode][0]}</b><small>{MODE_WORDS[mode][1]}</small></button>;
  return <>{rooms.length > 0 && <ul class="rows live-rooms">{rooms.map(c => <li key={c.id}><span><b>{c.host ?? 'Có người'}</b><small>{c.mode ? MODE_WORDS[c.mode][0] : 'Trận đấu'}, {c.players} người{c.score ? `, ${c.score[0]} : ${c.score[1]}` : ''}{c.state === 'play' && c.mode !== 'free' && c.mode !== 'training' ? `, còn ${clockOf(c.left)}` : ''}</small></span>{c.open ? <button class="primary" onClick={() => (here ? f.join(c.id) : p.onWay())}>Vào chung</button> : <small>Phòng riêng</small>}</li>)}</ul>}
    <div class="starts">{big('ai', 'M5 8h14v10H5zM12 8V4M9 12.5h.01M15 12.5h.01M9.5 16h5')}{big('friendly', 'M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a2.6 2.6 0 1 0 0-5.200M3 19c0-3.200 2.400-5 5.500-5s5.500 1.800 5.500 5M16.500 14c2.600 0 4.500 1.600 4.500 4.500')}</div>
    <div class="row more-starts"><button disabled={full} onClick={() => begin('training')}>Tập sút</button><button disabled={full} onClick={() => begin('free')}>Đá tự do</button></div>
    {full && <p class="note">Các sân đang có người đá. Vào chung một phòng ở trên, hoặc chờ trận xong.</p>}</>;
}
