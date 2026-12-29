import { useEffect, useRef, useState } from 'preact/hooks';
import type { Cards } from '../../cards/session';
import type { Game } from '../../game/game';
import '../football/football.css';
import { Pick } from '../football/parts';
import { FindRoom } from '../room-code';

/** The card tables as they are now; drawn again when something about them changes. */
export function useCards(game: Game): Cards { const [, tick] = useState(0); useEffect(() => game.on('cards', () => tick(n => n + 1)), []); return game.cards; }

const STAKES = [0, 5, 10, 20];
/** The way to a game of cards, step by step: make a room, find one, or play the computer. Whoever has a room sees it first, and how to go back to it or leave it. */
export function CardsPage({ game, onClose }: { game: Game; onClose: () => void }) {
  const c = useCards(game), r = c.room, [view, setView] = useState<'home' | 'make' | 'find'>('home'), [stake, setStake] = useState(10), [bots, setBots] = useState(true), [locked, setLocked] = useState(false), before = useRef(r?.id); useEffect(() => { if (r && r.id !== before.current && !c.small) onClose(); before.current = r?.id; }, [r?.id]);
  const rooms = c.rooms.filter(q => !q.full && q.id !== r?.id).sort((a, b) => +b.open - +a.open || +a.playing - +b.playing || b.id - a.id).slice(0, 60), people = r?.seats.filter(s => !s.bot).length ?? 0;
  const own = r && <section class="own-room" aria-label="Phòng của bạn"><p><b>Bạn đang ở phòng {r.code}</b><small>{people}/4 người, {r.phase === 'wait' ? 'đang chờ' : 'đang đánh'}</small></p><div class="row"><button class="primary" onClick={() => { c.show(true); onClose(); }}>Vào lại phòng</button><button onClick={() => c.leave()}>Rời phòng</button></div></section>;
  const back = <button class="link" onClick={() => setView('home')}>‹ Quay lại</button>;
  if (view === 'make') return <div class="football cards-page">{back}<h3>Tạo phòng mới</h3>{r && <p class="note">Tạo phòng mới thì bạn rời phòng {r.code}.</p>}
    <h4>Cược mỗi điểm</h4><Pick label="Cược mỗi điểm" value={stake} of={STAKES.map(q => [q, q ? `${q} chip` : 'Chơi vui'] as const)} onPick={setStake} />
    <h4>Chỗ trống</h4><Pick label="Chỗ trống" value={bots ? 1 : 0} of={[[1, 'Máy ngồi vào'], [0, 'Chỉ người thật']] as const} onPick={q => setBots(!!q)} />
    <h4>Ai vào được</h4><Pick label="Ai vào được" value={locked ? 1 : 0} of={[[0, 'Ai cũng vào được'], [1, 'Phải có mã phòng']] as const} onPick={q => setLocked(!!q)} />
    <button class="primary make-room" onClick={() => c.open(false, stake, bots, locked)}>Tạo phòng</button></div>;
  if (view === 'find') return <div class="football cards-page">{back}<h3>Vào bằng mã phòng</h3><FindRoom onFind={q => c.code(q)} /><h3>Phòng đang có{rooms.length > 0 && ` (${rooms.length})`}</h3>
    {rooms.length > 0 ? <><button class="quick-room" onClick={() => c.quick()}>Vào nhanh phòng còn chỗ</button><ul class="rows live-rooms">{rooms.map(q => <li key={q.id}><span><b>{q.host}</b><small>{q.code ? `Mã ${q.code}, ` : 'Đã khóa, cần mã. '}{q.players}/4 người, {q.stake ? `cược ${q.stake} chip` : 'chơi vui'}{q.playing ? ', đang đánh' : ''}</small></span>{q.open && <button class="primary" onClick={() => c.join(q.id)}>Vào</button>}</li>)}</ul></> : <><p>Chưa có phòng nào đang chờ.</p><button onClick={() => setView('make')}>Tạo phòng mới</button></>}</div>;
  return <div class="football cards-page">{own}<div class="starts"><button class="start friendly" onClick={() => setView('make')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg><b>Tạo phòng</b><small>Có mã để gửi bạn.</small></button><button class="start is-find" onClick={() => setView('find')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 20 20" /></svg><b>Tìm phòng</b><small>Nhập mã hoặc chọn{rooms.length > 0 ? `, ${rooms.length} phòng` : ''}.</small></button></div>
    <button class="with-bots" onClick={() => c.open(true)}>Đánh với máy ngay</button>
    <details class="setup"><summary>Luật chơi</summary><ul class="tips"><li>Tiến lên miền Nam, 2 đến 4 người, mỗi người 13 lá. Lớn nhất là 2 (heo), nhỏ nhất là 3. Cùng số thì cơ, rô, chuồn, bích.</li><li>Đánh lá lẻ, đôi, sám, sảnh từ 3 lá, đôi thông. Người sau phải đánh cùng kiểu và lớn hơn, không thì bỏ lượt.</li><li>Ba đôi thông chặt một heo. Tứ quý chặt một heo, đôi heo. Bốn đôi thông chặt được cả tứ quý, và chặt được khi chưa tới lượt.</li><li>Chưa đánh lá nào mà có người hết bài là cóng. Còn heo cuối ván thì bị trừ điểm.</li><li>Có thể cược bằng chip: mỗi ngày tặng 1.000 chip, dùng chung với casino. Chip không mua bằng RC và không đổi ra RC. Thua nhiều nhất 10 điểm mỗi ván.</li></ul></details></div>;
}
