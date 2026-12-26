import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  type Skeleton,
  SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  CapsuleGeometry,
  type Bone,
} from 'three';
import { CHIBI_HEAD_CENTER, type ChibiBaseAsset } from './chibi-base';
import type { ChibiStyle } from './chibi-style';

/** Smooth high-res cozy fabric textures (zero harsh 1px moiré speckling!). */
const texCache = new Map<string, CanvasTexture>();
function fabricTexture(kind: 'cotton' | 'denim' | 'stripes' | 'plaid', hex: string): CanvasTexture {
  const key = `${kind}:${hex}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);
  const col = new Color(hex);
  const bright = col.r + col.g + col.b > 2.2;
  if (kind === 'denim') {
    ctx.strokeStyle = bright ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.055)';
    ctx.lineWidth = 3;
    for (let i = -256; i < 512; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
  } else if (kind === 'stripes') {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let x = 0; x < 256; x += 48) ctx.fillRect(x, 0, 14, 256);
  } else if (kind === 'plaid') {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 256; i += 64) {
      ctx.fillRect(i, 0, 12, 256);
      ctx.fillRect(0, i, 256, 12);
    }
    ctx.fillStyle = 'rgba(20,25,38,0.07)';
    for (let i = 32; i < 256; i += 64) {
      ctx.fillRect(i, 0, 4, 256);
      ctx.fillRect(0, i, 256, 4);
    }
  } else {
    ctx.fillStyle = bright ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)';
    for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 256, 4);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  texCache.set(key, tex);
  return tex;
}

/** Smooth pleated A-line skirt mesh (ZERO split trouser legs!). */
function createPleatedSkirtGeo(rTop: number, rBot: number, height: number, pleats = 14, amp = 0.01): CylinderGeometry {
  const g = new CylinderGeometry(rTop, rBot, height, 48, 4, false);
  const pos = g.attributes.position as Float32BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = Math.max(0, (height * 0.5 - y) / height);
    const ang = Math.atan2(z, x);
    const wave = 1 + Math.sin(ang * pleats) * (amp / rBot) * (t * 0.9);
    // Subtle front-back oval matching Chibi torso/hips cleanly
    pos.setXYZ(i, x * wave * 1.04, y, z * wave * 0.88);
  }
  g.computeVertexNormals();
  return g;
}

export interface ChibiOutfitRig {
  readonly skinned: SkinnedMesh[];
  readonly attachments: { bone: string; object: Group }[];
  dispose(): void;
}

/**
 * Conforming modular 3D clothing built cleanly on `chibi_base_body.glb`:
 *  - Tops, sleeves, jeans, shorts, socks & boots extracted straight from REAL GLB torso/leg triangles
 *    with strict arm/torso separation (ZERO hip fins or wrist spikes!).
 *  - Dresses & skirts sculpted as smooth pleated A-line cones mounted cleanly on `hips` (ZERO split bell-bottoms!).
 *  - Rounded backpack with shoulder straps, crisp collars, daisy buttons, straw hats & aligned glasses!
 */
export function buildChibiOutfits(
  base: ChibiBaseAsset,
  skeleton: Skeleton,
  style: ChibiStyle,
  bonesByName: Map<string, Bone>,
): ChibiOutfitRig {
  const skinned: SkinnedMesh[] = [];
  const attachments: { bone: string; object: Group }[] = [];
  const mats: MeshStandardMaterial[] = [];

  const makeMat = (hex: string, kind: 'cotton' | 'denim' | 'stripes' | 'plaid' = 'cotton', roughness = 0.82, metal = 0.01) => {
    const mat = new MeshStandardMaterial({ map: fabricTexture(kind, hex), roughness, metalness: metal, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    mats.push(mat);
    return mat;
  };
  const makeSolid = (hex: string, roughness = 0.65, metal = 0.04) => {
    const mat = new MeshStandardMaterial({ color: hex, roughness, metalness: metal, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    mats.push(mat);
    return mat;
  };
  const addSkinned = (geo: ReturnType<ChibiBaseAsset['extractShell']>, mat: MeshStandardMaterial) => {
    const mesh = new SkinnedMesh(geo, mat);
    mesh.bind(skeleton, new Matrix4());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    skinned.push(mesh);
    return mesh;
  };
  const attach = (boneName: string, obj: Group) => {
    const b = bonesByName.get(boneName);
    if (!b) return;
    b.add(obj);
    attachments.push({ bone: boneName, object: obj });
  };

  // Safe torso + upper arm predicates (strictly excludes outstretched wrists/fingers!)
  const isTorsoBand = (x: number, y: number, y0: number, y1: number) => y >= y0 && y <= y1 && Math.abs(x) <= 0.122;
  const isArmSleeve = (x: number, y: number, xMax: number) => y >= 0.46 && y <= 0.618 && Math.abs(x) >= 0.088 && Math.abs(x) <= xMax;

  const hasDress = style.dress !== 'none';
  const topKind = style.top === 'farmer_shirt' ? 'plaid' : style.top === 'pajama_top' ? 'stripes' : style.top === 'jacket' ? 'denim' : 'cotton';
  const topMat = makeMat(style.topColor, topKind, 0.78);
  const innerWhite = makeMat('#fffcf7', 'cotton', 0.84);
  const dressMat = makeMat(style.dressColor, style.dress === 'daisy_overalls' ? 'denim' : 'cotton', 0.78);

  if (hasDress) {
    // Clean white long-sleeve blouse (covers shoulders cleanly!)
    addSkinned(
      base.extractShell('v3_blouse', (x, y) => isTorsoBand(x, y, 0.39, 0.625) || isArmSleeve(x, y, 0.195), 0.0085),
      innerWhite,
    );
    // Cute round neckline collar trim
    const neckCol = new Group();
    neckCol.position.set(0, 0.068, 0.0);
    const nc = new Mesh(new TorusGeometry(0.056, 0.009, 8, 22), innerWhite);
    nc.rotation.x = Math.PI * 0.52;
    neckCol.add(nc);
    attach('chest', neckCol);

    // Smooth pleated A-line skirt mounted cleanly on `hips` (NO split pants legs!)
    const skirtGrp = new Group();
    skirtGrp.position.set(0, -0.055, 0.006);
    const skirtMesh = new Mesh(
      createPleatedSkirtGeo(0.088, style.dress === 'sundress' ? 0.168 : 0.15, 0.21, 14, 0.009),
      dressMat,
    );
    skirtMesh.castShadow = true;
    skirtMesh.receiveShadow = true;
    skirtGrp.add(skirtMesh);
    const hemTrim = new Mesh(new TorusGeometry(style.dress === 'sundress' ? 0.166 : 0.148, 0.0065, 8, 36), dressMat);
    hemTrim.scale.set(1.04, 0.88, 1);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = -0.104;
    skirtGrp.add(hemTrim);
    attach('hips', skirtGrp);

    if (style.dress === 'daisy_overalls') {
      // Conforming denim bodice + dainty straps + gold buttons + crisp daisy!
      addSkinned(
        base.extractShell('v3_over_bodice', (x, y) => y >= 0.365 && y <= 0.535 && Math.abs(x) <= 0.102, 0.0125),
        dressMat,
      );
      const bibGrp = new Group();
      bibGrp.position.set(0, -0.012, 0.063);
      const gold = makeSolid('#ffd24a', 0.36, 0.2);
      const white = makeSolid('#ffffff', 0.6);
      const bib = new Mesh(new BoxGeometry(0.106, 0.092, 0.052), dressMat);
      bib.position.set(0, 0.005, 0.008);
      bibGrp.add(bib);
      for (const s of [-1, 1]) {
        const strap = new Mesh(new BoxGeometry(0.02, 0.095, 0.115), dressMat);
        strap.position.set(s * 0.048, 0.068, -0.042);
        strap.rotation.z = s * -0.1;
        bibGrp.add(strap);
        const btn = new Mesh(new SphereGeometry(0.0085, 8, 8), gold);
        btn.position.set(s * 0.04, 0.036, 0.036);
        bibGrp.add(btn);
      }
      const dc = new Mesh(new SphereGeometry(0.011, 8, 8), gold);
      dc.position.set(0, -0.005, 0.038);
      bibGrp.add(dc);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pet = new Mesh(new SphereGeometry(0.0085, 6, 6), white);
        pet.position.set(Math.cos(a) * 0.015, -0.005 + Math.sin(a) * 0.015, 0.037);
        bibGrp.add(pet);
      }
      attach('chest', bibGrp);
    } else if (style.dress === 'sailor_dress') {
      // Crisp sailor bodice + navy wide collar + red ribbon bow!
      addSkinned(
        base.extractShell('v3_sailor_bodice', (x, y) => isTorsoBand(x, y, 0.365, 0.622), 0.0115),
        dressMat,
      );
      const navyMat = makeSolid('#24385f', 0.75);
      const ribbonMat = makeSolid('#e34a67', 0.48);
      const col = new Group();
      col.position.set(0, 0.056, 0.002);
      const collar = new Mesh(new TorusGeometry(0.072, 0.016, 8, 24), navyMat);
      collar.rotation.x = Math.PI * 0.52;
      col.add(collar);
      const flap = new Mesh(new BoxGeometry(0.125, 0.068, 0.012), navyMat);
      flap.position.set(0, -0.025, -0.068);
      col.add(flap);
      const bow = new Mesh(new BoxGeometry(0.052, 0.026, 0.018), ribbonMat);
      bow.position.set(0, -0.026, 0.078);
      col.add(bow);
      attach('chest', col);
    } else {
      // Sunny sundress bodice + waist sash
      addSkinned(
        base.extractShell('v3_sun_bodice', (x, y) => isTorsoBand(x, y, 0.365, 0.565), 0.0115),
        dressMat,
      );
      const sash = new Group();
      const sRing = new Mesh(new TorusGeometry(0.086, 0.011, 8, 26), innerWhite);
      sRing.scale.set(1.06, 0.9, 1);
      sRing.rotation.x = Math.PI / 2;
      sRing.position.set(0, 0.04, 0.005);
      sash.add(sRing);
      attach('hips', sash);
    }
  } else {
    // ── SEPARATE TOPS (clean torso + shoulders + sleeves, ZERO wrist spikes!) ──
    const isLong = style.top !== 'tee';
    const xArmMax = isLong ? 0.195 : 0.145;
    addSkinned(
      base.extractShell(`v3_top_${style.top}`, (x, y) => isTorsoBand(x, y, 0.38, 0.625) || isArmSleeve(x, y, xArmMax), style.top === 'jacket' || style.top === 'hoodie' ? 0.012 : 0.009),
      topMat,
    );

    if (style.top === 'jacket' || style.top === 'hoodie') {
      if (style.top === 'jacket') {
        addSkinned(
          base.extractShell('v3_jacket_inner', (x, y, z) => y >= 0.385 && y <= 0.622 && Math.abs(x) <= 0.036 && z > 0.025, 0.015),
          innerWhite,
        );
      }
      const hood = new Group();
      hood.position.set(0, 0.068, -0.018);
      const hRing = new Mesh(new TorusGeometry(0.068, 0.018, 10, 22), topMat);
      hRing.rotation.x = Math.PI * 0.48;
      hood.add(hRing);
      attach('chest', hood);
    } else if (style.top === 'farmer_shirt') {
      const apronMat = makeMat('#8d6e4c', 'denim', 0.8);
      addSkinned(
        base.extractShell('v3_farmer_apron', (x, y, z) => y >= 0.3 && y <= 0.54 && Math.abs(x) <= 0.072 && z > 0.02, 0.0145),
        apronMat,
      );
      const sk = new Group();
      const flap = new Mesh(createPleatedSkirtGeo(0.088, 0.125, 0.13, 8, 0.003), apronMat);
      flap.position.set(0, -0.04, 0.014);
      sk.add(flap);
      attach('hips', sk);
    } else {
      const collar = new Group();
      collar.position.set(0, 0.072, 0.0);
      const cRing = new Mesh(new TorusGeometry(0.056, 0.009, 8, 22), topMat);
      cRing.rotation.x = Math.PI * 0.52;
      collar.add(cRing);
      attach('chest', collar);
    }

    // ── SEPARATE BOTTOMS (strictly excludes outstretched wrists/arms!) ──
    const bKind = style.bottom === 'jeans' ? 'denim' : style.bottom === 'pajama_pants' ? 'stripes' : 'cotton';
    const bottomMat = makeMat(style.bottomColor, bKind, 0.82);
    if (style.bottom === 'pleated_skirt') {
      const skirtGrp = new Group();
      skirtGrp.position.set(0, -0.045, 0.006);
      const skirt = new Mesh(createPleatedSkirtGeo(0.09, 0.15, 0.18, 16, 0.01), bottomMat);
      skirt.castShadow = true;
      skirtGrp.add(skirt);
      attach('hips', skirtGrp);
    } else {
      const yMin = style.bottom === 'shorts' ? 0.235 : 0.064;
      addSkinned(
        base.extractShell(`v3_bottom_${style.bottom}`, (x, y) => y >= yMin && y <= 0.41 && Math.abs(x) <= 0.122, 0.0095),
        bottomMat,
      );
    }
  }

  // ── 2. FOOTWEAR (clean smooth soles + boots/sneakers/sandals!) ──
  const shoeMat = makeSolid(style.shoeColor, style.shoes === 'boots' ? 0.52 : 0.42, 0.04);
  const soleMat = makeSolid('#ece8de', 0.65, 0);
  if (style.shoes === 'boots') {
    addSkinned(base.extractShell('v3_boots', (_x, y) => y <= 0.145, 0.01), shoeMat);
    addSkinned(base.extractShell('v3_boot_sole', (_x, y) => y <= 0.024, 0.014), soleMat);
  } else if (style.shoes === 'sandals') {
    addSkinned(base.extractShell('v3_sandal_sole', (_x, y) => y <= 0.022, 0.012), soleMat);
    addSkinned(base.extractShell('v3_sandal_strap', (_x, y, z) => y >= 0.022 && y <= 0.056 && z > 0.012, 0.012), shoeMat);
  } else {
    addSkinned(base.extractShell('v3_socks', (_x, y) => y >= 0.056 && y <= 0.105, 0.008), innerWhite);
    addSkinned(base.extractShell('v3_sneakers', (_x, y) => y <= 0.072, 0.0115), shoeMat);
    addSkinned(base.extractShell('v3_sneaker_sole', (_x, y) => y <= 0.022, 0.0145), soleMat);
  }

  // ── 3. HATS (mounted cleanly above hair crown!) ──
  if (style.hat !== 'none') {
    const hg = new Group();
    hg.position.set(0, CHIBI_HEAD_CENTER.y - 0.675, CHIBI_HEAD_CENTER.z);
    const hatMat = makeMat(style.hatColor, style.hat === 'straw_farmer' ? 'stripes' : 'cotton', 0.72);
    if (style.hat === 'straw_farmer') {
      const brim = new Mesh(new CylinderGeometry(0.245, 0.275, 0.014, 34), hatMat);
      brim.position.set(0, 0.155, -0.01);
      brim.rotation.x = -0.1;
      brim.castShadow = true;
      const crown = new Mesh(new CylinderGeometry(0.148, 0.165, 0.095, 28), hatMat);
      crown.position.set(0, 0.205, -0.012);
      crown.rotation.x = -0.1;
      const band = new Mesh(new TorusGeometry(0.158, 0.013, 8, 28), makeSolid('#e0526a', 0.6));
      band.position.set(0, 0.166, -0.01);
      band.rotation.x = Math.PI / 2 - 0.1;
      hg.add(brim, crown, band);
    } else if (style.hat === 'beret') {
      const beret = new Mesh(new SphereGeometry(0.16, 24, 14), hatMat);
      beret.scale.set(1.12, 0.42, 1.08);
      beret.position.set(-0.02, 0.172, -0.012);
      beret.rotation.z = 0.2;
      const nub = new Mesh(new CylinderGeometry(0.01, 0.008, 0.028, 8), hatMat);
      nub.position.set(-0.032, 0.23, -0.012);
      hg.add(beret, nub);
    } else if (style.hat === 'cap') {
      const dome = new Mesh(new SphereGeometry(0.172, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), hatMat);
      dome.position.set(0, 0.095, -0.008);
      const visor = new Mesh(new CylinderGeometry(0.12, 0.145, 0.012, 18, 1, false, -Math.PI * 0.42, Math.PI * 0.84), hatMat);
      visor.position.set(0, 0.118, 0.12);
      visor.rotation.x = 0.22;
      hg.add(dome, visor);
    } else if (style.hat === 'beanie') {
      const dome = new Mesh(new SphereGeometry(0.176, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
      dome.position.set(0, 0.088, -0.01);
      const cuff = new Mesh(new TorusGeometry(0.166, 0.024, 10, 28), hatMat);
      cuff.position.set(0, 0.095, -0.008);
      cuff.rotation.x = Math.PI * 0.46;
      const pom = new Mesh(new SphereGeometry(0.036, 12, 10), innerWhite);
      pom.position.set(0, 0.258, -0.022);
      hg.add(dome, cuff, pom);
    }
    attach('head', hg);
  }

  // ── 4. GLASSES (aligned directly onto GLB eye height y=0.788!) ──
  if (style.glasses !== 'none') {
    const gg = new Group();
    const eyeY = 0.788;
    const fz = base.faceZAt(0.046, eyeY) + 0.026;
    gg.position.set(0, eyeY - 0.675, fz);
    const frameMat = makeSolid(style.glasses === 'round_wire' ? '#6d5034' : '#262930', 0.35, 0.5);
    const lensMat = new MeshStandardMaterial({
      color: style.glasses === 'sunny' ? '#1f2836' : '#dff2ff',
      transparent: true,
      opacity: style.glasses === 'sunny' ? 0.82 : 0.18,
      roughness: 0.12,
      metalness: 0.25,
    });
    mats.push(lensMat);
    for (const s of [-1, 1]) {
      const rim = new Mesh(new TorusGeometry(0.032, 0.004, 8, 24), frameMat);
      rim.position.x = s * 0.046;
      const lens = new Mesh(new CylinderGeometry(0.03, 0.03, 0.003, 18), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.x = s * 0.046;
      gg.add(rim, lens);
    }
    const bridge = new Mesh(new CylinderGeometry(0.0032, 0.0032, 0.032, 6), frameMat);
    bridge.rotation.z = Math.PI / 2;
    gg.add(bridge);
    attach('head', gg);
  }

  // ── 5. SOFT ROUNDED BAGS (no blocky boxes!) ──
  if (style.bag === 'backpack') {
    const bg = new Group();
    const bagMat = makeMat('#d68952', 'cotton', 0.78);
    const flapMat = makeSolid('#a86234', 0.72);
    const pack = new Mesh(new CapsuleGeometry(0.062, 0.072, 8, 14), bagMat);
    pack.scale.set(1.1, 1.0, 0.62);
    pack.position.set(0, -0.025, -0.088);
    pack.castShadow = true;
    const flap = new Mesh(new SphereGeometry(0.066, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), flapMat);
    flap.scale.set(1.05, 0.65, 0.65);
    flap.position.set(0, 0.025, -0.088);
    const pocket = new Mesh(new CapsuleGeometry(0.032, 0.035, 6, 10), flapMat);
    pocket.scale.set(1.2, 0.85, 0.55);
    pocket.position.set(0, -0.055, -0.118);
    bg.add(pack, flap, pocket);
    attach('chest', bg);
  } else if (style.bag === 'farmer_satchel') {
    const sg = new Group();
    const leather = makeMat('#b07443', 'cotton', 0.68);
    const pouch = new Mesh(new CapsuleGeometry(0.034, 0.036, 6, 10), leather);
    pouch.scale.set(0.65, 1.0, 1.15);
    pouch.position.set(0.112, -0.135, 0.025);
    const strap = new Mesh(new TorusGeometry(0.105, 0.008, 6, 24), leather);
    strap.position.set(0.02, -0.05, 0.004);
    strap.rotation.set(0.1, 0.15, -0.68);
    sg.add(pouch, strap);
    attach('chest', sg);
  }

  return {
    skinned,
    attachments,
    dispose() {
      for (const m of skinned) m.removeFromParent();
      for (const a of attachments) a.object.removeFromParent();
      for (const m of mats) m.dispose();
    },
  };
}
