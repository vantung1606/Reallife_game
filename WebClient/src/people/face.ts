import { Color } from 'three';
import { BROW_STYLES, choiceIn, EYES, EYE_STYLES, hairOf, LASH_STYLES, MOUTH_STYLES, numberIn, type Appearance } from './look';
import { faceUniforms, type Face as Uniforms } from './material';

export type Mood = 'calm' | 'happy' | 'laugh' | 'sad' | 'surprised' | 'angry' | 'tired' | 'shy' | 'focused' | 'asleep';
/** open: the lids; joy: eyes that smile; lift, tilt: the brows; curve: the mouth, 1 as usual and below 0 downwards; gap: how far it is open, metres; wide: of the mouth; iris: its size; blush: more of it. */
interface Look { open: number; joy: number; lift: number; tilt: number; curve: number; gap: number; wide: number; iris: number; blush: number; tears: number }
const PLAIN: Look = { open: 1, joy: 0, lift: 0, tilt: 0, curve: 1, gap: 0, wide: 1, iris: 1, blush: 0, tears: 0 };
export const MOODS: Record<Mood, Look> = {
  calm: PLAIN, happy: { ...PLAIN, joy: 0.35, lift: 0.004, curve: 1.45, gap: 0.011, wide: 1.12, blush: 0.15 }, laugh: { ...PLAIN, open: 0, joy: 1, lift: 0.007, curve: 1.5, gap: 0.024, wide: 1.3, blush: 0.3 }, sad: { ...PLAIN, open: 0.8, lift: 0.004, tilt: -0.34, curve: -0.85, wide: 0.8, iris: 1.05, tears: 1 }, surprised: { ...PLAIN, open: 1.06, lift: 0.012, curve: 0.1, gap: 0.02, wide: 0.52, iris: 0.82 },
  angry: { ...PLAIN, open: 0.86, lift: -0.008, tilt: 0.36, curve: -0.9, wide: 0.85, iris: 0.94, blush: 0.12 }, tired: { ...PLAIN, open: 0.55, lift: -0.001, tilt: -0.14, curve: 0.1, wide: 0.8 }, shy: { ...PLAIN, open: 0.9, joy: 0.25, tilt: -0.16, curve: 1.1, wide: 0.7, blush: 0.5 }, focused: { ...PLAIN, open: 0.92, lift: -0.003, tilt: 0.12, curve: 0.35, wide: 0.85 }, asleep: { ...PLAIN, open: 0, curve: 0.5, gap: 0.004, wide: 0.6, blush: 0.15 }
};
const KEYS = Object.keys(PLAIN) as (keyof Look)[];

