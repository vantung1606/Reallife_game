import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { Board } from './builder';
import { underLamps } from './night';

/** Names over the shops. All are invented; most of these shops can only be looked at. */
const NAMES = ['Phở Bếp Lửa', 'Cà Phê Sương Sớm', 'Bánh Mì Góc Phố', 'Tiệm Hoa Mây', 'Nhà Thuốc An Tâm', 'Tạp Hóa Cô Ba', 'Cơm Tấm Đầu Ngõ', 'Hiệu Sách Trang', 'May Đo Kim Chỉ', 'Bún Chả Sông Xanh', 'Cắt Tóc Anh Tư', 'Trà Sữa Mưa Hè', 'Điện Máy Bình Minh', 'Giày Dép Bước Vui', 'Quang Học Sáng', 'Gốm Sứ Lò Cũ', 'Chè Bốn Mùa', 'Xe Đạp Vòng Quay', 'Áo Dài Lụa Tơ', 'Mì Quảng Nhà Làm', 'Nội Thất Gỗ Ấm', 'Hải Sản Bến Thuyền', 'Ảnh Viện Khoảnh Khắc', 'Giấy Bút Học Trò'];
/** The round letters of the game, on every board in the city. City.create waits for them. */
export const LETTERS = '"Baloo 2 Variable", "Be Vietnam Pro", sans-serif';
const W = 512, H = 72, COLUMNS = 2, ROWS = Math.ceil(NAMES.length / COLUMNS), FONTS = [`700 50px ${LETTERS}`, '600 42px "Be Vietnam Pro", sans-serif', `600 50px ${LETTERS}`];
let shared: MeshStandardMaterial | null = null; const widths: number[] = [];
function material(): MeshStandardMaterial {
  if (shared) return shared;
  const c = document.createElement('canvas'); c.width = W * COLUMNS; c.height = H * ROWS; const g = c.getContext('2d')!; g.textBaseline = 'middle'; g.textAlign = 'center';
  NAMES.forEach((name, i) => { const x = (i % COLUMNS + 0.5) * W, y = (Math.floor(i / COLUMNS) + 0.5) * H; g.font = FONTS[i % FONTS.length]; g.fillStyle = ['#fffaf0', '#ffe9b8', '#ffffff', '#f6f1dc'][i % 4]; g.fillText(name, x, y + 2); widths[i] = Math.min(W, g.measureText(name).width + 16); });
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return shared = underLamps(new MeshStandardMaterial({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0, alphaTest: 0.35, alphaToCoverage: true, roughness: 0.55 }));
}
/** Lettering lights up after dark. */
export function lightSigns(night: number) { if (shared) shared.emissiveIntensity = night * 0.9; }
/** A wooden board with one name on it, as high as h; it lights up when its emissiveIntensity is raised. */
export function nameBoard(text: string, h: number, look: { rim: string; plate: string; ink: string } = { rim: '#fff1d8', plate: '#9a6240', ink: '#fff6e2' }): Mesh {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = `700 72px ${LETTERS}`; g.font = font; const width = Math.ceil(g.measureText(text).width) + 92; c.width = width; c.height = 112;
  for (const [color, edge] of [[look.rim, 1], [look.plate, 8]] as const) { g.fillStyle = color; g.beginPath(); g.roundRect(edge, edge, width - edge * 2, 112 - edge * 2, 52 - edge); g.fill(); } g.font = font; g.fillStyle = look.ink; g.textBaseline = 'middle'; g.fillText(text, 46, 62);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4; const mesh = new Mesh(new PlaneGeometry(h * width / 112, h), underLamps(new MeshStandardMaterial({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0, alphaTest: 0.4, alphaToCoverage: true, roughness: 0.6 }))); mesh.geometry.computeBoundingBox(); return mesh;
}
/** Letters of neon on a dark plate, which shine by day and by night. */
export function neonBoard(text: string, h: number): Mesh {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = `700 96px ${LETTERS}`; g.font = font; const width = Math.ceil(g.measureText(text).width) + 110; c.width = width; c.height = 168; g.fillStyle = '#2b2145'; g.beginPath(); g.roundRect(4, 4, width - 8, 160, 60); g.fill(); g.strokeStyle = '#5fe3ff'; g.lineWidth = 6; g.shadowColor = '#5fe3ff'; g.shadowBlur = 14; g.beginPath(); g.roundRect(13, 13, width - 26, 142, 52); g.stroke();
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff4fa3'; for (const [blur, color] of [[26, '#ff6fb5'], [10, '#ffe3f2']] as const) { g.shadowBlur = blur; g.fillStyle = color; g.fillText(text, width / 2, 92); }
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4; const mesh = new Mesh(new PlaneGeometry(h * width / 168, h), new MeshBasicMaterial({ map, alphaTest: 0.4 })); mesh.geometry.computeBoundingBox(); return mesh;
}
/** The board over the gate of a player's house: the address in small letters, the name of the owner in large ones. */
export function ownerBoard(owner: string, address: string, wide: number, high: number): Mesh {
  const W1 = 896, H1 = Math.round(W1 * high / wide), c = document.createElement('canvas'); c.width = W1; c.height = H1; const g = c.getContext('2d')!; const fit = (text: string, size: number, room: number) => { do g.font = `700 ${size}px ${LETTERS}`; while (g.measureText(text).width > room && --size > 30); return text; };
  for (const [color, edge] of [['#fff1d8', 2], ['#b9794a', 14], ['#fff8e8', 22]] as const) { g.fillStyle = color; g.beginPath(); g.roundRect(edge, edge, W1 - edge * 2, H1 - edge * 2, 54 - edge); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#9a6240'; g.fillText(fit(address, 58, W1 - 120), W1 / 2, H1 * 0.27); g.fillStyle = '#5a3a26'; g.font = `700 104px ${LETTERS}`; const whole = `Nhà của ${owner}`; g.fillText(fit(g.measureText(whole).width > (W1 - 84) * 1.35 ? owner : whole, 104, W1 - 84), W1 / 2, H1 * 0.65);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4; const mesh = new Mesh(new PlaneGeometry(wide, high), underLamps(new MeshStandardMaterial({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0, alphaTest: 0.4, alphaToCoverage: true, roughness: 0.6 }))); mesh.geometry.computeBoundingBox(); return mesh;
}
export function signMesh(boards: readonly Board[]): Mesh {
  const m = material(), p: number[] = [], n: number[] = [], uv: number[] = [], index: number[] = [];
  // Steps of five visit every name once before any repeats.
  boards.forEach((b, k) => {
    const id = (boards[0].name + k * 5) % NAMES.length, tall = Math.min(b.height * 1.25, b.width * H / widths[id]), wide = tall * widths[id] / H, u = (id % COLUMNS + 0.5) / COLUMNS, half = widths[id] / W / COLUMNS / 2, v = 1 - (Math.floor(id / COLUMNS) + 0.5) / ROWS;
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(b.at[0] + b.ux * a * wide / 2, b.at[1] + c * tall / 2, b.at[2] + b.uz * a * wide / 2); n.push(-b.uz, 0, b.ux); uv.push(u + a * half, v + c * 0.5 / ROWS); }
    const f = k * 4; index.push(f, f + 1, f + 2, f, f + 2, f + 3);
  });
  const g = new BufferGeometry(); for (const [name, list, size] of [['position', p, 3], ['normal', n, 3], ['uv', uv, 2]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), size)); g.setIndex(index); return new Mesh(g, m);
}
