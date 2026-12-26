import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, type IUniform, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { Builder, type V3 } from './builder';
import { SURFACE } from './material';
import { lampLit } from './night';
import { breeze } from './weather';
import { randomFrom, rgb, type Rgb } from './types';

/** How one kind of tree grows: a clear trunk, then a crown that fills an egg-shaped space. */
interface Species { seed: number; trunk: number; radius: number; crown: number; wide: number; tall: number; lumps: number; points: number; leader: number; bark: Rgb; hue: number; flower?: string }
/** Chibi pastel storybook trees: plumper rounded cloud-puff crowns & cheerful sakura blossoms. */
const SPECIES: Species[] = [
  { seed: 11, trunk: 2.0, radius: 0.22, crown: 4.5, wide: 3.4, tall: 2.7, lumps: 0.22, points: 280, leader: 0.2, bark: rgb(0xcfa987), hue: 122 },
  { seed: 23, trunk: 2.8, radius: 0.2, crown: 6.2, wide: 2.5, tall: 3.6, lumps: 0.2, points: 270, leader: 0.72, bark: rgb(0xc49a79), hue: 138 },
  { seed: 37, trunk: 2.1, radius: 0.22, crown: 4.3, wide: 3.8, tall: 2.0, lumps: 0.18, points: 280, leader: 0.1, bark: rgb(0xd4ae91), hue: 336, flower: '#ff8fb8' }
];
interface Node { p: V3; parent: number; tips: number; grown: number }
interface Twig { at: V3; dir: V3; size: number; shade: number }
export interface TreeShape { near: Builder; mid: Builder; far: Builder; twigs: Twig[]; middle: V3 }
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const STEP = 0.34, REACHED = 0.5;

/** Places in the crown that want leaves; more of them near its surface, with lumps so that no two sides match. */
function lights(s: Species, random: () => number): V3[] {
  const bumps = Array.from({ length: 7 }, () => unit([random() - 0.5, random() - 0.35, random() - 0.5])), out: V3[] = [];
  while (out.length < s.points) {
    const d = unit([random() * 2 - 1, random() * 2 - 1, random() * 2 - 1]), lump = Math.max(...bumps.map(b => d[0] * b[0] + d[1] * b[1] + d[2] * b[2])), edge = 1 - s.lumps * (1 - lump), r = edge * (0.35 + 0.65 * Math.cbrt(random()));
    out.push([d[0] * s.wide * r, s.crown + d[1] * s.tall * r * (d[1] < 0 ? 0.62 : 1), d[2] * s.wide * r]);
  }
  return out;
}

/** Branches grow step by step towards the nearest unlit places, as real ones do ("space colonisation"). */
function skeleton(s: Species, random: () => number): Node[] {
  const nodes: Node[] = [{ p: [0, -0.1, 0], parent: -1, tips: 0, grown: 0 }], top = s.crown + s.tall * (s.leader - 0.5);
  for (let y = STEP, x = 0, z = 0; y < Math.max(s.trunk, top); y += STEP) { x += (random() - 0.5) * 0.035; z += (random() - 0.5) * 0.035; nodes.push({ p: [x, y, z], parent: nodes.length - 1, tips: 0, grown: 0 }); }
  const first = Math.floor(s.trunk / STEP), goals = lights(s, random).map(p => ({ p, near: 0, away: Infinity }));
  const look = (from: number) => { for (const g of goals) for (let i = Math.max(first, from); i < nodes.length; i++) { const q = nodes[i].p, d = Math.hypot(g.p[0] - q[0], g.p[1] - q[1], g.p[2] - q[2]); if (d < g.away) { g.away = d; g.near = i; } } };
  look(0);
  for (let turn = 0; turn < 70 && goals.length; turn++) {
    const pull = new Map<number, V3>(); for (const g of goals) { const q = nodes[g.near].p; pull.set(g.near, add(pull.get(g.near) ?? [0, 0, 0], unit([g.p[0] - q[0], g.p[1] - q[1], g.p[2] - q[2]]), 1)); }
    const from = nodes.length;
    for (const [i, v] of pull) { if (nodes[i].grown > 2) continue; const u = unit(v), d = unit([u[0] + (random() - 0.5) * 0.35, u[1] + 0.12, u[2] + (random() - 0.5) * 0.35]); nodes[i].grown++; nodes.push({ p: add(nodes[i].p, d, STEP), parent: i, tips: 0, grown: 0 }); }
    if (nodes.length === from) break;
    look(from); for (let k = goals.length - 1; k >= 0; k--) if (goals[k].away < REACHED || nodes[goals[k].near].grown > 2) goals.splice(k, 1);
  }
  const has = new Set(nodes.map(n => n.parent)); for (let i = nodes.length - 1; i > 0; i--) { if (!has.has(i)) nodes[i].tips = 1; nodes[nodes[i].parent].tips += nodes[i].tips; }
  return nodes;
}

