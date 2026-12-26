import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  type Bone,
} from 'three';
import type { Mood } from './face';
import { numberOf, type CharacterLook } from './look';

/** Creamy porcelain-peach anime skin tone across the player's tone slider. */
function chibiSkinColor(tone = 0.35): Color {
  const t = Math.max(0, Math.min(1, tone));
  const light = new Color('#fff1e8');
  const mid = new Color('#ffe2d0');
  const deep = new Color('#c98f68');
  return t <= 0.45 ? light.lerp(mid, t / 0.45) : mid.lerp(deep, (t - 0.45) / 0.55);
}

/** Soft warm milk-chocolate chestnut hair matching the Nendoroid/SD anime concept art. */
function chibiHairColor(look: CharacterLook): Color {
  const male = look.gender === 'male';
  const raw = look.appearance['hair.color_hue'];
  const id = numberOf(`${look.gender}|${(raw ?? 0.25).toFixed(2)}|${look.items.join()}`);
  if (raw === undefined || raw < 0.05) return new Color(male ? '#54382b' : '#654434');
  const palette = ['#5c3d2d', '#4c3226', '#724c39', '#452e27', '#80543c', '#66453a', '#3a2f33', '#8c5e44'];
  return new Color(palette[Math.floor(id * palette.length)]!);
}

/**
 * Cute baby-face Chibi head: slightly puffed soft cheeks, smooth rounded chin,
 * subtle forehead curve — far more adorable than a plain oval sphere.
 */
