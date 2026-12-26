import {
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Matrix4,
  SphereGeometry,
  type Bone,
} from 'three';
import type { Mood } from './face';
import type { CharacterLook } from './look';
import { createChibiSkeleton, getChibiBase, loadChibiBase, type ChibiBaseAsset } from './chibi-base';
import { drawChibiFaceCanvas } from './chibi-face';
import { buildChibiHair, type ChibiHairRig } from './chibi-hair';
import { buildChibiOutfits, type ChibiOutfitRig } from './chibi-outfits';
import {
  defaultChibiStyle,
  loadChibiStyle,
  type ChibiAnim,
  type ChibiExpression,
  type ChibiStyle,
} from './chibi-style';

/** Creamy porcelain-peach anime skin tone across the player's tone slider. */
function chibiSkinColor(tone = 0.35): Color {
  const t = Math.max(0, Math.min(1, tone));
  const light = new Color('#fff1e8');
  const mid = new Color('#ffe0cb');
  const deep = new Color('#c48962');
  return t <= 0.45 ? light.lerp(mid, t / 0.45) : mid.lerp(deep, (t - 0.45) / 0.55);
}

/**
 * High-End 3D Chibi Human Avatar powered by the real sculpted `chibi_base_body.glb`
 * mesh (20,244 verts / 39,300 tris), procedural 18-bone anatomical skeleton, planar-UV
 * zero-distortion Storybook anime face, 10 layered hairstyles, conforming modular outfits,
 * glossy 3D eye catchlight domes, and smooth skeletal animations.
 */
export class ChibiAvatar {
  readonly root = new Group();
  private readonly rigGroup = new Group();
  private look: CharacterLook;
  style: ChibiStyle;
  previewExpression: ChibiExpression | null = null;
  previewAnim: ChibiAnim | null = null;

  private base: ChibiBaseAsset | null = null;
  private bones: Bone[] = [];
  private bonesByName = new Map<string, Bone>();
  private skeleton: Skeleton | null = null;
  private bodyMesh: SkinnedMesh | null = null;
  private bodyMat: MeshStandardMaterial | null = null;
  private faceMesh: SkinnedMesh | null = null;
  private faceCanvas: HTMLCanvasElement | null = null;
  private faceCtx: CanvasRenderingContext2D | null = null;
  private faceTex: CanvasTexture | null = null;
  private faceMat: MeshStandardMaterial | null = null;
  private eyeShineGroup: Group | null = null;
  private hairRig: ChibiHairRig | null = null;
  private outfitRig: ChibiOutfitRig | null = null;
  private lastFaceKey = '';
  private lastHairKey = '';
  private lastOutfitKey = '';
  private headVisible = true;
  private disposed = false;

