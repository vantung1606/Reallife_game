import type { BookPage } from '../../net/api';

export const WATERS = { pond: 'ao', lake: 'hồ', river: 'sông', stream: 'suối', sea: 'biển' } as const;
export const RARITY = ['', 'Phổ biến', 'Ít gặp', 'Hiếm', 'Rất hiếm', 'Huyền thoại'];
const SEASONS: Record<string, string> = { spring: 'xuân', summer: 'hè', autumn: 'thu', winter: 'đông' };
const one = (n: number, most = 1) => n.toLocaleString('vi-VN', { maximumFractionDigits: most });
export const longText = (mm: number) => `${one(mm / 10)} cm`;
export const heavyText = (g: number) => (g >= 100_000 ? `${one(g / 1000, 0)} kg` : g >= 1000 ? `${one(g / 1000, 2)} kg` : `${g} g`);
export const hoursText = (p: Pick<BookPage, 'fromHour' | 'toHour'>) => (p.toHour - p.fromHour >= 24 ? 'cả ngày' : `${p.fromHour} giờ đến ${p.toHour} giờ`);
export const seasonText = (s: readonly string[]) => (s.length >= 4 ? 'quanh năm' : `mùa ${s.map(q => SEASONS[q] ?? q).join(', ')}`);
export const waterText = (w: readonly string[]) => w.map(q => WATERS[q as keyof typeof WATERS] ?? q).join(', ');
/** Whether it is looking for food at this hour and in this season. */
export const feedsNow = (p: BookPage, hour: number, season: string) => (p.fromHour < p.toHour ? hour >= p.fromHour && hour < p.toHour : hour >= p.fromHour || hour < p.toHour) && p.seasons.includes(season);
