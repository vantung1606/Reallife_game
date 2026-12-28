import type { Sound } from '../game/audio';

/** What an engine sounds like: firings for each turn, how rough it is, how dark. */
const ENGINES: Record<string, { fire: number; rough: number; dark: number; sub: number }> = { kite: { fire: 2, rough: 0.35, dark: 900, sub: 0.35 }, bao68: { fire: 4, rough: 0.9, dark: 520, sub: 0.9 }, dune: { fire: 3, rough: 0.6, dark: 760, sub: 0.5 }, vela: { fire: 5, rough: 0.3, dark: 1500, sub: 0.25 }, saobang: { fire: 5, rough: 0.45, dark: 1250, sub: 0.4 }, gt9: { fire: 3, rough: 0.7, dark: 1700, sub: 0.45 }, apex0: { fire: 6, rough: 0.25, dark: 1350, sub: 0.55 } };
interface Heard { car: string; rpm: number; load: number; gain: number; pan: number; pitch: number }
type Booth = NonNullable<Sound['booth']>;

/** One engine: three tones that follow its revolutions through a filter that opens with the throttle. */
class Engine {
  private readonly tones: OscillatorNode[]; private readonly filter: BiquadFilterNode; private readonly level: GainNode; private readonly side: StereoPannerNode; private readonly wobble: OscillatorNode; private readonly depth: GainNode; private readonly parts: GainNode[]; private car = '';
  constructor(private readonly b: Booth) {
    const c = b.context; this.level = c.createGain(); this.level.gain.value = 0; this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = 1.6; this.side = c.createStereoPanner(); const bite = c.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.4); } bite.curve = curve; this.parts = [0.5, 0.3, 0.4].map(v => { const g = c.createGain(); g.gain.value = v; g.connect(bite); return g; }); bite.connect(this.filter).connect(this.level).connect(this.side).connect(b.out);
    this.tones = (['sawtooth', 'square', 'sawtooth'] as const).map((type, i) => { const o = c.createOscillator(); o.type = type; o.connect(this.parts[i]); o.start(); return o; }); this.wobble = c.createOscillator(); this.depth = c.createGain(); this.depth.gain.value = 0; this.wobble.connect(this.depth); for (const o of this.tones) this.depth.connect(o.detune); this.wobble.start();
  }
  set(h: Heard | null) {
    const t = this.b.context.currentTime; if (!h) { this.level.gain.setTargetAtTime(0, t, 0.08); return; } const e = ENGINES[h.car] ?? ENGINES.kite; if (this.car !== h.car) { this.car = h.car; this.parts[2].gain.value = 0.55 * e.sub; }
    const f = Math.max(12, h.rpm / 60 * e.fire * h.pitch); this.tones[0].frequency.setTargetAtTime(f, t, 0.025); this.tones[1].frequency.setTargetAtTime(f * 0.5, t, 0.025); this.tones[2].frequency.setTargetAtTime(f * 0.25, t, 0.025); this.wobble.frequency.setTargetAtTime(h.rpm / 120, t, 0.05); this.depth.gain.setTargetAtTime(e.rough * (28 + 40 * (1 - Math.min(1, h.rpm / 5000))), t, 0.1);
    this.filter.frequency.setTargetAtTime(e.dark * (0.45 + 0.7 * h.load + h.rpm / 7500), t, 0.05); this.level.gain.setTargetAtTime(h.gain * (0.35 + 0.4 * h.load + h.rpm / 24000), t, 0.05); this.side.pan.setTargetAtTime(h.pan, t, 0.06);
  }
  stop() { const t = this.b.context.currentTime; this.level.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => { for (const o of [...this.tones, this.wobble]) o.stop(); this.side.disconnect(); }, 400); }
}
/** Everything that is heard of a race: the own engine, the two nearest others, tyres, wind and blows. */
export class RaceVoice {
  private booth: Booth | null = null; private engines: Engine[] = []; private squeal: { g: GainNode; f: BiquadFilterNode } | null = null; private wind: { g: GainNode; f: BiquadFilterNode } | null = null; private gravel: { g: GainNode; f: BiquadFilterNode } | null = null; private sources: AudioBufferSourceNode[] = [];
  constructor(private readonly sound: Sound) {}
  private open() { const b = this.sound.booth; if (!b || this.booth) return !!this.booth; this.booth = b; this.engines = [0, 1, 2].map(() => new Engine(b)); const bed = (type: BiquadFilterType, f: number, q: number) => { const s = b.context.createBufferSource(), n = b.context.createBiquadFilter(), g = b.context.createGain(); s.buffer = b.noise; s.loop = true; n.type = type; n.frequency.value = f; n.Q.value = q; g.gain.value = 0; s.connect(n).connect(g).connect(b.out); s.start(0, Math.random() * 2); this.sources.push(s); return { g, f: n }; }; this.squeal = bed('bandpass', 1050, 7); this.wind = bed('lowpass', 500, 0.4); this.gravel = bed('bandpass', 420, 0.8); return true; }
  update(own: Heard | null, others: readonly Heard[], slip: number, speed: number, loose: number) {
    if (!own && !others.length) { this.close(); return; } if (!this.open()) return; const t = this.booth!.context.currentTime; this.engines[0].set(own ?? others[0] ?? null); const rest = own ? others : others.slice(1); this.engines[1].set(rest[0] ?? null); this.engines[2].set(rest[1] ?? null);
    this.squeal!.g.gain.setTargetAtTime(Math.min(0.34, Math.max(0, slip - 0.2) * 0.5) * (1 - loose), t, 0.06); this.squeal!.f.frequency.setTargetAtTime(820 + slip * 420 + speed * 6, t, 0.08); this.wind!.g.gain.setTargetAtTime(own ? Math.min(0.16, (speed / 70) ** 2 * 0.2) : 0, t, 0.2); this.wind!.f.frequency.setTargetAtTime(300 + speed * 14, t, 0.2); this.gravel!.g.gain.setTargetAtTime(loose * Math.min(0.2, speed * 0.012), t, 0.1);
  }
  private burst(f: number, gain: number, long: number, when = 0) { const b = this.booth; if (!b) return; const c = b.context, s = c.createBufferSource(), n = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + when; s.buffer = b.noise; n.type = 'lowpass'; n.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + long); s.connect(n).connect(g).connect(b.out); s.start(t, Math.random() * 2, long + 0.05); }
  private tone(f0: number, f1: number, gain: number, long: number, type: OscillatorType = 'sine', when = 0) { const b = this.booth ?? (this.open() ? this.booth : null); if (!b) return; const c = b.context, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + long); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + long); o.connect(g).connect(b.out); o.start(t); o.stop(t + long + 0.05); }
  crash(force: number, near: number) { const g = Math.min(0.6, force * 0.05) * near; if (g < 0.01) return; this.tone(120, 42, g, 0.28); this.burst(2600, g, 0.22); this.burst(5200, g * 0.6, 0.4, 0.05); if (force > 5) for (const k of [0, 1, 2]) this.tone(1900 + k * 640, 1500 + k * 500, g * 0.12, 0.16, 'triangle', 0.04 + k * 0.05); }
  shift(big: boolean) { this.burst(big ? 1500 : 900, big ? 0.16 : 0.08, 0.09); }
  /** The lights before the start: three short tones and a long one. */ light(go: boolean) { this.tone(go ? 1046 : 523, go ? 1040 : 520, 0.12, go ? 0.7 : 0.22, 'square'); }
  start() { this.tone(70, 130, 0.1, 0.5, 'sawtooth'); this.burst(500, 0.12, 0.45); }
  close() { if (!this.booth) return; for (const e of this.engines) e.stop(); for (const s of this.sources) s.stop(); this.engines = []; this.sources = []; this.booth = null; this.squeal = this.wind = this.gravel = null; }
}