export function growTree(s: Species): TreeShape {
  const random = randomFrom(s.seed), nodes = skeleton(s, random), power = Math.log(s.radius / 0.011) / Math.log(nodes[0].tips), thick = (i: number) => { const y = nodes[i].p[1]; return 0.011 * Math.pow(nodes[i].tips, power) * (1 + 0.75 * Math.exp(-Math.max(0, y) * 5.5)); };
  const children = nodes.map(() => [] as number[]); nodes.forEach((n, i) => { if (i) children[n.parent].push(i); });
  const near = new Builder(), mid = new Builder(), far = new Builder(), starts = [0];
  while (starts.length) {
    const at = starts.pop()!, line = [at]; for (let i = at; children[i].length;) { const next = children[i].reduce((a, b) => nodes[b].tips > nodes[a].tips ? b : a); for (const c of children[i]) if (c !== next) starts.push(c); line.push(next); i = next; }
    const parent = nodes[at].parent, whole = parent >= 0 ? [parent, ...line] : line, r = thick(at), kept = (every: number) => whole.filter((_, k) => k % every === 0 || k === whole.length - 1 || (parent < 0 && every < 5 && k < 4));
    const draw = (b: Builder, every: number, sides: number) => { const list = kept(every); b.tube(list.map(i => nodes[i].p), list.map(i => Math.min(thick(i), parent >= 0 ? r * 1.1 : 9)), sides, SURFACE.bark, s.bark); };
    draw(near, r > 0.05 ? 1 : 2, r > 0.12 ? 12 : r > 0.05 ? 7 : r > 0.025 ? 5 : 3); if (r > 0.035) draw(mid, 3, r > 0.12 ? 7 : 4); if (parent < 0) draw(far, 7, 4);
  }
  const middle: V3 = [0, s.crown - s.tall * 0.25, 0], twigs: Twig[] = [];
  nodes.forEach((n, i) => { if (i === 0 || n.tips > 2 || n.p[1] < s.trunk) return; const d = unit([n.p[0] - nodes[n.parent].p[0], n.p[1] - nodes[n.parent].p[1], n.p[2] - nodes[n.parent].p[2]]), q: V3 = [n.p[0] / s.wide, (n.p[1] - s.crown) / s.tall, n.p[2] / s.wide], depth = Math.min(1, Math.hypot(...q)); twigs.push({ at: n.p, dir: d, size: 0.46 + random() * 0.2, shade: 0.42 + 0.44 * depth * depth + 0.14 * Math.max(-0.6, q[1]) + (random() - 0.5) * 0.14 }); });
  return { near, mid, far, twigs, middle };
}

