import {
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type Bone,
} from 'three';
import type { Mood } from './face';
import { numberOf, type CharacterLook } from './look';

/** Skin palette: creamy porcelain peach (default matching reference art) across tone slider. */
function chibiSkinColor(tone = 0.35): Color {
  const t = Math.max(0, Math.min(1, tone));
  const light = new Color('#ffe9dc');
  const mid = new Color('#ffd9c0');
  const deep = new Color('#c98b63');
  return t <= 0.45 ? light.lerp(mid, t / 0.45) : mid.lerp(deep, (t - 0.45) / 0.55);
}

/** Warm chestnut brown default matching the uploaded Chibi reference sheet. */
function chibiHairColor(look: CharacterLook): Color {
  const male = look.gender === 'male';
  const raw = look.appearance['hair.color_hue'];
  const id = numberOf(`${look.gender}|${(raw ?? 0.25).toFixed(2)}|${look.items.join()}`);
  if (raw === undefined || raw < 0.05) return new Color(male ? '#4c3024' : '#563729');
  const palette = ['#4c3024', '#5b3a2b', '#3f281f', '#6c4734', '#2e2629', '#7d5039', '#4a3531', '#69402e'];
  return new Color(palette[Math.floor(id * palette.length)]!);
}

/** Generates a 512×512 adorable kawaii anime face CanvasTexture matching the reference art. */
function drawChibiFace(
  ctx: CanvasRenderingContext2D,
  skinHex: string,
  mood: Mood,
  blink: boolean,
  talking: boolean,
): void {
  const W = 512;
  const H = 512;
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, W, H);

  // Soft warm forehead/chin glow
  const grad = ctx.createRadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.5, 250);
  grad.addColorStop(0, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(235,165,140,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Rosy oval blush cheeks (signature Chibi charm!)
  const blushAlpha = mood === 'shy' || mood === 'happy' || mood === 'laugh' ? 0.52 : 0.34;
  for (const cx of [146, 366]) {
    const bg = ctx.createRadialGradient(cx, 308, 6, cx, 308, 48);
    bg.addColorStop(0, `rgba(255,118,136,${blushAlpha})`);
    bg.addColorStop(1, 'rgba(255,118,136,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(cx, 308, 50, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cute tiny blush diagonal strokes
    ctx.strokeStyle = `rgba(255,105,126,${blushAlpha * 0.85})`;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx - 5, 314);
      ctx.lineTo(cx + dx + 5, 300);
      ctx.stroke();
    }
  }

  // Eyes (centered on front of sphere UV: u=0.5 faces +Z)
  const closedEyes = blink || mood === 'asleep' || mood === 'laugh';
  const happyEyes = mood === 'happy' || mood === 'laugh';
  const drawEye = (cx: number, right: boolean) => {
    const cy = 248;
    if (closedEyes) {
      ctx.strokeStyle = '#3b241d';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (happyEyes) {
        ctx.arc(cx, cy + 16, 36, Math.PI * 1.15, Math.PI * 1.85);
      } else {
        ctx.arc(cx, cy - 12, 34, Math.PI * 0.16, Math.PI * 0.84);
      }
      ctx.stroke();
      return;
    }

    // White sclera halo
    ctx.fillStyle = '#fffdfa';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46, mood === 'surprised' ? 56 : 50, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big glossy chestnut-dark iris
    const eg = ctx.createLinearGradient(cx, cy - 42, cx, cy + 44);
    eg.addColorStop(0, '#2b1610');
    eg.addColorStop(0.55, '#593122');
    eg.addColorStop(1, '#9a5b3b');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 38, mood === 'surprised' ? 45 : 42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark pupil
    ctx.fillStyle = '#1f0e0a';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 20, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Signature BIG sparkly top-left white glint + tiny bottom-right sparkle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx - 13, cy - 16, 13, 15, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 14, cy + 18, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,228,200,0.8)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 28, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thick adorable upper eyelash arch
    ctx.strokeStyle = '#2d1812';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 10, 46, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Tiny outer lash flick
    ctx.lineWidth = 9;
    ctx.beginPath();
    const s = right ? 1 : -1;
    ctx.moveTo(cx + s * 40, cy - 16);
    ctx.lineTo(cx + s * 52, cy - 26);
    ctx.stroke();
  };

  drawEye(184, false);
  drawEye(328, true);

  // Cute curved eyebrows matching mood
  ctx.strokeStyle = '#4e3124';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  const browY = mood === 'surprised' ? 162 : mood === 'angry' ? 190 : 178;
  const browTilt = mood === 'angry' ? 16 : mood === 'sad' || mood === 'shy' ? -14 : 0;
  for (const [cx, s] of [[184, -1], [328, 1]] as const) {
    ctx.beginPath();
    ctx.moveTo(cx - 26, browY + (s === -1 ? -browTilt : browTilt) * 0.6);
    ctx.quadraticCurveTo(cx, browY - 12, cx + 26, browY + (s === 1 ? -browTilt : browTilt) * 0.6);
    ctx.stroke();
  }

  // Tiny soft button nose
  ctx.fillStyle = 'rgba(218,142,122,0.55)';
  ctx.beginPath();
  ctx.ellipse(256, 294, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Adorable expressive mouth
  const my = 342;
  ctx.lineCap = 'round';
  if (mood === 'happy' || mood === 'laugh' || (talking && mood !== 'sad' && mood !== 'angry')) {
    ctx.fillStyle = '#d95b6a';
    ctx.beginPath();
    ctx.moveTo(222, my - 4);
    ctx.quadraticCurveTo(256, my + 48, 290, my - 4);
    ctx.closePath();
    ctx.fill();
    // Tiny cute pink tongue
    ctx.fillStyle = '#ff98a4';
    ctx.beginPath();
    ctx.ellipse(256, my + 16, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6c2a2e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(222, my - 4);
    ctx.quadraticCurveTo(256, my + 48, 290, my - 4);
    ctx.stroke();
  } else if (mood === 'surprised') {
    ctx.fillStyle = '#d95b6a';
    ctx.beginPath();
    ctx.ellipse(256, my + 6, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6c2a2e';
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (mood === 'sad' || mood === 'angry') {
    ctx.strokeStyle = '#6c2a2e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, my + 24, 22, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  } else {
    // Sweet calm smile
    ctx.strokeStyle = '#6c2a2e';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.arc(256, my - 10, 26, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();
  }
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
  { outer: '#2c68b8', inner: '#f3ebd8', bottom: '#3a3d45', shoeAccent: '#2c68b8', dress: false, daisy: false, sailor: false }, // Blue zip hoodie (hero!)
  { outer: '#ffffff', inner: '#ffe57f', bottom: '#363b45', shoeAccent: '#4a85d6', dress: false, daisy: false, sailor: false }, // White star tee
  { outer: '#2b2f38', inner: '#e8e8ee', bottom: '#343840', shoeAccent: '#6b7280', dress: false, daisy: false, sailor: false }, // Black hoodie
  { outer: '#eab308', inner: '#ffffff', bottom: '#3b4252', shoeAccent: '#d97706', dress: false, daisy: false, sailor: false }, // Mustard jacket
];

const GIRL_OUTFITS: readonly OutfitColors[] = [
  { outer: '#4b82c4', inner: '#ffffff', bottom: '#4b82c4', shoeAccent: '#f7c948', dress: true, daisy: true, sailor: false }, // Blue overalls dress w/ daisy (hero!)
  { outer: '#f6a6b8', inner: '#ffffff', bottom: '#3b4c73', shoeAccent: '#f472b6', dress: false, daisy: false, sailor: false }, // Pink hoodie + navy skirt
  { outer: '#ffffff', inner: '#314672', bottom: '#314672', shoeAccent: '#3b82f6', dress: true, daisy: false, sailor: true }, // Sailor uniform
  { outer: '#f9d257', inner: '#ffffff', bottom: '#f9d257', shoeAccent: '#f59e0b', dress: true, daisy: true, sailor: false }, // Sunny yellow dress
];

function clay(hex: string | Color, roughness = 0.72): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: hex, roughness, metalness: 0.02 });
}

// Shared low-vertex geometries so hundreds of Chibi townspeople run effortlessly even on Intel UHD!
const GEO = {
  head: new SphereGeometry(0.275, 24, 20),
  ear: new SphereGeometry(0.055, 10, 8),
  hairCap: new SphereGeometry(0.295, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
  hairBack: new SphereGeometry(0.285, 18, 14),
  bang: new SphereGeometry(0.095, 10, 8),
  ponytail: new SphereGeometry(0.145, 14, 12),
  ponytailTip: new SphereGeometry(0.105, 12, 10),
  scrunchie: new TorusGeometry(0.078, 0.032, 8, 14),
  torso: new CapsuleGeometry(0.145, 0.16, 8, 14),
  jacketSide: new BoxGeometry(0.095, 0.27, 0.15),
  skirt: new CylinderGeometry(0.14, 0.23, 0.21, 16),
  pocket: new BoxGeometry(0.055, 0.075, 0.035),
  arm: new CapsuleGeometry(0.055, 0.15, 6, 10),
  hand: new SphereGeometry(0.056, 10, 8),
  leg: new CapsuleGeometry(0.068, 0.14, 6, 10),
  shoe: new BoxGeometry(0.145, 0.085, 0.225),
  shoeToe: new SphereGeometry(0.074, 10, 8),
  stripe: new BoxGeometry(0.152, 0.025, 0.1),
  daisyPet: new SphereGeometry(0.022, 6, 6),
};

const tmpQ = new Quaternion();

/**
 * Adorable 2.2-head-tall procedural 3D Nendoroid/SD Chibi avatar synced live to REALM's real skeleton.
 * Keeps every existing animation, mood, blink, talking, camera height, shadow, and multiplayer state intact!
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

    const skinMat = clay(skinCol, 0.68);
    const hairMat = clay(hairCol, 0.64);
    const outerMat = clay(outfit.outer, 0.78);
    const innerMat = clay(outfit.inner, 0.8);
    const bottomMat = clay(outfit.bottom, 0.8);
    const shoeMat = clay('#fffdf8', 0.45);
    const accentMat = clay(outfit.shoeAccent, 0.48);
    const scrunchieMat = clay('#fff0d2', 0.75);
    const daisyCenterMat = clay('#ffc93c', 0.5);
    this.materials.push(skinMat, hairMat, outerMat, innerMat, bottomMat, shoeMat, accentMat, scrunchieMat, daisyCenterMat);

    // Canvas face texture wrapped cleanly on front (+Z) of Chibi head
    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 512;
    this.faceCanvas.height = 512;
    this.faceCtx = this.faceCanvas.getContext('2d')!;
    drawChibiFace(this.faceCtx, this.skinHex, 'calm', false, false);
    this.faceTex = new CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = SRGBColorSpace;
    const faceMat = new MeshStandardMaterial({ map: this.faceTex, roughness: 0.62, metalness: 0 });
    this.materials.push(faceMat);

    // ── LEGS & CHUNKY WHITE SNEAKERS (planted cleanly at y = 0!) ──
    const buildLeg = (side: -1 | 1): Group => {
      const g = new Group();
      g.position.set(side * 0.088, 0.27, 0);
      const leg = new Mesh(GEO.leg, male ? bottomMat : skinMat);
      leg.position.y = -0.11;
      leg.castShadow = true;
      g.add(leg);
      if (!male) {
        const sock = new Mesh(GEO.hand, shoeMat);
        sock.scale.set(1.12, 0.9, 1.12);
        sock.position.y = -0.19;
        g.add(sock);
      }
      const shoe = new Mesh(GEO.shoe, shoeMat);
      shoe.position.set(0, -0.228, 0.032);
      shoe.castShadow = true;
      g.add(shoe);
      const toe = new Mesh(GEO.shoeToe, shoeMat);
      toe.scale.set(0.98, 0.56, 0.95);
      toe.position.set(0, -0.228, 0.125);
      g.add(toe);
      const stripe = new Mesh(GEO.stripe, accentMat);
      stripe.position.set(0, -0.23, 0.045);
      g.add(stripe);
      return g;
    };
    this.legL = buildLeg(-1);
    this.legR = buildLeg(1);

    // ── CHUBBY TORSO & OUTFIT ──
    this.bodyGroup.position.set(0, 0.44, 0);
    const torso = new Mesh(GEO.torso, outfit.dress ? outerMat : innerMat);
    torso.scale.set(1.06, 0.95, 0.92);
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    if (outfit.dress) {
      // Adorable overalls/dress skirt with white shirt collar + optional daisy emblem!
      const skirt = new Mesh(GEO.skirt, outerMat);
      skirt.position.set(0, -0.1, 0);
      skirt.castShadow = true;
      this.bodyGroup.add(skirt);
      const bib = new Mesh(new BoxGeometry(0.18, 0.14, 0.05), outerMat);
      bib.position.set(0, 0.06, 0.12);
      this.bodyGroup.add(bib);
      const teeTop = new Mesh(new CylinderGeometry(0.135, 0.145, 0.08, 12), innerMat);
      teeTop.position.set(0, 0.12, 0);
      this.bodyGroup.add(teeTop);
      if (outfit.daisy) {
        const dc = new Mesh(GEO.daisyPet, daisyCenterMat);
        dc.position.set(0, 0.055, 0.155);
        this.bodyGroup.add(dc);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const p = new Mesh(GEO.daisyPet, shoeMat);
          p.scale.setScalar(0.85);
          p.position.set(Math.cos(a) * 0.025, 0.055 + Math.sin(a) * 0.025, 0.152);
          this.bodyGroup.add(p);
        }
      }
      if (outfit.sailor) {
        const collar = new Mesh(new BoxGeometry(0.28, 0.04, 0.24), bottomMat);
        collar.position.set(0, 0.14, -0.02);
        this.bodyGroup.add(collar);
      }
    } else {
      // Open zip jacket wings over cream inner tee (matching hero boy!)
      for (const s of [-1, 1]) {
        const wing = new Mesh(GEO.jacketSide, outerMat);
        wing.position.set(s * 0.115, 0.01, 0.02);
        wing.castShadow = true;
        this.bodyGroup.add(wing);
        const pocket = new Mesh(GEO.pocket, bottomMat);
        pocket.position.set(s * 0.145, -0.22, 0.02);
        this.bodyGroup.add(pocket);
      }
      // Cute cozy hoodie rim around neck
      const hood = new Mesh(new TorusGeometry(0.13, 0.04, 8, 16), outerMat);
      hood.rotation.x = Math.PI / 2;
      hood.position.set(0, 0.15, -0.02);
      this.bodyGroup.add(hood);
    }

    // ── STUBBY CHIBI ARMS & CUTE MITTEN HANDS ──
    const buildArm = (side: -1 | 1): Group => {
      const g = new Group();
      g.position.set(side * 0.185, 0.54, 0);
      const sleeve = new Mesh(GEO.arm, outfit.dress ? innerMat : outerMat);
      sleeve.position.y = -0.1;
      sleeve.castShadow = true;
      g.add(sleeve);
      const hand = new Mesh(GEO.hand, skinMat);
      hand.position.y = -0.21;
      hand.castShadow = true;
      g.add(hand);
      g.rotation.z = side * 0.18;
      return g;
    };
    this.armL = buildArm(-1);
    this.armR = buildArm(1);

    // ── HUGE ADORABLE 2.2-HEAD-TALL CHIBI HEAD ──
    this.headGroup.position.set(0, 0.84, 0);
    const head = new Mesh(GEO.head, faceMat);
    head.scale.set(1.09, 0.96, 1.0);
    // Rotate sphere so canvas center (u=0.5) faces directly +Z (forward!)
    head.rotation.y = -Math.PI / 2;
    head.castShadow = true;
    head.receiveShadow = true;
    this.headGroup.add(head);

    // Cute rounded little ears
    for (const s of [-1, 1]) {
      const ear = new Mesh(GEO.ear, skinMat);
      ear.position.set(s * 0.285, -0.015, 0.0);
      this.headGroup.add(ear);
    }

    // Fluffy anime hair cap + back hair volume
    const cap = new Mesh(GEO.hairCap, hairMat);
    cap.scale.set(1.1, 1.03, 1.04);
    cap.position.set(0, 0.04, -0.02);
    cap.castShadow = true;
    this.headGroup.add(cap);

    const back = new Mesh(GEO.hairBack, hairMat);
    back.scale.set(1.08, 0.98, 0.95);
    back.position.set(0, -0.02, -0.065);
    back.castShadow = true;
    this.headGroup.add(back);

    // Chunky fluffy layered bangs sweeping across the forehead (matching hero boy & girl!)
    const bangSpecs = male
      ? [[-0.2, 0.15, 0.2, 0.9, 1.25, 0.7], [-0.11, 0.17, 0.24, 1.0, 1.35, 0.7], [-0.02, 0.18, 0.25, 1.05, 1.2, 0.7], [0.08, 0.17, 0.24, 1.0, 1.35, 0.7], [0.18, 0.15, 0.21, 0.92, 1.25, 0.7], [-0.26, 0.02, 0.15, 0.72, 1.45, 0.75], [0.26, 0.02, 0.15, 0.72, 1.45, 0.75]]
      : [[-0.2, 0.16, 0.22, 0.92, 1.25, 0.72], [-0.1, 0.17, 0.25, 0.95, 1.28, 0.72], [0.0, 0.175, 0.26, 0.95, 1.25, 0.72], [0.1, 0.17, 0.25, 0.95, 1.28, 0.72], [0.2, 0.16, 0.22, 0.92, 1.25, 0.72], [-0.26, -0.04, 0.16, 0.7, 1.9, 0.75], [0.26, -0.04, 0.16, 0.7, 1.9, 0.75]];
    for (const [bx, by, bz, sx, sy, sz] of bangSpecs) {
      const tuft = new Mesh(GEO.bang, hairMat);
      tuft.scale.set(sx, sy, sz);
      tuft.position.set(bx, by, bz);
      tuft.rotation.z = bx * -0.9;
      tuft.castShadow = true;
      this.headGroup.add(tuft);
    }

    // Girl's bouncy high ponytail + cream scrunchie matching the hero girl!
    if (!male) {
      const pg = new Group();
      pg.position.set(0.0, 0.24, -0.24);
      const sc = new Mesh(GEO.scrunchie, scrunchieMat);
      sc.rotation.x = Math.PI * 0.35;
      pg.add(sc);
      const tail = new Mesh(GEO.ponytail, hairMat);
      tail.scale.set(0.92, 1.45, 0.98);
      tail.position.set(0, -0.1, -0.12);
      tail.rotation.x = 0.55;
      tail.castShadow = true;
      pg.add(tail);
      const tip = new Mesh(GEO.ponytailTip, hairMat);
      tip.scale.set(0.75, 1.35, 0.8);
      tip.position.set(0, -0.27, -0.2);
      tip.rotation.x = 0.8;
      pg.add(tip);
      this.headGroup.add(pg);
      this.ponytailGroup = pg;
    } else {
      // Boy's cute fluffy cowlick ahoge on crown
      const ahoge = new Mesh(GEO.bang, hairMat);
      ahoge.scale.set(0.45, 0.95, 0.45);
      ahoge.position.set(0.04, 0.31, 0.04);
      ahoge.rotation.z = -0.45;
      this.headGroup.add(ahoge);
    }

    this.root.add(this.legL, this.legR, this.bodyGroup, this.armL, this.armR, this.headGroup);
  }

  setHeadVisible(visible: boolean): void {
    this.headGroup.visible = visible;
  }

  /** Syncs pose, bounce, ponytail sway, and animated anime face mood from REALM's real skeleton & animation state. */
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
    const bob = moving ? Math.abs(Math.sin(elapsed * freq)) * (fast ? 0.065 : 0.036) : Math.sin(elapsed * 2.6) * 0.012;
    const jumpArc = /jump/i.test(playing) ? Math.abs(Math.sin(elapsed * 6.5)) * 0.26 : 0;

    this.root.position.y = sleeping ? 0.14 : sitting ? -0.14 : bob + jumpArc;
    this.root.rotation.x = sleeping ? -Math.PI * 0.48 : hoeing ? 0.18 : 0;

    this.legL.rotation.x = sitting ? -1.15 : swing;
    this.legR.rotation.x = sitting ? -1.15 : -swing;
    this.armL.rotation.x = waving
      ? -2.4 + Math.sin(elapsed * 9) * 0.28
      : harvesting
        ? -1.15
        : -swing * 0.9;
    this.armR.rotation.x = waving
      ? -2.4 - Math.sin(elapsed * 9) * 0.28
      : watering
        ? -1.25 + Math.sin(elapsed * 4.5) * 0.18
        : hoeing
          ? -1.35 + Math.sin(elapsed * 7.5) * 0.55
          : harvesting
            ? -1.15
            : swing * 0.9;

    // Gentle lively Chibi head tilt & look tracking
    const headBone = params.bones.get('head');
    const idleTilt = Math.sin(elapsed * 1.4) * 0.035;
    if (headBone) {
      tmpQ.copy(headBone.quaternion);
      this.headGroup.rotation.set(lookPitch * 0.45, lookYaw * 0.42, idleTilt + Math.sin(elapsed * 2.2) * 0.015);
    } else {
      this.headGroup.rotation.set(lookPitch * 0.45, lookYaw * 0.42, idleTilt);
    }

    if (this.ponytailGroup) {
      this.ponytailGroup.rotation.z = Math.sin(elapsed * (moving ? freq : 2.3)) * (moving ? 0.16 : 0.05);
      this.ponytailGroup.rotation.x = moving ? 0.22 : 0.06;
    }

    // Only redraw the 512×512 face texture when mood/blink/talking actually changes (zero GC waste!)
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

