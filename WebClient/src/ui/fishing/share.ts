import type { Game } from '../../game/game';
import { heavyText, longText, RARITY } from './words';

export interface Trophy { code: string; name: string; rarity: number; mm: number; g: number }
const picture = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
/** A card with the catch on it, as a file to keep or to send to friends. */
export async function trophyCard(game: Game, t: Trophy, angler: string): Promise<File> {
  const fish = await picture(await game.fishPicture(t.code, false, true)), c = document.createElement('canvas'), W = c.width = 900, H = c.height = 1120, o = c.getContext('2d')!; await document.fonts.ready;
  const sky = o.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#bfe8ea'); sky.addColorStop(1, '#fff1cd'); o.fillStyle = sky; o.fillRect(0, 0, W, H); o.fillStyle = '#fff8e9'; o.beginPath(); o.roundRect(50, 50, W - 100, H - 100, 56); o.fill(); o.save(); o.beginPath(); o.roundRect(90, 90, W - 180, 620, 40); o.clip(); o.fillStyle = '#dff1ec'; o.fillRect(90, 90, W - 180, 620); o.drawImage(fish, W / 2 - 330, 70, 660, 660); o.restore();
  const line = (text: string, y: number, font: string, color: string) => { o.font = font; o.fillStyle = color; o.textAlign = 'center'; o.fillText(text, W / 2, y, W - 160); }; const title = "'Baloo 2 Variable', 'Be Vietnam Pro', sans-serif", plain = "'Be Vietnam Pro', sans-serif";
  line('★'.repeat(t.rarity), 782, `44px ${plain}`, '#f0a81e'); line(t.name, 858, `800 78px ${title}`, '#573a26'); line(`${longText(t.mm)}, nặng ${heavyText(t.g)}`, 920, `600 42px ${plain}`, '#573a26'); line(`${RARITY[t.rarity]}. ${angler} câu được ở Nova City`, 976, `500 30px ${plain}`, '#86674c');
  const blob = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/png')); if (!blob) throw new Error('Chưa vẽ được ảnh.'); return new File([blob], `nova-city-${t.code}.png`, { type: 'image/png' });
}
/** Hands the card to the phone's own share sheet, or saves it where there is none. */
export async function shareTrophy(game: Game, t: Trophy, angler: string): Promise<string> {
  const file = await trophyCard(game, t, angler); if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Nova City', text: `${t.name} dài ${longText(t.mm)}, nặng ${heavyText(t.g)}` }); return 'Đã gửi ảnh.'; } catch (e) { if ((e as Error).name === 'AbortError') return ''; } }
  const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000); return 'Đã lưu ảnh vào máy.';
}
