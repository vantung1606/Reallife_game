import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';

/** Single source of truth for bicycle geometry, matched to REALM's 1.45m Chibi skeleton (rig.json). */
export const BIKE_FIT = {
  wheelRadius: 0.275,
  rimOuter: 0.243,
  rimInner: 0.222,
  rearAxle: [0, 0.275, -0.415] as const,
  frontAxle: [0, 0.275, 0.445] as const,
  wheelbase: 0.86,
  length: 1.41,
  width: 0.56,
  bb: [0, 0.215, -0.055] as const,
  crankLength: 0.125,
  pedalX: 0.115,
  seatCollar: [0, 0.46, -0.13] as const,
  saddle: [0, 0.515, -0.145] as const,
  headBottom: [0, 0.525, 0.305] as const,
  headTop: [0, 0.635, 0.269] as const,
  grip: [0.205, 0.725, 0.135] as const,
  /** Lean angle when resting on left kickstand (+X side). */
  parkedLean: 0.145,
} as const;

export const BIKE_PAINTS = [
  0x0f766e, // Emerald Teal
  0xc83e3b, // Crimson Sport
  0x1f3a5f, // Midnight Navy
  0xd9dce1, // Champagne Silver
  0xe3723d, // Sunset Coral
  0x4f7754, // Forest Sage
  0x4a6fa5, // Slate Blue
  0xefe8d8, // Ivory Cream
] as const;

export interface BicycleRig {
  readonly root: Group;
  /** Tilts sideways on turn or kickstand, pitches slightly under braking. */
  readonly frame: Group;
  /** Pivots around the 72° head-tube axis so handlebars + fork steer together. */
  readonly fork: Group;
  readonly frontWheel: Group;
  readonly rearWheel: Group;
  readonly crank: Group;
  readonly leftPedal: Group;
  readonly rightPedal: Group;
  readonly pulleys: Mesh[];
  readonly kickstand: Group;
  readonly headLens: MeshStandardMaterial;
  readonly tailLens: MeshStandardMaterial;
  readonly chainTex: CanvasTexture;
  /** Applies animation state from physics; parked = kickstand deployed. snap skips smoothing (used for previews/spawns). */
  update(s: { steer: number; lean: number; pitch: number; wheel: number; crank: number; braking: boolean; parked: boolean; night?: number; snap?: boolean }): void;
  /** Exact left/right grip positions in the bike root's local frame (after fork steer & lean). */
  gripWorld(side: 1 | -1, out: Vector3): Vector3;
  /** Exact left/right pedal spindle centers in the bike root's local frame. */
  pedalLocal(side: 1 | -1, out: Vector3): Vector3;
  dispose(): void;
}

/** Shared procedural textures & materials built once across all bicycles. */
interface SharedAssets {
  tireBump: CanvasTexture;
  tireRough: CanvasTexture;
  leatherBump: CanvasTexture;
  gripBump: CanvasTexture;
  chainMap: CanvasTexture;
  chainBump: CanvasTexture;
  tireMat: MeshStandardMaterial;
  rimMat: MeshStandardMaterial;
  brakeTrackMat: MeshStandardMaterial;
  chromeMat: MeshStandardMaterial;
  alloyMat: MeshStandardMaterial;
  darkAlloyMat: MeshStandardMaterial;
  rubberMat: MeshStandardMaterial;
  leatherMat: MeshStandardMaterial;
  brassMat: MeshStandardMaterial;
  cableMat: MeshStandardMaterial;
  amberRefMat: MeshPhysicalMaterial;
  whiteRefMat: MeshPhysicalMaterial;
  redRefMat: MeshPhysicalMaterial;
  bottleMat: MeshPhysicalMaterial;
  tireGeo: LatheGeometry;
  rimGeo: LatheGeometry;
  trackGeo: LatheGeometry;
  rotorGeo: ExtrudeGeometry;
  chainringGeo: ExtrudeGeometry;
  cassetteGeo: ExtrudeGeometry[];
  spokeGeo: CylinderGeometry;
  nippleGeo: CylinderGeometry;
  reflectorGeo: ExtrudeGeometry;
  boltGeo: CylinderGeometry;
}

let SHARED: SharedAssets | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTex(c: HTMLCanvasElement, repeatX: number, repeatY: number, srgb = false): CanvasTexture {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.minFilter = LinearMipmapLinearFilter;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function buildTireTextures() {
  const [bc, bx] = makeCanvas(256, 256);
  const [rc, rx] = makeCanvas(256, 256);
  bx.fillStyle = '#909090'; bx.fillRect(0, 0, 256, 256);
  rx.fillStyle = '#dcdcdc'; rx.fillRect(0, 0, 256, 256);
  // Center slick spine + angled chevron water sipes + micro-knurled shoulders
  bx.fillStyle = '#b4b4b4'; bx.fillRect(108, 0, 40, 256);
  bx.strokeStyle = '#181818'; bx.lineWidth = 7; bx.lineCap = 'round';
  rx.strokeStyle = '#ffffff'; rx.lineWidth = 8;
  for (let y = -16; y < 280; y += 32) {
    for (const s of [-1, 1]) {
      bx.beginPath(); bx.moveTo(128 + s * 18, y); bx.lineTo(128 + s * 86, y + 18); bx.stroke();
      rx.beginPath(); rx.moveTo(128 + s * 18, y); rx.lineTo(128 + s * 86, y + 18); rx.stroke();
      bx.beginPath(); bx.moveTo(128 + s * 32, y + 16); bx.lineTo(128 + s * 68, y + 26); bx.stroke();
    }
  }
  // Fine shoulder ridges
  bx.fillStyle = '#686868';
  for (let y = 0; y < 256; y += 8) {
    bx.fillRect(10, y, 22, 3);
    bx.fillRect(224, y, 22, 3);
  }
  return {
    tireBump: finalizeTex(bc, 2, 14),
    tireRough: finalizeTex(rc, 2, 14),
  };
}

function buildLeatherBump(): CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#787878'; g.fillRect(0, 0, 128, 128);
  let seed = 42;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 1600; i++) {
    const v = 90 + Math.floor(rnd() * 80);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.arc(rnd() * 128, rnd() * 128, 0.9 + rnd() * 1.4, 0, Math.PI * 2); g.fill();
  }
  // Subtle stitch dots near edge
  g.fillStyle = '#383838';
  for (let x = 4; x < 128; x += 10) g.fillRect(x, 10, 4, 2);
  return finalizeTex(c, 3, 3);
}

function buildGripBump(): CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#404040'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#c8c8c8';
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 12) {
      g.fillRect(x + ((y / 8) % 2 ? 6 : 0), y, 7, 4);
    }
  }
  return finalizeTex(c, 3, 2);
}

function buildChainTextures() {
  const [mc, mg] = makeCanvas(256, 64);
  const [bc, bg] = makeCanvas(256, 64);
  mg.fillStyle = '#32353a'; mg.fillRect(0, 0, 256, 64);
  bg.fillStyle = '#202020'; bg.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 4; i++) {
    const x = i * 64;
    // Outer plate figure-eight
    mg.fillStyle = i % 2 === 0 ? '#aeb4bc' : '#858b94';
    bg.fillStyle = i % 2 === 0 ? '#f0f0f0' : '#b8b8b8';
    const r = i % 2 === 0 ? 18 : 14;
    for (const cx of [x + 12, x + 52]) {
      mg.beginPath(); mg.arc(cx, 32, r, 0, Math.PI * 2); mg.fill();
      bg.beginPath(); bg.arc(cx, 32, r, 0, Math.PI * 2); bg.fill();
    }
    mg.fillRect(x + 12, 32 - r * 0.72, 40, r * 1.44);
    bg.fillRect(x + 12, 32 - r * 0.72, 40, r * 1.44);
    // Steel link pin
    mg.fillStyle = '#4a4e54';
    mg.beginPath(); mg.arc(x + 12, 32, 6, 0, Math.PI * 2); mg.fill();
    mg.beginPath(); mg.arc(x + 52, 32, 6, 0, Math.PI * 2); mg.fill();
    bg.fillStyle = '#606060';
    bg.beginPath(); bg.arc(x + 12, 32, 6, 0, Math.PI * 2); bg.fill();
  }
  return {
    chainMap: finalizeTex(mc, 18, 1, true),
    chainBump: finalizeTex(bc, 18, 1),
  };
}

