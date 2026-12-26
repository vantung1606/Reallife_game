import { BufferAttribute, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial } from 'three';
import type { WaterKind, WorldMap } from '../world/types';
import type { Drops, Ripples } from './effects';
import { fishMaterial, fishShape } from './fish';
import { levelAt, waterAt } from './water';

const MANY = 18, NEAR = 46;
/** Who leaps out of which water. */
const LEAPERS: Record<WaterKind, string[]> = { pond: ['ca_ro', 'ca_chep', 'ca_vang'], lake: ['ca_koi', 'ca_chep', 'ca_dieu_hong'], river: ['ca_me', 'ca_chep'], stream: ['ca_ro', 'ca_loc'], sea: ['ca_ngu', 'ca_buom', 'ca_he'] };
interface Swimmer { x: number; z: number; yaw: number; turn: number; speed: number; size: number; level: number; phase: number; shown: number; alive: boolean }

/** Dark shapes that swim just under the surface around the player, and now and then a fish that leaps. For the eye only: what bites is decided by the server. */
export class Shoal {
  readonly mesh: InstancedMesh<BufferGeometry, MeshBasicMaterial>; readonly leaper: Mesh; private readonly swim: InstancedBufferAttribute; private readonly all: Swimmer[] = []; private readonly matrix = new Matrix4(); private readonly clock = { value: 0 }; private readonly skin = fishMaterial(); private nextLeap = 6; private leap: { x: number; y: number; z: number; yaw: number; at: number; size: number; long: number } | null = null; private checked = 0;
  constructor(private readonly map: WorldMap, private readonly ripples: Ripples, private readonly drops: Drops, private readonly heard: (x: number, z: number, size: number) => void) {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([0.34, 0, -0.62, -0.34, 0, -0.62, -0.34, 0, 0.5, 0.34, 0, 0.5]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.swim = new InstancedBufferAttribute(new Float32Array(MANY * 2), 2); g.setAttribute('swim', this.swim);
    const m = new MeshBasicMaterial({ color: new Color('#123f4d'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    m.onBeforeCompile = s => {
      s.uniforms.clock = this.clock; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 swim; varying vec2 vSwim; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSwim = swim; vAt = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float clock; varying vec2 vSwim; varying vec2 vAt;').replace('#include <color_fragment>', `#include <color_fragment>
        { float z = vAt.y, x = abs(vAt.x - 0.13 * sin(clock * 5.0 + vSwim.x + z * 4.5) * smoothstep(0.35, -0.6, z)); float body = 0.145 * sqrt(max(0.0, 1.0 - pow((z - 0.09) / 0.4, 2.0))), stalk = 0.03 + 0.42 * max(0.0, -0.36 - z) * step(-0.58, z), fins = 0.21 * smoothstep(0.02, 0.16, z) * smoothstep(0.26, 0.17, z), wide = max(max(body, stalk * step(z, -0.2)), fins * 0.95);
          diffuseColor.a *= smoothstep(0.035, -0.035, x - wide) * vSwim.y; if (diffuseColor.a < 0.01) discard; }`);
    };
    this.mesh = new InstancedMesh(g, m, MANY); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.leaper = new Mesh(fishShape('ca_chep'), this.skin); this.leaper.visible = false; for (let k = 0; k < MANY; k++) this.all.push({ x: 0, z: 0, yaw: 0, turn: 0, speed: 0.4, size: 0.5, level: 0, phase: k * 2.4, shown: 0, alive: false });
  }
  /** Looks for water somewhere around the player. */
  private settle(s: Swimmer, x: number, z: number) { const a = Math.random() * 6.283, d = 3 + Math.random() ** 0.7 * (NEAR - 10), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (!waterAt(this.map, px, pz, 0.9)) return; Object.assign(s, { x: px, z: pz, yaw: Math.random() * 6.283, turn: 0, speed: 0.25 + Math.random() * 0.45, size: 0.42 + Math.random() ** 2 * 0.75, level: levelAt(this.map, px, pz), shown: 0, alive: true }); }
  update(now: number, dt: number, x: number, z: number, awake: boolean) {
    this.clock.value = now; let n = 0; const check = ++this.checked % 4 === 0;
    if (awake) for (const [k, s] of this.all.entries()) {
      if (!s.alive) { if ((this.checked + k) % 5 === 0) this.settle(s, x, z); continue; } const far = Math.hypot(s.x - x, s.z - z); if (far > NEAR + 6) { s.alive = false; continue; }
      if (check && (this.checked / 4 + k) % 2 === 0) { const clear = (yaw: number) => !!waterAt(this.map, s.x + Math.sin(yaw) * 1.7, s.z + Math.cos(yaw) * 1.7, 0.7); s.turn = clear(s.yaw) ? s.turn * 0.8 + (Math.random() - 0.5) * 0.5 : clear(s.yaw + 0.9) ? 1.6 : clear(s.yaw - 0.9) ? -1.6 : 2.4; }
      s.yaw += s.turn * dt; const go = s.speed * (Math.abs(s.turn) > 1.4 ? 0.35 : 1) * dt; s.x += Math.sin(s.yaw) * go; s.z += Math.cos(s.yaw) * go; s.shown = Math.min(1, s.shown + dt * 0.7); const fade = Math.min(1, (NEAR + 4 - far) / 12) * s.shown;
      this.matrix.makeRotationY(s.yaw).scale({ x: s.size, y: 1, z: s.size } as never).setPosition(s.x, s.level + 0.008 + n * 0.0003, s.z); this.mesh.setMatrixAt(n, this.matrix); this.swim.setXY(n++, s.phase, 0.34 * Math.max(0, fade));
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.swim.needsUpdate = true; } this.hop(now, dt, x, z, awake);
  }
  private hop(now: number, dt: number, x: number, z: number, awake: boolean) {
    const l = this.leap; if (!l) {
      if (!awake || (this.nextLeap -= dt) > 0) return; const s = this.all.filter(q => { const d = Math.hypot(q.x - x, q.z - z); return q.alive && d > 5 && d < 30; })[0]; this.nextLeap = s ? 7 + Math.random() * 12 : 2; const kind = s && waterAt(this.map, s.x, s.z, 1.2); if (!s || !kind) return;
      const codes = LEAPERS[kind]; this.leaper.geometry = fishShape(codes[Math.floor(Math.random() * codes.length)]); this.leap = { x: s.x, y: s.level, z: s.z, yaw: s.yaw, at: now, size: 0.42 + Math.random() * 0.2, long: 0.85 }; s.alive = false; this.splash(now, s.x, s.level, s.z, 0.8); return;
    }
    const t = (now - l.at) / l.long, way = 1.5, m = this.leaper; if (t >= 1) { this.splash(now, l.x + Math.sin(l.yaw) * way, l.y, l.z + Math.cos(l.yaw) * way, 1); this.leap = null; m.visible = false; return; }
    m.visible = true; m.position.set(l.x + Math.sin(l.yaw) * way * t, l.y - 0.12 + 4 * 0.95 * t * (1 - t), l.z + Math.cos(l.yaw) * way * t); m.rotation.set(-Math.atan2(4 * 0.95 * (1 - 2 * t), way), l.yaw, 0.35 * Math.sin(t * 5), 'YXZ'); m.scale.setScalar(l.size); this.skin.live.clock.value = now * 2.2;
  }
  private splash(now: number, x: number, y: number, z: number, size: number) { this.ripples.add(now, x, y, z, 0.9 * size, 1.6, 0.9); this.ripples.add(now, x, y, z, 1.4 * size, 2.1, 0.6, 0.18); this.drops.splash(x, y, z, Math.round(9 * size), 1.7 * size); this.heard(x, z, size); }
}
