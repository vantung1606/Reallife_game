import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Skeleton,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Exact joint positions in normalized space (y=0 feet soles .. y=1 crown, +Z front face). */
export const CHIBI_JOINTS = [
  { name: 'root', parent: -1, pos: [0, 0, 0] },
  { name: 'hips', parent: 0, pos: [0, 0.36, 0.004] },
  { name: 'spine', parent: 1, pos: [0, 0.45, 0.004] },
  { name: 'chest', parent: 2, pos: [0, 0.54, 0.002] },
  { name: 'neck', parent: 3, pos: [0, 0.62, 0.002] },
  { name: 'head', parent: 4, pos: [0, 0.675, 0.0] },
  { name: 'upperArm_L', parent: 3, pos: [-0.105, 0.545, -0.004] },
  { name: 'foreArm_L', parent: 6, pos: [-0.165, 0.475, -0.002] },
  { name: 'hand_L', parent: 7, pos: [-0.212, 0.43, 0.0] },
  { name: 'upperArm_R', parent: 3, pos: [0.105, 0.545, -0.004] },
  { name: 'foreArm_R', parent: 9, pos: [0.165, 0.475, -0.002] },
  { name: 'hand_R', parent: 10, pos: [0.212, 0.43, 0.0] },
  { name: 'thigh_L', parent: 1, pos: [-0.059, 0.34, 0.005] },
  { name: 'calf_L', parent: 12, pos: [-0.072, 0.195, -0.005] },
  { name: 'foot_L', parent: 13, pos: [-0.085, 0.065, -0.005] },
  { name: 'thigh_R', parent: 1, pos: [0.059, 0.34, 0.005] },
  { name: 'calf_R', parent: 15, pos: [0.072, 0.195, -0.005] },
  { name: 'foot_R', parent: 16, pos: [0.085, 0.065, -0.005] },
] as const;

export const JOINT_INDEX: Record<string, number> = Object.fromEntries(CHIBI_JOINTS.map((j, i) => [j.name, i]));

/** Normalized head measurements derived straight from chibi_base_body.glb vertices. */
export const CHIBI_HEAD_CENTER = new Vector3(0, 0.835, -0.01);
export const FACE_BOX = { xHalf: 0.124, yMin: 0.692, yMax: 0.892 } as const;

const smooth = (edge0: number, edge1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
};

/**
 * Computes smooth analytical skinning indices & weights (4 influences/vertex)
 * for ANY vertex in normalized chibi_base_body.glb space so body, face patch,
 * and every extracted clothing shell bend together identically with ZERO clipping.
 */
