// Removes the art project's logo from shirts and dyes them, so garments that share one source texture look different.
// Rectangles are shares of the texture's width and height.
const BLUE_SHIRT = [[0, 0, 1, 0.434], [0.77, 0.56, 1, 0.865], [0.715, 0.56, 0.77, 0.865, 2.7]];   // the last value: how blue a pixel must be, where jeans lie next to a sleeve
export const DYE = {
  female_casualsuit01: { patch: { from: 'female_sportsuit01', at: [0.7, 0.14, 0.88, 0.32] }, areas: BLUE_SHIRT, cloth: [236, 226, 208], trim: [150, 92, 70] },
  female_casualsuit02: { patch: { from: 'female_sportsuit01', at: [0.7, 0.14, 0.88, 0.32] }, areas: BLUE_SHIRT, cloth: [196, 96, 88], trim: [240, 232, 220] },
  female_sportsuit01: { areas: BLUE_SHIRT, cloth: [58, 120, 118], trim: [226, 232, 230] },
  male_casualsuit04: { patch: { shift: 0.115, at: [0.49, 0.1, 0.63, 0.235] }, areas: [[0, 0, 1, 0.395]], cloth: [52, 74, 98], trim: [214, 218, 220] },
  male_casualsuit06: { patch: { shift: 0.13, at: [0.43, 0.11, 0.64, 0.21] }, more: { shift: 0.13, at: [0.18, 0.1, 0.31, 0.18] } }
};
export async function dye(sharp, file, look, find) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { width: W, height: H } = info, out = Buffer.from(data);
  const copy = async p => {
    if (!p) return;
    const source = p.from ? await sharp(find(p.from)).ensureAlpha().resize(W, H).raw().toBuffer() : data, dy = Math.round((p.shift ?? 0) * H);
    for (let y = Math.round(p.at[1] * H); y < p.at[3] * H; y++) source.copy(out, (y * W + Math.round(p.at[0] * W)) * 4, ((y + dy) * W + Math.round(p.at[0] * W)) * 4, ((y + dy) * W + Math.round(p.at[2] * W)) * 4);
  };
  await copy(look.patch); await copy(look.more);
  for (const [x0, y0, x1, y1, least = 1.7] of look.areas ?? []) for (let y = Math.floor(y0 * H); y < y1 * H; y++) for (let x = Math.floor(x0 * W); x < x1 * W; x++) {
    const i = (y * W + x) * 4, r = out[i], g = out[i + 1], b = out[i + 2], blue = b > r * least, orange = r > b * 1.7 && r > 120; if (!blue && !orange) continue;
    const k = blue ? Math.min(1.25, (r + g + b) / 285) : Math.min(1.2, (r + g + b) / 430), c = blue ? look.cloth : look.trim; for (let n = 0; n < 3; n++) out[i + n] = Math.min(255, c[n] * k);
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}
