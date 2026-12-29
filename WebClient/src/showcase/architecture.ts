// The architecture test area: one building, or a row of trees, with the game's own materials and light.
import { Group, InstancedMesh, Matrix4, Mesh, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { buildLot, homeYard } from '../world/buildings';
import { HOME_DOORS } from '../world/cottage';
import { SQUARE_DOORS } from '../world/styles';
import { HOUSE_MODELS, modelOf, TENT } from '../world/cottages';
import { addFurniture } from '../world/furniture';
import { Porch } from '../world/porch';
import { Builder } from '../world/builder';
import { bedFrame, CROPS, plants, scarecrow, wateringCan, wetSoil } from '../world/crops';
import { Grass } from '../world/grass';
import { cityMaterial, SURFACE } from '../world/material';
import { HOME_NAMES, HOME_SHAPES } from '../world/homes';
import { nightLight } from '../world/night';
import { lightSigns, ownerBoard, signMesh } from '../world/signs';
import { buildJib, craneOf, stageOf } from '../world/sites';
import { Sky } from '../world/sky';
import { Lawns } from '../world/streets';

import { treeModels } from '../world/trees';
import { NAME_BOARD, yardOf } from '../world/yard';
import { rgb, type Lot } from '../world/types';

/** Name, width, depth and floors of each sample. */
const STYLES: Record<string, [string, number, number, number]> = { cottage: ['Nhà người chơi', 9, 8, 1], house: ['Biệt thự', 22, 24, 2], shophouse: ['Nhà phố', 32, 18, 5], apartment: ['Chung cư', 40, 24, 9], tower: ['Cao ốc', 34, 34, 16], civic: ['Công sở', 46, 34, 3], school: ['Trường học', 40, 26, 3], hospital: ['Bệnh viện', 44, 28, 6], industrial: ['Nhà xưởng', 38, 26, 2], garden: ['Công viên', 40, 44, 0], lane: ['Đường nội khu', 12, 90, 0], site: ['Công trường', 34, 24, 12], things: ['Đồ trong nhà', 9, 8, 1], trees: ['Cây xanh', 34, 6, 3], crops: ['Vườn rau', 13, 8, 1] };
const VIEWS: Record<string, [string, number, number, number]> = { front: ['Chính diện', 0.5, 0.12, 1.25], street: ['Từ vỉa hè', 0.95, 0.02, 0.85], door: ['Cửa vào', 0.22, 0.04, 0.34], roof: ['Mái', 0.7, 0.75, 1.5], back: ['Phía sau', 3.6, 0.15, 1.3], gate: ['Cổng', 0.16, 0.04, 1.35], above: ['Từ trên', 2.7, 0.75, 3.4], bed: ['Sát đất', 0.25, 0.62, 0.42] }, HOURS: Record<string, [string, number]> = { day: ['Ngày', 10], low: ['Chiều', 17], night: ['Đêm', 20] };
let q = new URLSearchParams(location.search); const get = (k: string, d: string) => q.get(k) ?? d; if (q.has('bare')) document.body.classList.add('bare');
const canvas = document.querySelector('canvas')!, renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
const scene = new Scene(), sky = new Sky(scene, renderer, 2048), camera = new PerspectiveCamera(40, 1, 0.1, 3000), material = await cityMaterial(4), time = { value: 0 }, models = await treeModels(time), lawns = new Lawns(), grass = new Grass(lawns, 1);
const ground = new Builder(); ground.face([[-90, 0, 90], [90, 0, 90], [90, 0, -90], [-90, 0, -90]], SURFACE.grass, rgb(0xe6f0d8)); const floor = new Mesh(ground.build(), material); floor.receiveShadow = true; floor.position.y = 0.14; scene.add(floor, grass.object); lawns.grow({ x0: -90, x1: 90, z0: -90, z1: 90 }, 0.14);
let shown = new Group(), yaw = 0, pitch = 0, away = 20, height = 2, near = 0, size = 10, frames = 0;
function build() {
  shown.removeFromParent(); shown.traverse(o => { if (o instanceof Mesh && !(o instanceof InstancedMesh)) o.geometry.dispose(); }); shown = new Group(); scene.add(shown); const kind = get('m', 'cottage'), stage = +get('n', '1'), shape = HOME_SHAPES[stage - 1], [, w, depth, storeys] = STYLES[kind], own = kind === 'cottage', d = own ? depth + shape.back : depth, floors = own ? shape.floors : storeys, level = +get('d', '0'); let triangles = 0; size = Math.max(w, floors * 3.4 * 1.2); height = kind === 'trees' ? 3.4 : Math.min(floors * 1.7, 24); near = d / 2;
  const add = (m: Mesh) => { m.castShadow = m.receiveShadow = true; triangles += m.geometry.index!.count / 3; shown.add(m); };
  if (kind === 'trees') models.forEach((t, i) => { for (const g of [t.levels[level]]) { const one = new InstancedMesh(g, t.material, 1); one.setMatrixAt(0, new Matrix4().setPosition((i - 1.5) * 8.5 + (+get('s', '3') - 3) * 0.01, 0.14, 0)); one.frustumCulled = false; add(one); } });
  else if (kind === 'crops') {
    // Five kinds next to each other, from sprout to harvest; the sample number picks the other five.
    const b = new Builder(), pen = { b, random: Math.random, s: 1, fine: level === 0 }; CROPS.slice(+get('s', '1') % 2 ? 0 : 5).slice(0, 5).forEach((code, i) => { for (let stage = 0; stage < 4; stage++) { const x = (i - 2) * 2.4, z = (stage - 1.5) * 1.9; bedFrame(pen, x, z); if (stage % 2) wetSoil(pen, x, z); plants(pen, code, stage, x, z); } }); scarecrow(pen, -6.6, 2.4, rgb(0x6fa8d8)); wateringCan(b, 6.6, 0, 2.6); const m = new Mesh(b.build(), material); m.position.y = 0.15; add(m);
  } else if (kind === 'things') {
    // Furniture in rows; list: which pieces.
    const b = new Builder(), list = get('list', 'armchair,coffeetable,bookcase,piano,aquarium,fireplace,vanity,bathtub,washer,gamedesk,treadmill,firtree').split(','), row = +get('row', '4'); list.forEach((k, i) => addFurniture(b, k, (i % row - (row - 1) / 2) * 2.2, (Math.floor(i / row) - (Math.ceil(list.length / row) - 1) / 2) * 2.2, 0, 0, i % 4)); const m = new Mesh(b.build(), material); m.position.y = 0.15; add(m); size = row * 2.1; height = 0.9; near = 0;
  } else {
    const seed = +get('s', '3') * 7919, room = own ? { x0: -w / 2 - 1.6, x1: w / 2 + 7.4, z0: d / 2 - depth - 8.5, z1: d / 2 + 5.5 } : { x0: -w / 2 - 4, x1: w / 2 + 4, z0: -d / 2 - 4, z1: d / 2 + 7 }, lot = { number: get('no', '12'), street: 'Ngõ Hoa Sữa', bounds: room, building: { style: kind, footprint: { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, floors, seed, facing: 1, ...(own ? { level: stage, wall: +get('w', '0'), roof: +get('r', '0'), door: +get('o', '0'), fence: +get('f', '0'), target: +get('t', '0'), build: +get('b', '0'), owner: get('who', ''), house: +get('h', '0'), open: q.has('open') } : {}) } } as unknown as Lot; if (kind === 'site') { const plan = { ...lot.building!, style: 'tower' }; lot.building = null; lot.site = { type: 'office', plan, start: 0, end: 100 }; }
    if (q.has('open') && own) { const p = new Porch(0, d / 2, 1, HOME_DOORS[+get('o', '0')], material, modelOf(lot.building!) === TENT && stage < 3 && get('b', '0') === '0' ? 0.14 : 0, SQUARE_DOORS.includes(+get('b', '0'))); p.open = true; for (let k = 0; k < 40; k++) p.update(0.1); shown.add(p.object); add(new Mesh(homeYard(lot).build(), material)); }
    const work = lot.site && stageOf(lot.site, [5, 45, 85][stage - 1] ?? 45), b = buildLot(lot, level === 0, work ?? undefined), m = new Mesh(b.build(), material); m.position.y = 0.15; if (b.boards.length) m.add(signMesh(b.boards)); if (lot.building?.owner && level === 0) { const s = ownerBoard(lot.building.owner, `Số ${lot.number} · ${lot.street}`, NAME_BOARD.wide, NAME_BOARD.high); s.position.set(0, NAME_BOARD.y, yardOf(lot).front - 0.08 + NAME_BOARD.out); m.add(s); } add(m); if (work?.phase === 'frame') { const c = craneOf(lot.site!.plan)!, j = new Mesh(buildJib(c.reach).build(), material); j.position.set(c.x, c.y + 0.15, c.z); j.rotation.y = 0.5; add(j); }
  }
  document.getElementById('stats')!.textContent = `${triangles.toLocaleString('vi')} tam giác`;
}
function apply() { build(); const [, a, p, k] = VIEWS[get('v', 'front')]; yaw = a; pitch = p; away = near + size * k; if (get('v', 'front') === 'door') { height = 1.7; away = near + 6; } sky.setTime(HOURS[get('l', 'day')][1] * 60); renderer.toneMappingExposure = 1 + 0.3 * sky.now.night; lightSigns(nightLight.night.value); panel(); frames = 0; document.title = '…'; }
function panel() {
  const box = document.getElementById('panel')!; box.replaceChildren(); const group = (title: string, key: string, items: [string, string][], now: string) => { const f = document.createElement('fieldset'), l = document.createElement('legend'), r = document.createElement('div'); l.textContent = title; r.className = 'row'; for (const [id, text] of items) { const b = document.createElement('button'); b.textContent = text; b.setAttribute('aria-pressed', String(id === now)); b.onclick = () => { q.set(key, id); apply(); }; r.append(b); } f.append(l, r); box.append(f); };
  const names = (o: Record<string, readonly [string, ...unknown[]]>) => Object.entries(o).map(([k, v]) => [k, v[0]] as [string, string]); group('Công trình', 'm', names(STYLES), get('m', 'cottage')); if (get('m', 'cottage') === 'cottage') { group('Cấp nhà', 'n', HOME_NAMES.map((n, k) => [String(k + 1), n]), get('n', '1')); group('Mẫu nguyên bản', 'h', HOUSE_MODELS.map((n, k) => [String(k), n] as [string, string]), get('h', '0')); group('Phong cách', 'b', ['Nguyên bản', 'Mái Thái', 'Mái Nhật', 'Làng Việt', 'Nhà phố', 'Tối giản', 'Bắc Âu', 'Nhiệt đới', 'Châu Âu', 'Nhà gỗ', 'Sân vườn', 'Resort', 'Ven hồ'].map((n, k) => [String(k), n] as [string, string]), get('b', '0')); group('Thi công', 't', [['0', 'Không'], ...HOME_NAMES.slice(1).map((n, k) => [String(k + 2), n] as [string, string])], get('t', '0')); } group('Mẫu', 's', ['1', '2', '3', '4', '5', '6'].map(k => [k, k]), get('s', '3')); group('Độ chi tiết', 'd', [['0', 'Gần'], ['1', 'Vừa'], ['2', 'Xa']], get('d', '0')); group('Góc nhìn', 'v', names(VIEWS), get('v', 'front')); group('Ánh sáng', 'l', names(HOURS), get('l', 'day'));
}
canvas.onpointermove = e => { if (e.buttons) { yaw -= e.movementX * 0.006; pitch = Math.min(1.5, Math.max(0.01, pitch + e.movementY * 0.005)); } }; canvas.onwheel = e => { away = Math.min(140, Math.max(3, away * Math.exp(e.deltaY * 0.001))); };
Object.assign(window, { show: (s: string) => { q = new URLSearchParams(s); apply(); } }); apply();
renderer.setAnimationLoop(t => {
  const bare = document.body.classList.contains('bare'), w = innerWidth, h = innerHeight; if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; if (!bare && w > 700) camera.setViewOffset(w, h, -132, 0, w, h); camera.updateProjectionMatrix(); }
  time.value = t / 1000; const y = Math.max(1.6, height + Math.sin(pitch) * away); camera.position.set(Math.sin(yaw) * Math.cos(pitch) * away, y, Math.cos(yaw) * Math.cos(pitch) * away); camera.lookAt(0, height, get('v', 'front') === 'door' ? near : 0);
  grass.update(camera.position, t / 1000, true); sky.update(new Vector3(), Math.max(16, size * 0.9), t / 1000, 2); renderer.render(scene, camera); if (++frames === 12) document.title = 'ready';
});