/** Gear / sprocket profile centered on origin in XY plane, extruded along Z. */
function makeSprocketGeo(teeth: number, outerR: number, rootR: number, innerR: number, thickness: number, cutouts = 0, cutoutInner = 0, cutoutOuter = 0): ExtrudeGeometry {
  const s = new Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step, a1 = a0 + step * 0.22, a2 = a0 + step * 0.44, a3 = a0 + step * 0.72;
    const p0x = Math.cos(a0) * rootR, p0y = Math.sin(a0) * rootR;
    if (i === 0) s.moveTo(p0x, p0y); else s.lineTo(p0x, p0y);
    s.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    s.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    s.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR);
  }
  s.closePath();
  if (innerR > 0.002) {
    const hole = new Shape();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  if (cutouts > 0) {
    const span = (Math.PI * 2) / cutouts;
    for (let i = 0; i < cutouts; i++) {
      const aStart = i * span + 0.17, aEnd = (i + 1) * span - 0.17;
      const w = new Shape();
      w.absarc(0, 0, cutoutOuter, aStart, aEnd, false);
      w.absarc(0, 0, cutoutInner, aEnd, aStart, true);
      w.closePath();
      s.holes.push(w);
    }
  }
  const g = new ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -thickness / 2);
  g.rotateY(Math.PI / 2); // Align face normal along X axis (wheel/crank axle)
  g.computeVertexNormals();
  return g;
}

/** Drilled stainless steel disc rotor in YZ plane around X axle. */
function makeRotorGeo(radius: number): ExtrudeGeometry {
  const s = new Shape();
  s.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const center = new Shape(); center.absarc(0, 0, 0.015, 0, Math.PI * 2, true); s.holes.push(center);
  // 6 sweeping inner carrier cutouts
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 + 0.16, a1 = ((i + 1) / 6) * Math.PI * 2 - 0.18;
    const h = new Shape();
    h.absarc(0, 0, radius * 0.68, a0, a1, false);
    h.absarc(0, 0, radius * 0.36, a1, a0, true);
    h.closePath(); s.holes.push(h);
  }
  // 12 outer cooling holes
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const h = new Shape();
    h.absarc(Math.cos(a) * radius * 0.84, Math.sin(a) * radius * 0.84, radius * 0.048, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new ExtrudeGeometry(s, { depth: 0.0022, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -0.0011);
  g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** Smooth rounded tire profile around X axis (outer radius = BIKE_FIT.wheelRadius = 0.275). */
function makeTireGeo(): LatheGeometry {
  const R = BIKE_FIT.wheelRadius, rim = BIKE_FIT.rimOuter;
  const pts: Vector2[] = [];
  const half = 0.0165, mid = rim + (R - rim) * 0.42;
  const profile: [number, number][] = [
    [-0.0105, rim - 0.003], [-0.0125, rim + 0.004], [-0.016, mid - 0.004],
    [-half, mid + 0.004], [-0.0135, R - 0.007], [-0.008, R - 0.0018],
    [0, R],
    [0.008, R - 0.0018], [0.0135, R - 0.007], [half, mid + 0.004],
    [0.016, mid - 0.004], [0.0125, rim + 0.004], [0.0105, rim - 0.003],
  ];
  for (const [x, y] of profile) pts.push(new Vector2(y, x));
  const g = new LatheGeometry(pts, 48);
  g.rotateZ(Math.PI / 2); // Lathe revolves around Y; rotating Z brings axis to X
  g.computeVertexNormals();
  return g;
}

/** Double-wall aero rim core (dark anodized) and machined silver sidewall track. */
function makeRimGeos() {
  const ro = BIKE_FIT.rimOuter, ri = BIKE_FIT.rimInner;
  const rimPts = [
    [ri, -0.0055], [ri + 0.003, -0.009], [ro - 0.006, -0.0105], [ro - 0.006, -0.011],
    [ro, -0.0112], [ro, -0.0088], [ro - 0.004, -0.008], [ro - 0.004, 0.008],
    [ro, 0.0088], [ro, 0.0112], [ro - 0.006, 0.011], [ro - 0.006, 0.0105],
    [ri + 0.003, 0.009], [ri, 0.0055], [ri, -0.0055],
  ].map(([r, x]) => new Vector2(r, x));
  const rimGeo = new LatheGeometry(rimPts, 44);
  rimGeo.rotateZ(Math.PI / 2);
  rimGeo.computeVertexNormals();

  // Thin machined silver sidewall strips
  const tPts = [
    [ro - 0.0065, 0.0106], [ro - 0.0004, 0.0114], [ro - 0.0004, 0.0118], [ro - 0.0065, 0.0112],
  ].map(([r, x]) => new Vector2(r, x));
  const trackGeo = new LatheGeometry(tPts, 44);
  trackGeo.rotateZ(Math.PI / 2);
  trackGeo.computeVertexNormals();
  return { rimGeo, trackGeo };
}

function makeReflectorGeo(): ExtrudeGeometry {
  const s = new Shape();
  s.absellipse(0, 0, 0.022, 0.011, 0, Math.PI * 2, false, 0);
  const g = new ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2 });
  g.translate(0, 0, -0.002);
  g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

function getShared(): SharedAssets {
  if (SHARED) return SHARED;
  const { tireBump, tireRough } = buildTireTextures();
  const leatherBump = buildLeatherBump();
  const gripBump = buildGripBump();
  const { chainMap, chainBump } = buildChainTextures();
  const { rimGeo, trackGeo } = makeRimGeos();
  const teeth = [28, 24, 21, 18, 16, 14, 12];
  const cassetteGeo = teeth.map((t, i) => makeSprocketGeo(t, 0.026 + (6 - i) * 0.0068, 0.022 + (6 - i) * 0.0065, 0.013, 0.0018));

  SHARED = {
    tireBump, tireRough, leatherBump, gripBump, chainMap, chainBump,
    tireMat: new MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.9, metalness: 0.02, bumpMap: tireBump, bumpScale: 0.0055, roughnessMap: tireRough }),
    rimMat: new MeshStandardMaterial({ color: 0x26292e, roughness: 0.36, metalness: 0.72 }),
    brakeTrackMat: new MeshStandardMaterial({ color: 0xc8cdd4, roughness: 0.24, metalness: 0.9 }),
    chromeMat: new MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.16, metalness: 0.96 }),
    alloyMat: new MeshStandardMaterial({ color: 0x9ca3ad, roughness: 0.3, metalness: 0.85 }),
    darkAlloyMat: new MeshStandardMaterial({ color: 0x2c3038, roughness: 0.34, metalness: 0.78 }),
    rubberMat: new MeshStandardMaterial({ color: 0x222021, roughness: 0.88, metalness: 0.02, bumpMap: gripBump, bumpScale: 0.003 }),
    leatherMat: new MeshStandardMaterial({ color: 0x3b261b, roughness: 0.68, metalness: 0.04, bumpMap: leatherBump, bumpScale: 0.0025 }),
    brassMat: new MeshStandardMaterial({ color: 0xd5a84b, roughness: 0.22, metalness: 0.92 }),
    cableMat: new MeshStandardMaterial({ color: 0x181a1d, roughness: 0.52, metalness: 0.15 }),
    amberRefMat: new MeshPhysicalMaterial({ color: 0xf58b1f, emissive: 0x612b00, emissiveIntensity: 0.25, roughness: 0.18, transmission: 0.25, transparent: true, opacity: 0.92 }),
    whiteRefMat: new MeshPhysicalMaterial({ color: 0xf4f7fb, roughness: 0.15, clearcoat: 0.8, transparent: true, opacity: 0.9 }),
    redRefMat: new MeshPhysicalMaterial({ color: 0xd82020, emissive: 0x550000, emissiveIntensity: 0.2, roughness: 0.18, clearcoat: 0.8, transparent: true, opacity: 0.92 }),
    bottleMat: new MeshPhysicalMaterial({ color: 0xedf2f5, roughness: 0.28, metalness: 0, clearcoat: 0.3, transparent: true, opacity: 0.92 }),
    tireGeo: makeTireGeo(),
    rimGeo, trackGeo,
    rotorGeo: makeRotorGeo(0.068),
    chainringGeo: makeSprocketGeo(44, 0.079, 0.073, 0.017, 0.0032, 4, 0.032, 0.061),
    cassetteGeo,
    spokeGeo: new CylinderGeometry(0.00105, 0.00105, 1, 5),
    nippleGeo: new CylinderGeometry(0.002, 0.0016, 0.009, 6),
    reflectorGeo: makeReflectorGeo(),
    boltGeo: new CylinderGeometry(0.0032, 0.0032, 0.005, 6),
  };
  return SHARED;
}

