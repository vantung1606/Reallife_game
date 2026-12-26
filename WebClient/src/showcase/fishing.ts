// The aquarium: every animal and every piece of tackle up close. ?view=all|<code>&side=1 looks at it from the side.
import { Color, Mesh, NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { fishMaterial, fishShape, speciesOf } from '../fishing/fish';
import { SPECIES } from '../fishing/species';
import { baitShape, floatShape, RODS, rodMaterial, rodOf, rodShape, tackleMaterial } from '../fishing/tackle';
import { lightStudio } from '../studio/light';
import { Sky } from '../world/sky';

let q = new URLSearchParams(location.search); const get = (k: string, d: string) => q.get(k) ?? d; if (q.has('bare')) document.body.classList.add('bare');
const canvas = document.querySelector('canvas')!, renderer = new WebGLRenderer({ canvas, antialias: true }); renderer.toneMapping = NeutralToneMapping; renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new Scene(), sky = new Sky(new Scene(), renderer, 256), camera = new PerspectiveCamera(26, 1, 0.05, 200); scene.background = new Color('#dff3f1'); lightStudio(scene, sky.studioLight, 0); const material = fishMaterial(), plain = tackleMaterial(); let shown: Mesh[] = [], yaw = 0, pitch = 0, columns = 6, frames = 0;
function apply() {
  for (const m of shown) m.removeFromParent(); shown = []; const view = get('view', 'all'), list = view === 'all' ? Object.keys(SPECIES) : view.split(','); columns = Math.ceil(Math.sqrt(list.length * innerWidth / innerHeight)); let triangles = 0; const rows = Math.ceil(list.length / columns);
  list.forEach((code, i) => { const rod = code in RODS, m = code in SPECIES ? new Mesh(fishShape(code), material) : new Mesh(rod ? rodShape(code) : code === 'float' ? floatShape() : baitShape(code), rod ? rodMaterial(rodOf(code).long) : plain), [turn, tilt] = code in SPECIES ? speciesOf(code).show ?? [1.15, 0.12] : rod ? [1.2, 0] : [0.7, 0.35]; if (rod) m.scale.setScalar(0.42); if (code === 'float') m.scale.setScalar(2.4); m.position.set((i % columns - (columns - 1) / 2) * 1.12, ((rows - 1) / 2 - Math.floor(i / columns)) * 1.0, 0); m.rotation.set(tilt + pitch, turn + yaw + (get('side', '') ? 0.42 : 0), 0, 'XYZ'); m.userData.base = [tilt, turn]; scene.add(m); shown.push(m); triangles += m.geometry.index!.count / 3; });
  camera.position.set(0, 0, Math.max(rows * 1.0, columns * 1.12 * innerHeight / innerWidth) / 2 / Math.tan(13 * Math.PI / 180) + 0.35); camera.lookAt(0, 0, 0); document.getElementById('stats')!.textContent = `${list.length} mẫu, ${triangles.toLocaleString('vi')} tam giác`; frames = 0; document.title = 'loading';
}
canvas.onpointermove = e => { if (e.buttons) { yaw += e.movementX * 0.008; pitch = Math.min(1.4, Math.max(-1.4, pitch + e.movementY * 0.006)); for (const m of shown) m.rotation.set(m.userData.base[0] + pitch, m.userData.base[1] + yaw, 0); } };
Object.assign(window, { show: (s: string) => { q = new URLSearchParams(s); apply(); } }); apply();
renderer.setAnimationLoop(t => { const w = innerWidth, h = innerHeight; if (canvas.clientWidth !== w || canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } material.live.clock.value = q.has('still') ? 0.3 : t / 1000; renderer.render(scene, camera); if (++frames === 8) document.title = 'ready'; });
