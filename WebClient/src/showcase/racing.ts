// Racing World without the game. ?x= y= z= (eye) tx= ty= tz= (looks at) l=hour
import { NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { RacingPlace } from '../racing/place';
import { cityMaterial } from '../world/material';
import { Sky } from '../world/sky';
import type { WorldMap } from '../world/types';
let q = new URLSearchParams(location.search); const n = (k: string, d: number) => +(q.get(k) ?? d); const canvas = document.querySelector('canvas')!, renderer = new WebGLRenderer({ canvas, antialias: true }); renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true;
const map = (await (await fetch('/api/v1/world/map')).json()).data as WorldMap, scene = new Scene(), sky = new Sky(scene, renderer, 2048), camera = new PerspectiveCamera(55, 1, 0.1, 6000), place = new RacingPlace(map.racing!, await cityMaterial(4), () => null); scene.add(place.object); let still = 0;
const apply = () => { still = 0; document.title = '…'; sky.setTime(n('l', 10) * 60); renderer.toneMappingExposure = 1 + 0.3 * sky.now.night; }; Object.assign(window, { show: (s: string) => { q = new URLSearchParams(s); apply(); }, stats: () => ({ ...renderer.info.render, ...place.stats, memory: renderer.info.memory }) }); apply();
renderer.setAnimationLoop(t => { const w = innerWidth, h = innerHeight; if (canvas.width !== w || canvas.height !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } const at = new Vector3(n('x', -10), n('y', 6), n('z', 115)), to = new Vector3(n('tx', -100), n('ty', 2), n('tz', 115)); for (let k = 0; k < 12; k++) place.update(at.x, at.z, t / 1000, 0.016, false); camera.position.copy(at); camera.lookAt(to); sky.update(at, 60, t / 1000, at.y); renderer.render(scene, camera); if (place.world && !place.stats.work && ++still === 5) document.title = 'ready'; });
