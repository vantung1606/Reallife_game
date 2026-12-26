/** Every sound is synthesised in the browser, so there are no audio files to download or license. */
import { Music } from './music';
export const savedVolume = () => { const v = Number(localStorage.getItem('realm.volume') ?? 0.6); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6; };
/** Loudness of each kind of sound, on top of the volume of everything. */
export interface Mix { music: number; ambience: number; effects: number }
export function readMix(text: string | null): Mix { let raw: Record<string, unknown> = {}; try { const v: unknown = JSON.parse(text ?? '{}'); if (v && typeof v === 'object') raw = v as Record<string, unknown>; } catch { /* unreadable: everything at full */ } const of = (k: keyof Mix) => { const v = raw[k]; return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1; }; return { music: of('music'), ambience: of('ambience'), effects: of('effects') }; }
export interface Surroundings { night: number; altitude: number; indoors: boolean; /** 0 to 1 */ rain: number; wind: number }
const STRIDE = [1, 0.74, 1.15, 1.55];

export class Sound {
  private context: AudioContext | null = null; private master!: GainNode; private noise!: AudioBuffer; private level = savedVolume(); private walked = 0; private nextBird = 0;
  private beds!: Record<'hum' | 'wind' | 'crickets' | 'room' | 'engine' | 'rain' | 'patter', GainNode>; private engineTone!: BiquadFilterNode; private enginePan!: StereoPannerNode;
  constructor() {
    // Browsers allow sound only after the first press.
    const wake = () => { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); this.start(); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    document.addEventListener('click', e => { if (e.target instanceof Element && e.target.closest('button')) this.click(); });
    document.addEventListener('visibilitychange', () => { if (this.context) void (document.hidden ? this.context.suspend() : this.context.resume()); });
  }
  get volume() { return this.level; }
  set volume(v: number) { this.level = v; localStorage.setItem('realm.volume', String(v)); if (this.context) this.master.gain.setTargetAtTime(v * v, this.context.currentTime, 0.05); }
  private levels = readMix(localStorage.getItem('realm.mix')); private buses!: Record<keyof Mix, GainNode>;
  get mix() { return this.levels; }
  set mix(m: Mix) { this.levels = m; localStorage.setItem('realm.mix', JSON.stringify(m)); if (this.context) for (const k of ['music', 'ambience', 'effects'] as const) this.buses[k].gain.setTargetAtTime(m[k] ** 2, this.context.currentTime, 0.05); }
  get running() { return this.context?.state === 'running'; }

