import { useEffect, useState } from 'preact/hooks';
import type { Cards } from '../../cards/session';
import type { Game } from '../../game/game';
import '../football/football.css';
import { FindRoom } from '../room-code';

/** The card tables as they are now; drawn again when something about them changes. */
export function useCards(game: Game): Cards { const [, tick] = useState(0); useEffect(() => game.on('cards', () => tick(n => n + 1)), []); return game.cards; }

/** Where a game of cards begins: against the computer at once, or a table for friends. */
export function CardsPage({ game, onClose }: { game: Game; onClose: () => void }) {
  const c = useCards(game), rooms = c.rooms.filter(r => !r.full && r.id !== c.room?.id).sort((a, b) => +b.open - +a.open || +a.playing - +b.playing || b.id - a.id).slice(0, 60); useEffect(() => { if (c.room && !c.small) onClose(); }, [c.room?.id]);
  if (c.room) return <><h3>Bạn đang ngồi ở một bàn</h3><div class="row"><button class="primary" onClick={() => { c.show(true); onClose(); }}>Về bàn</button><button onClick={() => c.leave()}>Rời bàn</button></div></>;
  return <div class="football cards-page"><div class="starts"><button class="start ai" onClick={() => c.open(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14v10H5zM12 8V4M9 12.500h.01M15 12.500h.01M9.500 16h5" /></svg><b>Đánh với máy</b><small>Chia bài ngay.</small></button><button class="start friendly" onClick={() => c.open(false)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a2.600 2.600 0 1 0 0-5.200M3 19c0-3.200 2.400-5 5.500-5s5.500 1.800 5.500 5M16.500 14c2.600 0 4.500 1.600 4.500 4.500" /></svg><b>Đánh với bạn</b><small>Mở phòng, có mã riêng.</small></button></div>
    <button class="quick-room" onClick={() => c.quick()}>Vào nhanh một bàn bất kỳ</button><FindRoom onFind={q => c.code(q)} />
    <h3>Phòng đang có{rooms.length > 0 && ` (${rooms.length})`}</h3>{rooms.length > 0 ? <ul class="rows live-rooms">{rooms.map(r => <li key={r.id}><span><b>{r.host}</b><small>{r.code ? `Mã ${r.code}, ` : 'Đã khóa, cần mã. '}{r.players}/4 người, {r.stake ? `cược ${r.stake} chip` : 'chơi vui'}{r.playing ? ', đang đánh' : ''}</small></span>{r.open && <button class="primary" onClick={() => c.join(r.id)}>Vào</button>}</li>)}</ul> : <p>Chưa có phòng nào. Bấm Vào nhanh để mở phòng, người khác sẽ thấy và vào.</p>}
    <details class="setup"><summary>Luật chơi</summary><ul class="tips"><li>Tiến lên miền Nam, 2 đến 4 người, mỗi người 13 lá. Lớn nhất là 2 (heo), nhỏ nhất là 3. Cùng số thì cơ, rô, chuồn, bích.</li><li>Đánh lá lẻ, đôi, sám, sảnh từ 3 lá, đôi thông. Người sau phải đánh cùng kiểu và lớn hơn, không thì bỏ lượt.</li><li>Ba đôi thông chặt một heo. Tứ quý chặt một heo, đôi heo. Bốn đôi thông chặt được cả tứ quý, và chặt được khi chưa tới lượt.</li><li>Chưa đánh lá nào mà có người hết bài là cóng. Còn heo cuối ván thì bị trừ điểm.</li><li>Có thể cược bằng chip: mỗi ngày tặng 1.000 chip, dùng chung với casino. Chip không mua bằng RC và không đổi ra RC. Thua nhiều nhất 10 điểm mỗi ván.</li></ul></details></div>;
}
