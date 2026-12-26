/** Colour matrices of the camera's filters, 4 rows of 5 as in SVG's feColorMatrix, so the view and the saved picture agree. */
export type Matrix = readonly number[];
const LUMA = [0.2126, 0.7152, 0.0722];
/** 1 leaves colours as they are, 0 is grey, more is stronger. */
const saturate = (s: number): Matrix => [0, 1, 2].flatMap(r => [...[0, 1, 2].map(c => LUMA[c] * (1 - s) + (r === c ? s : 0)), 0, 0]).concat([0, 0, 0, 1, 0]);
export const FILTERS: readonly { id: string; name: string; matrix: Matrix | null }[] = [
  { id: 'none', name: 'Gốc', matrix: null }, { id: 'warm', name: 'Nắng ấm', matrix: [1.1, 0.02, 0, 0, 0.02, 0.01, 1.02, 0, 0, 0.005, 0, 0, 0.86, 0, 0, 0, 0, 0, 1, 0] }, { id: 'cool', name: 'Sương sớm', matrix: [0.9, 0, 0.02, 0, 0, 0, 1, 0.02, 0, 0.01, 0, 0.02, 1.1, 0, 0.03, 0, 0, 0, 1, 0] },
  { id: 'vivid', name: 'Rực rỡ', matrix: saturate(1.45) }, { id: 'film', name: 'Phim cũ', matrix: [0.72, 0.24, 0.06, 0, 0.05, 0.18, 0.7, 0.08, 0, 0.035, 0.14, 0.2, 0.52, 0, 0.03, 0, 0, 0, 1, 0] }, { id: 'mono', name: 'Đen trắng', matrix: saturate(0) }
];
/** Applies a filter to the pixels of a picture. */
export function applyFilter(data: Uint8ClampedArray, m: Matrix) { for (let i = 0; i < data.length; i += 4) { const r = data[i], g = data[i + 1], b = data[i + 2]; for (let k = 0; k < 3; k++) data[i + k] = m[k * 5] * r + m[k * 5 + 1] * g + m[k * 5 + 2] * b + m[k * 5 + 4] * 255; } }
