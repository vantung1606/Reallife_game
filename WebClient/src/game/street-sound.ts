import type { Sound } from './audio';

interface Ear { distance: number; pan: number }
/** How loud something is at a distance: full close by, nothing at reach. */
const near = (d: number, reach: number) => Math.max(0, 1 - d / reach) ** 1.7;
interface Voice { out: GainNode; pan: StereoPannerNode; air: BiquadFilterNode; wail: OscillatorNode; second: OscillatorNode; sweep: OscillatorNode; depth: GainNode; horn: GainNode; motor: OscillatorNode; rumble: AudioBufferSourceNode; roar: BiquadFilterNode; motorGain: GainNode; since: number; quiet: number; last: number; pattern: number }

/** Sounds of the street, made in the browser like all others: fists, voices, sirens that come nearer, metal, glass, tools and animals. */
export class StreetSound {
  private readonly cars = new Map<number, Voice>(); private spoke = -9; private crashed = -9; private barked = 0; private wrench = 0;
  constructor(private readonly sound: Sound) {}
  private get c() { return this.sound.booth; }
  private chain(gain: number, pan: number, at: number, long: number, attack = 0.004) { const { context: c, out } = this.c!, g = c.createGain(), p = c.createStereoPanner(), t = c.currentTime + at; p.pan.value = Math.max(-1, Math.min(1, pan)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long); g.connect(p).connect(out); return { c, g, t }; }
  private tone(from: number, to: number, gain: number, long: number, type: OscillatorType = 'sine', at = 0, pan = 0, attack = 0.004) { if (!this.c || gain < 0.002) return; const { c, g, t } = this.chain(gain, pan, at, long, attack), o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + long); o.connect(g); o.start(t); o.stop(t + long + 0.02); }
  private hiss(cut: number, gain: number, long: number, pan = 0, at = 0, kind: BiquadFilterType = 'lowpass', q = 0.7) { if (!this.c || gain < 0.002) return; const { c, g, t } = this.chain(gain, pan, at, long), s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.c.noise; s.loop = true; f.type = kind; f.frequency.value = cut; f.Q.value = q; s.connect(f).connect(g); s.start(t, Math.random() * 3); s.stop(t + long + 0.02); }
  /** A short cry: a voice is a buzz that is shaped by the mouth. */
  private cry(pitch: number, bend: number, gain: number, long: number, mouth: [number, number], pan: number, at = 0) { if (!this.c || gain < 0.002) return; const { c, g, t } = this.chain(gain, pan, at, long, 0.02), o = c.createOscillator(), a = c.createBiquadFilter(), b = c.createBiquadFilter(), sum = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(pitch, t); o.frequency.linearRampToValueAtTime(pitch * bend, t + long * 0.35); o.frequency.exponentialRampToValueAtTime(pitch * 0.75, t + long); a.type = b.type = 'bandpass'; a.frequency.value = mouth[0]; b.frequency.value = mouth[1]; a.Q.value = 5; b.Q.value = 7; o.connect(a).connect(sum); o.connect(b).connect(sum); sum.connect(g); o.start(t); o.stop(t + long + 0.02); }

  swing(e: Ear) { this.hiss(1500, 0.05 * near(e.distance, 14), 0.13, e.pan, 0.05, 'bandpass', 1.2); }
  punch(e: Ear, hard: boolean) { const g = near(e.distance, 26); this.tone(150, 48, 0.24 * g, 0.12, 'sine', 0, e.pan); this.hiss(850, 0.2 * g, 0.07, e.pan); this.hiss(3200, 0.07 * g, 0.03, e.pan); if (hard) { this.tone(90, 38, 0.2 * g, 0.2, 'sine', 0.35, e.pan); this.hiss(320, 0.16 * g, 0.18, e.pan, 0.35); } }
  /** woman: a higher voice. Not everybody at once. */
  ouch(e: Ear, woman: boolean) { const now = performance.now() / 1000; if (now - this.spoke < 0.45) return; this.spoke = now; const p = (woman ? 330 : 175) * (0.92 + Math.random() * 0.18); this.cry(p, 1.35, 0.3 * near(e.distance, 24), 0.26, [820, 1250], e.pan); }
  /** Three tones of the keys, and somebody picks up. */
  dial(e: Ear) { const g = 0.05 * near(e.distance, 20); for (const [i, [a, b]] of [[697, 1209], [697, 1209], [697, 1477]].entries()) { this.tone(a, a, g, 0.12, 'sine', 0.3 + i * 0.2, e.pan); this.tone(b, b, g, 0.12, 'sine', 0.3 + i * 0.2, e.pan); } for (const k of [1.15, 1.9]) { this.tone(425, 425, g * 0.8, 0.38, 'sine', k, e.pan, 0.02); } }
  alert() { for (const [i, f] of [740, 988].entries()) this.tone(f, f, 0.07, 0.2, 'triangle', i * 0.13); }
  cuffs() { for (const at of [0, 0.07, 0.32, 0.39]) { this.tone(2600, 1900, 0.05, 0.035, 'square', at); this.hiss(5200, 0.06, 0.03, 0, at, 'highpass'); } }

  crash(e: Ear, hard: number, glass: boolean) {
    const now = performance.now() / 1000; if (now - this.crashed < 0.12) return; this.crashed = now; const g = near(e.distance, 95) * Math.min(1, 0.22 + hard / 13); this.tone(110, 34, 0.42 * g, 0.28, 'sine', 0, e.pan); this.hiss(420, 0.5 * g, 0.26, e.pan); if (hard > 3) { this.hiss(2300, 0.3 * g, 0.2, e.pan, 0.01, 'bandpass', 0.8); for (const f of [317, 521, 803, 1290]) this.tone(f * (0.95 + Math.random() * 0.1), f * 0.97, 0.05 * g, 0.35 + Math.random() * 0.4, 'triangle', Math.random() * 0.05, e.pan); for (let k = 0; k < Math.min(6, hard / 2); k++) this.hiss(1800 + Math.random() * 1800, 0.08 * g, 0.05, e.pan, 0.15 + Math.random() * 0.5, 'bandpass', 2); }
    if (glass) for (let k = 0; k < 16; k++) { const f = 2400 + Math.random() * 4200; this.tone(f, f * 0.97, 0.03 * g, 0.12 + Math.random() * 0.25, 'sine', 0.03 + Math.random() ** 2 * 0.7, e.pan + Math.random() * 0.3 - 0.15); }
  }
  /** Tools at a car that is being repaired, now and then. */
  tools(dt: number, e: Ear) { if ((this.wrench -= dt) > 0) return; this.wrench = 0.9 + Math.random() * 1.8; const g = near(e.distance, 24); if (Math.random() < 0.45) for (let k = 0; k < 7; k++) this.tone(1500, 1300, 0.035 * g, 0.025, 'square', k * 0.055, e.pan); else for (const at of [0, 0.28]) { this.tone(880, 840, 0.09 * g, 0.3, 'triangle', at, e.pan); this.hiss(2600, 0.08 * g, 0.04, e.pan, at); } }

  paw(e: Ear, heavy: number) { this.hiss(700 + 500 * heavy, 0.045 * heavy * near(e.distance, 10), 0.035, e.pan); }
  /** size: how deep the voice is, 1 for a big dog. */
  animal(what: string, size: number, e: Ear) {
    const g = near(e.distance, 34), now = performance.now() / 1000; if (now - this.barked < 0.35) return; this.barked = now; switch (what) {
      case 'bark': case 'alarm': for (let k = 0; k < (what === 'alarm' ? 3 : 2); k++) { const p = 560 - 270 * size; this.cry(p, 1.5, 0.42 * g, 0.15, [900 - 250 * size, 1700 - 400 * size], e.pan, k * 0.24); this.hiss(1300, 0.1 * g, 0.06, e.pan, k * 0.24); } break;
      case 'meow': this.cry(520, 1.45, 0.24 * g, 0.62, [1050, 2300], e.pan); break;
      case 'purr': for (let k = 0; k < 26; k++) this.hiss(170, 0.13 * g * (0.6 + 0.4 * Math.sin(k * 0.5)), 0.045, e.pan, k * 0.046); break;
      case 'hiss': this.hiss(4200, 0.13 * g, 0.5, e.pan, 0, 'bandpass', 0.8); break;
      case 'chirp': for (let k = 0; k < 4 + Math.random() * 3; k++) { const f = 2100 + Math.random() * 1500; this.tone(f, f * (0.75 + Math.random() * 0.6), 0.06 * g, 0.1, 'sine', k * 0.13, e.pan); } break;
      case 'squawk': for (const at of [0, 0.26]) this.cry(900, 1.25, 0.3 * g, 0.2, [1700, 2900], e.pan, at); break;
      default: this.tone(1900, 2500, 0.03 * g, 0.07, 'sine', 0, e.pan); this.tone(2100, 2700, 0.03 * g, 0.06, 'sine', 0.1, e.pan);
    }
  }

  private build(): Voice {
    const { context: c, out, noise } = this.c!, g = c.createGain(), pan = c.createStereoPanner(), air = c.createBiquadFilter(), wail = c.createOscillator(), second = c.createOscillator(), sweep = c.createOscillator(), depth = c.createGain(), horn = c.createGain(), shape = c.createBiquadFilter(), motor = c.createOscillator(), rumble = c.createBufferSource(), roar = c.createBiquadFilter(), motorGain = c.createGain();
    g.gain.value = 0; horn.gain.value = 0; motorGain.gain.value = 0; air.type = 'lowpass'; air.frequency.value = 900; wail.type = 'sawtooth'; second.type = 'square'; wail.frequency.value = 950; second.frequency.value = 957; second.detune.value = 1200; sweep.type = 'triangle'; sweep.frequency.value = 0.22; depth.gain.value = 420; sweep.connect(depth); depth.connect(wail.frequency); depth.connect(second.frequency); shape.type = 'bandpass'; shape.frequency.value = 1300; shape.Q.value = 0.8; const soft = c.createGain(); soft.gain.value = 0.22; wail.connect(horn); second.connect(soft).connect(horn); horn.connect(shape).connect(air);
    motor.type = 'sawtooth'; motor.frequency.value = 45; rumble.buffer = noise; rumble.loop = true; roar.type = 'lowpass'; roar.frequency.value = 180; const body = c.createGain(); body.gain.value = 0.3; motor.connect(body).connect(roar); rumble.connect(roar); roar.connect(motorGain).connect(air); air.connect(g).connect(pan).connect(out); for (const o of [wail, second, sweep, motor]) o.start(); rumble.start(0, Math.random() * 3); return { out: g, pan, air, wail, second, sweep, depth, horn, motor, rumble, roar, motorGain, since: 0, quiet: 0, last: Infinity, pattern: -1 };
  }
  private end(v: Voice) { const t = this.c?.context.currentTime ?? 0; v.out.gain.setTargetAtTime(0, t, 0.15); for (const o of [v.wail, v.second, v.sweep, v.motor, v.rumble]) try { o.stop(t + 1); } catch { /* already over */ } }
  /**
   * Sirens and engines of the police cars in sight. Each is heard from where it is: louder, brighter and a little higher while it comes nearer.
   * The siren changes between a long wail, a quick yelp and a two-tone, takes a breath between them, and stops with the car.
   */
  patrol(dt: number, cars: readonly { id: number; x: number; z: number; speed: number; siren: boolean }[], ear: (x: number, z: number) => Ear, muffled: boolean) {
    const b = this.c; if (!b) return; const t = b.context.currentTime, seen = new Set<number>();
    for (const q of cars.map(c => ({ ...c, ...ear(c.x, c.z) })).sort((a, d) => a.distance - d.distance).slice(0, 2)) {
      seen.add(q.id); let v = this.cars.get(q.id); if (!v) this.cars.set(q.id, v = this.build()); const loud = near(q.distance, 175) * (muffled ? 0.35 : 1), coming = Number.isFinite(v.last) ? Math.max(-25, Math.min(25, (v.last - q.distance) / Math.max(dt, 0.005))) : 0; v.last = q.distance; v.since += dt; v.out.gain.setTargetAtTime(loud, t, 0.12); v.pan.pan.setTargetAtTime(q.pan * Math.min(1, q.distance / 5), t, 0.1); v.air.frequency.setTargetAtTime(muffled ? 520 : 700 + 6500 * near(q.distance, 150), t, 0.15);
      const slot = Math.floor(v.since / 6.5), rest = v.since % 6.5 > 5.9; if (slot !== v.pattern) { v.pattern = slot; const kind = slot % 3; v.sweep.type = kind === 2 ? 'square' : 'triangle'; v.sweep.frequency.setTargetAtTime([0.23, 2.7, 0.95][kind], t, 0.05); v.depth.gain.setTargetAtTime([430, 380, 150][kind], t, 0.05); } const shift = 1 + coming / 340; v.wail.frequency.setTargetAtTime([980, 1040, 860][Math.max(0, slot) % 3] * shift, t, 0.2); v.second.frequency.setTargetAtTime([985, 1046, 864][Math.max(0, slot) % 3] * shift, t, 0.2); v.horn.gain.setTargetAtTime(q.siren && !rest ? 0.085 : 0, t, q.siren ? 0.05 : 0.35);
      // Four gears, and an idle once it stands.
      const gear = Math.min(3, Math.floor(q.speed / 4.6)), rev = q.speed < 0.4 ? 0.16 : 0.32 + (q.speed - gear * 4.6) / 4.6 * 0.6; v.motor.frequency.setTargetAtTime((38 + rev * 78) * shift, t, 0.09); v.roar.frequency.setTargetAtTime(130 + rev * 420, t, 0.09); v.motorGain.gain.setTargetAtTime(q.speed < 0.4 ? 0.07 : 0.16 + rev * 0.12, t, 0.15);
    }
    for (const [id, v] of this.cars) if (!seen.has(id)) { this.end(v); this.cars.delete(id); }
  }
  silence() { for (const v of this.cars.values()) this.end(v); this.cars.clear(); }
}