export function computeSkinWeights(geometry: BufferGeometry): BufferGeometry {
  const pos = geometry.attributes.position as Float32BufferAttribute;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);
    const isR = x >= 0;

    // Accumulate candidate weights
    const w: [number, number][] = [];
    const add = (name: string, val: number) => {
      if (val > 0.001) w.push([JOINT_INDEX[name]!, val]);
    };

    if (y >= 0.66) {
      // Pure head above chin/neck junction (tiny blend at neck bottom)
      const neckBlend = smooth(0.715, 0.655, y);
      add('head', 1 - neckBlend * 0.35);
      add('neck', neckBlend * 0.35);
    } else if (y >= 0.595) {
      // Neck transition
      const up = smooth(0.595, 0.66, y);
      add('head', up * 0.65);
      add('neck', 0.35 + (1 - Math.abs(up - 0.5) * 2) * 0.45);
      add('chest', (1 - up) * 0.55);
    } else if ((y >= 0.46 && ax > 0.095) || (y >= 0.36 && ax > 0.132)) {
      // Outstretched arms ONLY (strictly excludes chubby hips at y=0.35..0.44, ax<=0.125 => ZERO hip spikes!)
      const side = isR ? 'R' : 'L';
      const armT = smooth(y >= 0.46 ? 0.095 : 0.132, y >= 0.46 ? 0.138 : 0.165, ax);
      const foreT = smooth(0.145, 0.185, ax);
      const handT = smooth(0.195, 0.228, ax);
      const bodyW = 1 - armT;
      add('chest', bodyW * smooth(0.45, 0.55, y));
      add('spine', bodyW * (1 - smooth(0.45, 0.55, y)));
      add(`upperArm_${side}`, armT * (1 - foreT));
      add(`foreArm_${side}`, armT * foreT * (1 - handT));
      add(`hand_${side}`, armT * handT);
    } else if (y >= 0.335) {
      // Torso (hips -> spine -> chest)
      const hipW = smooth(0.47, 0.35, y);
      const chestW = smooth(0.46, 0.56, y);
      const spineW = Math.max(0.05, 1 - hipW * 0.85 - chestW * 0.85);
      add('hips', hipW);
      add('spine', spineW);
      add('chest', chestW);
    } else {
      // Legs (smoothly blend left/right across hip center)
      const side = isR ? 'R' : 'L';
      const hipT = smooth(0.29, 0.34, y);
      const calfT = smooth(0.22, 0.17, y);
      const footT = smooth(0.1, 0.055, y);
      add('hips', hipT * 0.65);
      add(`thigh_${side}`, (1 - calfT) * (1 - hipT * 0.4));
      add(`calf_${side}`, calfT * (1 - footT));
      add(`foot_${side}`, footT);
    }

    w.sort((a, b) => b[1] - a[1]);
    const top4 = w.slice(0, 4);
    const sum = top4.reduce((s, p) => s + p[1], 0) || 1;
    for (let k = 0; k < 4; k++) {
      skinIndices[i * 4 + k] = top4[k]?.[0] ?? 0;
      skinWeights[i * 4 + k] = (top4[k]?.[1] ?? 0) / sum;
    }
    void z;
  }

  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(skinWeights, 4));
  return geometry;
}

/** Instantiates a fresh anatomical Bone Skeleton in normalized Chibi space. */
export function createChibiSkeleton(): { bones: Bone[]; byName: Map<string, Bone>; skeleton: Skeleton } {
  const bones = CHIBI_JOINTS.map(j => {
    const b = new Bone();
    b.name = j.name;
    return b;
  });
  const inv: Matrix4[] = [];
  for (let i = 0; i < CHIBI_JOINTS.length; i++) {
    const j = CHIBI_JOINTS[i]!;
    const p = new Vector3(...j.pos);
    const pIdx: number = j.parent;
    if (pIdx >= 0) {
      const parentJoint = CHIBI_JOINTS[pIdx]!;
      const pp = new Vector3(...parentJoint.pos);
      bones[pIdx]!.add(bones[i]!);
      bones[i]!.position.copy(p).sub(pp);
    } else {
      bones[i]!.position.copy(p);
    }
    inv.push(new Matrix4().makeTranslation(-j.pos[0], -j.pos[1], -j.pos[2]));
  }
  const byName = new Map(bones.map(b => [b.name, b]));
  return { bones, byName, skeleton: new Skeleton(bones, inv) };
}

export interface ChibiBaseAsset {
  /** Full normalized body geometry (skinned, y=0..1, +Z=front). */
  readonly bodyGeo: BufferGeometry;
  /** Front face overlay patch snapped directly onto GLB face surface with planar UV. */
  readonly facePatchGeo: BufferGeometry;
  /** Exact surface lookup for placing glossy 3D eyes, glasses, bangs, accessories & hats. */
  faceZAt(x: number, y: number): number;
  /** Extracts a conforming skinned clothing shell directly from the GLB triangles. */
  extractShell(
    key: string,
    include: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => boolean,
    offset: number,
    deform?: (v: Vector3, n: Vector3) => void,
  ): BufferGeometry;
}

const cacheShells = new Map<string, BufferGeometry>();

