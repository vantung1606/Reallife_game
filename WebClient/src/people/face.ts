export type Expression = 'blinkL' | 'blinkR' | 'wide' | 'squint' | 'browUp' | 'browDown' | 'browSad' | 'smile' | 'frown' | 'open' | 'pucker' | 'press' | 'teeth' | 'sneer';
type Pose = Partial<Record<Expression, number>>;
export type Mood = 'calm' | 'happy' | 'laugh' | 'sad' | 'surprised' | 'angry' | 'tired' | 'shy' | 'focused' | 'asleep';
export const MOODS: Record<Mood, Pose> = {
  calm: { smile: 0.14, browUp: 0.08 }, happy: { smile: 0.85, squint: 0.35, browUp: 0.28 }, laugh: { smile: 0.95, open: 0.42, teeth: 0.45, squint: 0.65, browUp: 0.32 }, sad: { frown: 0.8, browSad: 0.95, blinkL: 0.22, blinkR: 0.22 },
  surprised: { wide: 0.92, browUp: 0.95, open: 0.48 }, angry: { browDown: 0.95, squint: 0.4, press: 0.6, sneer: 0.35, frown: 0.35 }, tired: { blinkL: 0.42, blinkR: 0.42, browSad: 0.4, frown: 0.28 },
  shy: { smile: 0.55, press: 0.25, browSad: 0.45 }, focused: { browDown: 0.45, squint: 0.3, press: 0.25 }, asleep: { blinkL: 1, blinkR: 1 }
};
/** What one face does over time: moods, blinking, glances and speech, as strengths of its movements. */
export class Face {
  private readonly now = new Map<Expression, number>(); private blink = 1 + Math.random() * 3; private closing = 0; private phase = Math.random() * 100; private syllable = 0; private jaw = 0; private jawGoal = 0; private round = 0;
  mood: Mood = 'calm'; talking = false; /** Horizontal and vertical direction of the eyes, in radians. */ readonly gaze = { x: 0, y: 0 }; private dart = 0; private goal = { x: 0, y: 0 };
  constructor(private readonly order: readonly string[]) {}
  update(dt: number) {
    this.phase += dt; const goal = new Map<Expression, number>(Object.entries(MOODS[this.mood]) as [Expression, number][]), raise = (k: Expression, v: number) => goal.set(k, Math.max(goal.get(k) ?? 0, v));
    if (this.mood !== 'asleep') {
      this.blink -= dt; if (this.blink < 0) { this.blink = Math.random() < 0.15 ? 0.25 : 2 + Math.random() * 4; this.closing = 0.2; }
      if (this.closing > 0) { this.closing -= dt; const shut = Math.sin(Math.min(1, Math.max(0, this.closing / 0.2)) * Math.PI); raise('blinkL', shut); raise('blinkR', shut); }
      this.dart -= dt; if (this.dart < 0) { this.dart = 0.6 + Math.random() * 2.2; this.goal = { x: (Math.random() - 0.5) * 0.28, y: (Math.random() - 0.5) * 0.12 }; }
      goal.set('browUp', (goal.get('browUp') ?? 0) + Math.max(0, Math.sin(this.phase * 0.37) * Math.sin(this.phase * 0.91)) * 0.12);
    } else this.goal = { x: 0, y: 0.1 };
    const quick = 1 - Math.exp(-dt * 38); this.gaze.x += (this.goal.x - this.gaze.x) * quick; this.gaze.y += (this.goal.y - this.gaze.y) * quick;
    if (this.talking) { this.syllable -= dt; if (this.syllable < 0) { this.syllable = 0.07 + Math.random() * 0.11; const pause = Math.sin(this.phase * 1.3) > 0.82; this.jawGoal = pause ? 0 : 0.08 + Math.random() * 0.26; this.round = pause ? 0 : Math.random() ** 2 * 0.7; } } else this.jawGoal = this.round = 0;
    this.jaw += (this.jawGoal - this.jaw) * (1 - Math.exp(-dt * 22)); if (this.jaw > 0.01) { raise('open', this.jaw); raise('teeth', this.jaw * 0.3); raise('pucker', this.round * this.jaw * 1.4); }
    const soft = 1 - Math.exp(-dt * 9);
    for (const k of new Set([...goal.keys(), ...this.now.keys()])) { const before = this.now.get(k) ?? 0, want = goal.get(k) ?? 0, fast = /^blink|open|teeth|pucker/.test(k), after = Math.abs(want - before) < 0.004 ? want : before + (want - before) * (fast ? 1 - Math.exp(-dt * 45) : soft); if (after < 0.001 && !want) this.now.delete(k); else this.now.set(k, after); }
  }
  /** Takes the wanted face at once, for still pictures. */
  settle() { this.now.clear(); for (const [k, v] of Object.entries(MOODS[this.mood]) as [Expression, number][]) this.now.set(k, v); }
  write(strengths: number[]) { this.order.forEach((k, i) => { strengths[i] = this.now.get(k as Expression) ?? 0; }); }
}
