import type { CourtMode } from '../../football/place';

export const MODE_WORDS: Record<CourtMode, [name: string, about: string]> = {
  ai: ['Đá với máy', 'Vào sân ngay.'], friendly: ['Đá với bạn bè', 'Mở phòng rồi mời bạn.'], pvp: ['Đấu với người', 'Mỗi đội có ít nhất một người chơi thật.'],
  training: ['Luyện tập', 'Tập sút với một thủ môn, không tính giờ.'], free: ['Đá tự do', 'Cả nhóm chuyền và sút thoải mái trên sân.']
};
export const LEVELS = ['Dễ', 'Vừa', 'Khó'] as const;
export const KINDS: [string, string, string[]][] = [['ball', 'Bóng', ['ball']], ['cloth', 'Quần áo', ['shirt', 'keeper', 'bib', 'shorts', 'socks']], ['boots', 'Giày', ['boots']], ['more', 'Phụ kiện', ['gloves', 'band', 'wrist', 'bottle', 'bag']]];
/** Minutes and seconds of a match. */
export const clockOf = (seconds: number) => { const s = Math.max(0, Math.ceil(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const hourOf = (at: string | Date) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
export const dayOf = (at: string | Date, now = new Date()) => { const d = new Date(at), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5); return days === 0 ? 'hôm nay' : days === 1 ? 'ngày mai' : days === -1 ? 'hôm qua' : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }); };