/** Builds a smooth bilinear face-front surface grid from actual GLB vertices. */
function buildFaceSurfaceGrid(geo: BufferGeometry): (x: number, y: number) => number {
  const GX = 24;
  const GY = 24;
  const xMin = -0.145, xMax = 0.145, yMin = 0.66, yMax = 0.94;
  const grid = new Float32Array(GX * GY).fill(-9);
  const pos = geo.attributes.position as Float32BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < yMin || y > yMax || x < xMin || x > xMax || z < 0.01) continue;
    const ix = Math.min(GX - 1, Math.max(0, Math.floor(((x - xMin) / (xMax - xMin)) * GX)));
    const iy = Math.min(GY - 1, Math.max(0, Math.floor(((y - yMin) / (yMax - yMin)) * GY)));
    const idx = iy * GX + ix;
    if (z > grid[idx]!) grid[idx] = z;
  }
  // Fill any empty edge cells from nearest populated neighbor
  for (let pass = 0; pass < 3; pass++) {
    for (let iy = 0; iy < GY; iy++) {
      for (let ix = 0; ix < GX; ix++) {
        const idx = iy * GX + ix;
        if (grid[idx]! > -5) continue;
        let sum = 0, cnt = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const nx = ix + dx, ny = iy + dy;
          if (nx >= 0 && nx < GX && ny >= 0 && ny < GY && grid[ny * GX + nx]! > -5) {
            sum += grid[ny * GX + nx]!;
            cnt++;
          }
        }
        if (cnt) grid[idx] = sum / cnt;
      }
    }
  }
  return (x: number, y: number): number => {
    const fx = Math.max(0, Math.min(GX - 1.001, ((x - xMin) / (xMax - xMin)) * (GX - 1)));
    const fy = Math.max(0, Math.min(GY - 1.001, ((y - yMin) / (yMax - yMin)) * (GY - 1)));
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const a = grid[iy * GX + ix]!;
    const b = grid[iy * GX + ix + 1]!;
    const c = grid[(iy + 1) * GX + ix]!;
    const d = grid[(iy + 1) * GX + ix + 1]!;
    const z = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    return z > -5 ? z : 0.132;
  };
}

