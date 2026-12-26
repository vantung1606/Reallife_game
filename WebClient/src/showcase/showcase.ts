// The character showcase: the game's own characters, materials and light, seen from every side that matters for quality.
import { BoxGeometry, CircleGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { Character } from '../character/character';
import { MOODS, type Mood } from '../character/face';
import { CharacterPack } from '../character/pack';
import { Sky } from '../world/sky';
import { CAST } from '../character/cast';

interface View { name: string; yaw: number; distance: number; fov: number; /** Share of body height the camera looks at. */ at: number; bone?: string }
const VIEWS: Record<string, View> = {
  full: { name: 'Toàn thân', yaw: 0.35, distance: 4.4, fov: 26, at: 0.52 }, front: { name: 'Mặt trước', yaw: 0, distance: 4.4, fov: 26, at: 0.52 }, side: { name: 'Mặt bên', yaw: 1.57, distance: 4.4, fov: 26, at: 0.52 }, back: { name: 'Mặt sau', yaw: 3.14, distance: 4.4, fov: 26, at: 0.52 },
  face: { name: 'Cận mặt', yaw: 0.32, distance: 1.15, fov: 20, at: 0.925, bone: 'head' }, skin: { name: 'Cận da', yaw: 0.45, distance: 0.55, fov: 16, at: 0.92, bone: 'head' }, hair: { name: 'Cận tóc', yaw: 2.3, distance: 1.25, fov: 22, at: 0.93, bone: 'head' }, lips: { name: 'Cận miệng', yaw: 0.25, distance: 0.42, fov: 16, at: 0.9, bone: 'head' }, hand: { name: 'Bàn tay', yaw: 0.9, distance: 0.9, fov: 20, at: 0.45, bone: 'finger3-1.L' }, cloth: { name: 'Quần áo', yaw: 0.4, distance: 1.5, fov: 24, at: 0.74, bone: 'spine02' }
};
const MOTIONS: Record<string, string> = { idle: 'Đứng', walk: 'Đi bộ', stroll: 'Đi dạo', jog: 'Chạy', sprint: 'Chạy nhanh', sit: 'Ngồi', sleep: 'Ngủ', talk: 'Nói chuyện', listen: 'Lắng nghe', wave: 'Vẫy tay', phone: 'Gọi điện', texting: 'Nhắn tin', carry: 'Mang đồ', use: 'Tương tác', openDoor: 'Mở cửa', eat: 'Ăn uống', drive: 'Lái xe', write: 'Làm việc' };
const MOOD_NAMES: Record<Mood, string> = { calm: 'Bình thường', happy: 'Vui', laugh: 'Cười', sad: 'Buồn', surprised: 'Bất ngờ', angry: 'Tức giận', tired: 'Mệt', shy: 'Ngượng', focused: 'Tập trung', asleep: 'Nhắm mắt' };
const LIGHTS: Record<string, string> = { studio: 'Trong phòng chụp', noon: 'Nắng trưa', evening: 'Chiều muộn', cloudy: 'Trong bóng râm' };
const query = new URLSearchParams(location.search), state = { p: '0', v: 'full', m: 'idle', e: 'calm', l: 'studio', /** For tests: one more thing to wear, and another hair style. */ w: '', h: '', /** Any parameter, as key:value pairs with commas, and a whole outfit. */ x: '', o: '' };

const canvas = document.querySelector('canvas')!, panel = document.querySelector('#panel')!, stats = document.querySelector('#stats')!;
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); renderer.shadowMap.enabled = true; renderer.toneMapping = NeutralToneMapping;
const scene = new Scene(), sky = new Sky(scene, renderer, 2048), camera = new PerspectiveCamera(26, 1, 0.03, 200), studio = [new DirectionalLight('#fff0dc', 2.5), new DirectionalLight('#a9cdf0', 2.2), new DirectionalLight('#ffe2c4', 0.7)] as const, fill = new HemisphereLight('#eaf1f5', '#8d8a80', 0.55);
studio[0].position.set(2.2, 3.4, 3); studio[1].position.set(-2.6, 2.8, -2.6); studio[2].position.set(-3, 1.6, 2.4); studio[0].castShadow = true; studio[0].shadow.mapSize.set(2048, 2048); studio[0].shadow.normalBias = 0.008; studio[0].shadow.bias = -0.0006; studio[0].shadow.radius = 2; Object.assign(studio[0].shadow.camera, { left: -1.3, right: 1.3, top: 1.9, bottom: -1.5, near: 1, far: 9 });
sky.sun.shadow.normalBias = 0.012;
const floor = new Mesh(new CircleGeometry(30, 64), new MeshStandardMaterial({ color: '#9da5a3', roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; const stool = new Mesh(new BoxGeometry(0.46, 0.44, 0.42), new MeshStandardMaterial({ color: '#6d5138', roughness: 0.6 })); stool.position.set(0, 0.22, -0.12); stool.castShadow = stool.receiveShadow = true;
scene.add(floor, stool, ...studio, fill); const backdrop = new Color('#aeb8b8'), dome = scene.children.find(c => c.renderOrder === -10)!;

const pack = await CharacterPack.load(); let person: Character | null = null, turn = 0, tilt = 0, zoom = 1, shownFor = '';
async function apply() {
  const base = CAST[+state.p] ?? CAST[0], cast = { ...base, items: [...(state.o ? state.o.split(',') : base.items), ...(state.w ? [state.w] : [])], appearance: { ...base.appearance, ...(state.h && { 'hair.style': +state.h }), ...Object.fromEntries(state.x.split(',').filter(Boolean).map(e => [e.split(':')[0], +e.split(':')[1]])) } }, key = [state.p, state.w, state.h, state.x, state.o].join(); if (shownFor !== key) { shownFor = key; const next = new Character(pack, 'high'); await next.setLook(cast); person?.dispose(); person = next; scene.add(next.object); }
  const c = person!; c.play(pack.loops.has(state.m) ? state.m : 'idle', 0); c.mood = state.e as Mood; c.settleFace(); stool.visible = ['sit', 'sitTalk', 'write', 'drive'].includes(state.m);
  const inside = state.l === 'studio'; studio.forEach(l => { l.visible = inside; }); fill.visible = inside; dome.visible = !inside; scene.background = inside ? backdrop : null; sky.sun.visible = !inside; sky.setTime(state.l === 'evening' ? 17.1 * 60 : 11.2 * 60); if (state.l === 'cloudy') sky.sun.intensity = 0.15; for (const o of scene.children) if (o instanceof HemisphereLight && o !== fill) o.visible = !inside; if (inside) scene.environment = sky.studioLight; scene.environmentIntensity = inside ? 0.45 : 0.75;
  if (!inside) sky.update(new Vector3(0, 0, 0), 2.2, 0, 1); history.replaceState(null, '', `?${new URLSearchParams(state)}`); draw();
}
const point = new Vector3();
function draw() {
  const v = VIEWS[state.v] ?? VIEWS.full, c = person!, wide = innerWidth > 700 && !document.body.classList.contains('bare'), bone = v.bone && c.object.getObjectByName(v.bone.replace(/[.-]/g, '_'));
  c.object.updateWorldMatrix(true, true); if (bone) { bone.getWorldPosition(point); if (v.bone === 'head') point.y += v.distance < 0.5 ? -0.01 : v.distance < 0.7 ? 0.035 : 0.035, point.z += 0.05; } else point.set(0, state.m === 'sit' ? 0.62 : state.m === 'sleep' ? 0.2 : c.height * v.at, 0);
  const yaw = v.yaw + turn, d = v.distance * zoom; camera.fov = v.fov; camera.position.set(point.x + Math.sin(yaw) * Math.cos(tilt) * d, point.y + Math.sin(tilt) * d, point.z + Math.cos(yaw) * Math.cos(tilt) * d); camera.lookAt(point); camera.aspect = innerWidth / innerHeight; if (wide) camera.setViewOffset(innerWidth, innerHeight, -132, 0, innerWidth, innerHeight); else camera.clearViewOffset(); camera.updateProjectionMatrix(); renderer.render(scene, camera);
}
const group = (title: string, key: keyof typeof state, options: [string, string][]) => { const f = document.createElement('fieldset'), l = document.createElement('legend'), row = document.createElement('div'); l.textContent = title; row.className = 'row'; for (const [value, name] of options) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.k = key; b.dataset.v = value; b.onclick = () => { state[key] = value; if (key === 'v') turn = tilt = 0, zoom = 1; mark(); void apply(); }; row.append(b); } f.append(l, row); panel.append(f); };
const mark = () => panel.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(state[b.dataset.k as keyof typeof state] === b.dataset.v)));
group('Nhân vật', 'p', CAST.map((c, i) => [String(i), c.name])); group('Góc nhìn', 'v', Object.entries(VIEWS).map(([k, v]) => [k, v.name])); group('Động tác', 'm', Object.entries(MOTIONS)); group('Biểu cảm', 'e', Object.keys(MOODS).map(k => [k, MOOD_NAMES[k as Mood]])); group('Ánh sáng', 'l', Object.entries(LIGHTS));

