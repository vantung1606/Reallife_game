// Development page: a line-up of varied characters for visual checks. Not part of the game build.
import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { Character, type CharacterLook } from './character';
import { CharacterPack } from './pack';

const q = new URLSearchParams(location.search), renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.toneMapping = ACESFilmicToneMapping; document.body.append(renderer.domElement);
const scene = new Scene(); scene.background = new Color('#9fb0bd');
const sun = new DirectionalLight('#fff1dd', 3); sun.position.set(2, 5, 5); sun.castShadow = true; sun.shadow.camera.left = -6; sun.shadow.camera.right = 6; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02;
scene.add(sun, new HemisphereLight('#dfeaff', '#6b5f50', 1.6));
const ground = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: '#8a8f8c' })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const pack = await CharacterPack.load(), clip = q.get('clip');
const people: (CharacterLook & { clip: string })[] = [
  { gender: 'female', items: ['top_blouse', 'bottom_jeans_f', 'shoes_02'], appearance: { 'body.height_cm': 162, 'body.weight_kg': 50, 'hair.style': 6, 'skin.tone': 0.35 }, clip: 'idle' },
  { gender: 'male', items: ['top_polo', 'bottom_jeans', 'shoes_02'], appearance: { 'body.height_cm': 175, 'body.weight_kg': 70, 'hair.style': 0, 'skin.tone': 0.4 }, clip: 'walk' },
  { gender: 'female', items: ['top_elegant_f', 'bottom_skirt', 'shoes_01'], appearance: { 'body.height_cm': 170, 'body.weight_kg': 58, 'hair.style': 4, 'hair.color_value': 0.5, 'skin.tone': 0.1 }, clip: 'walkF' },
  { gender: 'male', items: ['top_suit', 'bottom_suit', 'shoes_01'], appearance: { 'body.height_cm': 183, 'body.weight_kg': 110, 'body.muscle': 0.4, 'hair.style': 3, 'skin.ageing': 0.7, 'skin.tone': 0.2, 'hair.beard_style': 2, 'hair.moustache_style': 2 }, clip: 'talk' },
  { gender: 'male', items: ['top_hoodie', 'bottom_chino', 'shoes_03'], appearance: { 'body.height_cm': 190, 'body.weight_kg': 88, 'body.muscle': 0.9, 'hair.style': 9, 'skin.tone': 1 }, clip: 'sprint' },
  { gender: 'female', items: ['top_sport_f', 'bottom_sport_f', 'shoes_05'], appearance: { 'body.height_cm': 158, 'body.weight_kg': 62, 'hair.style': 7, 'skin.tone': 0.7, 'face.lip_fullness': 0.7 }, clip: 'jog' }
];
const only = q.get('n'), list = only ? [people[+only]] : people, cast: Character[] = [];
await Promise.all(list.map(async (p, i) => { const c = new Character(pack, 'high'); await c.setLook(p); c.play(clip ?? p.clip, 0); c.update(+(q.get('t') ?? 0.4)); c.object.position.x = (i - (list.length - 1) / 2) * 1.05; c.object.rotation.y = +(q.get('r') ?? 0); scene.add(c.object); cast.push(c); }));
const face = q.has('face'), camera = new PerspectiveCamera(face ? 22 : 30, innerWidth / innerHeight, 0.05, 50), h = cast[0].height;
if (face) { camera.position.set(0.25, h - 0.08, 1.5); camera.lookAt(0, h - 0.14, 0); } else { camera.position.set(0, 1.35, only ? 4.2 : 6.6); camera.lookAt(0, 0.92, 0); }
renderer.render(scene, camera);
setTimeout(() => { renderer.render(scene, camera); document.title = 'ready'; }, 1200);
