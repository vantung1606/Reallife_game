import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { CHIBI_HEAD_CENTER } from './chibi-base';
import type { BangStyleId, HairAccId, HairStyleId } from './chibi-style';

/** GLB skull ellipse radii measured directly from chibi_base_body.glb vertices (+tiny clearance). */
const SKULL = { rx: 0.163, ry: 0.169, rz: 0.168 } as const;

/** Smooth elliptical-hugging curved hair lock with solid closed edges & outward normals. */
function makeSkullLock(opts: {
  yawCenter: number;
  yawWidth: number;
  yawTipOffset?: number;
  thetaStart: number;
  thetaEnd: number;
  thickness: number;
  liftEnd?: number;
  pad?: number;
  waveAmp?: number;
  waveFreq?: number;
  segsU?: number;
  segsV?: number;
}): BufferGeometry {
  const {
    yawCenter,
    yawWidth,
    yawTipOffset = 0,
    thetaStart,
    thetaEnd,
    thickness,
    liftEnd = 0.009,
    pad = 1.015,
    waveAmp = 0,
    waveFreq = 2.5,
    segsU = 7,
    segsV = 14,
  } = opts;
  const positions: number[] = [];
  const indices: number[] = [];
  const cols = segsU + 1;
  const ringOffset = (segsV + 1) * cols;

  for (let side = 0; side < 2; side++) {
    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV;
      const theta = thetaStart + (thetaEnd - thetaStart) * v;
      const widthScale =
        v < 0.45 ? 0.84 + Math.sin((v / 0.45) * Math.PI * 0.5) * 0.16 : Math.pow(1 - (v - 0.45) / 0.55, 0.78);
      const halfW = yawWidth * 0.5 * Math.max(0.06, widthScale);
      const wave = waveAmp ? Math.sin(v * Math.PI * waveFreq) * waveAmp * v : 0;
      const sweep = yawCenter + yawTipOffset * (v * v) + wave;
      const flare = Math.pow(v, 1.55) * liftEnd;

      for (let iu = 0; iu <= segsU; iu++) {
        const u = iu / segsU;
        const across = (u - 0.5) * 2;
        const yaw = sweep + across * halfW;
        const dome = Math.max(0, 1 - across * across);
        const ridge =
          side === 0
            ? thickness * (0.4 + 0.6 * Math.sqrt(dome)) * (1 - v * 0.35)
            : -thickness * 0.18 * dome * (1 - v * 0.4);
        const sinT = Math.sin(theta);
        const nx = sinT * Math.sin(yaw);
        const ny = Math.cos(theta);
        const nz = sinT * Math.cos(yaw);
        positions.push(
          (SKULL.rx * pad + flare + ridge) * nx,
          (SKULL.ry * pad + flare * 0.2 + ridge) * ny,
          (SKULL.rz * pad + flare + ridge) * nz,
        );
      }
    }
  }

  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const a2 = a + ringOffset, b2 = b + ringOffset, c2 = c + ringOffset, d2 = d + ringOffset;
      indices.push(a2, b2, c2, b2, d2, c2);
    }
  }
  for (let iv = 0; iv < segsV; iv++) {
    const l0 = iv * cols, l1 = l0 + cols, l0b = l0 + ringOffset, l1b = l1 + ringOffset;
    indices.push(l0, l0b, l1, l1, l0b, l1b);
    const r0 = iv * cols + segsU, r1 = r0 + cols, r0b = r0 + ringOffset, r1b = r1 + ringOffset;
    indices.push(r0, r1, r0b, r1, r1b, r0b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Closed outward-normal curved tapered tube for ponytails, twintails, curls, buns & tufts. */
function makeTaperedTube(points: Vector3[], radiusAt: (t: number) => number, tubular = 18, radial = 12): BufferGeometry {
  const curve = new CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubular, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const cols = radial + 1;
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const p = curve.getPointAt(t);
    const N = frames.normals[i]!, B = frames.binormals[i]!;
    const cap = i === 0 || i === tubular ? 0.002 : 1;
    const r = radiusAt(t) * cap;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cos = Math.cos(a), sin = Math.sin(a);
      positions.push(p.x + r * (cos * N.x + sin * B.x), p.y + r * (cos * N.y + sin * B.y), p.z + r * (cos * N.z + sin * B.z));
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      indices.push(a, b, c, b, d, c); // CCW outward along Frenet normal!
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const CAP_GEO = new SphereGeometry(1, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.56);
// Pure back of skull ONLY (sin(phi) < 0 => z < 0, stops neatly at nape above chin!)
const BACK_GEO = new SphereGeometry(1, 32, 22, Math.PI * 1.05, Math.PI * 0.9, Math.PI * 0.12, Math.PI * 0.66);
const BUN_GEO = new SphereGeometry(0.068, 18, 14);
const SCRUNCHIE_GEO = new TorusGeometry(0.044, 0.017, 10, 18);
const BOW_WING_GEO = new SphereGeometry(0.032, 10, 8);
const DAISY_PET_GEO = new SphereGeometry(0.012, 6, 6);

const BANG_CACHE = new Map<BangStyleId, BufferGeometry[]>();
function getBangGeos(bang: BangStyleId): BufferGeometry[] {
  const hit = BANG_CACHE.get(bang);
  if (hit) return hit;
  let list: BufferGeometry[];
  if (bang === 'hime_straight') {
    list = [-0.6, -0.39, -0.19, 0.0, 0.2, 0.41, 0.62].map(y =>
      makeSkullLock({ yawCenter: y, yawWidth: 0.34, thetaStart: 0.16, thetaEnd: 1.4, thickness: 0.015, liftEnd: 0.008 }),
    );
  } else if (bang === 'side_sweep') {
    list = [
      makeSkullLock({ yawCenter: -0.58, yawWidth: 0.4, yawTipOffset: -0.06, thetaStart: 0.18, thetaEnd: 1.48, thickness: 0.016, liftEnd: 0.011 }),
      makeSkullLock({ yawCenter: -0.28, yawWidth: 0.36, yawTipOffset: 0.1, thetaStart: 0.16, thetaEnd: 1.38, thickness: 0.016, liftEnd: 0.011 }),
      makeSkullLock({ yawCenter: 0.02, yawWidth: 0.34, yawTipOffset: 0.14, thetaStart: 0.16, thetaEnd: 1.4, thickness: 0.017, liftEnd: 0.011 }),
      makeSkullLock({ yawCenter: 0.32, yawWidth: 0.34, yawTipOffset: 0.12, thetaStart: 0.18, thetaEnd: 1.44, thickness: 0.016, liftEnd: 0.01 }),
      makeSkullLock({ yawCenter: 0.58, yawWidth: 0.36, yawTipOffset: 0.08, thetaStart: 0.2, thetaEnd: 1.54, thickness: 0.015, liftEnd: 0.01 }),
    ];
  } else if (bang === 'center_part') {
    list = [
      makeSkullLock({ yawCenter: -0.56, yawWidth: 0.36, yawTipOffset: -0.12, thetaStart: 0.16, thetaEnd: 1.54, thickness: 0.017, liftEnd: 0.014 }),
      makeSkullLock({ yawCenter: -0.28, yawWidth: 0.3, yawTipOffset: -0.16, thetaStart: 0.15, thetaEnd: 1.44, thickness: 0.017, liftEnd: 0.014 }),
      makeSkullLock({ yawCenter: 0.28, yawWidth: 0.3, yawTipOffset: 0.16, thetaStart: 0.15, thetaEnd: 1.44, thickness: 0.017, liftEnd: 0.014 }),
      makeSkullLock({ yawCenter: 0.56, yawWidth: 0.36, yawTipOffset: 0.12, thetaStart: 0.16, thetaEnd: 1.54, thickness: 0.017, liftEnd: 0.014 }),
    ];
  } else {
    list = [
      makeSkullLock({ yawCenter: -0.6, yawWidth: 0.32, yawTipOffset: -0.05, thetaStart: 0.18, thetaEnd: 1.48, thickness: 0.015, liftEnd: 0.009 }),
      makeSkullLock({ yawCenter: -0.35, yawWidth: 0.28, yawTipOffset: -0.03, thetaStart: 0.16, thetaEnd: 1.38, thickness: 0.015, liftEnd: 0.009 }),
      makeSkullLock({ yawCenter: -0.13, yawWidth: 0.26, yawTipOffset: -0.02, thetaStart: 0.16, thetaEnd: 1.34, thickness: 0.015, liftEnd: 0.008 }),
      makeSkullLock({ yawCenter: 0.08, yawWidth: 0.26, yawTipOffset: 0.04, thetaStart: 0.16, thetaEnd: 1.36, thickness: 0.015, liftEnd: 0.009 }),
      makeSkullLock({ yawCenter: 0.3, yawWidth: 0.28, yawTipOffset: 0.05, thetaStart: 0.17, thetaEnd: 1.39, thickness: 0.015, liftEnd: 0.009 }),
      makeSkullLock({ yawCenter: 0.55, yawWidth: 0.32, yawTipOffset: 0.06, thetaStart: 0.19, thetaEnd: 1.5, thickness: 0.015, liftEnd: 0.009 }),
    ];
  }
  BANG_CACHE.set(bang, list);
  return list;
}

const STYLE_CACHE = new Map<string, BufferGeometry[]>();
function getSideLocks(key: string, make: () => BufferGeometry[]): BufferGeometry[] {
  const hit = STYLE_CACHE.get(key);
  if (hit) return hit;
  const built = make();
  STYLE_CACHE.set(key, built);
  return built;
}

const PONYTAIL_MAIN = makeTaperedTube(
  [new Vector3(0, 0, 0), new Vector3(0.03, 0.055, -0.055), new Vector3(0.075, -0.01, -0.125), new Vector3(0.075, -0.145, -0.15), new Vector3(0.045, -0.27, -0.11)],
  t => 0.036 + Math.sin(t * Math.PI) * 0.048 * (1 - t * 0.38),
);
const PONYTAIL_SUB = makeTaperedTube(
  [new Vector3(-0.015, 0.005, 0), new Vector3(-0.01, 0.04, -0.06), new Vector3(-0.025, -0.08, -0.13), new Vector3(-0.01, -0.21, -0.115)],
  t => 0.024 + Math.sin(t * Math.PI) * 0.03 * (1 - t * 0.45),
);
const TWINTAIL_GEO = makeTaperedTube(
  [new Vector3(0, 0, 0), new Vector3(0.055, 0.03, -0.035), new Vector3(0.09, -0.08, -0.05), new Vector3(0.075, -0.24, -0.035)],
  t => 0.028 + Math.sin(t * Math.PI) * 0.036 * (1 - t * 0.42),
);
const AHOGE_GEO = makeTaperedTube(
  [new Vector3(0, 0, 0), new Vector3(0.022, 0.048, 0.005), new Vector3(0.064, 0.056, 0.012), new Vector3(0.084, 0.028, 0.01)],
  t => 0.016 * (1 - t * 0.8),
  10,
  8,
);

export interface ChibiHairRig {
  readonly group: Group;
  /** Swaying ponytail / twintail attachments animated during walk/run/jump. */
  readonly swayParts: Group[];
  dispose(): void;
}

/** Builds a rich multi-layer sculpted hair rig snapped tightly to `chibi_base_body.glb`. */
export function buildChibiHair(styleId: HairStyleId, bangId: BangStyleId, colorHex: string, acc: HairAccId): ChibiHairRig {
  const group = new Group();
  group.position.copy(CHIBI_HEAD_CENTER);
  const mats: MeshStandardMaterial[] = [];
  const makeMat = (c: Color | string, r = 0.46, m = 0.05): MeshStandardMaterial => {
    const mat = new MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    mats.push(mat);
    return mat;
  };
  const baseCol = new Color(colorHex);
  const hairMat = makeMat(baseCol, 0.46, 0.06);
  const shadeMat = makeMat(baseCol.clone().multiplyScalar(0.88), 0.54, 0.04);
  const accMat = makeMat('#ffeff0', 0.55, 0.04);
  const bowMat = makeMat('#ff7d97', 0.5, 0.02);
  const goldMat = makeMat('#ffcb3c', 0.38, 0.2);

  // Soft crown cap tilted cleanly backward above the forehead
  const cap = new Mesh(CAP_GEO, hairMat);
  cap.scale.set(SKULL.rx * 1.035, SKULL.ry * 1.035, SKULL.rz * 1.04);
  cap.position.set(0, 0.012, -0.012);
  cap.rotation.x = -0.2;
  cap.castShadow = false;
  group.add(cap);

  // Full sculpted back shell hugging behind the ears (ZERO rotation so sin(phi)<0 faces pure -Z!)
  const back = new Mesh(BACK_GEO, shadeMat);
  back.scale.set(SKULL.rx * 1.04, SKULL.ry * 1.02, SKULL.rz * 1.055);
  back.position.set(0, -0.004, -0.01);
  back.castShadow = true;
  group.add(back);

  // Back nape layer (length varies by hairstyle!)
  const backLocks = getSideLocks(`back_${styleId}`, () => {
    const yaws = [-2.6, -2.2, -1.8, -1.4, 1.4, 1.8, 2.2, 2.6, Math.PI];
    if (styleId === 'long_flow') {
      return yaws.map(y =>
        makeSkullLock({ yawCenter: y, yawWidth: 0.48, thetaStart: 0.35, thetaEnd: 2.55, thickness: 0.022, liftEnd: 0.04, pad: 1.03 }),
      );
    }
    if (styleId === 'wavy_curls') {
      return yaws.map(y =>
        makeSkullLock({ yawCenter: y, yawWidth: 0.46, thetaStart: 0.35, thetaEnd: 2.48, thickness: 0.022, liftEnd: 0.045, waveAmp: 0.14, waveFreq: 3.2, pad: 1.03 }),
      );
    }
    if (styleId === 'cute_bob') {
      return yaws.map(y =>
        makeSkullLock({ yawCenter: y, yawWidth: 0.5, thetaStart: 0.35, thetaEnd: 2.08, thickness: 0.022, liftEnd: -0.008, pad: 1.04 }),
      );
    }
    if (styleId === 'wolf_layer') {
      return yaws.map(y =>
        makeSkullLock({ yawCenter: y, yawWidth: 0.42, yawTipOffset: (y > 0 ? 1 : -1) * 0.15, thetaStart: 0.32, thetaEnd: 2.38, thickness: 0.022, liftEnd: 0.042, pad: 1.03 }),
      );
    }
    // short/ponytail/bun/twintails/korean/crop neat nape wrap
    return [-2.8, -2.35, -1.9, 1.9, 2.35, 2.8, Math.PI].map(y =>
      makeSkullLock({ yawCenter: y, yawWidth: 0.48, thetaStart: 0.36, thetaEnd: 1.92, thickness: 0.019, liftEnd: 0.01, pad: 1.02 }),
    );
  });
  for (const g of backLocks) {
    const m = new Mesh(g, shadeMat);
    m.castShadow = true;
    group.add(m);
  }

  // Front bangs matching user-selected bang style!
  for (const g of getBangGeos(bangId)) {
    const m = new Mesh(g, hairMat);
    m.castShadow = false;
    group.add(m);
  }

  // Cheek-framing side locks (avoiding ears naturally!)
  const sideEnd = styleId === 'cute_bob' || styleId === 'short_layered' || styleId === 'fluffy_crop' || styleId === 'korean_comma' ? 1.88 : 2.15;
  const sideWave = styleId === 'wavy_curls' ? 0.09 : 0;
  const sides = getSideLocks(`side_${sideEnd}_${sideWave}`, () => [
    makeSkullLock({ yawCenter: -0.9, yawWidth: 0.34, yawTipOffset: 0.18, thetaStart: 0.25, thetaEnd: sideEnd, thickness: 0.019, liftEnd: 0.01, waveAmp: sideWave }),
    makeSkullLock({ yawCenter: 0.9, yawWidth: 0.34, yawTipOffset: -0.18, thetaStart: 0.25, thetaEnd: sideEnd, thickness: 0.019, liftEnd: 0.01, waveAmp: sideWave }),
  ]);
  for (const g of sides) {
    const m = new Mesh(g, hairMat);
    m.castShadow = false;
    group.add(m);
  }

  // Hairstyle signature silhouettes
  const swayParts: Group[] = [];
  if (styleId === 'high_ponytail') {
    const pg = new Group();
    pg.position.set(0.015, 0.095, -0.145);
    const sc = new Mesh(SCRUNCHIE_GEO, accMat);
    sc.rotation.set(Math.PI * 0.34, -0.12, 0);
    pg.add(sc);
    const tail = new Mesh(PONYTAIL_MAIN, hairMat);
    tail.castShadow = true;
    const sub = new Mesh(PONYTAIL_SUB, shadeMat);
    pg.add(tail, sub);
    group.add(pg);
    swayParts.push(pg);
  } else if (styleId === 'twintails') {
    for (const s of [-1, 1] as const) {
      const tg = new Group();
      tg.position.set(s * 0.135, 0.075, -0.095);
      const sc = new Mesh(SCRUNCHIE_GEO, bowMat);
      sc.scale.setScalar(0.8);
      sc.rotation.y = s * Math.PI * 0.35;
      tg.add(sc);
      const tMesh = new Mesh(TWINTAIL_GEO, hairMat);
      tMesh.scale.x = s;
      tMesh.castShadow = true;
      tg.add(tMesh);
      group.add(tg);
      swayParts.push(tg);
    }
  } else if (styleId === 'top_bun') {
    const bg = new Group();
    bg.position.set(0, 0.165, -0.065);
    const bun = new Mesh(BUN_GEO, hairMat);
    bun.castShadow = true;
    const ring = new Mesh(SCRUNCHIE_GEO, accMat);
    ring.rotation.x = Math.PI * 0.42;
    ring.position.y = -0.032;
    bg.add(bun, ring);
    group.add(bg);
    swayParts.push(bg);
  } else if (styleId === 'short_layered' || styleId === 'korean_comma' || styleId === 'fluffy_crop') {
    const ahoge = new Mesh(AHOGE_GEO, hairMat);
    ahoge.position.set(0.01, 0.165, 0.025);
    group.add(ahoge);
    const crownTufts = getSideLocks('crown_tufts', () => [
      makeSkullLock({ yawCenter: -0.9, yawWidth: 0.46, yawTipOffset: -0.14, thetaStart: 0.08, thetaEnd: 0.9, thickness: 0.026, liftEnd: 0.022 }),
      makeSkullLock({ yawCenter: 0.9, yawWidth: 0.46, yawTipOffset: 0.14, thetaStart: 0.08, thetaEnd: 0.9, thickness: 0.026, liftEnd: 0.022 }),
      makeSkullLock({ yawCenter: Math.PI, yawWidth: 0.56, thetaStart: 0.08, thetaEnd: 0.95, thickness: 0.026, liftEnd: 0.024 }),
    ]);
    for (const g of crownTufts) group.add(new Mesh(g, hairMat));
  }

  // Optional Hair Accessory!
  if (acc === 'hairclip') {
    const clip = new Mesh(new TorusGeometry(0.018, 0.0055, 6, 12, Math.PI), goldMat);
    clip.position.set(-0.088, 0.062, 0.132);
    clip.rotation.set(0.3, -0.45, 0.4);
    group.add(clip);
  } else if (acc === 'ribbon_bow') {
    const bow = new Group();
    bow.position.set(0.085, 0.125, 0.055);
    bow.rotation.set(-0.2, 0.5, -0.25);
    const wL = new Mesh(BOW_WING_GEO, bowMat);
    wL.scale.set(1.1, 0.65, 0.45);
    wL.position.x = -0.028;
    const wR = wL.clone();
    wR.position.x = 0.028;
    const knot = new Mesh(DAISY_PET_GEO, bowMat);
    bow.add(wL, wR, knot);
    group.add(bow);
  } else if (acc === 'daisy_crown') {
    for (const [ax, ay, az, ry] of [[-0.075, 0.118, 0.112, -0.4], [0, 0.138, 0.12, 0], [0.075, 0.118, 0.112, 0.4]] as const) {
      const f = new Group();
      f.position.set(ax, ay, az);
      f.rotation.set(-0.45, ry, 0);
      f.add(new Mesh(DAISY_PET_GEO, goldMat));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const pet = new Mesh(DAISY_PET_GEO, accMat);
        pet.scale.setScalar(0.8);
        pet.position.set(Math.cos(a) * 0.015, Math.sin(a) * 0.015, 0);
        f.add(pet);
      }
      group.add(f);
    }
  } else if (acc === 'scrunchie' && styleId !== 'high_ponytail' && styleId !== 'twintails' && styleId !== 'top_bun') {
    const band = new Mesh(new TorusGeometry(SKULL.rx * 0.96, 0.013, 8, 28), bowMat);
    band.position.set(0, 0.075, 0.005);
    band.rotation.x = Math.PI * 0.4;
    group.add(band);
  }

  return {
    group,
    swayParts,
    dispose() {
      for (const m of mats) m.dispose();
      group.removeFromParent();
    },
  };
}
