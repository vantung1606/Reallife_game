import { CanvasTexture, SRGBColorSpace, Texture } from 'three';
import { load } from '../net/files';
import type { CharacterPack } from './pack';
import type { Appearance, Gender } from './shape';

const BASE = '/assets/characters/', images = new Map<string, Promise<HTMLImageElement>>(), textures = new Map<string, Texture>();
const image = (name: string) => { let p = images.get(name); if (!p) { const i = new Image(); i.src = `${BASE}${name}.webp`; images.set(name, p = i.decode().then(() => i)); p.catch(() => images.delete(name)); } return p; };

/** Unpacks a picture beside the main thread, so that sending it to the graphics card does not stop the game. */
async function unpack(name: string, t: Texture): Promise<void> {
  try { const r = await load(`${BASE}${name}.webp`); t.image = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t.flipY = false; }
  catch { t.image = await image(name); }   // browsers without these options
  t.needsUpdate = true;
}
export function sharedTexture(name: string, color = true): Texture {
  let t = textures.get(name);
  if (!t) { t = new Texture(); const fetchIt = (again: number) => { unpack(name, t!).catch(e => { console.error('Could not load the picture', name, e); if (again) setTimeout(() => fetchIt(again - 1), 15000); }); }; fetchIt(8); if (color) t.colorSpace = SRGBColorSpace; t.anisotropy = 4; textures.set(name, t); }
  return t;
}

/** Texture-space points of body vertices inside a region, used to paint freckles and facial hair. */
function region(pack: CharacterPack, inside: (x: number, y: number, z: number) => boolean): [number, number][] {
  const p = pack.view<Float32Array>(pack.info.genders.male.base), rise = pack.info.faceRise, out: [number, number][] = [];
  pack.body.source.forEach((v, i) => { if (inside(p[v * 3], p[v * 3 + 1] - rise, p[v * 3 + 2])) out.push([pack.body.uv[i * 2], 1 - pack.body.uv[i * 2 + 1]]); });
  return out;
}

export async function paintSkin(pack: CharacterPack, gender: Gender, a: Appearance, size: number, hair?: { scalp: Uint16Array; color: string }): Promise<CanvasTexture> {
  const g = gender === 'male' ? 'male' : 'female', tone = a['skin.tone'] ?? 0.4, age = a['skin.ageing'] ?? 0;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const tones = ['caucasian', 'asian', 'african'], at = tone * 2, lower = Math.min(1, Math.floor(at)), mix = at - lower;
  const layer = async (era: string, alpha: number) => {
    if (alpha <= 0.01) return;
    const [first, second] = await Promise.all([lower, lower + 1].map((t, i) => ((i ? mix : 1 - mix) > 0.01 ? image(`skin_${g}_${era}_${tones[t]}`) : null)));
    if (first) { c.globalAlpha = alpha; c.drawImage(first, 0, 0, size, size); }
    if (second) { c.globalAlpha = alpha * (first ? mix : 1); c.drawImage(second, 0, 0, size, size); }
  };
  await layer('young', 1); await layer('middleage', Math.min(1, age * 2)); await layer('old', Math.max(0, age * 2 - 1));
  const under = a['skin.undertone'] ?? 0;
  if (Math.abs(under) > 0.02) { c.globalAlpha = Math.abs(under) * 0.16; c.globalCompositeOperation = 'soft-light'; c.fillStyle = under > 0 ? '#ff9a3c' : '#ff5c9a'; c.fillRect(0, 0, size, size); c.globalCompositeOperation = 'source-over'; }
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const speckle = (points: [number, number][], count: number, spread: number, draw: (x: number, y: number) => void) => { if (points.length) for (let i = 0; i < count; i++) { const [u, v] = points[Math.floor(random() * points.length)]; draw((u + (random() - 0.5) * spread) * size, (v + (random() - 0.5) * spread) * size); } };
  // Under the hair the scalp takes the hair's colour, fading out at the hairline, so hair does not look like a cap.
  if (hair) {
    const covered = new Set(hair.scalp), small = document.createElement('canvas'), n = small.width = small.height = 160, s = small.getContext('2d')!, { source, uv, lods } = pack.body, index = lods[0]; s.fillStyle = hair.color;
    for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]], inside = t.filter(v => covered.has(source[v])).length; if (!inside) continue; s.globalAlpha = inside / 3; s.beginPath(); for (const v of t) s.lineTo(uv[v * 2] * n, (1 - uv[v * 2 + 1]) * n); s.fill(); }
    // Enlarging a small picture softens the edge of the hairline.
    c.globalAlpha = 0.8; c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, size, size);
  }
  const freckles = a['skin.freckles'] ?? 0;
  if (freckles > 0.02) { c.fillStyle = '#7a4526'; speckle(region(pack, (x, y, z) => y > 7.0 && y < 7.45 && Math.abs(x) < 0.55 && z > 0.9), freckles * 260, 0.012, (x, y) => { c.globalAlpha = 0.12 + random() * 0.25; c.beginPath(); c.arc(x, y, size * (0.0004 + random() * 0.0006), 0, 7); c.fill(); }); }
  const beard = (level: number, points: [number, number][]) => {
    if (level < 1) return;
    c.globalCompositeOperation = 'multiply';
    const count = Math.min(1, points.length / 700);   // small regions need fewer strokes for the same density
    speckle(points, 500 * count, 0.008, (x, y) => { const r = size * 0.011, f = c.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(70,55,48,${0.035 * level})`); f.addColorStop(1, 'rgba(70,55,48,0)'); c.globalAlpha = 1; c.fillStyle = f; c.fillRect(x - r, y - r, r * 2, r * 2); });
    c.globalCompositeOperation = 'source-over'; c.strokeStyle = '#1d1511'; c.lineWidth = Math.max(0.5, size / 3000);
    speckle(points, [0, 5000, 14000, 26000][Math.min(3, level)] * count, 0.014, (x, y) => { c.globalAlpha = 0.1 + level * 0.07; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (random() - 0.5) * size / 600, y + size / (level > 1 ? 600 : 1400)); c.stroke(); });
  };
  if (g === 'male') {
    beard(Math.round(a['hair.beard_style'] ?? 0), region(pack, (x, y, z) => { const side = Math.abs(x); return side < 0.86 && y > 6.35 && z > 1.05 - (y - 6.35) * 1.33 && (y < 6.72 + Math.max(0, side - 0.42) * 1.4 || (side > 0.4 && side < 0.58 && y < 7 && z > 1.1)); }));
    beard(Math.round(a['hair.moustache_style'] ?? 0), region(pack, (x, y, z) => { const side = Math.abs(x); return z > 1.0 && y < 7.13 - side * 0.12 && side < 0.52 && y > (side < 0.34 ? 7.0 : 6.84); }));
  }
  c.globalAlpha = 1;
  const t = new CanvasTexture(canvas); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}
