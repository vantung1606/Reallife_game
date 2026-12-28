// Draws the small pictures for lists of clothes, hair and faces from the real models. Opened by Tools/art/chibi/pictures.mjs, never by players.
import { Box3, type BufferGeometry, Mesh, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { assemble } from '../people/assemble';
import { COLLECTIONS } from '../people/collections';
import { paintOf } from '../people/dress';
import { Character, type CharacterLook } from '../people/character';
import { faceUniforms, personMaterial } from '../people/material';
import { part } from '../people/parts';
import { People } from '../people/people';
import { HAIR, ITEMS } from '../people/wardrobe';
import { lightStudio } from '../studio/light';

const SIZE = 192, FINE = 3, CLOTH = 1.16, renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(SIZE * FINE, SIZE * FINE, false); renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = CLOTH; renderer.setClearColor(0, 0);
const scene = new Scene(), camera = new PerspectiveCamera(18, 1, 0.05, 30), people = await People.load(), person = new Character(people, 'high'); lightStudio(scene, null, 0); renderer.debug.checkShaderErrors = true;
const picture = () => { renderer.render(scene, camera); let from: HTMLCanvasElement = renderer.domElement; for (const s of [SIZE * 1.5, SIZE]) { const c = document.createElement('canvas'); c.width = c.height = s; const o = c.getContext('2d')!; o.imageSmoothingQuality = 'high'; o.drawImage(from, 0, 0, s, s); from = c; } return from.toDataURL('image/webp', 0.86); };
/** Looks at a box from an angle, so that it just fits. */
function look(box: Box3, yaw: number, pitch: number, room = 1.08) {
  const middle = box.getCenter(new Vector3()), way = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); camera.position.copy(middle).addScaledVector(way, 10); camera.lookAt(middle); camera.updateMatrixWorld(true); let most = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9; const v = new Vector3();
  for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } most = Math.max(x1 - x0, y1 - y0) * room; const away = most / 2 / Math.tan(camera.fov * Math.PI / 360) + box.getSize(v).length() * 0.25; camera.position.copy(middle).addScaledVector(way, away); camera.updateMatrixWorld(true);
}
const HOW: Record<string, [yaw: number, pitch: number]> = { top: [0.3, 0.08], bottom: [0.32, 0.06], dress: [0.3, 0.06], footwear: [0.75, 0.42], hat: [0.5, 0.16], glasses: [0.42, 0.1], backpack: [2.7, 0.1], accessory: [0.4, 0.14], jewelry: [0.3, 0.1], watch: [1.1, 0.3] };
async function item(code: string): Promise<string> {
  const i = ITEMS.get(code)!, p = await part(i.of.code, true), g: BufferGeometry = assemble([{ part: p, paints: i.hue.slice(1).map(paintOf) }], 0, new Set(), null), m = personMaterial(faceUniforms()), mesh = new Mesh(g, m), [yaw, pitch] = i.of.code === 'tui_cheo' ? [0.5, 0.08] : i.of.code === 'vong_co' ? [0.2, 0.25] : HOW[i.of.slot]; scene.add(mesh); g.computeBoundingBox(); look(g.boundingBox!, yaw, pitch); const url = picture(); scene.remove(mesh); g.dispose(); m.dispose(); return url;
}
/** hair-N, shape-N, eye-N, lash-N, brow-N, mouth-N. */
async function head(kind: string, n: number): Promise<string> {
  const her = kind !== 'hair' || HAIR[n].of !== 'boy', key = { hair: 'hair.style', shape: 'face.shape', eye: 'face.eye_style', lash: 'face.lash_style', brow: 'face.brow_style', mouth: 'face.mouth_style' }[kind]!, look_: CharacterLook = { gender: her ? 'female' : 'male', items: ['ao_thun-1'], appearance: { 'hair.style': kind === 'hair' ? n : 8, 'hair.dye': 3, 'skin.tone': 0.18, 'skin.blush': kind === 'hair' || kind === 'shape' ? 0.5 : 0.25, 'eyes.iris': 1, 'face.lash_style': kind === 'hair' ? (her ? 1 : 0) : 0, [key]: n } };
  await person.setLook(look_); person.play('idle', 0); person.look = null; person.update(0.3); person.settleFace(); scene.add(person.object); person.object.updateMatrixWorld(true);
  const B = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)); if (kind === 'hair') { const g = (person.object.getObjectByProperty('type', 'SkinnedMesh') as Mesh).geometry, p = g.attributes.position; let low = 0.9; for (let i = 0; i < p.count; i++) if (g.attributes.stuff.getX(i) === 2) low = Math.min(low, p.getY(i)); look(B(-0.33, Math.min(0.96, Math.max(low, 0.62)), -0.28, 0.33, 1.52, 0.28), her ? 0.5 : 0.42, 0.08, 0.98); }
  else if (kind === 'shape') look(B(-0.27, 0.93, -0.1, 0.27, 1.46, 0.2), 0.12, 0, 1.02); else if (kind === 'mouth') look(B(-0.075, 0.96, 0.2, 0.075, 1.09, 0.25), 0, -0.02, 1); else if (kind === 'brow') look(B(0.01, 1.1, 0.2, 0.17, 1.25, 0.25), 0.18, 0, 1); else look(B(0.005, 1.03, 0.2, 0.185, 1.2, 0.25), 0.22, 0, 1);
  // Skin alone, without the sky around it, needs more light than cloth.
  renderer.toneMappingExposure = kind === 'hair' ? 1.32 : 1.62; const url = picture(); renderer.toneMappingExposure = CLOTH; scene.remove(person.object); return url;
}
/** set-code: somebody in a whole VIP collection. */
async function wholeSet(code: string): Promise<string> {
  const c = COLLECTIONS.find(q => q.code === code)!, her = c.of === 'girl' || c.of === 'all' && COLLECTIONS.indexOf(c) % 2 === 1; await person.setLook({ gender: her ? 'female' : 'male', items: [...c.items], appearance: { 'hair.style': her ? [22, 20, 24, 18][COLLECTIONS.indexOf(c) % 4] : [4, 1, 6, 2][COLLECTIONS.indexOf(c) % 4], 'hair.dye': her ? 2 : 1, 'skin.tone': 0.18, 'skin.blush': 0.4, 'face.lash_style': her ? 1 : 0, 'face.eye_style': her ? 0 : 7, 'face.brow_style': her ? 0 : 3 } });
  person.play('idle', 0); person.look = null; person.update(0.3); person.settleFace(); scene.add(person.object); person.object.updateMatrixWorld(true); look(new Box3(new Vector3(-0.3, 0, -0.2), new Vector3(0.3, 1.58, 0.2)), 0.14, 0.03, 1.0); renderer.toneMappingExposure = 1.4; const url = picture(); renderer.toneMappingExposure = CLOTH; scene.remove(person.object); return url;
}
Object.assign(window, { shoot: (name: string) => { if (name.startsWith('set-')) return wholeSet(name.slice(4)); const [, kind, n] = /^(hair|shape|eye|lash|brow|mouth)-(\d+)$/.exec(name) ?? []; return kind ? head(kind, +n) : item(name); }, everything: [...ITEMS.keys(), ...COLLECTIONS.map(c => `set-${c.code}`)] }); document.title = 'ready';
