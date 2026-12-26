// Development page: people of the library side by side for visual checks. Not part of the game build.
// ?who=f01:f04,m01:m02_navy   face:outfit   &clip=walk &t=0.4 &lod=0 &face &r=0.4 &mood=happy &tone=0.6
import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Character } from './character';
import type { Mood } from './face';
import { People } from './library';
import { facesOf, FREE } from './look';
const q = new URLSearchParams(location.search), renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.toneMapping = ACESFilmicToneMapping; document.body.style.margin = '0'; document.body.append(renderer.domElement);
const scene = new Scene(); scene.background = new Color('#9fb0bd'); scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = 0.35;
const sun = new DirectionalLight('#fff1dd', 3); sun.position.set(2, 5, 5); sun.castShadow = true; sun.shadow.camera.left = -8; sun.shadow.camera.right = 8; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; scene.add(sun, new HemisphereLight('#dfeaff', '#6b5f50', 1.2));
const ground = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: '#8a8f8c' })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const people = await People.load();
/** For portraits.mjs: one person at a time in front of a plain wall, either the face or the whole outfit. */
if (q.has('booth')) {
  scene.background = new Color('#dfe5e3'); ground.visible = false; let c: Character | null = null;
  Object.assign(window, { pose: async (id: string, close: boolean) => {
    c?.dispose(); const male = id[0] === 'm', faces = facesOf(people.all, male ? 'm' : 'f'), at = faces.findIndex(m => m.id === id); c = new Character(people, 'high'); await c.setLook({ gender: male ? 'male' : 'female', items: [`fit_${close && !FREE.has(people.model(id).wear!.kind) ? (male ? 'm05' : 'f12') : id}`], appearance: { 'face.person': at < 0 ? 1 : at + 1, 'body.height_cm': 170, 'body.weight_kg': male ? 65 : 59 } });
    c.play('idle', 0); c.update(0.4); c.settleFace(); scene.add(c.object); renderer.setSize(innerWidth, innerHeight); const eye = new PerspectiveCamera(close ? 20 : 24, innerWidth / innerHeight, 0.05, 30); if (close) { c.object.updateWorldMatrix(true, true); const h = c.object.getObjectByName('head')!.getWorldPosition(new Vector3()); eye.position.set(h.x + 0.2, h.y + 0.16, h.z + 1.02); eye.lookAt(h.x, h.y + 0.055, h.z); } else { eye.position.set(0.5, 1.1, 4.4); eye.lookAt(0, 0.88, 0); }
    for (let i = 0; i < 3; i++) { renderer.render(scene, eye); await new Promise(r => setTimeout(r, 120)); }
  } });
  await new Promise(() => {});
}
const list = (q.get('who') ?? 'f01,m01').split(','), cast: Character[] = [], n = (k: string, d: number) => +(q.get(k) ?? d);
const clips = (q.get('clip') ?? 'idle').split(',');
await Promise.all(list.map(async (w, i) => {
  const [face, fit = face] = w.split(':'), male = face[0] === 'm', c = new Character(people, 'high'); await c.setLook({ gender: male ? 'male' : 'female', items: [`fit_${fit}`], appearance: { 'face.person': facesOf(people.all, male ? 'm' : 'f').findIndex(m => m.id === face) + 1, 'body.height_cm': n('cm', male ? 172 : 161), 'body.weight_kg': n('kg', male ? 66 : 52), 'skin.tone': n('tone', 0.35) } });
  c.play(clips[i % clips.length], 0); if (q.get('mood')) { c.mood = q.get('mood') as Mood; c.settleFace(); } c.setLod(n('lod', 0)); c.update(n('t', 0.4)); if (q.get('mood')) c.settleFace(); c.object.position.x = (i - (list.length - 1) / 2) * n('gap', 0.9); c.object.rotation.y = n('r', 0); scene.add(c.object); cast.push(c);
}));
const face = q.has('face'), h = cast[0].height, wide = (list.length * n('gap', 0.9)) / camera(), far = Math.max(face ? 0.5 : 4.4, wide); function camera() { return 2 * Math.tan((face ? 11 : 14) * Math.PI / 180) * innerWidth / innerHeight; }
const view = new PerspectiveCamera(face ? 22 : 28, innerWidth / innerHeight, 0.05, 80); if (face) { view.position.set(0, h - 0.06, far); view.lookAt(0, h - 0.13, 0); } else { view.position.set(0, 1.3, far); view.lookAt(0, 0.9, 0); }
const draw = () => renderer.render(scene, view); draw(); Object.assign(window, { cast, draw }); setTimeout(() => { draw(); document.title = 'ready'; }, 1500);
