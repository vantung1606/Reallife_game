// The crops of the farms, all eight stages next to each other, in the game's own material and light. ?c=ca_chua,ho_tieu&d=0&near=9 or ?show for what is picked; ?works for the buildings.
import { Group, Mesh, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { FARM_CROPS, type Detail, frameShape, harvestShape, plantShape, sizeAt, soilShape } from '../farm/models';
import { WORK_KINDS, workShape } from '../farm/works';
import { Builder } from '../world/builder';
import { cityMaterial, SURFACE } from '../world/material';
import { Sky } from '../world/sky';
import { rgb } from '../world/types';

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d, canvas = document.querySelector('canvas')!, renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true;
const scene = new Scene(), sky = new Sky(scene, renderer, 2048), camera = new PerspectiveCamera(36, 1, 0.1, 3000), material = await cityMaterial(4), all = new Group(), d = +get('d', '0') as Detail; scene.add(all);
const ground = new Builder(); ground.face([[-90, 0, 90], [90, 0, 90], [90, 0, -90], [-90, 0, -90]], SURFACE.grass, rgb(0xc4d6a0)); const floor = new Mesh(ground.build(), material); floor.receiveShadow = true; scene.add(floor);
let triangles = 0; const put = (g: ReturnType<typeof plantShape>, x: number, y: number, z: number, k = 1) => { const m = new Mesh(g, material); m.position.set(x, y, z); m.scale.setScalar(k); m.castShadow = m.receiveShadow = true; triangles += g.index!.count / 3; all.add(m); }, told: string[] = [];
let wide = 11;
if (q.has('works')) { const list = get('works', '').split(',').filter(Boolean), kinds = list.length ? list : WORK_KINDS; kinds.forEach((k, i) => [1, 2, 3].forEach((l, j) => { const g = workShape(k, l); if (g) put(g, (i - (kinds.length - 1) / 2) * 11, 0.02, (j - 1) * 11); })); wide = kinds.length * 6; }
else if (q.has('show')) FARM_CROPS.forEach((c, i) => put(harvestShape(c), (i % 10 - 4.5) * 0.9, 0.02, Math.floor(i / 10) * 1.2 - 0.6));
else { const codes = get('c', FARM_CROPS.slice(0, 4).join()).split(','); codes.forEach((c, r) => { const z = (r - (codes.length - 1) / 2) * 2.9, sizes: number[] = []; for (let n = 0; n < 8; n++) { const x = (n - 3.5) * 2.7; put(soilShape(2, n % 2 === 1, d), x, 0.03, z); const g = plantShape(c, n, d); sizes.push(g.index!.count / 3); put(g, x, 0.08, z, q.has('mid') ? sizeAt(c, n, 0.5) : 1); const f = frameShape(c, d); if (f) put(f, x, 0.08, z); } told.push(`${c}: ${sizes.join(' ')}`); }); }
document.getElementById('stats')!.textContent = `${told.join(' | ')} = ${triangles}`; sky.setTime(+get('h', '10') * 60);
const away = +get('near', String(wide * 1.9)), pitch = +get('p', '0.42'), yaw = +get('y', '0.0'), cx = +get('x', '0'), cy = +get('up', '0.6'); let frames = 0;
renderer.setAnimationLoop(t => { if (canvas.width !== innerWidth || canvas.height !== innerHeight) { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); } camera.position.set(cx + Math.sin(yaw) * Math.cos(pitch) * away, cy + Math.sin(pitch) * away, Math.cos(yaw) * Math.cos(pitch) * away); camera.lookAt(cx, cy, 0); sky.update(new Vector3(cx, 0, 0), wide * 1.4, t / 1000, 2); renderer.render(scene, camera); if (++frames === 4) { document.title = 'ready'; renderer.setAnimationLoop(null); } });