  private start() {
    const c = this.context = new AudioContext(), rate = c.sampleRate; this.master = c.createGain(); this.master.gain.value = this.level * this.level; const limiter = c.createDynamicsCompressor(); this.master.connect(limiter).connect(c.destination); const bus = (k: keyof Mix) => { const g = c.createGain(); g.gain.value = this.levels[k] ** 2; g.connect(this.master); return g; }; this.buses = { music: bus('music'), ambience: bus('ambience'), effects: bus('effects') };
    this.noise = c.createBuffer(1, rate * 4, rate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const chirps = c.createBuffer(2, rate * 3, rate);
    for (let ch = 0; ch < 2; ch++) { const d = chirps.getChannelData(ch); for (const [pitch, period, shift] of ch ? [[4650, 0.75, 0.2], [3900, 1, 0.55]] : [[4400, 0.6, 0], [5100, 1.5, 0.4]]) for (let i = 0; i < d.length; i++) { const t = i / rate, p = (t + shift) % period, pulse = p < 0.24 ? Math.max(0, Math.sin(p / 0.04 * Math.PI * 2 - 1.2)) * Math.sin(p / 0.24 * Math.PI) : 0; d[i] += Math.sin(t * pitch * Math.PI * 2) * pulse * 0.4; } }
    const bed = (buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buffer; s.loop = true; f.type = type; f.frequency.value = frequency; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(this.buses.ambience); s.start(0, Math.random() * 2); return { g, f }; };
    const wind = bed(this.noise, 'bandpass', 420, 0.7), gusts = c.createOscillator(), depth = c.createGain(); gusts.frequency.value = 0.09; depth.gain.value = 170; gusts.connect(depth).connect(wind.f.frequency); gusts.start();
    const engine = bed(this.noise, 'lowpass', 200, 2.2); this.engineTone = engine.f; this.enginePan = c.createStereoPanner(); engine.g.disconnect(); engine.g.connect(this.enginePan).connect(this.buses.ambience);
    const roof = bed(this.noise, 'lowpass', 420, 0.5); this.beds = { rain: bed(this.noise, 'highpass', 1500, 0.3).g, patter: roof.g, engine: engine.g, hum: bed(this.noise, 'lowpass', 150, 0.4).g, wind: wind.g, crickets: bed(chirps, 'highpass', 2500, 0.3).g, room: bed(this.noise, 'bandpass', 240, 1.2).g };
  }
  private band: Music | null = null;
  /** The concert in the park; null when nobody plays. */
  concert(at: { distance: number; pan: number } | null, muffled: boolean) { if (!this.running || (!at && !this.band)) return; this.band ??= new Music(this.context!, this.buses.music, this.noise); this.band.play(at && at.distance, at?.pan ?? 0, muffled); }
  /** Background sounds follow the time of day, the height of the view and whether the player is inside. */
  surround(now: number, s: Surroundings) {
    const c = this.context; if (!c) return; const high = Math.min(1, s.altitude / 250), out = s.indoors ? 0.12 : 1, set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, c.currentTime, 0.6);
    set(this.beds.hum, (0.5 - 0.22 * s.night) * (1 - high * 0.7) * (s.indoors ? 0.35 : 1)); set(this.beds.wind, (0.018 + 0.16 * high + 0.2 * s.wind ** 2) * out); set(this.beds.rain, 0.12 * s.rain * (1 - high) * (s.indoors ? 0.06 : 1)); set(this.beds.patter, 0.3 * s.rain * (1 - high * 0.8) * (s.indoors ? 0.55 : 0.7)); set(this.beds.crickets, 0.05 * s.night * (1 - high) * (1 - Math.min(1, s.rain * 2)) * out); set(this.beds.room, s.indoors ? 0.02 : 0);
    if (now > this.nextBird) { if (this.nextBird && s.night < 0.3 && s.rain < 0.1 && s.wind < 0.7 && !s.indoors && high < 0.4) this.bird(); this.nextBird = now + 1.5 + Math.random() * 6; }
  }
  /** The vehicle passing closest: louder when near, brighter when fast. */
  engine(v: { distance: number; speed: number; pan: number; heavy: boolean } | null, muffled: boolean) { const c = this.context; if (!c) return; const near = v ? Math.max(0, 1 - v.distance / 32) ** 2 : 0, t = c.currentTime; this.beds.engine.gain.setTargetAtTime(near * (0.25 + 0.6 * Math.min(1, (v?.speed ?? 0) / 10)) * (muffled ? 0.15 : 1), t, 0.12); if (v) { this.engineTone.frequency.setTargetAtTime((v.heavy ? 90 : 130) + v.speed * 32, t, 0.15); this.enginePan.pan.setTargetAtTime(v.pan, t, 0.1); } }
  horn(distance: number, pan: number) { const gain = 0.12 * Math.max(0, 1 - distance / 70); for (const f of [415, 523]) { this.tone(f, f, gain, 0.2, 'sawtooth', 0, pan); this.tone(f, f, gain, 0.32, 'sawtooth', 0.28, pan); } }
  /** Counts metres walked and plays a step at each stride. */
  walk(metres: number, pace: number) { if (!pace) { this.walked = 0.6; return; } this.walked += metres / STRIDE[pace]; if (this.walked >= 1) { this.walked %= 1; this.step(0.1 + pace * 0.05, 0); } }
  step(gain: number, pan: number) { this.burst(700 + Math.random() * 500, gain * 1.6, 0.07, pan); this.tone(95 + Math.random() * 25, 55, gain * 0.7, 0.06, 'sine', 0, pan); }
  /** Rolls in some time after the flash; the further away, the duller. */
  thunder(delay: number, muffled: boolean) { const near = Math.max(0.25, 1 - delay / 4) * (muffled ? 0.45 : 1); this.burst(260 * near + 60, 0.9 * near, 0.5, 0, delay); this.burst(130, 1.1 * near, 2.4, Math.random() - 0.5, delay + 0.12); this.burst(85, 0.9 * near, 3.6, Math.random() - 0.5, delay + 0.7); }
  click() { this.tone(900, 620, 0.05, 0.035, 'triangle'); }
  /** The siren of those who come to help, heard for a few seconds and quieter from afar. */
  siren(service: 'police' | 'fire' | 'ambulance', distance: number, pan: number) { const gain = 0.05 * Math.max(0.15, 1 - distance / 120), [low, high, step] = service === 'police' ? [620, 1080, 0.32] : service === 'fire' ? [440, 590, 0.55] : [780, 960, 0.42]; for (let k = 0; k < 8; k++) { const fade = Math.min(1, (k + 1) / 3); this.tone(k % 2 ? high : low, service === 'police' ? (k % 2 ? low : high) : k % 2 ? high : low, gain * fade, step, 'triangle', k * step, pan); } }
  chat() { this.tone(620, 820, 0.07, 0.08, 'sine'); }
  cash() { [1250, 1870, 2490].forEach((f, i) => this.tone(f, f, 0.07, 0.32, 'sine', i * 0.055)); }
  success() { [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.08, 0.22, 'triangle', i * 0.09)); }
  failure() { [310, 235].forEach((f, i) => this.tone(f, f * 0.94, 0.08, 0.18, 'triangle', i * 0.12)); }
  door() { this.burst(420, 0.35, 0.16, 0); this.tone(130, 70, 0.2, 0.14, 'sine', 0.05); this.burst(1800, 0.12, 0.05, 0, 0.12); }

  private bird() { const base = 2300 + Math.random() * 1900, pan = Math.random() * 1.6 - 0.8, count = 2 + Math.floor(Math.random() * 4), gain = 0.012 + Math.random() * 0.022; for (let i = 0; i < count; i++) this.tone(base * (0.92 + Math.random() * 0.2), base * (1.05 + Math.random() * 0.35), gain, 0.06 + Math.random() * 0.07, 'sine', i * (0.1 + Math.random() * 0.05), pan, true); }
  /** A camera's shutter. */ shutter() { this.burst(3800, 0.3, 0.04, 0); this.burst(2400, 0.22, 0.05, 0, 0.09); }
  private out(gain: number, length: number, delay: number, pan: number, around = false) { const c = this.context!, t = c.currentTime + delay, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.008, length / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + length); g.connect(p).connect(around ? this.buses.ambience : this.buses.effects); return { g, t }; }
  private tone(from: number, to: number, gain: number, length: number, type: OscillatorType, delay = 0, pan = 0, around = false) { if (!this.running) return; const { g, t } = this.out(gain, length, delay, pan, around), o = this.context!.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length); o.connect(g); o.start(t); o.stop(t + length + 0.02); }
  private burst(cut: number, gain: number, length: number, pan: number, delay = 0) { if (!this.running) return; const { g, t } = this.out(gain, length, delay, pan), s = this.context!.createBufferSource(), f = this.context!.createBiquadFilter(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = cut; s.connect(f).connect(g); s.start(t, Math.random() * 3); s.stop(t + length + 0.02); }
}
