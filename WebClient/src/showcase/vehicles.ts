// The vehicle test area: every model up close, with the game's own materials, lamps and light.
import { CircleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { dentState, glassMaterial, lampState, paintMaterial, trimMaterial, withDents, withLamps } from '../world/cars/material';
import { People } from '../people/people';
import { Drivers } from '../world/cars/drivers';
import { loadVehicles } from '../world/cars/models';
import { Sky } from '../world/sky';
import { PAINTS, VEHICLES } from '../world/vehicles';

const VIEWS: Record<string, [string, number, number, number, number]> = { front: ['Trước', 0.62, 0.2, 6.2, 0.7], back: ['Sau', 2.55, 0.22, 6.2, 0.7], side: ['Ngang', 1.57, 0.08, 6.6, 0.75], nose: ['Đầu xe', 0.15, 0.12, 4, 0.65], tail: ['Đuôi xe', 3.0, 0.14, 4, 0.8], top: ['Trên', 0.7, 1.05, 7, 0.6], wheel: ['Bánh xe', 1.15, 0.05, 2.6, 0.4], cabin: ['Trong xe', 0, 0, 0, 0] };
const LIGHTS: Record<string, [string, number]> = { day: ['Ngày', 10], low: ['Chiều', 17.2], night: ['Đêm', 21] }, LAMPS: Record<string, [string, [number, number, number, number]]> = { off: ['Tắt', [0, 0, 0, 0]], brake: ['Phanh', [1, 0, 0, 0]], left: ['Rẽ trái', [0, 1, 0, 0]], right: ['Rẽ phải', [0, 0, 1, 0]], reverse: ['Lùi', [0, 0, 0, 1]] };
const HURT: Record<string, [string, number]> = { 0: ['Nguyên vẹn', 0], 1: ['Nhẹ', 0.3], 2: ['Nặng', 0.9] };
let q = new URLSearchParams(location.search); const get = (k: string, d: string) => q.get(k) ?? d; if (q.has('bare')) document.body.classList.add('bare');
const canvas = document.querySelector('canvas')!, renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
const vehicles = await loadVehicles(), MODELS = vehicles.map(v => v.name), chosen = () => vehicles.find(v => v.name === get('m', 'sedan'))!;
const scene = new Scene(), sky = new Sky(scene, renderer, 2048), camera = new PerspectiveCamera(32, 1, 0.05, 3000), ground = new Mesh(new CircleGeometry(60, 48).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#77797a', roughness: 0.95 })); ground.receiveShadow = true; scene.add(ground);
const drivers = new Drivers(await People.load()); scene.add(drivers.object);
const paint = paintMaterial(), trim = trimMaterial(), glass = glassMaterial(), state = lampState(4); let car = new Group(), yaw = 0, pitch = 0, away = 6, height = 0.7, focus = 0, inside = false, frames = 0, last = 0, fps = 0;
function build() {
  scene.remove(car); car = new Group(); const v = chosen(), m = v.levels[+get('d', '0')], one = new Matrix4(), add = (g: InstancedMesh['geometry'], mat: InstancedMesh['material'], n = 1, shadow = true) => { const i = withLamps(new InstancedMesh(g, mat, n), state); i.setMatrixAt(0, one); i.castShadow = i.receiveShadow = shadow; i.frustumCulled = false; car.add(i); return i; };
  const body = add(m.paint, paint); body.setColorAt(0, new Color(PAINTS[+get('c', '4')])); add(m.trim, trim); add(m.glass, glass, 1, false).renderOrder = 2;
  const w = add(m.wheel, trim, 4); v.wheels.forEach((o, i) => w.setMatrixAt(i, new Matrix4().compose(new Vector3(o.x, o.radius, o.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), o.x < 0 ? Math.PI : 0), new Vector3(o.radius, o.radius, o.radius)))); scene.add(car);
  const hurt = HURT[get('h', '0')][1], half = VEHICLES.find(k => k.name === v.name)?.length ?? 4.2, body4 = dentState(4), panes = dentState(4); for (let i = 0; i < 4; i++) { const code = half / 2 + (hurt > 0.5 ? 100 : 0) + (q.has('police') ? 1000 : 0); body4.setXYZW(i, hurt, hurt * 0.8, hurt * 0.8, code); panes.setXYZW(i, hurt, hurt * 0.8, hurt * 0.8, half / 2 + Math.ceil(hurt * 9) * 100); } car.children.forEach((c, i) => i < 3 && withDents(c as InstancedMesh, i === 2 ? panes : body4));
  document.getElementById('stats')!.textContent = `${Object.entries(m).reduce((s, [k, g]) => s + g.index!.count / 3 * (k === 'wheel' ? 4 : 1), 0).toLocaleString('vi')} tam giác`;
}
function apply() { build(); const v = VIEWS[get('v', 'front')]; [, yaw, pitch, away, height] = v; const long = ({ van: 1.45, bus: 2.3 } as Record<string, number>)[get('m', 'sedan')] ?? 1; if (get('v', 'front') !== 'wheel') { away *= long; height *= long > 2 ? 2 : long; } focus = get('v', 'front') === 'wheel' ? chosen().wheels[1].z : 0; inside = get('v', 'front') === 'cabin'; if (inside) { yaw = 0; pitch = -0.12; } for (let i = 0; i < 4; i++) state.setXYZW(i, ...LAMPS[get('b', 'off')][1]); state.needsUpdate = true; sky.setTime(LIGHTS[get('l', 'day')][1] * 60); renderer.toneMappingExposure = 1 + 0.3 * sky.now.night; panel(); frames = 0; document.title = '…'; }
function panel() {
  const box = document.getElementById('panel')!; box.replaceChildren(); const group = (title: string, key: string, items: [string, string][], now: string) => { const f = document.createElement('fieldset'), l = document.createElement('legend'), r = document.createElement('div'); l.textContent = title; r.className = 'row'; for (const [id, text] of items) { const b = document.createElement('button'); b.textContent = text; b.setAttribute('aria-pressed', String(id === now)); b.onclick = () => { q.set(key, id); apply(); }; r.append(b); } f.append(l, r); box.append(f); };
  group('Xe', 'm', MODELS.map(m => [m, ({ sedan: 'Sedan', hatch: 'Hatchback', suv: 'SUV', van: 'Xe tải nhỏ', bus: 'Xe buýt' } as Record<string, string>)[m]]), get('m', 'sedan')); group('Màu sơn', 'c', ['Trắng', '', 'Đen', 'Bạc', 'Đỏ', 'Xanh dương', 'Xanh rêu', 'Vàng cát'].map((t, i) => [String(i), t] as [string, string]).filter(t => t[1]), get('c', '4'));
  group('Độ chi tiết', 'd', [['0', 'Gần'], ['1', 'Ngoài phố']], get('d', '0')); group('Người lái', 'p', [['1', 'Có'], ['0', 'Không']], get('p', '1')); group('Góc nhìn', 'v', Object.entries(VIEWS).map(([k, v]) => [k, v[0]]), get('v', 'front')); group('Đèn', 'b', Object.entries(LAMPS).map(([k, v]) => [k, v[0]]), get('b', 'off')); group('Hư hỏng', 'h', Object.entries(HURT).map(([k, v]) => [k, v[0]]), get('h', '0')); group('Ánh sáng', 'l', Object.entries(LIGHTS).map(([k, v]) => [k, v[0]]), get('l', 'day'));
}
canvas.onpointermove = e => { if (e.buttons) { yaw -= e.movementX * 0.006; pitch = Math.min(1.5, Math.max(inside ? -1.2 : 0.02, pitch + e.movementY * 0.005)); } }; canvas.onwheel = e => { away = Math.min(20, Math.max(1.5, away * Math.exp(e.deltaY * 0.001))); };
Object.assign(window, { show: (s: string) => { q = new URLSearchParams(s); apply(); } }); apply();
renderer.setAnimationLoop(t => {
  const bare = document.body.classList.contains('bare'), w = innerWidth, h = innerHeight; if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; if (!bare && w > 700) camera.setViewOffset(w, h, -132, 0, w, h); camera.updateProjectionMatrix(); }
  const d = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); camera.fov = inside ? 62 : 32; camera.updateProjectionMatrix(); if (inside) { camera.position.set(0.05, 1.2, -0.75); camera.lookAt(camera.position.clone().add(new Vector3(-d.x, d.y, d.z))); } else { camera.position.set(0, height, focus).addScaledVector(d, away); camera.lookAt(0, height, focus); }
  drivers.place(get('p', '1') === '1' ? [{ id: 1, matrix: new Matrix4(), seat: chosen().driver, lean: chosen().lean }] : [], 0.016);
  sky.update(new Vector3(), 9, t / 1000, 2); renderer.render(scene, camera); if (++frames === 12) document.title = 'ready'; fps += (1000 / Math.max(1, t - last) - fps) * 0.05; last = t;
});