/** Builds a smooth tube passing through 3D points. */
function tube(points: [number, number, number][], radius: number, mat: MeshStandardMaterial, tubular = 16, radial = 10, shadow = true): Mesh {
  const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
  const m = new Mesh(new TubeGeometry(curve, tubular, radius, radial, false), mat);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

/** Cylinder segment between two 3D points with exact endpoint caps. */
function strut(a: [number, number, number], b: [number, number, number], rTop: number, rBot: number, mat: MeshStandardMaterial, segs = 14, shadow = true): Mesh {
  const va = new Vector3(...a), vb = new Vector3(...b), dir = vb.clone().sub(va), len = dir.length();
  const m = new Mesh(new CylinderGeometry(rTop, rBot, len, segs), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

/** Ergonomic sport saddle built from smooth lofted rounded cross-sections. */
function buildSaddleMesh(leatherMat: MeshStandardMaterial, darkMat: MeshStandardMaterial, railMat: MeshStandardMaterial): Group {
  const g = new Group();
  // Loft a smooth contoured profile from rear wing (-0.11) to narrow nose (+0.10)
  const stations: [z: number, halfW: number, yTop: number, yBot: number][] = [
    [-0.105, 0.016, -0.003, -0.016],
    [-0.09, 0.052, 0.002, -0.018],
    [-0.06, 0.066, 0.004, -0.02],
    [-0.02, 0.055, -0.001, -0.02],
    [0.02, 0.028, -0.002, -0.018],
    [0.06, 0.019, -0.001, -0.015],
    [0.095, 0.015, -0.002, -0.013],
    [0.108, 0.005, -0.006, -0.011],
  ];
  const ringPts = 16;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  stations.forEach(([z, hw, yt, yb], s) => {
    const cy = (yt + yb) / 2, ry = (yt - yb) / 2;
    for (let i = 0; i <= ringPts; i++) {
      const a = (i / ringPts) * Math.PI * 2;
      const sx = Math.cos(a), sy = Math.sin(a);
      // Slight central ergonomic relief dimple on top (keeps plenty of thickness above seatpost clamp!)
      const dip = sy > 0.4 ? -0.0018 * Math.pow(1 - Math.abs(sx), 2) * (s >= 2 && s <= 5 ? 1 : 0.25) : 0;
      const x = sx * hw;
      const y = cy + sy * ry + (sy > 0 ? 0 : Math.abs(sx) * 0.002) + dip;
      verts.push(x, y, z);
      uvs.push(i / ringPts, s / (stations.length - 1));
    }
  });
  const stride = ringPts + 1;
  for (let s = 0; s < stations.length - 1; s++) {
    for (let i = 0; i < ringPts; i++) {
      const a = s * stride + i, b = a + 1, c = (s + 1) * stride + i, d = c + 1;
      // Outward-facing winding (CCW viewed from outside the saddle)
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const top = new Mesh(geo, leatherMat);
  top.castShadow = true; top.receiveShadow = true;
  g.add(top);

  // Twin chromoly rails tucked cleanly underneath saddle shell
  for (const s of [-1, 1]) {
    g.add(tube([
      [s * 0.028, -0.022, -0.068],
      [s * 0.019, -0.036, -0.04],
      [s * 0.019, -0.036, 0.035],
      [s * 0.008, -0.02, 0.068],
    ], 0.0032, railMat, 14, 7, false));
  }
  // Micro-adjust rail clamp
  const clamp = new Mesh(new CylinderGeometry(0.012, 0.012, 0.04, 12), darkMat);
  clamp.rotation.z = Math.PI / 2; clamp.position.set(0, -0.034, -0.004);
  g.add(clamp);
  return g;
}

/** One complete bicycle wheel with grooved tire, double-wall rim, 28 cross-laced spokes, disc rotor, optional 7-speed cassette. */
function buildWheel(assets: SharedAssets, isRear: boolean): Group {
  const g = new Group();
  const tire = new Mesh(assets.tireGeo, assets.tireMat); tire.castShadow = true; tire.receiveShadow = true;
  const rim = new Mesh(assets.rimGeo, assets.rimMat); rim.castShadow = true;
  const trackR = new Mesh(assets.trackGeo, assets.brakeTrackMat);
  const trackL = new Mesh(assets.trackGeo, assets.brakeTrackMat); trackL.rotation.y = Math.PI;
  g.add(tire, rim, trackR, trackL);

  // Brass Presta valve stem & cap
  const valve = new Mesh(new CylinderGeometry(0.0022, 0.0022, 0.026, 6), assets.brassMat);
  valve.position.set(0, BIKE_FIT.rimInner - 0.011, 0);
  const cap = new Mesh(new CylinderGeometry(0.0027, 0.0027, 0.008, 6), assets.darkAlloyMat);
  cap.position.set(0, BIKE_FIT.rimInner - 0.025, 0);
  g.add(valve, cap);

  // Flanged alloy hub body
  const hubBody = new Mesh(new CylinderGeometry(0.012, 0.012, 0.076, 16), assets.darkAlloyMat);
  hubBody.rotation.z = Math.PI / 2;
  g.add(hubBody);
  const flangeOffset = isRear ? 0.026 : 0.03;
  for (const s of [-1, 1]) {
    const fl = new Mesh(new CylinderGeometry(0.026, 0.026, 0.004, 20), assets.darkAlloyMat);
    fl.rotation.z = Math.PI / 2; fl.position.x = s * flangeOffset;
    g.add(fl);
  }
  // Axle end-caps
  const axle = new Mesh(new CylinderGeometry(0.006, 0.006, isRear ? 0.132 : 0.11, 12), assets.chromeMat);
  axle.rotation.z = Math.PI / 2;
  g.add(axle);

  // Drilled stainless disc brake rotor on left side (+X)
  const rotor = new Mesh(assets.rotorGeo, assets.chromeMat);
  rotor.position.x = isRear ? 0.044 : 0.04;
  rotor.castShadow = true;
  g.add(rotor);
  // 6 rotor carrier bolts
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new Mesh(assets.boltGeo, assets.darkAlloyMat);
    b.rotation.z = Math.PI / 2;
    b.position.set((isRear ? 0.046 : 0.042), Math.cos(a) * 0.021, Math.sin(a) * 0.021);
    g.add(b);
  }

  // 7-speed rear cassette sprockets on right side (-X)
  if (isRear) {
    assets.cassetteGeo.forEach((geo, idx) => {
      const cog = new Mesh(geo, idx < 2 ? assets.alloyMat : assets.chromeMat);
      cog.position.x = -0.028 - idx * 0.0038;
      cog.castShadow = true;
      g.add(cog);
    });
  }

  // 28 cross-laced thin stainless spokes (InstancedMesh = 2 draw calls total!)
  const spokeCount = 28;
  const spokes = new InstancedMesh(assets.spokeGeo, assets.chromeMat, spokeCount);
  const nipples = new InstancedMesh(assets.nippleGeo, assets.brassMat, spokeCount);
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0);
  const aVec = new Vector3(), bVec = new Vector3(), dVec = new Vector3(), mid = new Vector3();
  const hubR = 0.023, rimSeat = BIKE_FIT.rimInner + 0.001;
  for (let i = 0; i < spokeCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const pair = Math.floor(i / 2);
    const crossDir = pair % 2 === 0 ? 1 : -1;
    const angRim = (i / spokeCount) * Math.PI * 2;
    const angHub = angRim + crossDir * (Math.PI * 2 * 2) / spokeCount;
    aVec.set(side * (isRear && side < 0 ? 0.017 : flangeOffset), Math.cos(angHub) * hubR, Math.sin(angHub) * hubR);
    bVec.set(side * 0.002, Math.cos(angRim) * rimSeat, Math.sin(angRim) * rimSeat);
    dVec.copy(bVec).sub(aVec);
    const len = dVec.length();
    mid.copy(aVec).add(bVec).multiplyScalar(0.5);
    q.setFromUnitVectors(up, dVec.normalize());
    m.compose(mid, q, new Vector3(1, len, 1));
    spokes.setMatrixAt(i, m);

    const nPos = bVec.clone().lerp(aVec, 0.018);
    m.compose(nPos, q, new Vector3(1, 1, 1));
    nipples.setMatrixAt(i, m);
  }
  spokes.instanceMatrix.needsUpdate = true;
  nipples.instanceMatrix.needsUpdate = true;
  g.add(spokes, nipples);

  // Two oval amber translucent spoke reflectors per wheel
  for (const ang of [Math.PI * 0.25, Math.PI * 1.25]) {
    const ref = new Mesh(assets.reflectorGeo, assets.amberRefMat);
    const rPos = BIKE_FIT.rimInner - 0.055;
    ref.position.set(0, Math.cos(ang) * rPos, Math.sin(ang) * rPos);
    ref.rotation.x = ang;
    g.add(ref);
  }
  return g;
}

/** Anti-slip platform pedal with alloy cage, grip pins, steel spindle & amber reflectors. */
function buildPedal(assets: SharedAssets, side: 1 | -1): Group {
  const g = new Group();
  const spindle = new Mesh(new CylinderGeometry(0.0045, 0.0045, 0.036, 10), assets.chromeMat);
  spindle.rotation.z = Math.PI / 2;
  spindle.position.x = -side * 0.014;
  g.add(spindle);
  // Sculpted tapered alloy platform body
  const shape = new Shape();
  const hw = 0.033, hl = 0.038, r = 0.008;
  shape.moveTo(-hw + r, -hl); shape.lineTo(hw - r, -hl); shape.quadraticCurveTo(hw, -hl, hw, -hl + r);
  shape.lineTo(hw, hl - r); shape.quadraticCurveTo(hw, hl, hw - r, hl);
  shape.lineTo(-hw + r, hl); shape.quadraticCurveTo(-hw, hl, -hw, hl - r);
  shape.lineTo(-hw, -hl + r); shape.quadraticCurveTo(-hw, -hl, -hw + r, -hl);
  const bodyGeo = new ExtrudeGeometry(shape, { depth: 0.013, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0015, bevelSegments: 2 });
  bodyGeo.translate(0, 0, -0.0065);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new Mesh(bodyGeo, assets.darkAlloyMat);
  body.position.x = side * 0.016;
  body.castShadow = true;
  g.add(body);
  // Non-slip grip strips & pins
  for (const pz of [-0.025, 0.025]) {
    const strip = new Mesh(new BoxGeometry(0.056, 0.004, 0.008), assets.rubberMat);
    strip.position.set(side * 0.016, 0.008, pz);
    g.add(strip);
    const stripBot = strip.clone(); stripBot.position.y = -0.008;
    g.add(stripBot);
    for (const px of [-0.01, 0.016, 0.042]) {
      const pin = new Mesh(new CylinderGeometry(0.0016, 0.0016, 0.004, 6), assets.chromeMat);
      pin.position.set(px, 0.0095, pz);
      g.add(pin);
    }
  }
  // Front & rear amber reflectors
  for (const rz of [-0.039, 0.039]) {
    const rf = new Mesh(new BoxGeometry(0.03, 0.006, 0.003), assets.amberRefMat);
    rf.position.set(side * 0.016, 0, rz);
    g.add(rf);
  }
  return g;
}

/** Mechanical disc brake caliper mounted cleanly around the left rotor edge. */
function buildCaliper(assets: SharedAssets): Group {
  const g = new Group();
  const s = new Shape();
  s.moveTo(-0.018, -0.014); s.lineTo(0.018, -0.014); s.quadraticCurveTo(0.024, 0, 0.016, 0.016);
  s.lineTo(-0.016, 0.016); s.quadraticCurveTo(-0.024, 0, -0.018, -0.014);
  const bodyGeo = new ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2 });
  bodyGeo.translate(0, 0, -0.012);
  bodyGeo.rotateY(Math.PI / 2);
  const body = new Mesh(bodyGeo, assets.darkAlloyMat);
  body.castShadow = true;
  g.add(body);
  // Actuator arm + cable barrel
  const arm = strut([0.012, 0.002, -0.004], [0.012, 0.022, -0.018], 0.0032, 0.0038, assets.alloyMat, 8, false);
  const barrel = new Mesh(new CylinderGeometry(0.0035, 0.0035, 0.012, 8), assets.chromeMat);
  barrel.position.set(0.01, 0.025, 0.012);
  g.add(arm, barrel);
  return g;
}

/** Sleek rounded forged alloy crank arm (replaces boxy overlay). */
function makeCrankArmGeo(len: number): ExtrudeGeometry {
  const s = new Shape();
  const rTop = 0.017, rBot = 0.0125;
  s.absarc(0, 0, rTop, Math.PI, 0, true);
  s.lineTo(rBot, -len);
  s.absarc(0, -len, rBot, 0, Math.PI, true);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: 0.011, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -0.0055);
  g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** Smooth sculpted fork crown arch connecting steerer to both fork blades. */
function makeForkCrownGeo(): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(-0.044, -0.014);
  s.quadraticCurveTo(-0.048, 0.008, -0.022, 0.014);
  s.lineTo(0.022, 0.014);
  s.quadraticCurveTo(0.048, 0.008, 0.044, -0.014);
  s.quadraticCurveTo(0.028, -0.006, 0, -0.006);
  s.quadraticCurveTo(-0.028, -0.006, -0.044, -0.014);
  const g = new ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -0.013);
  g.computeVertexNormals();
  return g;
}

