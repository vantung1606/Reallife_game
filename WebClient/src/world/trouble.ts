import { AdditiveBlending, CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial } from 'three';

/** Something that happens in the street right now. service: who has to come for it. */
export interface Incident { id: number; kind: 'theft' | 'quarrel' | 'faint' | 'fire'; service: Service; title: string; x: number; z: number; state: 'open' | 'coming' | 'helping' | 'over'; /** How it ended. */ text?: string | null }
export type Service = 'police' | 'fire' | 'ambulance';

/** Flames on a flat card that always faces the camera; the shape is made of moving noise, so there is no picture to load. */
const flames = () => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 }, heat: { value: 1 } },
  vertexShader: 'varying vec2 at; void main() { at = uv; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform float time, heat; varying vec2 at;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
    void main() { vec2 p = vec2(at.x * 2. - 1., at.y); float n = noise(vec2(p.x * 2.6, p.y * 3. - time * 2.4)) * .65 + noise(vec2(p.x * 6., p.y * 6. - time * 4.2)) * .35;
      float body = 1. - smoothstep(.0, .62, abs(p.x + (n - .5) * p.y * .9) + p.y * .62 - (n - .35) * .5); body *= smoothstep(0., .06, p.y) * heat; if (body < .01) discard;
      vec3 c = mix(vec3(.85, .16, .02), vec3(1., .74, .22), smoothstep(.15, .95, body)); gl_FragColor = vec4(c * body * 1.25, body); }`
});
const picture = (size: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d')!); return new CanvasTexture(c); };

interface Shown { group: Group; sign: Sprite; fire?: { card: Mesh<PlaneGeometry, ShaderMaterial>; glow: Mesh<PlaneGeometry, MeshBasicMaterial>; smoke: Sprite[]; heat: number } }

/** What an incident puts into the street: a sign over the place, and for a fire the bin that burns. */
export class TroubleView {
  readonly object = new Group(); private readonly shown = new Map<number, Shown>(); private readonly list = new Map<number, Incident>();
  private readonly sign = picture(128, g => { g.beginPath(); g.moveTo(64, 10); g.lineTo(120, 112); g.lineTo(8, 112); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = g.fillStyle = '#c9341f'; g.stroke(); g.fill(); g.fillStyle = '#fff7e6'; g.fillRect(57, 42, 14, 38); g.beginPath(); g.arc(64, 96, 8.5, 0, 7); g.fill(); });
  private readonly puff = picture(64, g => { const s = g.createRadialGradient(32, 32, 2, 32, 32, 32); s.addColorStop(0, 'rgba(60,58,56,.55)'); s.addColorStop(1, 'rgba(60,58,56,0)'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); });
  private readonly light = picture(128, g => { const s = g.createRadialGradient(64, 64, 4, 64, 64, 64); s.addColorStop(0, '#fff'); s.addColorStop(1, '#000'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); });
  constructor(private readonly ground: (x: number, z: number) => number) {}
  get all() { return [...this.list.values()]; }
  show(i: Incident) { this.list.set(i.id, i); if (!this.shown.has(i.id)) this.shown.set(i.id, this.build(i)); }
  clear() { for (const id of [...this.shown.keys()]) this.drop(id); }
  private drop(id: number) { const s = this.shown.get(id); this.list.delete(id); this.shown.delete(id); s?.group.removeFromParent(); s?.group.traverse(o => { const m = o as Mesh; m.geometry?.dispose(); (m.material as MeshBasicMaterial | undefined)?.dispose(); }); }
  private build(i: Incident): Shown {
    const group = new Group(); group.position.set(i.x, this.ground(i.x, i.z), i.z); this.object.add(group); const sign = new Sprite(new SpriteMaterial({ map: this.sign, fog: false, depthTest: false })); sign.scale.setScalar(0.5); sign.renderOrder = 9; group.add(sign); if (i.kind !== 'fire') return { group, sign };
    const bin = new Mesh(new CylinderGeometry(0.27, 0.22, 0.78, 20, 1, true), new MeshStandardMaterial({ color: '#2f5a48', roughness: 0.7, side: 2 })), burnt = new Mesh(new CylinderGeometry(0.262, 0.255, 0.14, 20), new MeshStandardMaterial({ color: '#14100d', roughness: 1 })); bin.position.y = 0.39; burnt.position.y = 0.67; bin.castShadow = true;
    const card = new Mesh(new PlaneGeometry(0.95, 1.35).translate(0, 0.66, 0), flames()); card.position.y = 0.68; card.frustumCulled = false; const glow = new Mesh(new PlaneGeometry(5, 5).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: this.light, color: '#ff7a22', transparent: true, blending: AdditiveBlending, depthWrite: false })); glow.position.y = 0.05;
    const smoke = Array.from({ length: 5 }, () => new Sprite(new SpriteMaterial({ map: this.puff, transparent: true, depthWrite: false, blending: NormalBlending }))); group.add(bin, burnt, card, glow, ...smoke); return { group, sign, fire: { card, glow, smoke, heat: 1 } };
  }
  /** far: how far the camera is from the player, so that the sign stays readable from above. */
  update(now: number, dt: number, x: number, z: number, night: number) {
    for (const [id, s] of this.shown) {
      const i = this.list.get(id)!, away = Math.hypot(i.x - x, i.z - z); if (away > 190) { this.drop(id); continue; }
      s.sign.visible = i.state === 'open' && away > 3; s.sign.position.y = 2.45 + Math.sin(now * 2.6) * 0.07; s.sign.scale.setScalar(Math.min(1.5, 0.34 + away * 0.014)); const f = s.fire; if (!f) continue;
      f.heat = Math.max(0, f.heat - (i.state === 'helping' ? dt / 7 : i.state === 'over' ? dt / 1.5 : 0)); f.card.visible = f.heat > 0.02; f.card.material.uniforms.time.value = now % 100; f.card.material.uniforms.heat.value = f.heat; f.card.scale.setScalar(0.45 + 0.55 * f.heat);
      f.glow.material.opacity = (0.1 + 0.4 * night) * f.heat * (0.86 + 0.14 * Math.sin(now * 17) * Math.sin(now * 7.3)); f.smoke.forEach((p, k) => { const t = (now * 0.28 + k / 5) % 1; p.position.set(Math.sin(k * 2.4 + t * 2) * 0.16 + t * 0.5, 1.35 + t * 2.6, Math.cos(k * 1.7) * 0.12); p.scale.setScalar(0.5 + t * 1.5); p.material.opacity = Math.sin(t * Math.PI) * (i.state === 'over' ? 0.25 : 0.7); });
    }
  }
  /** An incident is over and everybody has gone. */
  forget(id: number) { this.drop(id); }
}