/** Extracts a clean sub-mesh of triangles from a normalized GLB BufferGeometry with normal inflation + planar/cylindrical UV. */
function buildRegionGeometry(
  source: BufferGeometry,
  include: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => boolean,
  offset: number,
  uvMode: 'face' | 'body',
  deform?: (v: Vector3, n: Vector3) => void,
): BufferGeometry {
  const pos = source.attributes.position as Float32BufferAttribute;
  const nor = source.attributes.normal as Float32BufferAttribute;
  const idx = source.index;
  const triCount = idx ? idx.count / 3 : pos.count / 3;

  const remap = new Map<number, number>();
  const outPos: number[] = [];
  const outNor: number[] = [];
  const outUV: number[] = [];
  const outIdx: number[] = [];
  const tmpV = new Vector3();
  const tmpN = new Vector3();

  const pushVert = (orig: number): number => {
    const existing = remap.get(orig);
    if (existing !== undefined) return existing;
    tmpV.fromBufferAttribute(pos, orig);
    tmpN.fromBufferAttribute(nor, orig).normalize();
    tmpV.addScaledVector(tmpN, offset);
    if (deform) deform(tmpV, tmpN);
    const next = outPos.length / 3;
    outPos.push(tmpV.x, tmpV.y, tmpV.z);
    outNor.push(tmpN.x, tmpN.y, tmpN.z);
    if (uvMode === 'face') {
      const u = (pos.getX(orig) + FACE_BOX.xHalf) / (FACE_BOX.xHalf * 2);
      const v = (pos.getY(orig) - FACE_BOX.yMin) / (FACE_BOX.yMax - FACE_BOX.yMin);
      outUV.push(u, v);
    } else {
      // Seamless cylindrical fabric UV scaled nicely for weave textures
      const angle = Math.atan2(pos.getX(orig), pos.getZ(orig));
      outUV.push((angle / (Math.PI * 2) + 0.5) * 2.5, pos.getY(orig) * 4.5);
    }
    remap.set(orig, next);
    return next;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
    const nx = (nor.getX(i0) + nor.getX(i1) + nor.getX(i2)) / 3;
    const ny = (nor.getY(i0) + nor.getY(i1) + nor.getY(i2)) / 3;
    const nz = (nor.getZ(i0) + nor.getZ(i1) + nor.getZ(i2)) / 3;
    if (!include(cx, cy, cz, nx, ny, nz)) continue;
    outIdx.push(pushVert(i0), pushVert(i1), pushVert(i2));
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(outPos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(outNor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(outUV, 2));
  g.setIndex(outIdx);
  // Keep smooth pre-inflated welded vertex normals (do NOT recompute flat faceted normals!)
  return computeSkinWeights(g);
}

let cachedAsset: ChibiBaseAsset | null = null;
let loadPromise: Promise<ChibiBaseAsset> | null = null;

/** Synchronous access once preloaded (null in headless Node unit tests). */
export function getChibiBase(): ChibiBaseAsset | null {
  return cachedAsset;
}

/** Loads & caches `chibi_base_body.glb` once for the entire app. */
export function loadChibiBase(): Promise<ChibiBaseAsset> {
  if (cachedAsset) return Promise.resolve(cachedAsset);
  if (loadPromise) return loadPromise;
  loadPromise = new GLTFLoader().loadAsync('/assets/chibi/chibi_base_body.glb').then(gltf => {
    gltf.scene.updateMatrixWorld(true);
    const parts: BufferGeometry[] = [];
    gltf.scene.traverse(obj => {
      if ('isMesh' in obj && obj.isMesh) {
        const m = obj as unknown as { geometry: BufferGeometry; matrixWorld: Matrix4 };
        const cloned = m.geometry.clone();
        cloned.applyMatrix4(m.matrixWorld);
        parts.push(cloned.index ? cloned.toNonIndexed() : cloned);
      }
    });
    const unindexed = parts.length === 1 ? parts[0]! : mergeGeometries(parts, false);
    if (!unindexed) throw new Error('chibi_base_body.glb contained no valid mesh geometry');
    // Strip normals before welding duplicate STL vertices so computeVertexNormals produces silky-smooth porcelain normals!
    unindexed.deleteAttribute('normal');
    const raw = mergeVertices(unindexed, 1e-4);

    // Normalize: feet at y=0, crown at y=1.0, centered X, +Z front face!
    raw.computeBoundingBox();
    const box = raw.boundingBox!;
    const h = box.max.y - box.min.y || 1;
    const cx = (box.min.x + box.max.x) / 2;
    const scale = 1 / h;
    const pos = raw.attributes.position as Float32BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, (pos.getX(i) - cx) * scale, (pos.getY(i) - box.min.y) * scale, pos.getZ(i) * scale);
    }
    raw.computeVertexNormals();
    raw.computeBoundingBox();
    const bodyGeo = computeSkinWeights(raw.clone());
    const faceZAt = buildFaceSurfaceGrid(raw);
    const facePatchGeo = buildRegionGeometry(
      raw,
      (x, y, z, _nx, _ny, nz) =>
        Math.abs(x) <= FACE_BOX.xHalf && y >= FACE_BOX.yMin && y <= FACE_BOX.yMax && z >= 0.048 && nz > 0.12,
      0.0022,
      'face',
    );

    cachedAsset = {
      bodyGeo,
      facePatchGeo,
      faceZAt,
      extractShell(key, include, offset, deform) {
        const hit = cacheShells.get(key);
        if (hit) return hit;
        const built = buildRegionGeometry(raw, include, offset, 'body', deform);
        cacheShells.set(key, built);
        return built;
      },
    };
    return cachedAsset;
  });
  return loadPromise;
}
