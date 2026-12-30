// Development page: the city from chosen viewpoints and hours, with measured cost. Not part of the game build.
import { waitingBuses } from '../stations/plan';
import { NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { PRESETS, qualityOf, type PresetName } from '../game/graphics';
import { City } from './city';
import { FLOOR, InteriorView, type Room } from './interior';
import { Sky } from './sky';
import { loadVehicles } from './cars/models';
import { TrafficView } from './traffic';
import type { Weather } from './weather';
let q = new URLSearchParams(location.search); const n = (k: string, d: number) => +(q.get(k) ?? d), quality = qualityOf(PRESETS[(q.get('q') ?? 'medium') as PresetName]);
const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(quality.pixelRatio); renderer.shadowMap.enabled = true; renderer.toneMapping = NeutralToneMapping; document.body.append(renderer.domElement);
const map = (await (await fetch('/api/v1/world/map')).json()).data, scene = new Scene(), sky = new Sky(scene, renderer, quality.shadow), city = await City.create(map, quality, 4), camera = new PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 5000); scene.add(city.object);
const gl = renderer.getContext(), pixel = new Uint8Array(4); let frames = 0, start = 0;
let cars = 0, view: InteriorView | null = null; const traffic = new TrafficView(city.surface, await loadVehicles()); scene.add(traffic.object); traffic.park(map.taxiStands, [...(map.sports?.parked ?? []), ...waitingBuses(map.bus)], 0.21); traffic.announce(Array.from({ length: 12 }, (_, i) => [i % 4, i % 8] as [number, number]));
/** Moves the camera without rebuilding the city. */
async function show(search: string) {
  view?.dispose(); view = null; sky.indoors = false; city.hide('');
  q = new URLSearchParams(search); const eye = new Vector3(n('x', 60), n('y', 2.6), n('z', 103)), target = new Vector3(n('tx', 90), n('ty', 3), n('tz', 125)), wide = eye.y > 60, t = performance.now(); camera.fov = n('fov', 55); camera.near = wide ? 2 : 0.1; camera.updateProjectionMatrix(); camera.position.copy(eye); camera.lookAt(target);
  const code = q.get('room'); if (code) { const r: Room = (await (await fetch('/api/v1/world/interiors/' + code)).json()).data, side = n('side', 1), cx = (r.x0 + r.x1) / 2, door = r.front > 0 ? r.z1 : r.z0; city.hide(code); sky.indoors = true; view = new InteriorView(r, city.surface); scene.add(view.object); if (side > 0) { eye.set(r.x0 + 0.7, FLOOR + 2.3, door - r.front * 0.7); target.set(r.x1 - 2.5, FLOOR + 0.4, r.front > 0 ? r.z0 + 1 : r.z1 - 1); } else { eye.set(cx + 2, FLOOR + 1.9, r.front > 0 ? r.z0 + 0.6 : r.z1 - 0.6); target.set(cx - 2, FLOOR + 1.1, door); } camera.position.copy(eye); camera.lookAt(target); camera.fov = 68; camera.updateProjectionMatrix(); }
  if (wide) city.update(target, 0, true); else city.settle(eye); sky.setTime(n('hour', 10) * 60, q.has('rain') ? { air: { cover: 1, rain: n('rain', 0.7), fog: 0.1 }, flash: 0 } as unknown as Weather : undefined); city.update(wide ? target : eye, 0, wide); for (let k = 1; k < 40; k++) city.update(wide ? target : eye, k * 0.1, wide); renderer.toneMappingExposure = 1 + 0.3 * sky.now.night; sky.update(eye.clone().lerp(target, wide ? 1 : Math.min(1, quality.shadowRadius * 0.6 / eye.distanceTo(target))), wide ? 160 : quality.shadowRadius, 0, eye.y); if (view) { const r = view.room; sky.update(new Vector3((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), 12, 0, 2); } if (q.has('cars')) { traffic.receive(Array.from({ length: 8 }, (_, i) => [i, n('x', 60) + (i % 4) * 4 - 6, n('z', 103) + 8 + Math.floor(i / 4) * 13, n('yaw', 0.6), n('lamps', 0)]), ++cars * 2); traffic.update(cars * 2 + 0.2, 0.02, eye); } city.setSignals(n('minute', 0), eye.x, eye.z); console.debug('view', performance.now() - t); frames = 0; document.title = '…';
}
Object.assign(window, { show: (s: string) => { document.title = '…'; frames = -1e9; void show(s); }, codes: () => map.lots.filter((l: { building: unknown }) => l.building).map((l: { code: string; kind: string; building: { style: string } }) => [l.code, l.kind, l.building.style]) }); void show(location.search);
renderer.setAnimationLoop(() => { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); if (++frames === 8) start = performance.now(); if (frames === 28) { const ms = (performance.now() - start) / 20, i = renderer.info; document.getElementById('s')!.textContent = `${ms.toFixed(1)} ms/frame  ${i.render.calls} calls  ${(i.render.triangles / 1e6).toFixed(2)}M tris  ${i.memory.geometries} geo`; document.title = 'ready'; } });