  constructor(look: CharacterLook, initialStyle?: ChibiStyle) {
    this.look = look;
    const saved = typeof window !== 'undefined' ? loadChibiStyle(look.gender + '_' + (look.items[0] ?? 'default')) : null;
    this.style = initialStyle ?? saved ?? defaultChibiStyle(look);
    this.root.add(this.rigGroup);

    const ready = getChibiBase();
    if (ready) {
      this.mountBase(ready);
    } else if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
      void loadChibiBase().then(asset => {
        if (!this.disposed) this.mountBase(asset);
      }).catch(() => { /* fallback empty group in offline environments */ });
    }
  }

  private mountBase(base: ChibiBaseAsset): void {
    this.base = base;
    const { bones, byName, skeleton } = createChibiSkeleton();
    this.bones = bones;
    this.bonesByName = byName;
    this.skeleton = skeleton;
    this.rigGroup.add(bones[0]!);

    // 1. Real sculpted GLB Chibi body skinned onto our 18-bone skeleton!
    const skinCol = chibiSkinColor(this.look.appearance['skin.tone'] ?? 0.35);
    this.bodyMat = new MeshStandardMaterial({ color: skinCol, roughness: 0.62, metalness: 0.01 });
    this.bodyMesh = new SkinnedMesh(base.bodyGeo, this.bodyMat);
    this.bodyMesh.bind(skeleton, new Matrix4());
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.rigGroup.add(this.bodyMesh);

    // 2. Planar-UV face patch snapped seamlessly over the GLB face surface!
    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 1024;
    this.faceCanvas.height = 1024;
    this.faceCtx = this.faceCanvas.getContext('2d')!;
    this.faceTex = new CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = SRGBColorSpace;
    this.faceMat = new MeshStandardMaterial({
      map: this.faceTex,
      emissiveMap: this.faceTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.16,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      roughness: 0.45,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.faceMesh = new SkinnedMesh(base.facePatchGeo, this.faceMat);
    this.faceMesh.bind(skeleton, new Matrix4());
    this.faceMesh.receiveShadow = false;
    this.faceMesh.renderOrder = 1;
    this.rigGroup.add(this.faceMesh);

    // 3. Subtle glossy 3D cornea catchlight domes right over eye positions!
    const eyeGroup = new Group();
    const eyeY = 0.788;
    const eyeMat = new MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.1,
      roughness: 0.04,
      metalness: 0.08,
      depthWrite: false,
    });
    for (const s of [-1, 1]) {
      const dome = new Mesh(new SphereGeometry(0.025, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), eyeMat);
      const ex = s * 0.046;
      dome.position.set(ex, eyeY - 0.675, base.faceZAt(ex, eyeY) - 0.008);
      dome.rotation.x = Math.PI * 0.5;
      dome.scale.set(0.95, 1.0, 0.45);
      eyeGroup.add(dome);
    }
    this.bonesByName.get('head')?.add(eyeGroup);
    this.eyeShineGroup = eyeGroup;

    this.applyProportions();
    this.rebuildHair(true);
    this.rebuildOutfits(true);
    this.refreshFace('calm', false, false);
    this.setHeadVisible(this.headVisible);
  }

  /** Instant live update for ANY appearance slider or modular style toggle — zero reload! */
  updateCustomization(look: CharacterLook, style?: ChibiStyle): void {
    this.look = look;
    if (style) this.style = style;
    if (!this.base) return;
    if (this.bodyMat) this.bodyMat.color.copy(chibiSkinColor(look.appearance['skin.tone'] ?? 0.35));
    this.applyProportions();
    this.rebuildHair(false);
    this.rebuildOutfits(false);
    this.lastFaceKey = '';
  }

  private applyProportions(): void {
    const a = this.look.appearance;
    const cm = a['body.height_cm'] ?? 165;
    const scaleH = 1.24 * (0.88 + ((cm - 145) / 60) * 0.24);
    const shoulder = a['body.shoulder_ratio'] ?? 1;
    const waist = a['body.waist_ratio'] ?? 1;
    const hip = a['body.hip_ratio'] ?? 1;
    const headR = a['body.head_ratio'] ?? 1;
    const legR = a['body.leg_ratio'] ?? 1;

    this.rigGroup.scale.set(scaleH, scaleH, scaleH);
    const hBone = this.bonesByName.get('head');
    if (hBone) hBone.scale.setScalar(headR);
    const cBone = this.bonesByName.get('chest');
    if (cBone) cBone.scale.set(shoulder, 1, 1);
    const sBone = this.bonesByName.get('spine');
    if (sBone) sBone.scale.set(waist, 1, waist * 0.5 + 0.5);
    const hiBone = this.bonesByName.get('hips');
    if (hiBone) hiBone.scale.set(hip, 1, 1);
    for (const side of ['L', 'R']) {
      const th = this.bonesByName.get(`thigh_${side}`);
      if (th) th.scale.set(1, legR, 1);
    }
  }

  private rebuildHair(force: boolean): void {
    const key = `${this.style.hairStyle}|${this.style.bangStyle}|${this.style.hairColor}|${this.style.hairAcc}`;
    if (!force && key === this.lastHairKey) return;
    this.lastHairKey = key;
    this.hairRig?.dispose();
    const rig = buildChibiHair(this.style.hairStyle, this.style.bangStyle, this.style.hairColor, this.style.hairAcc);
    // Hair rig coordinates are relative to normalized root; head bone sits at y=0.675!
    rig.group.position.y -= 0.675;
    this.bonesByName.get('head')?.add(rig.group);
    rig.group.visible = this.headVisible;
    this.hairRig = rig;
  }

  private rebuildOutfits(force: boolean): void {
    if (!this.base || !this.skeleton) return;
    const key = [
      this.style.dress, this.style.dressColor,
      this.style.top, this.style.topColor,
      this.style.bottom, this.style.bottomColor,
      this.style.shoes, this.style.shoeColor,
      this.style.hat, this.style.hatColor,
      this.style.glasses, this.style.bag,
    ].join('|');
    if (!force && key === this.lastOutfitKey) return;
    this.lastOutfitKey = key;
    if (this.outfitRig) {
      for (const m of this.outfitRig.skinned) this.rigGroup.remove(m);
      this.outfitRig.dispose();
    }
    const rig = buildChibiOutfits(this.base, this.skeleton, this.style, this.bonesByName);
    for (const m of rig.skinned) this.rigGroup.add(m);
    this.outfitRig = rig;
  }

  private refreshFace(expr: ChibiExpression, blink: boolean, talking: boolean): void {
    if (!this.faceCtx || !this.faceTex) return;
    const a = this.look.appearance;
    const key = `${expr}|${blink ? 1 : 0}|${talking ? 1 : 0}|${this.style.blush.toFixed(2)}|${this.style.eyeColorIndex}|${(a['face.eye_size'] ?? 0).toFixed(2)}|${(a['face.eye_spacing'] ?? 0).toFixed(2)}|${(a['face.eye_tilt'] ?? 0).toFixed(2)}|${(a['face.eye_height'] ?? 0).toFixed(2)}|${(a['face.eyelid'] ?? 0).toFixed(2)}|${(a['face.brow_height'] ?? 0).toFixed(2)}|${(a['face.brow_thickness'] ?? 0).toFixed(2)}|${(a['face.brow_angle'] ?? 0).toFixed(2)}|${(a['face.mouth_width'] ?? 0).toFixed(2)}|${(a['face.mouth_corner'] ?? 0).toFixed(2)}|${(a['skin.freckles'] ?? 0).toFixed(2)}|${(a['face.nose_width'] ?? 0).toFixed(2)}`;
    if (key === this.lastFaceKey) return;
    this.lastFaceKey = key;
    const skinHex = `#${chibiSkinColor(a['skin.tone'] ?? 0.35).getHexString()}`;
    drawChibiFaceCanvas(this.faceCtx, {
      expression: expr,
      blink,
      talking,
      blush: this.style.blush,
      eyeColorIndex: this.style.eyeColorIndex,
      appearance: a,
      skinHex,
    });
    this.faceTex.needsUpdate = true;
  }

  setHeadVisible(visible: boolean): void {
    this.headVisible = visible;
    if (this.faceMesh) this.faceMesh.visible = visible;
    if (this.hairRig) this.hairRig.group.visible = visible;
    if (this.eyeShineGroup) this.eyeShineGroup.visible = visible;
  }

  /** Smooth procedural skeletal animations: drops A-pose arms naturally, walks, runs, jumps, waves, celebrates & sleeps! */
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
    if (!this.bones.length) return;
    const { elapsed, lookYaw, lookPitch } = params;
    const pName = this.previewAnim ?? params.playing;
    const moving = /walk|jog|sprint|run/i.test(pName);
    const fast = /sprint|jog|run/i.test(pName);
    const sleeping = pName === 'sleep';
    const sitting = /sit/i.test(pName);
    const waving = /wave/i.test(pName);
    const celebrating = /celebrate|cheer|happy/i.test(pName);
    const jumping = /jump/i.test(pName);
    const watering = /water|pour/i.test(pName);
    const hoeing = /hoe|dig|plant|farm/i.test(pName);

    const freq = fast ? 12.5 : 7.8;
    const phase = elapsed * freq;
    const swing = moving ? (fast ? 0.65 : 0.42) * Math.sin(phase) : 0;
    const bob = moving ? Math.abs(Math.sin(phase)) * (fast ? 0.045 : 0.025) : Math.sin(elapsed * 2.4) * 0.008;
    const jumpArc = jumping ? Math.abs(Math.sin(elapsed * 5.8)) * 0.24 : 0;

    this.rigGroup.position.y = sleeping ? 0.14 : sitting ? -0.14 : bob + jumpArc;
    this.rigGroup.rotation.x = sleeping ? -Math.PI * 0.46 : hoeing ? 0.16 : 0;

    const get = (n: string) => this.bonesByName.get(n);
    const uL = get('upperArm_L'), uR = get('upperArm_R');
    const fL = get('foreArm_L'), fR = get('foreArm_R');
    const tL = get('thigh_L'), tR = get('thigh_R');
    const cL = get('calf_L'), cR = get('calf_R');
    const sp = get('spine'), ch = get('chest'), hd = get('head');

    // Drop sculpted GLB A-pose arms cleanly down beside hips! (R: -Z drops down, L: +Z drops down)
    const restDrop = 0.56;
    if (uL && uR && fL && fR) {
      if (celebrating) {
        uL.rotation.set(0, 0, -1.45 + Math.sin(elapsed * 9) * 0.16);
        uR.rotation.set(0, 0, 1.45 - Math.sin(elapsed * 9) * 0.16);
        fL.rotation.set(0, 0, -0.18);
        fR.rotation.set(0, 0, 0.18);
      } else if (waving) {
        uL.rotation.set(0.05, 0, restDrop + Math.sin(elapsed * 2.2) * 0.02);
        fL.rotation.set(0.08, 0, 0.08);
        uR.rotation.set(-0.22, 0, 1.38 + Math.sin(elapsed * 8.5) * 0.22);
        fR.rotation.set(0, 0, 0.35 + Math.sin(elapsed * 8.5) * 0.18);
      } else {
        uL.rotation.set(moving ? -swing : Math.sin(elapsed * 2.4) * 0.02, 0, restDrop);
        uR.rotation.set(
          watering ? -0.95 + Math.sin(elapsed * 4.2) * 0.14 : hoeing ? -1.1 + Math.sin(elapsed * 7) * 0.45 : moving ? swing : Math.sin(elapsed * 2.4) * 0.02,
          0,
          -restDrop,
        );
        fL.rotation.set(moving ? -Math.max(0, swing * 0.6) - 0.08 : -0.06, 0, 0.08);
        fR.rotation.set(moving ? -Math.max(0, -swing * 0.6) - 0.08 : -0.06, 0, -0.08);
      }
    }

    if (tL && tR && cL && cR) {
      if (sitting) {
        tL.rotation.set(-1.3, 0, 0); tR.rotation.set(-1.3, 0, 0);
        cL.rotation.set(1.25, 0, 0); cR.rotation.set(1.25, 0, 0);
      } else if (jumping) {
        const bend = Math.max(0, Math.sin(elapsed * 5.8)) * 0.45;
        tL.rotation.set(-bend * 0.6, 0, 0); tR.rotation.set(-bend * 0.6, 0, 0);
        cL.rotation.set(bend * 1.1, 0, 0); cR.rotation.set(bend * 1.1, 0, 0);
      } else {
        tL.rotation.set(swing, 0, 0);
        tR.rotation.set(-swing, 0, 0);
        cL.rotation.set(moving ? Math.max(0, -swing * 0.95) : 0, 0, 0);
        cR.rotation.set(moving ? Math.max(0, swing * 0.95) : 0, 0, 0);
      }
    }

    if (sp && ch) {
      sp.rotation.y = moving ? Math.sin(phase) * 0.08 : 0;
      ch.rotation.x = fast ? 0.1 : celebrating ? -0.06 : Math.sin(elapsed * 2.4) * 0.018;
    }
    if (hd) {
      const nod = Math.sin(elapsed * 1.6) * 0.02;
      const tilt = Math.sin(elapsed * 1.2) * 0.032;
      hd.rotation.set(lookPitch * 0.35 + nod, lookYaw * 0.35, tilt);
    }

    // Secondary spring sway on ponytails/twintails!
    if (this.hairRig) {
      for (const s of this.hairRig.swayParts) {
        s.rotation.z = Math.sin(elapsed * (moving ? freq : 2.1)) * (moving ? 0.16 : 0.045);
        s.rotation.x = moving ? 0.16 : 0.03;
      }
    }

    const expr: ChibiExpression = sleeping ? 'asleep' : (this.previewExpression ?? params.mood);
    this.refreshFace(expr, params.blink && !this.previewExpression, params.talking);
  }

  dispose(): void {
    this.disposed = true;
    this.hairRig?.dispose();
    this.outfitRig?.dispose();
    this.bodyMat?.dispose();
    this.faceMat?.dispose();
    this.faceTex?.dispose();
    this.skeleton?.dispose();
    this.root.removeFromParent();
  }
}
