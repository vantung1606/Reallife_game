/** The band's song, played note by note in the browser, so there is no recording to license. Everybody hears the same bar, because it follows the clock. */
const BEAT = 60 / 104 / 2, AHEAD = 0.6, CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], TUNE = [76, 0, 74, 72, 0, 72, 74, 0, 76, 0, 79, 76, 74, 0, 72, 0, 69, 0, 72, 74, 76, 0, 74, 72, 74, 0, 71, 0, 67, 0, 69, 71], pitch = (n: number) => 440 * 2 ** ((n - 69) / 12);

export class Music {
  private readonly out: GainNode; private readonly tone: BiquadFilterNode; private readonly side: StereoPannerNode; private next = 0; private loud = 0; private told = -1;
  constructor(private readonly context: AudioContext, to: AudioNode, private readonly noise: AudioBuffer) {
    this.out = context.createGain(); this.out.gain.value = 0; this.tone = context.createBiquadFilter(); this.tone.type = 'lowpass'; this.side = context.createStereoPanner(); this.out.connect(this.tone).connect(this.side).connect(to);
  }
  /** distance in metres, or null when nobody plays. Call every frame. */
  play(distance: number | null, pan: number, muffled: boolean) {
    const c = this.context, t = c.currentTime; this.loud = distance === null ? 0 : Math.max(0, 1 - distance / 95) ** 2 * (muffled ? 0.35 : 1);
    if (t - this.told > 0.1) { this.told = t; this.out.gain.setTargetAtTime(this.loud * 0.5, t, 0.3); this.tone.frequency.setTargetAtTime(muffled ? 420 : 9000 - Math.min(75, distance ?? 75) * 95, t, 0.3); this.side.pan.setTargetAtTime(pan, t, 0.15); }
    if (this.loud < 0.002) { this.next = 0; return; }
    const wall = Date.now() / 1000 - t; if (!this.next) this.next = Math.ceil((t + wall) / BEAT);
    // After a pause of the page the missed notes are left out.
    if (this.next * BEAT - wall < t - 0.1) this.next = Math.ceil((t + wall) / BEAT); while (this.next * BEAT - wall < t + AHEAD) { this.step(this.next, Math.max(t, this.next * BEAT - wall)); this.next++; }
  }
  private step(n: number, at: number) {
    const k = n % 128, bar = Math.floor(k / 8) % 4, beat = k % 8, chord = CHORDS[bar], part = Math.floor(k / 32);
    if (beat === 0 || beat === 5) this.drum(at, 120, 42, 0.5, 0.18); if (beat === 4) this.hiss(at, 1700, 0.22, 0.14); this.hiss(at, 7500, beat % 2 ? 0.035 : 0.06, 0.04);
    if (beat % 2 === 0) this.note(at, pitch(chord[0] - 24 + (beat === 6 ? 7 : 0)), 0.3, BEAT * 1.7, 'triangle'); if ([0, 3, 6].includes(beat)) for (const c of chord) this.note(at, pitch(c), 0.055, BEAT * 1.6, 'sawtooth');
    const tune = part === 2 ? 0 : TUNE[(k + (part === 3 ? 16 : 0)) % 32]; if (tune) { this.note(at, pitch(tune), 0.12, BEAT * 1.9, 'triangle'); this.note(at, pitch(tune) * 1.004, 0.05, BEAT * 1.9, 'square'); } if (part === 2) this.note(at, pitch(chord[beat % 3] + 12), 0.07, BEAT * 0.9, 'triangle');
  }
  private envelope(at: number, gain: number, length: number) { const g = this.context.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + length); g.connect(this.out); return g; }
  private note(at: number, f: number, gain: number, length: number, type: OscillatorType) { const o = this.context.createOscillator(); o.type = type; o.frequency.value = f; o.connect(this.envelope(at, gain, length)); o.start(at); o.stop(at + length + 0.02); }
  private drum(at: number, from: number, to: number, gain: number, length: number) { const o = this.context.createOscillator(); o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + length * 0.6); o.connect(this.envelope(at, gain, length)); o.start(at); o.stop(at + length + 0.02); }
  private hiss(at: number, cut: number, gain: number, length: number) { const s = this.context.createBufferSource(), f = this.context.createBiquadFilter(); s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = cut; s.connect(f).connect(this.envelope(at, gain, length)); s.start(at, Math.random() * 3); s.stop(at + length + 0.02); }
}