/** Sprays of leaves: each card starts on its twig and points the way the twig grew. */
function foliage(t: TreeShape, every: number, cards: number, scale: number, seed: number): BufferGeometry {
  const random = randomFrom(seed), p: number[] = [], n: number[] = [], uv: number[] = [], c: number[] = [], index: number[] = [];
  t.twigs.forEach((l, i) => {
    if (i % every) return; const out = unit([l.at[0] - t.middle[0], l.at[1] - t.middle[1], l.at[2] - t.middle[2]]);
    for (let k = 0; k < cards; k++) {
      const up = unit([l.dir[0] * 0.5 + out[0] * 0.5 + (random() - 0.5) * 1.1, l.dir[1] * 0.4 + out[1] * 0.3 + (random() - 0.5) * 0.9 - 0.08, l.dir[2] * 0.5 + out[2] * 0.5 + (random() - 0.5) * 1.1]), roll = unit([random() - 0.5, random() - 0.5, random() - 0.5]), side = unit([up[1] * roll[2] - up[2] * roll[1], up[2] * roll[0] - up[0] * roll[2], up[0] * roll[1] - up[1] * roll[0]]), s = l.size * scale, first = p.length / 3, normal = unit([out[0] + up[0] * 0.35, out[1] + up[1] * 0.35 + 0.35, out[2] + up[2] * 0.35]);
      for (const [a, b] of [[-1, 0], [1, 0], [1, 2], [-1, 2]]) { const q = add(add(add(l.at, side, a * s), up, (b - 0.35) * s), out, b === 2 ? -0.1 * s : 0); p.push(...q); n.push(...normal); uv.push((a + 1) / 2, b / 2); const v = l.shade * (b ? 1.06 : 0.86); c.push(v, v, v); }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  });
  return cardMesh(p, n, uv, c, index);
}
function cardMesh(p: number[], n: number[], uv: number[], c: number[], index: number[]): BufferGeometry {
  const g = new BufferGeometry(); for (const [name, list, size] of [['position', p, 3], ['normal', n, 3], ['uv', uv, 2], ['color', c, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  g.setIndex(index); return g;
}

type Ink = CanvasRenderingContext2D;
function canvas(size: number, draw: (g: Ink) => void): CanvasTexture { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!; g.lineCap = 'round'; draw(g); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 2; return t; }
function leaf(g: Ink, x: number, y: number, turn: number, l: number, w: number, hue: number, light: number, sat: number) {
  g.save(); g.translate(x, y); g.rotate(turn); const f = g.createLinearGradient(0, -w, 0, w); f.addColorStop(0, `hsl(${hue},${sat}%,${light + 5}%)`); f.addColorStop(0.49, `hsl(${hue},${sat}%,${light + 2}%)`); f.addColorStop(0.51, `hsl(${hue + 4},${sat}%,${light - 4}%)`); f.addColorStop(1, `hsl(${hue + 4},${sat}%,${light - 2}%)`); g.fillStyle = f;
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -w, l * 0.7, -w * 0.9, l, 0); g.bezierCurveTo(l * 0.7, w * 0.9, l * 0.25, w, 0, 0); g.fill(); g.strokeStyle = `hsla(${hue - 14},${sat - 6}%,${light + 15}%,.55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.95, 0); g.stroke(); g.restore();
}
/** A spray of twigs with leaves on both sides, drawn once per kind of tree. */
const spray = (s: Species) => canvas(512, g => {
  const random = randomFrom(s.seed * 97 + 5), stems: [number, number, number, number][] = [[256, 505, -Math.PI / 2, 390]]; for (let k = 0; k < 9; k++) { const t = 0.12 + k * 0.095, sideways = k % 2 ? 1 : -1; stems.push([256 + (random() - 0.5) * 8, 505 - 390 * t, -Math.PI / 2 + sideways * (0.85 + random() * 0.35), 215 * (1 - t * 0.45)]); }
  for (const [x, y, a, l] of stems) { g.strokeStyle = '#9c6e4b'; g.lineWidth = l > 300 ? 6 : 3.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (const pass of [0, 1]) for (const [x, y, a, l] of stems) for (let d = 16 + pass * 7; d <= l; d += 21) for (const side of [-1, 1]) { if (random() < 0.08) continue; const len = 54 + random() * 24; leaf(g, x + Math.cos(a) * d, y + Math.sin(a) * d, a + side * (0.55 + random() * 0.5), len, len * 0.39, s.hue - 4 + (random() - 0.5) * 16, 48 + pass * 8 + random() * 10, 62 + random() * 14); }
  if (s.flower) for (let k = 0; k < 28; k++) { const r = 135 * Math.sqrt(random()), q = random() * 6.283, x = 256 + Math.cos(q) * r * 1.4, y = 210 + Math.sin(q) * r * 1.3; g.fillStyle = k % 2 ? s.flower : '#ffc2db'; for (let i = 0; i < 5; i++) { const w = i * 1.257 + k; g.globalAlpha = 0.95; g.beginPath(); g.ellipse(x + Math.cos(w) * 8, y + Math.sin(w) * 8, 10, 6.5, w, 0, 6.3); g.fill(); } g.globalAlpha = 1; g.fillStyle = '#ffe58a'; g.beginPath(); g.arc(x, y, 3.2, 0, 6.3); g.fill(); }
});
const frondPicture = () => canvas(512, g => {
  const random = randomFrom(71); for (let y = 500; y > 14; y -= 6.5) for (const side of [-1, 1]) { const t = 1 - y / 512, l = 235 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) + 16; leaf(g, 256, y, -Math.PI / 2 + side * (1.12 - t * 0.55 + (random() - 0.5) * 0.12), l, 9, 118 + random() * 10, 48 + random() * 10, 62); }
  g.strokeStyle = '#a89f54'; g.lineWidth = 7; g.beginPath(); g.moveTo(256, 512); g.lineTo(256, 20); g.stroke();
});

/** Metres from the eye to what the player looks at. Leaves in between, in the middle of the view, dissolve. */
export const seeThrough = { value: 0 };
/** Leaves glow when the sun is behind them, sway in the wind, and differ a little from tree to tree. */
function leafMaterial(map: CanvasTexture, time: IUniform<number>): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map, alphaTest: 0.36, alphaToCoverage: true, side: DoubleSide, vertexColors: true, roughness: 0.62, envMapIntensity: 0.55 });
  m.onBeforeCompile = s => {
    lampLit(s); s.uniforms.time = time; s.uniforms.force = breeze.force; s.uniforms.seeThrough = seeThrough;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, force;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n{ float k = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); vColor.rgb *= mix(vec3(0.86, 0.92, 0.84), vec3(1.16, 1.06, 0.92), k); }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = instanceMatrix[3].x + instanceMatrix[3].z, high = max(0.0, position.y - 2.0); transformed.xz += vec2(sin(time * 0.9 + k), cos(time * 0.7 + k)) * (0.009 + 0.03 * force) * high; transformed.x += 0.022 * force * high; transformed += vec3(sin(time * 2.6 + k + position.x * 3.1), sin(time * 3.1 + position.z * 2.7), cos(time * 2.3 + position.y * 3.0)) * (0.012 + 0.028 * force) * uv.y; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float seeThrough;')
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n{ float near = seeThrough + 1.0 - abs(vViewPosition.z), aside = length(vViewPosition.xy) / max(0.1, abs(vViewPosition.z)); float gone = smoothstep(0.0, 2.0, near) * (1.0 - smoothstep(0.28, 0.6, aside)); if (seeThrough > 0.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < gone * 1.05) discard; }')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal; float faceDirection = 1.0;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.06; reflectedLight.indirectSpecular *= 0.05;\n#if NUM_DIR_LIGHTS > 0\n{ vec3 L = directionalLights[0].direction; float through = max(0.0, 0.35 - dot(normal, L)) * 0.32 + pow(max(0.0, dot(normalize(-vViewPosition), L)), 5.0) * 0.55; reflectedLight.directDiffuse += material.diffuseContribution * vec3(1.15, 1.2, 0.45) * directionalLights[0].color * through * 0.31 * smoothstep(0.35, 0.95, vColor.g); }\n#endif');
  };
  return m;
}

export interface TreeModel { bark: [BufferGeometry, BufferGeometry, BufferGeometry]; leaves: [BufferGeometry, BufferGeometry, BufferGeometry]; material: MeshStandardMaterial }
/** A palm: a ringed trunk and arching fronds, each folded along its middle. */
function palm(time: IUniform<number>): TreeModel {
  const random = randomFrom(5), top = 6.6, stem = (rings: number, sides: number) => { const b = new Builder(), path: V3[] = [], radii: number[] = []; for (let k = 0; k <= rings; k++) { const t = k / rings; path.push([Math.sin(t * 1.4) * 0.35, t * top - 0.1, Math.sin(t * 2.1) * 0.16]); radii.push((0.15 + 0.13 * Math.exp(-t * 14) - t * 0.03) * (sides > 6 && k % 2 ? 1.045 : 1)); } b.tube(path, radii, sides, SURFACE.bark, rgb(0xd2cfc8)); return b.build(); };
  const crown = (count: number, steps: number, width: number) => {
    const p: number[] = [], n: number[] = [], uv: number[] = [], c: number[] = [], index: number[] = [], x0 = Math.sin(1.4) * 0.35, z0 = Math.sin(2.1) * 0.16;
    for (let k = 0; k < count; k++) {
      const q = k * 2.4 + random() * 0.3, age = k / count, rise = 1.25 - age * 1.55, long = 2.7 + random() * 0.5, d = [Math.cos(q), Math.sin(q)], first = p.length / 3; let r = 0.05, y = top - 0.12 + (1 - age) * 0.15, a = rise;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, half = width * Math.min(1, 0.35 + t * 2.4), droop = 0.24 + age * 0.12;
        for (const s of [-1, 0, 1]) { p.push(x0 + d[0] * r - d[1] * s * half, y - Math.abs(s) * half * droop, z0 + d[1] * r + d[0] * s * half); const o = unit([d[0] * 0.35 - d[1] * s * 0.4, 0.9, d[1] * 0.35 + d[0] * s * 0.4]); n.push(...o); uv.push((s + 1) / 2, t); const v = (0.62 + 0.3 * (1 - age)) * (0.7 + 0.35 * t); c.push(v, v, v); }
        if (i < steps) { const v = first + i * 3; for (const j of [0, 1]) index.push(v + j, v + j + 1, v + j + 4, v + j, v + j + 4, v + j + 3); }
        r += Math.cos(a) * long / steps; y += Math.sin(a) * long / steps; a -= (1.5 + age * 0.5) / steps;
      }
    }
    return cardMesh(p, n, uv, c, index);
  };
  return { bark: [stem(44, 12), stem(10, 7), stem(3, 4)], leaves: [crown(24, 7, 0.55), crown(16, 4, 0.6), crown(9, 3, 0.8)], material: leafMaterial(frondPicture(), time) };
}
/** Every kind of tree in the city, each in three levels of detail. The last one is the palm. */
export function treeModels(time: IUniform<number>): TreeModel[] {
  return [...SPECIES.map(s => { const t = growTree(s); return { bark: [t.near.build(), t.mid.build(), t.far.build()], leaves: [foliage(t, 1, 3, 1, s.seed), foliage(t, 2, 2, 1.45, s.seed), foliage(t, 7, 1, 2.7, s.seed)], material: leafMaterial(spray(s), time) } as TreeModel; }), palm(time)];
}
export { SPECIES };
