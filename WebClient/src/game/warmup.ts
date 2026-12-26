import { Group, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { CAST } from '../character/cast';
import { Character, type CharacterLook } from '../character/character';
import type { CharacterPack } from '../character/pack';

/**
 * Prepares the graphics programs for people while the loading bar is still shown. Without this the picture stops for up to
 * a second when the first person walks into view. The people stay in memory: their programs live only as long as they do.
 */
export async function warmUp(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, pack: CharacterPack): Promise<() => void> {
  const group = new Group(), pause = () => new Promise(r => setTimeout(r)), looks: [CharacterLook, 'high' | 'low'][] = [[CAST[0], 'high'], [CAST[0], 'low'], [CAST[3], 'high'], [CAST[3], 'low'], [{ ...CAST[4], items: [...CAST[4].items, 'hat_fedora'] }, 'low']];
  for (const [i, [look, detail]] of looks.entries()) { const c = new Character(pack, detail); await c.setLook(look); c.object.position.set((i - 2) * 1.2, -1, -6); group.add(c.object); await pause(); }
  await renderer.compileAsync(group, camera, scene);
  // One real picture with them in it, which also prepares their shadows and sends their textures to the graphics card.
  camera.add(group); scene.add(camera);
  return () => { camera.remove(group); scene.remove(camera); };
}