function createChibiHeadGeo(radius = 0.28): SphereGeometry {
  const g = new SphereGeometry(radius, 36, 28);
  const pos = g.attributes.position as Float32BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ny = y / radius;
    if (ny < 0.15 && ny > -0.78) {
      const cheek = Math.sin(((ny + 0.78) / 0.93) * Math.PI);
      x *= 1 + cheek * 0.1;
      if (z > 0) z *= 1 + cheek * 0.04;
    }
    if (ny > 0.55) y -= (ny - 0.55) * 0.022;
    if (ny < -0.65) {
      const t = (-ny - 0.65) / 0.35;
      x *= 1 - t * 0.09;
      z *= 1 - t * 0.05;
    }
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a smooth spherical-hugging anime hair strand (front bang or cheek lock)
 * with outward normals, closed edges, central ridge & wispy tapered tip.
 */
function createCurvedHairStrand(opts: {
  radius: number;
  yawCenter: number;
  yawWidth: number;
  yawTipOffset?: number;
  thetaStart: number;
  thetaEnd: number;
  thickness: number;
  liftEnd?: number;
  segsU?: number;
  segsV?: number;
}): BufferGeometry {
  const {
    radius,
    yawCenter,
    yawWidth,
    yawTipOffset = 0,
    thetaStart,
    thetaEnd,
    thickness,
    liftEnd = 0.008,
    segsU = 8,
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
      // Full plush body tapering cleanly near the wispy tip
      const widthScale = v < 0.52 ? 0.85 + Math.sin((v / 0.52) * Math.PI * 0.5) * 0.15 : Math.pow(1 - (v - 0.52) / 0.48, 0.78);
      const halfW = yawWidth * 0.5 * Math.max(0.05, widthScale);
      const sweep = yawCenter + yawTipOffset * (v * v);
      const outwardFlare = Math.pow(v, 1.55) * liftEnd;

      for (let iu = 0; iu <= segsU; iu++) {
        const u = iu / segsU;
        const across = (u - 0.5) * 2;
        const yaw = sweep + across * halfW;
        const dome = Math.max(0, 1 - across * across);
        const ridge = side === 0 ? thickness * (0.38 + 0.62 * Math.sqrt(dome)) * (1 - v * 0.35) : -thickness * 0.2 * dome * (1 - v * 0.4);
        const r = radius + outwardFlare + ridge;
        const sinT = Math.sin(theta);
        positions.push(r * sinT * Math.sin(yaw), r * Math.cos(theta), r * sinT * Math.cos(yaw));
      }
    }
  }

  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Outer shell (CCW facing outward!)
      indices.push(a, c, b, b, c, d);
      // Inner shell (reversed)
      const a2 = a + ringOffset;
      const b2 = b + ringOffset;
      const c2 = c + ringOffset;
      const d2 = d + ringOffset;
      indices.push(a2, b2, c2, b2, d2, c2);
    }
  }
  for (let iv = 0; iv < segsV; iv++) {
    const l0 = iv * cols;
    const l1 = l0 + cols;
    const l0b = l0 + ringOffset;
    const l1b = l1 + ringOffset;
    indices.push(l0, l0b, l1, l1, l0b, l1b);
    const r0 = iv * cols + segsU;
    const r1 = r0 + cols;
    const r0b = r0 + ringOffset;
    const r1b = r1 + ringOffset;
    indices.push(r0, r1, r0b, r1, r1b, r0b);
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Smooth closed tapered curved ponytail/tuft strand with outward-facing CCW normals
 * (previous version had inverted winding causing inside-out hollow hair!).
 */
function createTaperedCurveStrand(points: Vector3[], radiusAt: (t: number) => number, tubular = 20, radial = 14): BufferGeometry {
  const curve = new CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubular, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const cols = radial + 1;

  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const p = curve.getPointAt(t);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    // Smoothly seal both ends so zero hollow holes ever show from behind
    const endCap = i === 0 || i === tubular ? 0.001 : 1;
    const r = radiusAt(t) * endCap;
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      positions.push(
        p.x + r * (cos * N.x + sin * B.x),
        p.y + r * (cos * N.y + sin * B.y),
        p.z + r * (cos * N.z + sin * B.z),
      );
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Right-handed Frenet frame (T, N, B): (a, b, c) faces OUTWARD along N*cos + B*sin!
      indices.push(a, b, c, b, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Smooth plush rounded sneaker upper profile (LatheGeometry — zero boxy cubes!). */
function createShoeUpperGeo(): LatheGeometry {
  const pts = [
    new Vector2(0.001, 0.014),
    new Vector2(0.072, 0.018),
    new Vector2(0.08, 0.042),
    new Vector2(0.072, 0.072),
    new Vector2(0.056, 0.094),
    new Vector2(0.001, 0.098),
  ];
  return new LatheGeometry(pts, 18);
}

/** Chunky flat rubber sneaker sole rim. */
function createShoeSoleGeo(): CylinderGeometry {
  return new CylinderGeometry(0.082, 0.084, 0.024, 18);
}

/**
 * Draws a crisp, ZERO-DISTORTION 1024×1024 Nendoroid/SD anime face CanvasTexture.
 * Horizontal inverse scale (0.96 / (2 * 1.06) = 0.453) cancels SphereGeometry 2:1 stretch
 * so big juicy eyes, sparkles, lashes, blush & smile appear perfectly round in 3D!
 */
function drawChibiFace(
  ctx: CanvasRenderingContext2D,
  skinHex: string,
  mood: Mood,
  blink: boolean,
  talking: boolean,
): void {
  const W = 1024;
  const H = 1024;
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(512, 585, 25, 512, 585, 280);
  glow.addColorStop(0, 'rgba(255,255,255,0.22)');
  glow.addColorStop(1, 'rgba(245,176,154,0.12)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Cancel SphereGeometry 2:1 horizontal stretch + head.scale (1.06, 0.96)
  ctx.save();
  ctx.translate(512, 0);
  ctx.scale(0.96 / (2 * 1.06), 1.0);
  ctx.translate(-512, 0);

  // Soft rosy anime blush cheeks
  const blushAlpha = mood === 'shy' || mood === 'happy' || mood === 'laugh' ? 0.5 : 0.36;
  for (const cx of [292, 732]) {
    const bg = ctx.createRadialGradient(cx, 666, 8, cx, 666, 62);
    bg.addColorStop(0, `rgba(255,112,138,${blushAlpha})`);
    bg.addColorStop(0.55, `rgba(255,134,154,${blushAlpha * 0.45})`);
    bg.addColorStop(1, 'rgba(255,134,154,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(cx, 666, 62, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Big juicy Nendoroid anime eyes!
  const closed = blink || mood === 'asleep' || mood === 'laugh';
  const happyClosed = mood === 'happy' || mood === 'laugh';
  const eyeY = 576;
  const drawEye = (cx: number, isRight: boolean): void => {
    if (closed) {
      ctx.strokeStyle = '#361c14';
      ctx.lineWidth = 19;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (happyClosed) ctx.arc(cx, eyeY + 28, 60, Math.PI * 1.15, Math.PI * 1.85);
      else ctx.arc(cx, eyeY - 12, 58, Math.PI * 0.16, Math.PI * 0.84);
      ctx.stroke();
      return;
    }

    // Bright sclera
    ctx.fillStyle = '#fffdfd';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY, 74, mood === 'surprised' ? 92 : 84, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft upper eyelid shadow
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, eyeY, 74, mood === 'surprised' ? 92 : 84, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(72,38,32,0.14)';
    ctx.fillRect(cx - 82, eyeY - 92, 164, 38);
    ctx.restore();

    // Glossy espresso-to-amber anime iris
    const ig = ctx.createLinearGradient(cx, eyeY - 68, cx, eyeY + 72);
    ig.addColorStop(0, '#1e0c08');
    ig.addColorStop(0.45, '#4b2417');
    ig.addColorStop(0.78, '#935234');
    ig.addColorStop(1, '#dfa06e');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 6, 61, mood === 'surprised' ? 76 : 71, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1f0e08';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Deep glossy pupil
    ctx.fillStyle = '#150805';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 2, 31, 39, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm golden lower iris bounce crescent
    ctx.fillStyle = 'rgba(255,216,162,0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 47, 32, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Nendoroid double white sparkles
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx - 22, eyeY - 30, 20, 24, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 26, eyeY + 24, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.arc(cx - 32, eyeY + 13, 6, 0, Math.PI * 2);
    ctx.fill();

    // Lush thick dark curved upper eyelash arch
    ctx.strokeStyle = '#24110b';
    ctx.lineWidth = 19;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, eyeY + 14, 76, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Cute dainty outer lash flick
    const s = isRight ? 1 : -1;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(cx + s * 65, eyeY - 28);
    ctx.lineTo(cx + s * 83, eyeY - 45);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(62,32,24,0.42)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cx, eyeY + 2, 76, Math.PI * 0.25, Math.PI * 0.75);
    ctx.stroke();
  };

  drawEye(354, false);
  drawEye(670, true);

  // Cute soft arched eyebrows
  ctx.strokeStyle = '#5f3f31';
  ctx.lineWidth = 9.5;
  ctx.lineCap = 'round';
  const by = mood === 'surprised' ? 448 : mood === 'angry' ? 482 : 466;
  const tilt = mood === 'angry' ? 22 : mood === 'sad' || mood === 'shy' ? -15 : 0;
  for (const [cx, s] of [[354, -1], [670, 1]] as const) {
    ctx.beginPath();
    ctx.moveTo(cx - 34, by + (s === -1 ? -tilt : tilt) * 0.5);
    ctx.quadraticCurveTo(cx, by - 14, cx + 34, by + (s === 1 ? -tilt : tilt) * 0.5);
    ctx.stroke();
  }

  // Tiny button nose dot
  ctx.fillStyle = 'rgba(208,122,98,0.52)';
  ctx.beginPath();
  ctx.ellipse(512, 650, 7.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive cheerful anime mouth
  const my = 702;
  ctx.lineCap = 'round';
  if (mood === 'happy' || mood === 'laugh' || (talking && mood !== 'sad' && mood !== 'angry')) {
    ctx.fillStyle = '#dc5f72';
    ctx.beginPath();
    ctx.moveTo(464, my - 4);
    ctx.quadraticCurveTo(512, my + 60, 560, my - 4);
    ctx.quadraticCurveTo(512, my + 6, 464, my - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff9cae';
    ctx.beginPath();
    ctx.ellipse(512, my + 21, 23, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6c252c';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(464, my - 4);
    ctx.quadraticCurveTo(512, my + 60, 560, my - 4);
    ctx.stroke();
  } else if (mood === 'surprised') {
    ctx.fillStyle = '#dc5f72';
    ctx.beginPath();
    ctx.ellipse(512, my + 8, 21, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6c252c';
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (mood === 'sad' || mood === 'angry') {
    ctx.strokeStyle = '#6c252c';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.arc(512, my + 28, 28, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#e56f80';
    ctx.beginPath();
    ctx.moveTo(478, my - 2);
    ctx.quadraticCurveTo(512, my + 38, 546, my - 2);
    ctx.quadraticCurveTo(512, my + 4, 478, my - 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6c252c';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(478, my - 2);
    ctx.quadraticCurveTo(512, my + 38, 546, my - 2);
    ctx.stroke();
  }

  ctx.restore();
}

interface OutfitColors {
  outer: string;
  inner: string;
  bottom: string;
  shoeAccent: string;
  dress: boolean;
  daisy: boolean;
  sailor: boolean;
}

const BOY_OUTFITS: readonly OutfitColors[] = [
  { outer: '#2c68b8', inner: '#f7f1e3', bottom: '#3a3f4a', shoeAccent: '#2c68b8', dress: false, daisy: false, sailor: false },
  { outer: '#ffffff', inner: '#ffe57f', bottom: '#363b45', shoeAccent: '#4a85d6', dress: false, daisy: false, sailor: false },
  { outer: '#2f3440', inner: '#f2f2f7', bottom: '#343840', shoeAccent: '#64748b', dress: false, daisy: false, sailor: false },
  { outer: '#eab308', inner: '#ffffff', bottom: '#3b4252', shoeAccent: '#d97706', dress: false, daisy: false, sailor: false },
];

const GIRL_OUTFITS: readonly OutfitColors[] = [
  { outer: '#4f85c9', inner: '#fffdf9', bottom: '#4f85c9', shoeAccent: '#f7c948', dress: true, daisy: true, sailor: false },
  { outer: '#f7a8bc', inner: '#ffffff', bottom: '#354970', shoeAccent: '#ec7fa1', dress: false, daisy: false, sailor: false },
  { outer: '#ffffff', inner: '#314672', bottom: '#314672', shoeAccent: '#3b82f6', dress: true, daisy: false, sailor: true },
  { outer: '#f8d25a', inner: '#fffdf9', bottom: '#f8d25a', shoeAccent: '#f59e0b', dress: true, daisy: true, sailor: false },
];

const GEO = {
  head: createChibiHeadGeo(0.28),
  ear: new SphereGeometry(0.044, 12, 10),
  hairDome: new SphereGeometry(0.298, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.56),
  hairBack: new SphereGeometry(0.295, 32, 22),

  // Lush soft overlapping curved anime bangs (gently grazing right above eyebrows, zero huge fivehead!)
  girlBangs: [
    createCurvedHairStrand({ radius: 0.303, yawCenter: -0.66, yawWidth: 0.42, yawTipOffset: -0.05, thetaStart: 0.22, thetaEnd: 1.62, thickness: 0.025, liftEnd: 0.015 }),
    createCurvedHairStrand({ radius: 0.304, yawCenter: -0.4, yawWidth: 0.36, yawTipOffset: -0.04, thetaStart: 0.2, thetaEnd: 1.48, thickness: 0.025, liftEnd: 0.014 }),
    createCurvedHairStrand({ radius: 0.306, yawCenter: -0.16, yawWidth: 0.34, yawTipOffset: -0.03, thetaStart: 0.18, thetaEnd: 1.44, thickness: 0.026, liftEnd: 0.014 }),
    createCurvedHairStrand({ radius: 0.307, yawCenter: 0.05, yawWidth: 0.33, yawTipOffset: 0.04, thetaStart: 0.18, thetaEnd: 1.46, thickness: 0.027, liftEnd: 0.015 }),
    createCurvedHairStrand({ radius: 0.305, yawCenter: 0.26, yawWidth: 0.34, yawTipOffset: 0.04, thetaStart: 0.2, thetaEnd: 1.46, thickness: 0.025, liftEnd: 0.014 }),
    createCurvedHairStrand({ radius: 0.304, yawCenter: 0.48, yawWidth: 0.38, yawTipOffset: 0.05, thetaStart: 0.21, thetaEnd: 1.52, thickness: 0.025, liftEnd: 0.015 }),
    createCurvedHairStrand({ radius: 0.302, yawCenter: 0.68, yawWidth: 0.4, yawTipOffset: 0.06, thetaStart: 0.22, thetaEnd: 1.64, thickness: 0.024, liftEnd: 0.015 }),
  ],
  // Boy fluffy layered anime bangs + crown tufts
  boyBangs: [
    createCurvedHairStrand({ radius: 0.304, yawCenter: -0.68, yawWidth: 0.44, yawTipOffset: -0.08, thetaStart: 0.18, thetaEnd: 1.58, thickness: 0.03, liftEnd: 0.022 }),
    createCurvedHairStrand({ radius: 0.306, yawCenter: -0.36, yawWidth: 0.4, yawTipOffset: -0.06, thetaStart: 0.16, thetaEnd: 1.46, thickness: 0.032, liftEnd: 0.022 }),
    createCurvedHairStrand({ radius: 0.308, yawCenter: -0.05, yawWidth: 0.36, yawTipOffset: 0.08, thetaStart: 0.15, thetaEnd: 1.49, thickness: 0.033, liftEnd: 0.025 }),
    createCurvedHairStrand({ radius: 0.306, yawCenter: 0.26, yawWidth: 0.38, yawTipOffset: 0.06, thetaStart: 0.16, thetaEnd: 1.45, thickness: 0.031, liftEnd: 0.022 }),
    createCurvedHairStrand({ radius: 0.304, yawCenter: 0.58, yawWidth: 0.42, yawTipOffset: 0.08, thetaStart: 0.18, thetaEnd: 1.55, thickness: 0.03, liftEnd: 0.022 }),
  ],
  // Wide sweeping cheek-framing side locks hugging face contour & covering bare ear gaps
  girlSideL: createCurvedHairStrand({ radius: 0.3, yawCenter: -0.96, yawWidth: 0.48, yawTipOffset: 0.24, thetaStart: 0.3, thetaEnd: 2.18, thickness: 0.031, liftEnd: 0.014 }),
  girlSideR: createCurvedHairStrand({ radius: 0.3, yawCenter: 0.96, yawWidth: 0.48, yawTipOffset: -0.24, thetaStart: 0.3, thetaEnd: 2.18, thickness: 0.031, liftEnd: 0.014 }),
  boySideL: createCurvedHairStrand({ radius: 0.301, yawCenter: -0.98, yawWidth: 0.46, yawTipOffset: 0.16, thetaStart: 0.32, thetaEnd: 1.94, thickness: 0.03, liftEnd: 0.014 }),
  boySideR: createCurvedHairStrand({ radius: 0.301, yawCenter: 0.98, yawWidth: 0.46, yawTipOffset: -0.16, thetaStart: 0.32, thetaEnd: 1.94, thickness: 0.03, liftEnd: 0.014 }),
  // Lush S-curve high side-ponytail (solid closed outward normals! peeks adorably from front 3/4 view!)
  ponytailMain: createTaperedCurveStrand(
    [new Vector3(0, 0, 0), new Vector3(0.05, 0.09, -0.07), new Vector3(0.11, 0.01, -0.17), new Vector3(0.12, -0.18, -0.23), new Vector3(0.09, -0.37, -0.18), new Vector3(0.05, -0.46, -0.12)],
    t => 0.056 + Math.sin(t * Math.PI) * 0.078 * (1 - t * 0.4),
  ),
  ponytailSubL: createTaperedCurveStrand(
    [new Vector3(-0.02, 0.01, -0.01), new Vector3(0.0, 0.06, -0.09), new Vector3(-0.03, -0.12, -0.2), new Vector3(-0.02, -0.32, -0.18)],
    t => 0.04 + Math.sin(t * Math.PI) * 0.048 * (1 - t * 0.5),
  ),
  ponytailSubR: createTaperedCurveStrand(
    [new Vector3(0.02, 0.01, -0.01), new Vector3(0.09, 0.07, -0.08), new Vector3(0.16, -0.09, -0.19), new Vector3(0.14, -0.29, -0.17)],
    t => 0.04 + Math.sin(t * Math.PI) * 0.048 * (1 - t * 0.5),
  ),
  boyAhoge: createTaperedCurveStrand(
    [new Vector3(0, 0, 0), new Vector3(0.035, 0.075, 0.01), new Vector3(0.1, 0.085, 0.02), new Vector3(0.13, 0.04, 0.02)],
    t => 0.026 * (1 - t * 0.8),
    12,
    10,
  ),
  boyCrownTuft: createTaperedCurveStrand(
    [new Vector3(0, 0, 0), new Vector3(0.01, 0.045, -0.06), new Vector3(0.02, -0.03, -0.12)],
    t => 0.056 * (1 - t * 0.72),
    12,
    10,
  ),
  scrunchie: new TorusGeometry(0.068, 0.026, 12, 20),
  torso: new CylinderGeometry(0.124, 0.138, 0.25, 22),
  torsoTop: new SphereGeometry(0.124, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
  hips: new CylinderGeometry(0.146, 0.136, 0.12, 20),
  skirt: new CylinderGeometry(0.126, 0.228, 0.23, 24),
  skirtHem: new TorusGeometry(0.226, 0.01, 8, 28),
  jacketWing: new CapsuleGeometry(0.056, 0.16, 8, 12),
  shoulderCap: new SphereGeometry(0.05, 12, 10),
  arm: new CapsuleGeometry(0.044, 0.145, 10, 14),
  hand: new SphereGeometry(0.044, 14, 12),
  thumb: new SphereGeometry(0.018, 8, 8),
  leg: new CapsuleGeometry(0.056, 0.145, 10, 14),
  sockCuff: new TorusGeometry(0.058, 0.014, 8, 16),
  shoeUpper: createShoeUpperGeo(),
  shoeSole: createShoeSoleGeo(),
  shoeCollar: new TorusGeometry(0.058, 0.013, 8, 14),
  daisyPet: new SphereGeometry(0.018, 8, 8),
  buttonStud: new SphereGeometry(0.013, 8, 8),
  pocket: new BoxGeometry(0.028, 0.068, 0.055),
};

/**
 * High-craft 2.1-head-tall Nendoroid/SD anime Chibi 3D avatar.
 * Features sculpted lush anime bangs, outward-normal high curved ponytail, UV-true
 * big sparkling anime eyes, clean boy trouser hips, smooth shoulders & rounded sneakers.
 */
export class ChibiAvatar {
  readonly root = new Group();
  private readonly bodyGroup = new Group();
  private readonly headGroup = new Group();
  private readonly armL = new Group();
  private readonly armR = new Group();
  private readonly legL = new Group();
  private readonly legR = new Group();
  private readonly ponytailGroup: Group | null = null;

  private readonly faceCanvas: HTMLCanvasElement;
  private readonly faceCtx: CanvasRenderingContext2D;
  private readonly faceTex: CanvasTexture;
  private readonly skinHex: string;
  private readonly materials: MeshStandardMaterial[] = [];
  private lastFaceKey = '';

  constructor(look: CharacterLook) {
    const male = look.gender === 'male';
    const skinCol = chibiSkinColor(look.appearance['skin.tone'] ?? 0.35);
    this.skinHex = `#${skinCol.getHexString()}`;
    const hairCol = chibiHairColor(look);
    const key = numberOf(`${look.gender}|${look.items.join()}|${look.appearance['body.height_cm'] ?? 0}`);
    const outfits = male ? BOY_OUTFITS : GIRL_OUTFITS;
    const outfit = outfits[Math.floor(key * outfits.length) % outfits.length]!;

    const make = (c: string | Color, r: number, m = 0.02): MeshStandardMaterial => {
      const mat = new MeshStandardMaterial({ color: c, roughness: r, metalness: m });
      this.materials.push(mat);
      return mat;
    };
    const skinMat = make(skinCol, 0.72, 0);
    // Soft warm satin anime hair (never hard black bowling ball plastic!)
    const hairMat = make(hairCol, 0.48, 0.05);
    const hairDarkMat = make(hairCol.clone().multiplyScalar(0.9), 0.56, 0.03);
    const outerMat = make(outfit.outer, 0.76, 0.02);
    const innerMat = make(outfit.inner, 0.78, 0.01);
    const bottomMat = make(outfit.bottom, 0.78, 0.02);
    const shoeMat = make('#fffdf9', 0.4, 0.02);
    const soleMat = make('#e8e4dc', 0.65, 0.0);
    const accentMat = make(outfit.shoeAccent, 0.42, 0.04);
    const scrunchieMat = make('#ffefcf', 0.68, 0);
    const daisyCenterMat = make('#ffcb3c', 0.42, 0);

    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 1024;
    this.faceCanvas.height = 1024;
    this.faceCtx = this.faceCanvas.getContext('2d')!;
    drawChibiFace(this.faceCtx, this.skinHex, 'calm', false, false);
    this.faceTex = new CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = SRGBColorSpace;
    const faceMat = new MeshStandardMaterial({
      map: this.faceTex,
      emissiveMap: this.faceTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.2,
      roughness: 0.68,
      metalness: 0,
    });
    this.materials.push(faceMat);

    // ── LEGS & CHUNKY ROUNDED PLUSH SNEAKERS (planted cleanly at y = 0) ──
    const buildLeg = (side: -1 | 1): Group => {
      const g = new Group();
      g.position.set(side * 0.078, 0.275, 0);
      const leg = new Mesh(GEO.leg, male ? bottomMat : skinMat);
      leg.position.y = -0.11;
      leg.castShadow = true;
      g.add(leg);
      if (male) {
        const pocket = new Mesh(GEO.pocket, bottomMat);
        pocket.position.set(side * 0.052, -0.07, 0.0);
        g.add(pocket);
      } else {
        const sock = new Mesh(GEO.hand, shoeMat);
        sock.scale.set(1.26, 0.85, 1.26);
        sock.position.y = -0.184;
        g.add(sock);
        const cuff = new Mesh(GEO.sockCuff, shoeMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.158;
        g.add(cuff);
      }
      const shoeGroup = new Group();
      shoeGroup.position.set(0, -0.272, 0.036);
      const sole = new Mesh(GEO.shoeSole, soleMat);
      sole.scale.set(0.92, 1.0, 1.38);
      sole.position.y = 0.012;
      sole.castShadow = true;
      shoeGroup.add(sole);
      const upper = new Mesh(GEO.shoeUpper, shoeMat);
      upper.scale.set(0.92, 1.0, 1.38);
      upper.castShadow = true;
      shoeGroup.add(upper);
      const collar = new Mesh(GEO.shoeCollar, accentMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.08, -0.025);
      shoeGroup.add(collar);
      // Sleek flush side accent stripe on outer sneaker
      const stripe = new Mesh(GEO.buttonStud, accentMat);
      stripe.scale.set(0.32, 0.85, 1.75);
      stripe.position.set(side * 0.068, 0.048, 0.015);
      shoeGroup.add(stripe);
      // Subtle top lace bands
      for (const lz of [0.02, 0.045]) {
        const lace = new Mesh(new BoxGeometry(0.056, 0.008, 0.01), soleMat);
        lace.position.set(0, 0.086, lz);
        shoeGroup.add(lace);
      }
      g.add(shoeGroup);
      return g;
    };
    this.legL = buildLeg(-1);
    this.legR = buildLeg(1);

    // ── CHUBBY TORSO & DETAILED CUTE OUTFIT ──
    this.bodyGroup.position.set(0, 0.435, 0);
    const torso = new Mesh(GEO.torso, innerMat);
    torso.scale.set(1.02, 1.0, 0.88);
    torso.castShadow = true;
    this.bodyGroup.add(torso);
    const torsoTop = new Mesh(GEO.torsoTop, innerMat);
    torsoTop.scale.set(1.02, 0.55, 0.88);
    torsoTop.position.y = 0.12;
    this.bodyGroup.add(torsoTop);

    if (outfit.dress) {
      const skirt = new Mesh(GEO.skirt, outerMat);
      skirt.position.set(0, -0.105, 0);
      skirt.castShadow = true;
      this.bodyGroup.add(skirt);
      const hem = new Mesh(GEO.skirtHem, outfit.sailor ? bottomMat : outerMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.set(0, -0.215, 0);
      this.bodyGroup.add(hem);
      // Rounded tucked-in front bib sitting cleanly proud over the white blouse
      const bib = new Mesh(new CylinderGeometry(0.084, 0.106, 0.135, 16, 1, false, -Math.PI * 0.44, Math.PI * 0.88), outerMat);
      bib.scale.set(1.04, 1.0, 0.94);
      bib.position.set(0, 0.036, 0.046);
      this.bodyGroup.add(bib);
      for (const s of [-1, 1]) {
        const strap = new Mesh(new BoxGeometry(0.032, 0.135, 0.155), outerMat);
        strap.position.set(s * 0.064, 0.12, 0.018);
        strap.rotation.z = s * -0.1;
        this.bodyGroup.add(strap);
        const btn = new Mesh(GEO.buttonStud, daisyCenterMat);
        btn.position.set(s * 0.058, 0.088, 0.138);
        this.bodyGroup.add(btn);
      }
      if (outfit.daisy) {
        const dc = new Mesh(GEO.daisyPet, daisyCenterMat);
        dc.position.set(0, 0.034, 0.146);
        this.bodyGroup.add(dc);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const pet = new Mesh(GEO.daisyPet, shoeMat);
          pet.scale.setScalar(0.76);
          pet.position.set(Math.cos(a) * 0.023, 0.034 + Math.sin(a) * 0.023, 0.144);
          this.bodyGroup.add(pet);
        }
      }
      if (outfit.sailor) {
        const collar = new Mesh(new BoxGeometry(0.25, 0.036, 0.21), bottomMat);
        collar.position.set(0, 0.142, -0.02);
        this.bodyGroup.add(collar);
        const ribbon = new Mesh(new BoxGeometry(0.09, 0.05, 0.03), make('#e24c68', 0.55));
        ribbon.position.set(0, 0.095, 0.132);
        this.bodyGroup.add(ribbon);
      }
    } else {
      // Seamless trouser pelvis/hips connecting both pants legs (no diaper gap!)
      const hips = new Mesh(GEO.hips, bottomMat);
      hips.scale.set(1.02, 1.0, 0.92);
      hips.position.set(0, -0.155, 0);
      hips.castShadow = true;
      this.bodyGroup.add(hips);
      for (const s of [-1, 1]) {
        const wing = new Mesh(GEO.jacketWing, outerMat);
        wing.scale.set(1.04, 0.98, 1.24);
        wing.position.set(s * 0.088, 0.008, 0.032);
        wing.castShadow = true;
        this.bodyGroup.add(wing);
        const cord = new Mesh(new CylinderGeometry(0.006, 0.006, 0.09, 6), shoeMat);
        cord.position.set(s * 0.03, 0.072, 0.118);
        this.bodyGroup.add(cord);
      }
      const hood = new Mesh(new TorusGeometry(0.115, 0.034, 10, 18), outerMat);
      hood.rotation.x = Math.PI / 2;
      hood.position.set(0, 0.142, -0.022);
      this.bodyGroup.add(hood);
    }

    // ── NATURAL CHIBI ARMS WITH ROUND SHOULDER CAPS & MITTEN HANDS ──
    const buildArm = (side: -1 | 1): Group => {
      const g = new Group();
      g.position.set(side * 0.145, 0.53, 0);
      const shoulder = new Mesh(GEO.shoulderCap, outfit.dress ? innerMat : outerMat);
      g.add(shoulder);
      const sleeve = new Mesh(GEO.arm, outfit.dress ? innerMat : outerMat);
      sleeve.position.y = -0.085;
      sleeve.castShadow = true;
      g.add(sleeve);
      const hand = new Mesh(GEO.hand, skinMat);
      hand.position.y = -0.185;
      hand.castShadow = true;
      g.add(hand);
      const thumb = new Mesh(GEO.thumb, skinMat);
      thumb.position.set(side * -0.026, -0.178, 0.024);
      g.add(thumb);
      g.rotation.z = side * 0.25;
      return g;
    };
    this.armL = buildArm(-1);
    this.armR = buildArm(1);

    // ── ADORABLE 2.1-HEAD-TALL CHIBI HEAD ──
    this.headGroup.position.set(0, 0.815, 0);
    const head = new Mesh(GEO.head, faceMat);
    head.scale.set(1.06, 0.96, 1.0);
    head.rotation.y = -Math.PI / 2;
    head.castShadow = true;
    head.receiveShadow = false;
    this.headGroup.add(head);

    for (const s of [-1, 1]) {
      const ear = new Mesh(GEO.ear, skinMat);
      ear.position.set(s * 0.256, -0.052, 0.018);
      this.headGroup.add(ear);
    }

    const hair = new Group();
    hair.scale.set(1.06, 0.98, 1.01);
    this.headGroup.add(hair);

    // Full warm upper scalp cap (zero hovering headband wire!)
    const cap = new Mesh(GEO.hairDome, hairMat);
    cap.position.set(0, 0.04, -0.018);
    cap.rotation.x = -0.22;
    cap.castShadow = false;
    hair.add(cap);

    // Soft warm back hair wrapping smoothly behind head
    const back = new Mesh(GEO.hairBack, hairDarkMat);
    back.scale.set(1.05, 1.0, 0.96);
    back.position.set(0, -0.01, -0.072);
    back.castShadow = true;
    hair.add(back);

    // Lush curved bangs framing eyebrows cleanly
    const bangs = male ? GEO.boyBangs : GEO.girlBangs;
    for (const g of bangs) {
      const lock = new Mesh(g, hairMat);
      lock.castShadow = false;
      hair.add(lock);
    }

    // Wide sweeping cheek-framing side locks
    const sideL = new Mesh(male ? GEO.boySideL : GEO.girlSideL, hairMat);
    const sideR = new Mesh(male ? GEO.boySideR : GEO.girlSideR, hairMat);
    sideL.castShadow = false;
    sideR.castShadow = false;
    hair.add(sideL, sideR);

    // Girl: lush SOLID high side-ponytail with cream scrunchie; Boy: textured crown tufts + ahoge
    if (!male) {
      const pg = new Group();
      pg.position.set(0.035, 0.228, -0.205);
      const sc = new Mesh(GEO.scrunchie, scrunchieMat);
      sc.rotation.set(Math.PI * 0.34, -0.25, 0.15);
      pg.add(sc);
      const main = new Mesh(GEO.ponytailMain, hairMat);
      main.castShadow = true;
      pg.add(main);
      const subL = new Mesh(GEO.ponytailSubL, hairDarkMat);
      const subR = new Mesh(GEO.ponytailSubR, hairMat);
      pg.add(subL, subR);
      hair.add(pg);
      this.ponytailGroup = pg;
    } else {
      const ahoge = new Mesh(GEO.boyAhoge, hairMat);
      ahoge.position.set(0.01, 0.295, 0.04);
      hair.add(ahoge);
      for (const [tx, ty, rz] of [[-0.16, 0.21, 0.42], [0.16, 0.21, -0.42], [0, 0.25, 0]] as const) {
        const tuft = new Mesh(GEO.boyCrownTuft, hairDarkMat);
        tuft.position.set(tx, ty, -0.2);
        tuft.rotation.z = rz;
        hair.add(tuft);
      }
    }

    this.root.add(this.legL, this.legR, this.bodyGroup, this.armL, this.armR, this.headGroup);
  }

  setHeadVisible(visible: boolean): void {
    this.headGroup.visible = visible;
  }

  sync(params: {
    bones: Map<string, Bone>;
    playing: string;
    mood: Mood;
    blink: boolean;
    talking: boolean;
    elapsed: number;
    lookYaw: number;
    lookPitch: number;
  }): void {
    const { playing, elapsed, lookYaw, lookPitch } = params;
    const moving = /walk|jog|sprint|run/i.test(playing);
    const fast = /sprint|jog|run/i.test(playing);
    const sleeping = playing === 'sleep';
    const sitting = /sit/i.test(playing);
    const waving = /wave|cheer|happy|jump/i.test(playing);
    const watering = /water|pour/i.test(playing);
    const hoeing = /hoe|dig|plant|farm/i.test(playing);
    const harvesting = /harvest|carry|pick|basket/i.test(playing);

    const freq = fast ? 13.5 : 8.2;
    const swing = moving ? (fast ? 0.85 : 0.58) * Math.sin(elapsed * freq) : 0;
    const bob = moving ? Math.abs(Math.sin(elapsed * freq)) * (fast ? 0.065 : 0.036) : Math.sin(elapsed * 2.6) * 0.01;
    const jumpArc = /jump/i.test(playing) ? Math.abs(Math.sin(elapsed * 6.5)) * 0.26 : 0;

    this.root.position.y = sleeping ? 0.14 : sitting ? -0.14 : bob + jumpArc;
    this.root.rotation.x = sleeping ? -Math.PI * 0.48 : hoeing ? 0.18 : 0;

    this.legL.rotation.x = sitting ? -1.15 : swing;
    this.legR.rotation.x = sitting ? -1.15 : -swing;
    this.armL.rotation.x = waving ? -2.4 + Math.sin(elapsed * 9) * 0.28 : harvesting ? -1.15 : -swing * 0.9;
    this.armR.rotation.x = waving
      ? -2.4 - Math.sin(elapsed * 9) * 0.28
      : watering
        ? -1.25 + Math.sin(elapsed * 4.5) * 0.18
        : hoeing
          ? -1.35 + Math.sin(elapsed * 7.5) * 0.55
          : harvesting
            ? -1.15
            : swing * 0.9;

    const idleTilt = Math.sin(elapsed * 1.4) * 0.025;
    this.headGroup.rotation.set(lookPitch * 0.42, lookYaw * 0.4, idleTilt);
    if (this.ponytailGroup) {
      this.ponytailGroup.rotation.z = Math.sin(elapsed * (moving ? freq : 2.3)) * (moving ? 0.16 : 0.05);
      this.ponytailGroup.rotation.x = moving ? 0.18 : 0.04;
    }

    const fKey = `${params.mood}:${params.blink ? 1 : 0}:${params.talking ? 1 : 0}`;
    if (fKey !== this.lastFaceKey) {
      this.lastFaceKey = fKey;
      drawChibiFace(this.faceCtx, this.skinHex, params.mood, params.blink, params.talking);
      this.faceTex.needsUpdate = true;
    }
  }

  dispose(): void {
    this.faceTex.dispose();
    for (const m of this.materials) m.dispose();
    this.root.removeFromParent();
  }
}
