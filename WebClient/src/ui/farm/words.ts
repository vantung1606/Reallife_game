import type { PlantView } from '../../farm/plant';
/** What people see of a plant at each of its eight stages. */
export const STAGE_NAMES = ['Hạt vừa gieo', 'Nảy mầm', 'Cây non', 'Đang lớn', 'Ra hoa', 'Kết quả non', 'Sắp chín', 'Chín, thu hoạch được'];
export const stageName = (v: PlantView) => (v.crop.family === 'rau' && v.stage === 5 && !['ca_chua', 'dua_leo'].includes(v.crop.code) ? 'Xanh tốt' : STAGE_NAMES[v.stage]);
export const RARITY = ['', 'Phổ biến', 'Khá', 'Hiếm', 'Rất hiếm', 'Quý'];
export const QUALITY = ['', 'Thường', 'Tốt', 'Hảo hạng'];
export const FAMILIES: Record<string, string> = { rau: 'Rau củ', qua: 'Cây ăn quả', congnghiep: 'Cây công nghiệp', quy: 'Cây quý hiếm' };
export const LOG: Record<string, string> = { land_grant: 'Nhận đất', land_buy: 'Mua đất', land_sell: 'Bán đất', seed_buy: 'Mua vật tư', harvest: 'Thu hoạch', sale: 'Bán nông sản', build: 'Xây dựng', scrap: 'Tháo dỡ', quest: 'Nhiệm vụ', level: 'Lên cấp' };
/** A length of time in the words people use. */
export function lasting(seconds: number): string { if (seconds < 60) return `${Math.max(1, Math.ceil(seconds))} giây`; const m = Math.ceil(seconds / 60); if (m < 60) return `${m} phút`; const h = Math.floor(m / 60); return h < 24 ? `${h} giờ${m % 60 ? ` ${m % 60} phút` : ''}` : `${Math.floor(h / 24)} ngày${h % 24 ? ` ${h % 24} giờ` : ''}`; }
/** What a plant needs, in a few words. */
export const wants = (v: PlantView) => (v.ripe ? 'Chín rồi, thu hoạch thôi' : v.bugs ? 'Có sâu, cần trừ sâu' : v.weeds ? 'Có cỏ dại, cần làm cỏ' : v.moist <= 0 ? 'Đất khô, cần tưới' : v.thirsty ? 'Nên tưới thêm' : 'Đang lớn khỏe');
export const itemName = (code: string, crops: readonly { code: string; name: string }[], rest: readonly { code?: string; kind?: string; name: string }[]) => (code.startsWith('seed:') ? `Hạt ${crops.find(c => c.code === code.slice(5))?.name.toLowerCase() ?? ''}` : rest.find(r => (r.code ?? r.kind) === code)?.name ?? code);
