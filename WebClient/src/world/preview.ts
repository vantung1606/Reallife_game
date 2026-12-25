// Development page: the city from a chosen viewpoint, with measured cost. Not part of the game build.
import { NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { City, QUALITY } from './city';
import { Sky } from './sky';
const q = new URLSearchParams(location.search), n = (k: string, d: number) => +(q.get(k) ?? d), quality = QUALITY[(q.get('q') ?? 'medium') as 'medium'];
const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(quality.pixelRatio); renderer.shadowMap.enabled = true; renderer.toneMapping = NeutralToneMapping; document.body.append(renderer.domElement);
const map = (await (await fetch('/api/v1/world/map')).json()).data, scene = new Scene(), sky = new Sky(scene, renderer, quality.shadow), t0 = performance.now(), city = await City.create(map, quality, 4), t1 = performance.now(); scene.add(city.object);
const eye = new Vector3(n('x', 60), n('y', 2.6), n('z', 103)), target = new Vector3(n('tx', 90), n('ty', 3), n('tz', 125)), camera = new PerspectiveCamera(n('fov', 55), innerWidth / innerHeight, eye.y > 60 ? 2 : 0.1, 5000); camera.position.copy(eye); camera.lookAt(target);
const wide = eye.y > 60; if (wide) city.update(target, 0, true); else city.settle(eye); const t2 = performance.now(); sky.update(eye.clone().lerp(target, wide ? 1 : Math.min(1, quality.shadowRadius * 0.6 / eye.distanceTo(target))), wide ? 160 : quality.shadowRadius, 0, scene, eye.y);
let frames = 0, start = 0; const pixel = new Uint8Array(4), gl = renderer.getContext();
renderer.setAnimationLoop(() => { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); if (++frames === 10) start = performance.now(); if (frames === 40) { const ms = (performance.now() - start) / 30, i = renderer.info; document.getElementById('s')!.textContent = `${ms.toFixed(1)} ms/frame  ${i.render.calls} calls  ${(i.render.triangles / 1e6).toFixed(2)}M tris  city ${(t1 - t0).toFixed(0)} ms  detail ${(t2 - t1).toFixed(0)} ms (${city.stats.detailed})  ${i.memory.geometries} geo`; document.title = 'ready'; } });