const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', resize); resize();
canvas.onpointermove = e => { if (e.buttons) { turn -= e.movementX * 0.008; tilt = Math.max(-0.4, Math.min(1.2, tilt + e.movementY * 0.006)); } }; canvas.onwheel = e => { zoom = Math.max(0.4, Math.min(3, zoom * Math.exp(Math.sign(e.deltaY) * 0.12))); };
let frozen = false, last = 0, frames = 0, since = 0;
/** For tests: applies a query, advances to a fixed moment and holds still. */
Object.assign(window, { show: async (query: string, seconds = 0.6) => { document.title = 'loading'; frozen = true; Object.assign(state, Object.fromEntries(new URLSearchParams(query))); document.body.classList.toggle('bare', query.includes('bare')); await apply(); mark(); for (let t = 0; t < seconds; t += 0.05) person!.update(0.05); person!.settleFace(); draw(); await new Promise(r => setTimeout(r, 700)); draw(); document.title = 'ready'; } });
Object.assign(state, Object.fromEntries([...query].filter(([k]) => k in state))); if (query.has('bare')) document.body.classList.add('bare'); await apply(); mark();
if (query.has('still')) await (window as unknown as { show: (q: string) => Promise<void> }).show(String(query));
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; if (frozen) return; person?.update(dt); draw(); frames++;
  if (now - since > 1000) { const i = renderer.info.render; stats.textContent = `${Math.round(frames * 1000 / (now - since))} khung hình/giây, ${i.triangles.toLocaleString('vi-VN')} tam giác, ${i.calls} lệnh vẽ`; frames = 0; since = now; }
});
