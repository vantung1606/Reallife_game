import { SRGBColorSpace, Texture } from 'three';
import { load } from '../net/files';
export const BASE = '/assets/people/';
const textures = new Map<string, { texture: Texture; ready: Promise<void> }>();

/** Unpacks a picture beside the main thread, so that sending it to the graphics card does not stop the game. */
async function unpack(url: string, t: Texture): Promise<void> {
  try { const r = await load(url); t.image = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t.flipY = false; }
  catch { const i = new Image(); i.src = url; await i.decode(); t.image = i; }   // browsers without these options
  t.needsUpdate = true;
}
/** A picture that everybody who needs it shares. Asked for again when it could not be fetched. */
export function sharedPicture(name: string, color = true): { texture: Texture; ready: Promise<void> } {
  let known = textures.get(name); if (known) return known;
  const t = new Texture(); if (color) t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  const again = async (tries: number): Promise<void> => { try { await unpack(`${BASE}${name}.webp`, t); } catch (e) { console.error('Could not load the picture', name, e); if (!tries) throw e; await new Promise(r => setTimeout(r, 15000)); return again(tries - 1); } };
  const ready = again(6); ready.catch(() => textures.delete(name)); textures.set(name, known = { texture: t, ready }); return known;
}