/** One face: how it is drawn, and what it does over time: moods, blinking, glances and speech. */
export class Face {
  readonly uniforms: Uniforms = faceUniforms(); mood: Mood = 'calm'; talking = false; /** Where the eyes look, from -1 to 1. */ readonly gaze = { x: 0, y: 0 }; /** Something to look at; null lets the eyes wander. */ toward: { x: number; y: number } | null = null;
  private readonly now: Look = { ...PLAIN }; private blink = 1 + Math.random() * 3; private closing = 0; private dart = 0; private readonly goal = { x: 0, y: 0 }; private phase = Math.random() * 50; private syllable = 0; private jaw = 0; private jawGoal = 0; private round = 0; private own!: { eye: (typeof EYE_STYLES)[number]; brow: (typeof BROW_STYLES)[number]; mouth: (typeof MOUTH_STYLES)[number]; size: number; tilt: number; brows: number; mouthWide: number; blush: number };
  constructor(a: Appearance) { this.draw(a); }
  /** Takes the features of somebody. */
  draw(a: Appearance) {
    const u = this.uniforms, eye = choiceIn(a, 'face.eye_style', EYE_STYLES), lash = choiceIn(a, 'face.lash_style', LASH_STYLES), [, dark, light] = choiceIn(a, 'eyes.iris', EYES), tone = numberIn(a, 'skin.tone');
    this.own = { eye, brow: choiceIn(a, 'face.brow_style', BROW_STYLES), mouth: choiceIn(a, 'face.mouth_style', MOUTH_STYLES), size: 1 + 0.14 * numberIn(a, 'face.eye_size'), tilt: eye.tilt + 0.14 * numberIn(a, 'face.eye_tilt'), brows: 0.022 + 0.009 * numberIn(a, 'face.brow_height'), mouthWide: 1 + 0.35 * numberIn(a, 'face.mouth_width'), blush: numberIn(a, 'skin.blush') };
    u.uEye.value.set(eye.wide * this.own.size, eye.high * this.own.size, 0.086 + 0.009 * numberIn(a, 'face.eye_spacing'), this.own.tilt); u.uEyeForm.value.set(eye.upper, eye.lower, eye.skew, 1.124 + 0.012 * numberIn(a, 'face.eye_height')); u.uLash.value.set(lash.thick, lash.wing, lash.single, 0.6); u.uIris.value.set(dark); u.uIrisLight.value.set(light);
    u.uBrowColor.value.set(hairOf(a).root).lerp(new Color('#3a2620'), 0.35).multiplyScalar(0.8); u.uLashColor.value.set('#2a1a18'); u.uLips.value.set('#a24a42').lerp(new Color('#5e221f'), tone * tone); u.uCheek.value.y = numberIn(a, 'skin.freckles'); this.settle();
  }
  update(dt: number) {
    this.phase += dt; const goal = MOODS[this.mood], asleep = this.mood === 'asleep', soft = 1 - Math.exp(-dt * 9); for (const k of KEYS) this.now[k] += (goal[k] - this.now[k]) * soft;
    let shut = 0; if (!asleep && goal.open > 0.1) { this.blink -= dt; if (this.blink < 0) { this.blink = Math.random() < 0.16 ? 0.28 : 2 + Math.random() * 3.6; this.closing = 0.19; } if (this.closing > 0) { this.closing -= dt; shut = Math.sin(Math.min(1, Math.max(0, this.closing / 0.19)) * Math.PI); } }
    this.dart -= dt; if (this.dart < 0) { this.dart = 0.7 + Math.random() * 2.4; const wide = Math.random() < 0.3 ? 0.2 : 0.07; this.goal.x = (Math.random() - 0.5) * 2 * wide; this.goal.y = (Math.random() - 0.5) * wide; } const to = this.toward ?? this.goal, quick = 1 - Math.exp(-dt * 26); this.gaze.x += (Math.max(-0.26, Math.min(0.26, to.x)) - this.gaze.x) * quick; this.gaze.y += (Math.max(-0.16, Math.min(0.16, to.y)) - this.gaze.y) * quick;
    if (this.talking) { this.syllable -= dt; if (this.syllable < 0) { this.syllable = 0.08 + Math.random() * 0.11; const pause = Math.sin(this.phase * 1.3) > 0.84; this.jawGoal = pause ? 0 : 0.006 + Math.random() * 0.017; this.round = pause ? 0 : Math.random() ** 2; } } else this.jawGoal = this.round = 0; this.jaw += (this.jawGoal - this.jaw) * (1 - Math.exp(-dt * 24)); this.write(shut);
  }
  /** Takes the wanted face at once, for still pictures. */
  settle() { Object.assign(this.now, MOODS[this.mood]); this.gaze.x = this.gaze.y = 0; this.write(0); }
  private write(shut: number) {
    const u = this.uniforms, n = this.now, { eye, brow, mouth, brows, mouthWide, blush } = this.own, open = Math.max(0, n.open * (1 - shut)), mean = n.curve < 0 ? Math.min(-0.004, mouth.curve * n.curve) : mouth.curve * n.curve + 0.004 * Math.max(0, n.curve - 1) * (mouth.curve < 0.004 ? 1 : 0), gap = Math.max(n.gap, this.mood === 'calm' ? mouth.gap : 0) + this.jaw * (n.gap > 0.012 ? 0.5 : 1);
    u.uGaze.value.set(this.gaze.x, this.gaze.y, open, open); u.uIrisSize.value.set(eye.iris[0] * n.iris, eye.iris[1] * n.iris, eye.pupil, eye.shine); u.uCheek.value.x = Math.min(1.2, blush * 0.9 + n.blush); u.uCheek.value.z = n.joy; u.uCheek.value.w = n.tears > 0.5 ? 0.02 : 0;
    u.uBrow.value.set(brows, brow.tilt, brow.thick, brow.half); u.uBrowForm.value.set(brow.arch, n.lift, n.tilt, brow.ends); u.uMouth.value.set(mouth.half * mouthWide * n.wide * (1 - 0.35 * this.round * Math.min(1, this.jaw * 80)), mean, gap, 1.024); u.uMouthForm.value.set(gap > 0.002 ? 0 : mouth.kind, 0, 1, 1);
  }
}
