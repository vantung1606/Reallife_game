// Development page: the city from chosen viewpoints and hours, with measured cost. Not part of the game build.
import { NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { City, QUALITY } from './city';
import { Sky } from './sky';
let q = new URLSearchParams(location.search); const n = (k: string, d: number) => +(q.get(k) ?? d), quality = QUALITY[(q.get('q') ?? 'medium') as 'medium'];
const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(quality.pixelRatio); renderer.shadowMap.enabled = true; renderer.toneMapping = NeutralToneMapping; document.body.append(renderer.domElement);
const map = (await (await fetch('/api/v1/world/map')).json()).data, scene = new Scene(), sky = new Sky(scene, renderer, quality.shadow), city = await City.create(map, quality, 4), camera = new PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 5000); scene.add(city.object);
const gl = renderer.getContext(), pixel = new Uint8Array(4); let frames = 0, start = 0;
/** Moves the camera without rebuilding the city. */
function show(search: string) {
  q = new URLSearchParams(search); const eye = new Vector3(n('x', 60), n('y', 2.6), n('z', 103)), target = new Vector3(n('tx', 90), n('ty', 3), n('tz', 125)), wide = eye.y > 60, t = performance.now(); camera.fov = n('fov', 55); camera.near = wide ? 2 : 0.1; camera.updateProjectionMatrix(); camera.position.copy(eye); camera.lookAt(target);
  if (wide) city.update(target, 0, true); else city.settle(eye); sky.setTime(n('hour', 10) * 60); city.update(wide ? target : eye, 0, wide); renderer.toneMappingExposure = 1 + 0.3 * sky.now.night; sky.update(eye.clone().lerp(target, wide ? 1 : Math.min(1, quality.shadowRadius * 0.6 / eye.distanceTo(target))), wide ? 160 : quality.shadowRadius, 0, eye.y); console.debug('view', performance.now() - t); frames = 0; document.title = '…';
}
Object.assign(window, { show }); show(location.search);
renderer.setAnimationLoop(() => { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); if (++frames === 8) start = performance.now(); if (frames === 28) { const ms = (performance.now() - start) / 20, i = renderer.info; document.getElementById('s')!.textContent = `${ms.toFixed(1)} ms/frame  ${i.render.calls} calls  ${(i.render.triangles / 1e6).toFixed(2)}M tris  ${i.memory.geometries} geo`; document.title = 'ready'; } });
