import { useState } from 'preact/hooks';
import type { CourtMode } from '../../football/place';
import type { Football } from '../../football/session';
import type { Inner } from './page';
import { Pick } from './parts';
import { WaitingRoom } from './room';
import { clockOf, hourOf, MODE_WORDS } from './words';

/** Choosing a kind of game and a pitch; or the room one is already in. */
export function Play(p: Inner & { f: Football }) {
  const { f, info, here } = p, [mode, setMode] = useState<CourtMode>('ai'), [pitch, setPitch] = useState(() => { const mine = f.courts.findIndex(c => c.rented?.key === p.id); return mine >= 0 ? mine : p.pitch ?? 0; }); if (f.room) return <WaitingRoom {...p} room={f.room} />; const court = f.courts[pitch], busy = court && court.state !== 'free' && court.state !== 'show', rented = busy ? null : court?.rented, others = !!rented && rented.key !== p.id;
  return <><dl class="career"><div><dt>Trận</dt><dd>{info.total.matches}</dd></div><div><dt>Thắng</dt><dd>{info.total.won}</dd></div><div><dt>Bàn</dt><dd>{info.total.goals}</dd></div><div><dt>Kiến tạo</dt><dd>{info.total.assists}</dd></div><div><dt>Cứu thua</dt><dd>{info.total.saves}</dd></div><div><dt>Xuất sắc</dt><dd>{info.total.best}</dd></div></dl>
    <h3>Kiểu chơi</h3><ul class="modes">{(Object.keys(MODE_WORDS) as CourtMode[]).map(m => <li key={m}><button aria-pressed={mode === m} onClick={() => setMode(m)}><b>{MODE_WORDS[m][0]}</b><small>{MODE_WORDS[m][1]}</small></button></li>)}</ul>
    <h3>Chọn sân</h3><Pick label="Sân" value={pitch} of={f.courts.map(c => [c.id, `Sân ${c.id + 1}`] as const)} onPick={setPitch} />
    {court && <p class={busy || others ? 'court busy' : 'court'}><i />{rented ? others ? `${rented.name} thuê sân đến ${hourOf(rented.until)}. Hãy chọn sân khác hoặc đặt giờ sau.` : `Bạn đang thuê sân đến ${hourOf(rented.until)}.` : court.state === 'free' ? 'Đang trống.' : court.state === 'show' ? 'Hàng xóm đang đá giao lưu, họ sẽ nhường sân ngay khi bạn vào.' : `${court.host ?? 'Có người'} đang giữ sân: ${court.mode ? MODE_WORDS[court.mode][0].toLowerCase() : 'trận đấu'}, ${court.players} người${court.score ? `, ${court.score[0]} : ${court.score[1]}` : ''}${court.state === 'play' && court.mode !== 'free' && court.mode !== 'training' ? `, còn ${clockOf(court.left)}` : ''}.`}</p>}
    <div class="row">{busy ? <button class="primary" disabled={!here || !court.open} onClick={() => f.join(pitch)}>{court.open ? 'Xin vào cùng' : 'Phòng riêng'}</button> : <button class="primary" disabled={!here || others} onClick={() => f.open(pitch, mode)}>Lập phòng</button>}<button onClick={() => p.onTab('rent')}>Thuê theo giờ</button></div><small>Chưa thuê sân thì đá trận nhanh 3 phút, miễn phí. Thuê sân để đá tới 15 phút mỗi trận và giữ sân cho riêng mình.</small></>;
}