/** Complete realistic 3D Urban Sport Bicycle matched to REALM's Chibi proportions. */
export function buildBicycle(colorHex: number = BIKE_PAINTS[0]): BicycleRig {
  const assets = getShared();
  const paintMat = new MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.24,
    metalness: 0.62,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.15,
  });
  const accentMat = new MeshStandardMaterial({ color: 0xe6e9ed, roughness: 0.35, metalness: 0.35 });
  const headLens = new MeshStandardMaterial({ color: 0xf7fbff, emissive: 0xfff0c4, emissiveIntensity: 0.25, roughness: 0.05, metalness: 0.05, transparent: true, opacity: 0.42 });
  const tailLens = new MeshStandardMaterial({ color: 0xe32424, emissive: 0xff1616, emissiveIntensity: 0.4, roughness: 0.12, transparent: true, opacity: 0.9 });
  const chainTex = assets.chainMap.clone();
  chainTex.needsUpdate = true;
  const chainMat = new MeshStandardMaterial({ map: chainTex, bumpMap: assets.chainBump, bumpScale: 0.004, roughness: 0.3, metalness: 0.88 });

  const root = new Group();
  const frame = new Group();
  root.add(frame);

  const [rax, ray, raz] = BIKE_FIT.rearAxle;
  const [fax, fay, faz] = BIKE_FIT.frontAxle;
  const [bbx, bby, bbz] = BIKE_FIT.bb;
  const [scx, scy, scz] = BIKE_FIT.seatCollar;
  const [hbx, hby, hbz] = BIKE_FIT.headBottom;
  const [htx, hty, htz] = BIKE_FIT.headTop;

  // --- 1. DIAMOND SPORT FRAME (hydroformed smooth tubes + welded collar rings) ---
  // Top tube (subtle sport slope)
  const topJoinSeat: [number, number, number] = [0, 0.432, -0.121];
  const topJoinHead: [number, number, number] = [0, 0.605, 0.279];
  frame.add(strut(topJoinSeat, topJoinHead, 0.0155, 0.014, paintMat, 16));
  // Subtle metallic racing stripe ring near head end
  const stripe = strut([0, 0.562, 0.18], [0, 0.585, 0.233], 0.016, 0.0156, accentMat, 16, false);
  frame.add(stripe);

  // Hydroformed curved Down tube (clears front tire cleanly!)
  frame.add(tube([
    [bbx, bby + 0.008, bbz + 0.012],
    [0, 0.325, 0.06],
    [0, 0.455, 0.212],
    [hbx, hby + 0.014, hbz - 0.01],
  ], 0.0195, paintMat, 20, 14));

  // Seat tube + Bottom Bracket shell + Headset cups
  frame.add(strut([bbx, bby, bbz], [scx, scy, scz], 0.0155, 0.0165, paintMat, 16));
  const bbShell = new Mesh(new CylinderGeometry(0.025, 0.025, 0.068, 20), paintMat);
  bbShell.rotation.z = Math.PI / 2; bbShell.position.set(bbx, bby, bbz); bbShell.castShadow = true;
  frame.add(bbShell);
  for (const s of [-1, 1]) {
    const cup = new Mesh(new CylinderGeometry(0.022, 0.022, 0.008, 18), assets.darkAlloyMat);
    cup.rotation.z = Math.PI / 2; cup.position.set(s * 0.036, bby, bbz);
    frame.add(cup);
  }

  // Head tube + brass emblem badge + upper/lower headset bearing cups
  frame.add(strut([hbx, hby, hbz], [htx, hty, htz], 0.021, 0.021, paintMat, 20));
  const headAxis = new Vector3(htx - hbx, hty - hby, htz - hbz).normalize();
  const badge = new Mesh(new BoxGeometry(0.018, 0.034, 0.004), assets.brassMat);
  badge.position.set(0, (hby + hty) / 2, (hbz + htz) / 2 + 0.021);
  badge.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), headAxis);
  frame.add(badge);
  for (const [pt, dy] of [[[hbx, hby, hbz], -0.004], [[htx, hty, htz], 0.004]] as const) {
    const cup = new Mesh(new CylinderGeometry(0.0235, 0.0235, 0.012, 20), assets.darkAlloyMat);
    cup.position.set(pt[0], pt[1] + dy, pt[2] + (dy > 0 ? -0.001 : 0.001));
    cup.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), headAxis);
    frame.add(cup);
  }

  // Paired curved Seatstays & Chainstays + Rear Dropouts
  for (const s of [-1, 1]) {
    const dropX = s * 0.061;
    // Chainstay
    frame.add(tube([
      [s * 0.026, bby - 0.003, bbz - 0.01],
      [s * 0.052, bby + 0.012, -0.22],
      [dropX, ray, raz],
    ], 0.0105, paintMat, 14, 10));
    // Seatstay
    frame.add(tube([
      [s * 0.014, 0.422, -0.118],
      [s * 0.044, 0.37, -0.265],
      [dropX, ray + 0.012, raz],
    ], 0.0082, paintMat, 14, 10));
    // Dropout plate
    const plate = new Mesh(new CylinderGeometry(0.017, 0.014, 0.01, 12), assets.darkAlloyMat);
    plate.rotation.z = Math.PI / 2; plate.position.set(dropX, ray + 0.002, raz);
    frame.add(plate);
    // Quick-release lever on left (+X)
    const nut = new Mesh(new CylinderGeometry(0.009, 0.009, 0.012, 10), s > 0 ? assets.alloyMat : assets.darkAlloyMat);
    nut.rotation.z = Math.PI / 2; nut.position.set(s * 0.072, ray, raz);
    frame.add(nut);
  }
  const qrRear = strut([0.076, ray, raz], [0.079, ray + 0.036, raz - 0.012], 0.0026, 0.004, assets.darkAlloyMat, 8, false);
  frame.add(qrRear);
  // Brake bridge between seatstays
  frame.add(strut([-0.038, 0.388, -0.225], [0.038, 0.388, -0.225], 0.007, 0.007, paintMat, 10, false));

  // Rear disc brake caliper (left side +X)
  const rearCaliper = buildCaliper(assets);
  rearCaliper.position.set(0.044, ray + 0.056, raz + 0.038);
  rearCaliper.rotation.x = 0.65;
  frame.add(rearCaliper);

  // Water bottle cage & sport bottle on down tube
  const cageGroup = new Group();
  cageGroup.position.set(0, 0.352, 0.072);
  cageGroup.rotation.x = Math.atan2(0.455 - 0.285, 0.212 - 0.015) - 0.12;
  cageGroup.rotation.x = 0.85;
  const bottle = new Mesh(new CylinderGeometry(0.025, 0.024, 0.12, 16), assets.bottleMat);
  bottle.position.set(0, 0.035, 0);
  bottle.castShadow = true;
  const bCap = new Mesh(new CylinderGeometry(0.018, 0.025, 0.018, 16), assets.darkAlloyMat);
  bCap.position.set(0, 0.102, 0);
  const bSpout = new Mesh(new CylinderGeometry(0.007, 0.007, 0.014, 10), paintMat);
  bSpout.position.set(0, 0.115, 0);
  // Sculpted water bottle with subtle sport color grip band
  const bottleBand = new Mesh(new CylinderGeometry(0.0256, 0.0256, 0.032, 16), paintMat);
  bottleBand.position.set(0, 0.042, 0);
  cageGroup.add(bottle, bottleBand, bCap, bSpout);
  for (const s of [-1, 1]) {
    cageGroup.add(tube([
      [s * 0.012, -0.026, 0.002], [s * 0.029, 0.01, -0.012], [s * 0.027, 0.068, -0.008], [0, 0.078, -0.024],
    ], 0.0026, assets.darkAlloyMat, 10, 6, false));
  }
  frame.add(cageGroup);

  // Hex socket bolts on down tube & seat tube bosses
  for (const pos of [[0, 0.415, 0.155], [0, 0.33, -0.088]] as [number, number, number][]) {
    const bolt = new Mesh(assets.boltGeo, assets.chromeMat);
    bolt.position.set(...pos); bolt.rotation.x = Math.PI / 2;
    frame.add(bolt);
  }

  // Seatpost clamp collar + QR lever + Seatpost + Ergonomic Saddle + Taillight
  const collar = new Mesh(new CylinderGeometry(0.0195, 0.0195, 0.018, 18), assets.darkAlloyMat);
  collar.position.set(scx, scy, scz);
  const seatAxis = new Vector3(scx - bbx, scy - bby, scz - bbz).normalize();
  collar.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), seatAxis);
  frame.add(collar);
  frame.add(strut([0.018, scy + 0.004, scz - 0.008], [0.028, scy + 0.004, scz - 0.042], 0.0024, 0.0036, assets.chromeMat, 6, false));
  frame.add(strut([scx, scy, scz], [BIKE_FIT.saddle[0], BIKE_FIT.saddle[1] - 0.038, BIKE_FIT.saddle[2] + 0.002], 0.0125, 0.0125, assets.chromeMat, 16));
  const saddle = buildSaddleMesh(assets.leatherMat, assets.darkAlloyMat, assets.chromeMat);
  saddle.position.set(...BIKE_FIT.saddle);
  frame.add(saddle);

  // Compact seatstay-mounted minimalist sport rear mudguard with integrated LED taillight (always visible even under skirts!)
  const guardPts: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = -0.35 + (i / 14) * 1.95; // wraps rear-top of rear tire cleanly
    const rGuard = BIKE_FIT.wheelRadius + 0.018;
    guardPts.push([0, ray + Math.cos(a) * rGuard, raz - Math.sin(a) * rGuard]);
  }
  const guardCurve = new CatmullRomCurve3(guardPts.map(p => new Vector3(...p)));
  const guardGeo = new TubeGeometry(guardCurve, 22, 0.019, 10, false);
  guardGeo.scale(1.18, 0.52, 1.0); // wait: scaling around origin shifts z/y! Build wide flat profile cleanly instead:
  guardGeo.dispose();
  // Proper flattened curved fender strip around rear tire center
  const fgPts: number[] = [], fgUvs: number[] = [], fgIdx: number[] = [];
  const fSegs = 18, fW = 6;
  const rG = BIKE_FIT.wheelRadius + 0.018;
  for (let i = 0; i <= fSegs; i++) {
    const a = -0.18 + (i / fSegs) * 1.78;
    const cy = ray + Math.cos(a) * rG, cz = raz - Math.sin(a) * rG;
    const ny = Math.cos(a), nz = -Math.sin(a);
    for (let j = 0; j <= fW; j++) {
      const u = j / fW - 0.5;
      const x = u * 0.044;
      const arch = Math.cos(u * Math.PI) * 0.008;
      fgPts.push(x, cy + ny * arch, cz + nz * arch);
      fgUvs.push(j / fW, i / fSegs);
    }
  }
  for (let i = 0; i < fSegs; i++) {
    for (let j = 0; j < fW; j++) {
      const a = i * (fW + 1) + j, b = a + 1, c = (i + 1) * (fW + 1) + j, d = c + 1;
      fgIdx.push(a, c, b, b, c, d);
    }
  }
  const fenderGeo = new BufferGeometry();
  fenderGeo.setAttribute('position', new Float32BufferAttribute(fgPts, 3));
  fenderGeo.setAttribute('uv', new Float32BufferAttribute(fgUvs, 2));
  fenderGeo.setIndex(fgIdx);
  fenderGeo.computeVertexNormals();
  const fenderMat = assets.darkAlloyMat.clone();
  fenderMat.side = 2; // DoubleSide
  const rearFender = new Mesh(fenderGeo, fenderMat);
  rearFender.castShadow = true; rearFender.receiveShadow = true;
  frame.add(rearFender);
  // Dual slim stainless fender stays to rear dropouts
  for (const s of [-1, 1]) {
    frame.add(strut([s * 0.056, ray + 0.008, raz - 0.008], [s * 0.02, ray + 0.145, raz - 0.258], 0.0018, 0.0018, assets.chromeMat, 6, false));
  }
  // High-visibility ruby LED taillight on the tip of the rear sport fender (never occluded by rider clothing!)
  const tailA = 1.56;
  const tailY = ray + Math.cos(tailA) * (rG + 0.008), tailZ = raz - Math.sin(tailA) * (rG + 0.008);
  const tailHousing = new Mesh(new CylinderGeometry(0.014, 0.016, 0.018, 16), assets.darkAlloyMat);
  tailHousing.rotation.x = Math.PI / 2;
  tailHousing.position.set(0, tailY, tailZ);
  const tailGlass = new Mesh(new SphereGeometry(0.013, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), tailLens);
  tailGlass.rotation.x = -Math.PI / 2;
  tailGlass.position.set(0, tailY, tailZ - 0.006);
  frame.add(tailHousing, tailGlass);

  // --- 2. STEERABLE FORK & URBAN SPORT COCKPIT (pivoted on exact 72° head axis!) ---
  const fork = new Group();
  const pivot = new Vector3(hbx, hby, hbz);
  fork.position.copy(pivot);
  // Build fork local group aligned to vertical, then orient parent along head-tube rake!
  const steerMount = new Group();
  steerMount.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), headAxis);
  steerMount.position.copy(pivot);
  frame.add(steerMount);
  fork.position.set(0, 0, 0);
  steerMount.add(fork);

  // Inverse transform so we can author fork blades, stem, grips, lights cleanly in bike space!
  const invSteer = new Matrix4().compose(pivot, steerMount.quaternion.clone(), new Vector3(1, 1, 1)).invert();
  const forkContent = new Group();
  forkContent.applyMatrix4(invSteer);
  fork.add(forkContent);

  // Sculpted smooth rounded fork crown & two tapered curved aero fork blades down to front dropouts
  const crown = new Mesh(makeForkCrownGeo(), paintMat);
  crown.position.set(0, hby - 0.024, hbz + 0.004);
  crown.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), headAxis);
  crown.castShadow = true;
  forkContent.add(crown);
  for (const s of [-1, 1]) {
    forkContent.add(tube([
      [s * 0.032, hby - 0.028, hbz + 0.01],
      [s * 0.044, 0.39, 0.36],
      [s * 0.052, fay, faz],
    ], 0.0115, paintMat, 16, 12));
    const fNut = new Mesh(new CylinderGeometry(0.01, 0.01, 0.012, 10), s > 0 ? assets.alloyMat : assets.darkAlloyMat);
    fNut.rotation.z = Math.PI / 2; fNut.position.set(s * 0.06, fay, faz);
    forkContent.add(fNut);
  }
  forkContent.add(strut([0.064, fay, faz], [0.067, fay + 0.034, faz - 0.01], 0.0026, 0.004, assets.darkAlloyMat, 8, false));

  // Front disc brake caliper (left side +X)
  const frontCaliper = buildCaliper(assets);
  frontCaliper.position.set(0.04, fay + 0.034, faz - 0.058);
  frontCaliper.rotation.x = -0.35;
  forkContent.add(frontCaliper);

  // Front LED headlight mounted cleanly ABOVE front tire on the handlebar stem face (never clips tire!)
  const hlClamp = new Mesh(new CylinderGeometry(0.014, 0.014, 0.018, 12), assets.darkAlloyMat);
  hlClamp.rotation.z = Math.PI / 2;
  hlClamp.position.set(0, 0.72, 0.228);
  const lightBracket = strut([0, 0.72, 0.238], [0, 0.706, 0.278], 0.0042, 0.0042, assets.darkAlloyMat, 8, false);
  const hlBody = new Mesh(new CylinderGeometry(0.02, 0.0145, 0.052, 22, 1, true), assets.darkAlloyMat);
  hlBody.rotation.x = Math.PI / 2; hlBody.position.set(0, 0.704, 0.292); hlBody.castShadow = true;
  const hlBackCap = new Mesh(new SphereGeometry(0.0145, 16, 10), assets.darkAlloyMat);
  hlBackCap.scale.set(1, 1, 0.65); hlBackCap.position.set(0, 0.704, 0.266);
  const hlBezel = new Mesh(new TorusGeometry(0.0195, 0.0028, 10, 24), assets.chromeMat);
  hlBezel.position.set(0, 0.704, 0.317);
  const hlReflector = new Mesh(new CylinderGeometry(0.0185, 0.006, 0.018, 20, 1, true), assets.chromeMat);
  hlReflector.rotation.x = -Math.PI / 2; hlReflector.position.set(0, 0.704, 0.308);
  const hlEmitterMat = new MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2c2, emissiveIntensity: 2.2, roughness: 0.08 });
  const hlEmitter = new Mesh(new SphereGeometry(0.006, 12, 8), hlEmitterMat);
  hlEmitter.position.set(0, 0.704, 0.305);
  const hlGlass = new Mesh(new SphereGeometry(0.0185, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), headLens);
  hlGlass.rotation.x = Math.PI / 2; hlGlass.position.set(0, 0.704, 0.315);
  forkContent.add(hlClamp, lightBracket, hlBody, hlBackCap, hlBezel, hlReflector, hlEmitter, hlGlass);

  // Headset spacers, forged angled Aheadset stem, 4-bolt faceplate
  const stemBase: [number, number, number] = [htx, hty + 0.005, htz - 0.002];
  const stemTop: [number, number, number] = [0, 0.708, 0.246];
  const barCenter: [number, number, number] = [0, 0.72, 0.228];
  forkContent.add(strut(stemBase, stemTop, 0.0145, 0.016, assets.darkAlloyMat, 16));
  const stemArm = strut(stemTop, barCenter, 0.013, 0.014, assets.darkAlloyMat, 14);
  forkContent.add(stemArm);
  const capTop = new Mesh(new CylinderGeometry(0.016, 0.016, 0.005, 16), assets.alloyMat);
  capTop.position.set(stemTop[0], stemTop[1] + 0.004, stemTop[2]);
  capTop.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), headAxis);
  forkContent.add(capTop);
  // 4 tiny chrome faceplate bolts
  for (const sx of [-0.01, 0.01]) for (const sy of [-0.009, 0.009]) {
    const fb = new Mesh(assets.boltGeo, assets.chromeMat);
    fb.scale.setScalar(0.6); fb.rotation.x = Math.PI / 2;
    fb.position.set(barCenter[0] + sx, barCenter[1] + sy, barCenter[2] + 0.013);
    forkContent.add(fb);
  }

  // Continuous swept-back Urban Sport Riser Handlebar reaching exact grip coordinates!
  const [gx, gy, gz] = BIKE_FIT.grip;
  const barPts: [number, number, number][] = [
    [-gx - 0.036, gy, gz - 0.02],
    [-gx + 0.022, gy + 0.002, gz + 0.014],
    [-0.105, gy + 0.005, 0.205],
    [0, barCenter[1], barCenter[2]],
    [0.105, gy + 0.005, 0.205],
    [gx - 0.022, gy + 0.002, gz + 0.014],
    [gx + 0.036, gy, gz - 0.02],
  ];
  forkContent.add(tube(barPts, 0.0102, assets.darkAlloyMat, 40, 12));

  // Rubber grips, alloy brake levers, right gear shifter pod, left brass bell, front reflector
  const gripAnchors: Record<1 | -1, Object3D> = { 1: new Object3D(), [-1]: new Object3D() };
  for (const s of [-1, 1] as const) {
    const pIn: [number, number, number] = [s * (gx - 0.026), gy + 0.001, gz + 0.016];
    const pOut: [number, number, number] = [s * (gx + 0.036), gy, gz - 0.02];
    forkContent.add(strut(pIn, pOut, 0.0145, 0.0145, assets.rubberMat, 16));
    // Inner flange & outer bar-end plug
    const flange = new Mesh(new CylinderGeometry(0.02, 0.02, 0.005, 16), assets.rubberMat);
    flange.position.set(...pIn);
    const barDir = new Vector3(pOut[0] - pIn[0], pOut[1] - pIn[1], pOut[2] - pIn[2]).normalize();
    flange.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), barDir);
    const endPlug = new Mesh(new CylinderGeometry(0.0138, 0.0148, 0.009, 16), assets.darkAlloyMat);
    endPlug.position.set(...pOut);
    endPlug.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), barDir);
    const endRing = new Mesh(new TorusGeometry(0.0132, 0.0018, 6, 18), assets.alloyMat);
    endRing.position.set(pOut[0] + barDir.x * 0.004, pOut[1] + barDir.y * 0.004, pOut[2] + barDir.z * 0.004);
    endRing.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), barDir);
    forkContent.add(flange, endPlug, endRing);

    // Anchor at exact grip palm center
    gripAnchors[s].position.set(s * gx, gy, gz);
    forkContent.add(gripAnchors[s]);

    // Alloy brake lever + barrel adjuster
    const lBase = new Vector3(s * (gx - 0.048), gy + 0.003, gz + 0.027);
    const clampL = new Mesh(new CylinderGeometry(0.014, 0.014, 0.012, 12), assets.darkAlloyMat);
    clampL.position.copy(lBase); clampL.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), barDir);
    forkContent.add(clampL);
    forkContent.add(tube([
      [lBase.x, lBase.y - 0.004, lBase.z + 0.012],
      [s * (gx - 0.022), gy - 0.008, gz + 0.044],
      [s * (gx + 0.016), gy - 0.011, gz + 0.028],
    ], 0.0036, assets.alloyMat, 10, 8, false));
  }
  // Right (-X) rounded trigger gear shifter pod + thumb paddle
  const shifterBody = new Mesh(new CylinderGeometry(0.015, 0.017, 0.022, 14), assets.darkAlloyMat);
  shifterBody.position.set(-(gx - 0.068), gy - 0.012, gz + 0.044);
  shifterBody.rotation.z = 0.25;
  const shiftPaddle = strut([-(gx - 0.068), gy - 0.018, gz + 0.04], [-(gx - 0.056), gy - 0.028, gz + 0.016], 0.0032, 0.0044, assets.alloyMat, 8, false);
  forkContent.add(shifterBody, shiftPaddle);

  // Left (+X) classic brushed brass dome bell + striker lever
  const bellBase = new Mesh(new CylinderGeometry(0.012, 0.014, 0.01, 14), assets.darkAlloyMat);
  bellBase.position.set(0.118, gy + 0.014, 0.205);
  const bellDome = new Mesh(new SphereGeometry(0.0165, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), assets.brassMat);
  bellDome.position.set(0.118, gy + 0.019, 0.205); bellDome.castShadow = true;
  const bellPin = new Mesh(new SphereGeometry(0.0038, 8, 8), assets.darkAlloyMat);
  bellPin.position.set(0.118, gy + 0.036, 0.205);
  const striker = strut([0.118, gy + 0.018, 0.205], [0.138, gy + 0.016, 0.19], 0.0022, 0.0022, assets.chromeMat, 6, false);
  forkContent.add(bellBase, bellDome, bellPin, striker);

  // Flexible curved brake cables (routed realistically into head-tube area & down fork)
  forkContent.add(tube([
    [-(gx - 0.056), gy - 0.002, gz + 0.042],
    [-0.08, gy - 0.04, 0.27],
    [0.015, hby + 0.06, hbz + 0.06],
    [0.046, 0.43, 0.34],
    [0.05, fay + 0.058, faz - 0.042],
  ], 0.0026, assets.cableMat, 22, 6, false));
  forkContent.add(tube([
    [gx - 0.056, gy - 0.002, gz + 0.042],
    [0.06, gy - 0.038, 0.27],
    [0.024, 0.61, 0.26],
  ], 0.0026, assets.cableMat, 14, 6, false));
  // Head-tube barrel cable stop braze-on for smooth rear brake housing transition
  const stopBarrel = new Mesh(new CylinderGeometry(0.0045, 0.0045, 0.018, 10), assets.alloyMat);
  stopBarrel.position.set(0.022, 0.605, 0.262);
  stopBarrel.rotation.x = 0.55;
  frame.add(stopBarrel);
  // Rear brake cable running smoothly from stop barrel along top tube to rear caliper
  frame.add(tube([
    [0.022, 0.608, 0.262],
    [0.02, 0.552, 0.14],
    [0.018, 0.448, -0.09],
    [0.038, 0.405, -0.22],
    [0.056, ray + 0.072, raz + 0.052],
  ], 0.0026, assets.cableMat, 22, 6, false));

  // --- 3. EQUAL-SIZED WHEELS ---
  const frontWheel = buildWheel(assets, false);
  frontWheel.position.set(fax, fay, faz);
  forkContent.add(frontWheel);

  const rearWheel = buildWheel(assets, true);
  rearWheel.position.set(rax, ray, raz);
  frame.add(rearWheel);

  // --- 4. DRIVETRAIN (Right side -X: 44T Hollowtech crankset, pedals, derailleur, animated chain!) ---
  const crank = new Group();
  crank.position.set(bbx, bby, bbz);
  frame.add(crank);

  const chainringMat = new MeshStandardMaterial({ color: 0x5c6470, roughness: 0.28, metalness: 0.86 });
  const chainring = new Mesh(assets.chainringGeo, chainringMat);
  chainring.position.x = -0.048;
  chainring.castShadow = true;
  crank.add(chainring);
  // 4 machined chrome spider bolts on chainring
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const sb = new Mesh(assets.boltGeo, assets.chromeMat);
    sb.rotation.z = Math.PI / 2;
    sb.position.set(-0.052, Math.cos(a) * 0.031, Math.sin(a) * 0.031);
    crank.add(sb);
  }
  const spindleCap = new Mesh(new CylinderGeometry(0.011, 0.011, 0.105, 14), assets.chromeMat);
  spindleCap.rotation.z = Math.PI / 2;
  crank.add(spindleCap);

  // Left (+X, angle PI) and Right (-X, angle 0) sculpted forged crank arms + counter-rotating platform pedals
  const armLen = BIKE_FIT.crankLength;
  const crankArmGeo = makeCrankArmGeo(armLen);
  const makeArm = (side: 1 | -1) => {
    const dir = side < 0 ? 1 : -1;
    const blade = new Mesh(crankArmGeo, assets.darkAlloyMat);
    blade.position.set(side * 0.064, 0, 0);
    if (dir > 0) blade.rotation.x = Math.PI;
    blade.castShadow = true;
    crank.add(blade);
    const p = buildPedal(assets, side);
    p.position.set(side * 0.088, dir * armLen, 0);
    crank.add(p);
    return p;
  };
  const rightPedal = makeArm(-1); // starts at top (12 o'clock)
  const leftPedal = makeArm(1);   // starts at bottom (6 o'clock)

  // Rear derailleur + 2 spinning jockey pulleys aligned strictly in chain plane (x = -0.048!)
  const derGroup = new Group();
  derGroup.position.set(-0.056, ray - 0.014, raz - 0.008);
  const dBolt = new Mesh(new CylinderGeometry(0.008, 0.008, 0.012, 12), assets.chromeMat);
  dBolt.rotation.z = Math.PI / 2;
  const dBody = new Mesh(new CylinderGeometry(0.01, 0.01, 0.032, 12), assets.darkAlloyMat);
  dBody.position.set(0.004, -0.016, 0.004); dBody.rotation.x = 0.35;
  const cage = strut([0.008, -0.022, 0.002], [0.008, -0.072, 0.018], 0.008, 0.006, assets.darkAlloyMat, 10);
  derGroup.add(dBolt, dBody, cage);
  const pulleyGeo = makeSprocketGeo(11, 0.014, 0.011, 0.004, 0.003);
  const pTop = new Mesh(pulleyGeo, assets.alloyMat);
  pTop.position.set(0.008, -0.026, 0.003);
  const pBot = new Mesh(pulleyGeo, assets.alloyMat);
  pBot.position.set(0.008, -0.07, 0.018);
  derGroup.add(pTop, pBot);
  frame.add(derGroup);

  // Continuous closed metallic chain wrapping 44T chainring -> cassette -> derailleur pulleys!
  const cx = -0.048;
  const chainPts = [
    new Vector3(cx, bby + 0.074, bbz + 0.004),
    new Vector3(cx, bby + 0.066, bbz + 0.045),
    new Vector3(cx, bby + 0.031, bbz + 0.071),
    new Vector3(cx, bby, bbz + 0.074),
    new Vector3(cx, bby - 0.036, bbz + 0.066),
    new Vector3(cx, bby - 0.07, bbz + 0.026),
    new Vector3(cx, bby - 0.074, bbz - 0.012),
    // Lower run forward->back to lower jockey pulley
    new Vector3(cx, ray - 0.088, raz + 0.016),
    new Vector3(cx, ray - 0.086, raz - 0.002),
    new Vector3(cx, ray - 0.06, raz + 0.012),
    new Vector3(cx, ray - 0.03, raz - 0.012),
    // Rear cassette middle cog wrap
    new Vector3(cx, ray + 0.01, raz - 0.036),
    new Vector3(cx, ray + 0.042, raz - 0.02),
    new Vector3(cx, ray + 0.045, raz + 0.01),
    // Upper tension run back to chainring top
    new Vector3(cx, (bby + 0.074 + ray + 0.045) / 2, (bbz + raz) / 2),
  ];
  const chainCurve = new CatmullRomCurve3(chainPts, true, 'catmullrom', 0.25);
  const chainMesh = new Mesh(new TubeGeometry(chainCurve, 84, 0.0046, 6, true), chainMat);
  chainMesh.castShadow = true;
  frame.add(chainMesh);

  // --- 5. FOLDABLE KICKSTAND (left side +X) ---
  const kickstand = new Group();
  kickstand.position.set(0.062, ray - 0.018, raz + 0.145);
  const ksClamp = new Mesh(new BoxGeometry(0.02, 0.024, 0.032), assets.darkAlloyMat);
  const ksLeg = strut([0.008, -0.01, 0], [0.064, -0.252, -0.02], 0.0055, 0.0068, assets.darkAlloyMat, 10);
  const ksFoot = new Mesh(new BoxGeometry(0.024, 0.012, 0.03), assets.rubberMat);
  ksFoot.position.set(0.066, -0.254, -0.02);
  kickstand.add(ksClamp, ksLeg, ksFoot);
  frame.add(kickstand);

  const gripTmp = new Vector3();
  let standFold = 0;

  return {
    root, frame, fork, frontWheel, rearWheel, crank, leftPedal, rightPedal,
    pulleys: [pTop, pBot], kickstand, headLens, tailLens, chainTex,
    update({ steer, lean, pitch, wheel, crank: cAng, braking, parked, night = 0, snap = false }) {
      // Fork rotates left/right around true 72° head-tube axis (positive steer = turn right = negative yaw)
      fork.rotation.y = -steer;
      // Wheels spin forward around local X (moving +Z rotates positively around +X)
      frontWheel.rotation.x = wheel;
      rearWheel.rotation.x = wheel;
      // Crank spins; pedals counter-rotate to stay level with the road
      crank.rotation.x = cAng;
      leftPedal.rotation.x = -cAng;
      rightPedal.rotation.x = -cAng;
      // Jockey wheels & chain UV scroll proportionally to crank stroke
      const scroll = cAng / (Math.PI * 2);
      chainTex.offset.x = -scroll * 2.2;
      pTop.rotation.x = -cAng * 3.8;
      pBot.rotation.x = -cAng * 3.8;
      // Kickstand folds flush parallel to chainstay while riding; drops down touching y=0 when parked
      const targetFold = parked ? 0 : 1;
      standFold = snap ? targetFold : standFold + (targetFold - standFold) * 0.25;
      kickstand.rotation.x = standFold * 1.48;
      kickstand.rotation.z = -standFold * 0.22;
      // Frame leans left onto kickstand when parked; leans into corners + dips slightly when braking
      const targetLean = parked ? BIKE_FIT.parkedLean : lean;
      frame.rotation.z = targetLean;
      frame.rotation.x = pitch;
      // Headlight & brake taillight glow dynamically at night or while braking
      headLens.emissiveIntensity = 0.2 + night * 3.4;
      tailLens.emissiveIntensity = (braking ? 2.6 : 0.25) + night * 1.6;
    },
    gripWorld(side, out) {
      root.updateMatrixWorld(true);
      gripAnchors[side].getWorldPosition(gripTmp);
      return out.copy(gripTmp).applyMatrix4(frame.matrixWorld.clone().invert());
    },
    pedalLocal(side, out) {
      const ang = crank.rotation.x + (side > 0 ? Math.PI : 0);
      out.set(side * BIKE_FIT.pedalX, bby + Math.cos(ang) * BIKE_FIT.crankLength, bbz + Math.sin(ang) * BIKE_FIT.crankLength);
      return out;
    },
    dispose() {
      paintMat.dispose(); accentMat.dispose(); headLens.dispose(); tailLens.dispose(); chainMat.dispose(); chainTex.dispose(); fenderMat.dispose(); chainringMat.dispose(); hlEmitterMat.dispose();
    },
  };
}
