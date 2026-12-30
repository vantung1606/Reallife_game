/** Every sound is synthesised in the browser, so there are no audio files to download or license. */
import { Club, Music } from './music';
import { Speaker } from './speaker';
/** Small speakers need more to be heard in a room. */
const USUAL = () => (matchMedia('(pointer: coarse)').matches ? 0.85 : 0.6);
export const savedVolume = (usual = USUAL()) => { const v = Number(localStorage.getItem('realm.volume') ?? usual); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : usual; };
/** Loudness of each kind of sound, on top of the volume of everything. */
export interface Mix { music: number; ambience: number; effects: number }
export function readMix(text: string | null): Mix { let raw: Record<string, unknown> = {}; try { const v: unknown = JSON.parse(text ?? '{}'); if (v && typeof v === 'object') raw = v as Record<string, unknown>; } catch { /* unreadable: everything at full */ } const of = (k: keyof Mix) => { const v = raw[k]; return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1; }; return { music: of('music'), ambience: of('ambience'), effects: of('effects') }; }
export interface Surroundings { night: number; altitude: number; indoors: boolean; /** 0 to 1 */ rain: number; wind: number; /** How close the sea and running water are, 0 to 1. */ sea: number; stream: number }
const STRIDE = [1, 0.74, 1.15, 1.55];
/** What each kind of sound is raised by, so that steps, buttons and bells stand clearly above the murmur of the city, even from the small speaker of a phone. */
const RAISED: Mix = { music: 1, ambience: 1, effects: 3.4 };

export class Sound {
  private readonly speaker = new Speaker(c => this.build(c)); private master!: GainNode; private noise!: AudioBuffer; private level = savedVolume(); private walked = 0; private nextBird = 0;
  private beds!: Record<'hum' | 'wind' | 'crickets' | 'room' | 'engine' | 'rain' | 'patter' | 'sea' | 'stream' | 'crowd', GainNode>; private readonly loud = new Map<AudioParam, number>(); private told = 0; private engineTone!: BiquadFilterNode; private enginePan!: StereoPannerNode;
  constructor() {
    document.addEventListener('click', e => { if (e.target instanceof Element && e.target.closest('button')) { const b = e.target.closest('button')!; this.click(b.matches('.shut, .close, [aria-label^="Đóng"]') ? 'close' : b.getAttribute('role') === 'tab' || b.getAttribute('role') === 'radio' ? 'tab' : b.matches('.primary') ? 'main' : 'tap'); } });
  }
  /** Null until the browser lets the page be heard. */
  private get context() { return this.speaker.live; }
  get volume() { return this.level; }
  set volume(v: number) { this.level = v; localStorage.setItem('realm.volume', String(v)); if (this.context) this.master.gain.setTargetAtTime(v * v, this.context.currentTime, 0.05); else if (this.master) this.master.gain.value = v * v; }
  private levels = readMix(localStorage.getItem('realm.mix')); private buses!: Record<keyof Mix, GainNode>;
  get mix() { return this.levels; }
  set mix(m: Mix) { this.levels = m; localStorage.setItem('realm.mix', JSON.stringify(m)); if (this.buses) for (const k of ['music', 'ambience', 'effects'] as const) this.buses[k].gain.setTargetAtTime(m[k] ** 2 * RAISED[k], this.context?.currentTime ?? 0, 0.05); }
  /** Whether the player can hear anything now. */
  get running() { return !!this.context; }

  private build(c: AudioContext) {
    this.band = this.club = null; this.loud.clear(); const rate = c.sampleRate; this.master = c.createGain(); this.master.gain.value = this.level * this.level; const limiter = c.createDynamicsCompressor(); this.master.connect(limiter).connect(c.destination); const bus = (k: keyof Mix) => { const g = c.createGain(); g.gain.value = this.levels[k] ** 2 * RAISED[k]; g.connect(this.master); return g; }; this.buses = { music: bus('music'), ambience: bus('ambience'), effects: bus('effects') };
    this.noise = c.createBuffer(1, rate * 4, rate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // Crickets need no more than sixteen thousand samples a second, and a phone is quicker with them.
    const slow = 16000, chirps = c.createBuffer(2, slow * 3, slow);
    for (let ch = 0; ch < 2; ch++) { const d = chirps.getChannelData(ch); for (const [pitch, period, shift] of ch ? [[4650, 0.75, 0.2], [3900, 1, 0.55]] : [[4400, 0.6, 0], [5100, 1.5, 0.4]]) for (let i = 0; i < d.length; i++) { const t = i / slow, p = (t + shift) % period, pulse = p < 0.24 ? Math.max(0, Math.sin(p / 0.04 * Math.PI * 2 - 1.2)) * Math.sin(p / 0.24 * Math.PI) : 0; d[i] += Math.sin(t * pitch * Math.PI * 2) * pulse * 0.4; } }
    const bed = (buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buffer; s.loop = true; f.type = type; f.frequency.value = frequency; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(this.buses.ambience); s.start(0, Math.random() * 2); return { g, f }; };
    const wind = bed(this.noise, 'bandpass', 420, 0.7), gusts = c.createOscillator(), depth = c.createGain(); gusts.frequency.value = 0.09; depth.gain.value = 170; gusts.connect(depth).connect(wind.f.frequency); gusts.start();
    const engine = bed(this.noise, 'lowpass', 200, 2.2); this.engineTone = engine.f; this.enginePan = c.createStereoPanner(); engine.g.disconnect(); engine.g.connect(this.enginePan).connect(this.buses.ambience);
    const roof = bed(this.noise, 'lowpass', 420, 0.5); this.beds = { rain: bed(this.noise, 'highpass', 1500, 0.3).g, patter: roof.g, engine: engine.g, hum: bed(this.noise, 'bandpass', 230, 0.35).g, ...this.waters(bed, c), wind: wind.g, crowd: this.people(bed, c), crickets: bed(chirps, 'highpass', 2500, 0.3).g, room: bed(this.noise, 'bandpass', 240, 1.2).g };
  }
  /** Waves that come and go, and water that runs over stones. */
  private waters(bed: (buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number) => { g: GainNode; f: BiquadFilterNode }, c: AudioContext) {
    const sea = bed(this.noise, 'bandpass', 560, 0.45), stream = bed(this.noise, 'bandpass', 1150, 0.9), swell = c.createGain(), sway = (rate: number, to: AudioParam, depth: number) => { const o = c.createOscillator(), d = c.createGain(); o.frequency.value = rate; d.gain.value = depth; o.connect(d).connect(to); o.start(); };
    swell.gain.value = 0.6; sea.g.disconnect(); sea.g.connect(swell).connect(this.buses.ambience); sway(0.115, swell.gain, 0.3); sway(0.071, swell.gain, 0.16); sway(0.115, sea.f.frequency, 190); sway(2.3, stream.f.frequency, 170); sway(5.1, stream.f.frequency, 120); return { sea: sea.g, stream: stream.g };
  }
  /** Many voices at once: a murmur that swells and falls. */
  private people(bed: (buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number) => { g: GainNode; f: BiquadFilterNode }, c: AudioContext) {
    const low = bed(this.noise, 'bandpass', 620, 1.1), swell = c.createGain(); swell.gain.value = 0.75; low.g.disconnect(); low.g.connect(swell).connect(this.buses.ambience); for (const [rate, to, depth] of [[0.31, swell.gain, 0.2], [0.83, swell.gain, 0.1], [0.47, low.f.frequency, 130], [1.9, low.f.frequency, 60]] as const) { const o = c.createOscillator(), d = c.createGain(); o.frequency.value = rate; d.gain.value = depth; o.connect(d).connect(to); o.start(); } return low.g;
  }
  /** For the voices of racing cars, which are a thing of their own. Null until the browser lets the page be heard. */
  get booth(): { context: AudioContext; out: AudioNode; noise: AudioBuffer } | null { const c = this.context; return c ? { context: c, out: this.buses.effects, noise: this.noise } : null; }
  /** A card on the cloth; loud 0 to 1. */ card(loud: number) { this.burst(1900, 0.32 * loud, 0.05, 0); this.burst(5200, 0.12 * loud, 0.03, 0); this.tone(170, 110, 0.12 * loud, 0.05, 'sine'); }
  // --- football
  /** How loud the people around a pitch are, 0 to 1. */ crowd(level: number) { if (this.context) this.ease(this.beds.crowd.gain, level * 0.42, 0.25); }
  /** A foot against a ball. */ kick(gain: number, pan: number) { if (gain < 0.02) return; this.tone(190, 62, 0.42 * gain, 0.11, 'sine', 0, pan); this.burst(1500 + 1800 * gain, 0.5 * gain, 0.045, pan); }
  bounce(gain: number, pan: number) { if (gain < 0.02) return; this.tone(150, 80, 0.2 * gain, 0.09, 'sine', 0, pan); this.burst(700, 0.22 * gain, 0.05, pan); }
  /** The ball against a metal tube that rings. */ post(gain: number, pan: number) { if (gain < 0.02) return; for (const [f, g, l] of [[523, 0.22, 0.9], [1174, 0.13, 0.6], [2093, 0.07, 0.35]] as const) this.tone(f, f * 0.997, g * gain, l, 'sine', 0, pan); this.burst(3200, 0.4 * gain, 0.04, pan); }
  net(gain: number, pan: number) { if (gain < 0.02) return; this.burst(4200, 0.32 * gain, 0.3, pan); this.burst(1900, 0.2 * gain, 0.42, pan, 0.06); }
  /** Wire mesh that rattles. */ fence(gain: number, pan: number) { if (gain < 0.02) return; for (let k = 0; k < 4; k++) { this.burst(5200 - k * 600, 0.2 * gain * (1 - k * 0.2), 0.06, pan, k * 0.045); this.tone(1320 + k * 170, 1250, 0.03 * gain, 0.09, 'triangle', k * 0.04, pan); } }
  slide(gain: number) { if (gain < 0.02) return; this.burst(2600, 0.3 * gain, 0.42, 0); }
  turfStep(gain: number, pan: number) { this.burst(1300 + Math.random() * 900, gain, 0.055, pan); this.tone(130 + Math.random() * 30, 80, gain * 0.3, 0.05, 'sine', 0, pan); }
  /** A pea whistle: two close notes that tremble. */
  whistle(gain: number, how: 'start' | 'short' | 'foul' | 'goal' | 'end') { if (gain < 0.03) return; const blow = (at: number, long: number) => { for (let t = 0; t < long; t += 0.035) for (const f of [2350, 2480]) this.tone(f + (Math.round(t / 0.035) % 2) * 130, f, 0.045 * gain, 0.05, 'square', at + t); }; if (how === 'short') blow(0, 0.14); else if (how === 'start') blow(0, 0.4); else if (how === 'foul') blow(0, 0.3); else if (how === 'goal') blow(0, 0.7); else { blow(0, 0.25); blow(0.4, 0.25); blow(0.8, 0.9); } }
  /** Joy all around: voices that rise, and hands. */
  cheer(gain: number) { if (gain < 0.03) return; this.burst(1500, 0.5 * gain, 2.6, -0.4); this.burst(2300, 0.32 * gain, 2.1, 0.4, 0.12); for (let k = 0; k < 9; k++) { const f = 300 + Math.random() * 330, at = Math.random() * 0.35; this.tone(f, f * (1.25 + Math.random() * 0.3), 0.028 * gain, 0.9 + Math.random() * 0.8, 'sawtooth', at, Math.random() * 1.6 - 0.8); } for (let k = 0; k < 26; k++) this.burst(2800, 0.1 * gain, 0.03, Math.random() * 1.6 - 0.8, 0.5 + Math.random() * 1.9); }
  /** Everybody holds their breath. */ gasp(gain: number) { if (gain < 0.03) return; for (let k = 0; k < 6; k++) { const f = 330 + Math.random() * 160; this.tone(f, f * 0.72, 0.03 * gain, 0.7 + Math.random() * 0.3, 'sawtooth', Math.random() * 0.08, Math.random() * 1.6 - 0.8); } this.burst(1100, 0.24 * gain, 0.8, 0); }
  /** Moves a loudness or a pitch somewhere softly. Told only what changes: thousands of orders that say nothing new make phones stumble. */
  private ease(p: AudioParam, v: number, pace: number) { const old = this.loud.get(p); if (old !== undefined && Math.abs(old - v) <= Math.abs(old) * 0.02 + 0.0004) return; this.loud.set(p, v); p.setTargetAtTime(v, this.context!.currentTime, pace); }
  private band: Music | null = null;
  /** The concert in the park; null when nobody plays. */
  concert(at: { distance: number; pan: number } | null, muffled: boolean) { if (!this.running || (!at && !this.band)) return; this.band ??= new Music(this.context!, this.buses.music, this.noise); this.band.play(at && at.distance, at?.pan ?? 0, muffled); }
  private club: Club | null = null;
  /** The DJ of the bar; null when too far away. */
  dj(at: { distance: number; pan: number } | null, muffled: boolean) { if (!this.running || (!at && !this.club)) return; this.club ??= new Club(this.context!, this.buses.music, this.noise); this.club.play(at && at.distance, at?.pan ?? 0, muffled); }
  /** Background sounds follow the time of day, the height of the view and whether the player is inside. */
  surround(now: number, s: Surroundings) {
    this.speaker.watch(now); if (!this.context || now - this.told < 0.15) return; this.told = now; const high = Math.min(1, s.altitude / 250), out = s.indoors ? 0.12 : 1, set = (g: GainNode, v: number) => this.ease(g.gain, v, 0.6);
    set(this.beds.sea, 0.28 * s.sea * (1 + s.wind * 0.6) * (1 - high) * out); set(this.beds.stream, 0.18 * s.stream * (1 - high) * out);
    set(this.beds.hum, (0.1 - 0.045 * s.night) * (1 - high * 0.7) * (s.indoors ? 0.35 : 1)); set(this.beds.wind, (0.018 + 0.16 * high + 0.2 * s.wind ** 2) * out); set(this.beds.rain, 0.07 * s.rain * (1 - high) * (s.indoors ? 0.06 : 1)); set(this.beds.patter, 0.3 * s.rain * (1 - high * 0.8) * (s.indoors ? 0.55 : 0.7)); set(this.beds.crickets, 0.2 * s.night * (1 - high) * (1 - Math.min(1, s.rain * 2)) * out); set(this.beds.room, s.indoors ? 0.1 : 0);
    if (now > this.nextBird) { if (this.nextBird && s.night < 0.3 && s.rain < 0.1 && s.wind < 0.7 && !s.indoors && high < 0.4) this.bird(); this.nextBird = now + 1.5 + Math.random() * 6; }
  }
  /** The vehicle passing closest: louder when near, brighter when fast. */
  engine(v: { distance: number; speed: number; pan: number; heavy: boolean } | null, muffled: boolean) { if (!this.context) return; const near = v ? Math.max(0, 1 - v.distance / 32) ** 2 : 0; this.ease(this.beds.engine.gain, near * (0.3 + 0.65 * Math.min(1, (v?.speed ?? 0) / 10)) * (muffled ? 0.15 : 1), 0.12); if (v && near > 0) { this.ease(this.engineTone.frequency, (v.heavy ? 120 : 180) + v.speed * 38, 0.15); this.ease(this.enginePan.pan, v.pan, 0.1); } }
  horn(distance: number, pan: number) { const gain = 0.08 * Math.max(0, 1 - distance / 70); for (const f of [415, 523]) { this.tone(f, f, gain, 0.2, 'sawtooth', 0, pan); this.tone(f, f, gain, 0.32, 'sawtooth', 0.28, pan); } }
  /** Crisp double-ring brass bicycle bell. */
  bell(distance: number, pan: number) { const gain = 0.14 * Math.max(0, 1 - distance / 42); if (gain < 0.005) return; for (const at of [0, 0.14]) { this.tone(2480, 2465, gain, 0.55, 'sine', at, pan); this.tone(4960, 4930, gain * 0.45, 0.38, 'sine', at, pan); this.tone(7420, 7380, gain * 0.2, 0.22, 'sine', at, pan); } }
  /** A rod that cuts the air. */ whoosh() { this.burst(2600, 0.16, 0.26, 0.1); this.burst(900, 0.12, 0.2, 0, 0.05); }
  /** Something falls into the water, or beats it. size: 1 for a fish. */
  splash(size: number, distance: number, pan: number) { const near = Math.max(0, 1 - distance / 34) ** 1.5 * size; if (near < 0.02) return; this.tone(420, 130, 0.11 * near, 0.09, 'sine', 0, pan); this.burst(1500, 0.2 * near, 0.22 + 0.14 * size, pan, 0.02); this.tone(260, 620, 0.07 * near, 0.07, 'sine', 0.09, pan); }
  /** The bell on the rod. */ bite() { for (const [f, d] of [[1320, 0], [1760, 0.09], [1320, 0.2], [1760, 0.29]] as const) this.tone(f, f, 0.13, 0.16, 'triangle', d); }
  /** One click of the reel, higher when the line is tight. */ ratchet(k: number) { this.tone(1500 + 900 * k, 900, 0.05 + 0.04 * k, 0.026, 'square'); }
  snap() { this.burst(5200, 0.3, 0.05, 0); this.tone(1400, 160, 0.16, 0.2, 'sawtooth', 0.01); }
  /** Counts metres walked and plays a step at each stride. */
  walk(metres: number, pace: number) { if (!pace) { this.walked = 0.6; return; } this.walked += metres / STRIDE[pace]; if (this.walked >= 1) { this.walked %= 1; this.step(0.1 + pace * 0.05, 0); } }
  private foot = 0;
  /** Soft slippers: a small wooden tap that goes up and down like a tune, with hardly any grit. */
  step(gain: number, pan: number) { const n = [1, 1.19, 1.06, 1.33][this.foot = (this.foot + 1) % 4] * (0.98 + Math.random() * 0.04); this.tone(560 * n, 330 * n, gain * 0.5, 0.055, 'sine', 0, pan); this.tone(1120 * n, 760 * n, gain * 0.14, 0.035, 'triangle', 0, pan); this.burst(700, gain * 0.55, 0.035, pan); }
  /** Off the ground: a small spring, up and away. */ hop() { this.tone(300, 880, 0.12, 0.16, 'sine'); this.tone(600, 1500, 0.045, 0.14, 'triangle', 0.03); this.tone(1318, 1568, 0.04, 0.12, 'sine', 0.13); }
  /** Down again on soft soles. */ landing() { this.tone(330, 150, 0.12, 0.09, 'sine'); this.burst(600, 0.14, 0.06, 0); this.tone(880, 1046, 0.03, 0.07, 'sine', 0.06); }
  /** A present is opened: a run of bells and glitter. */ fanfare() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { this.tone(f, f, 0.075, 0.4, 'triangle', i * 0.07); this.tone(f * 2, f * 2, 0.025, 0.3, 'sine', i * 0.07 + 0.02); }); for (let k = 0; k < 9; k++) this.tone(2100 + Math.random() * 1800, 2600 + Math.random() * 1800, 0.018, 0.16, 'sine', 0.45 + k * 0.07, Math.random() * 1.4 - 0.7); }
  /** Rolls in some time after the flash; the further away, the duller. */
  thunder(delay: number, muffled: boolean) { const near = Math.max(0.25, 1 - delay / 4) * (muffled ? 0.45 : 1); this.burst(260 * near + 60, 0.9 * near, 0.5, 0, delay); this.burst(130, 1.1 * near, 2.4, Math.random() - 0.5, delay + 0.12); this.burst(85, 0.9 * near, 3.6, Math.random() - 0.5, delay + 0.7); }
  /** Strings that meet a shuttle; hard: 0 to 1. */
  shuttle(hard: number, distance: number, pan: number) { const gain = (0.06 + 0.16 * hard) * Math.max(0, 1 - distance / 40); if (gain < 0.004) return; this.tone(520 + 420 * hard, 210, gain, 0.05 + 0.03 * hard, 'triangle', 0, pan); this.burst(1900 + 2600 * hard, gain * 1.5, 0.05 + 0.05 * hard, pan); }
  /** A bubble that pops: higher for a tab, deeper for closing, fuller for the main button of a page. */
  click(kind: 'tap' | 'tab' | 'close' | 'main' = 'tap') { if (kind === 'close') { this.tone(780, 420, 0.1, 0.09, 'sine'); return; } if (kind === 'tab') { this.tone(720, 1080, 0.085, 0.06, 'sine'); return; } this.tone(480, 1020, 0.11, 0.065, 'sine'); this.tone(1500, 2100, 0.03, 0.04, 'triangle', 0.035); if (kind === 'main') this.tone(1318, 1318, 0.05, 0.16, 'sine', 0.07); }
  /** The siren of those who come to help, heard for a few seconds and quieter from afar. */
  siren(service: 'police' | 'fire' | 'ambulance', distance: number, pan: number) { const gain = 0.075 * Math.max(0.15, 1 - distance / 120), [low, high, step] = service === 'police' ? [620, 1080, 0.32] : service === 'fire' ? [440, 590, 0.55] : [780, 960, 0.42]; for (let k = 0; k < 8; k++) { const fade = Math.min(1, (k + 1) / 3); this.tone(k % 2 ? high : low, service === 'police' ? (k % 2 ? low : high) : k % 2 ? high : low, gain * fade, step, 'triangle', k * step, pan); } }
  chat() { this.tone(620, 820, 0.09, 0.08, 'sine'); this.tone(930, 1230, 0.05, 0.1, 'sine', 0.06); }
  cash() { [1250, 1870, 2490].forEach((f, i) => this.tone(f, f, 0.07, 0.32, 'sine', i * 0.055)); }
  success() { [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.08, 0.22, 'triangle', i * 0.09)); }
  failure() { [310, 235].forEach((f, i) => this.tone(f, f * 0.94, 0.08, 0.18, 'triangle', i * 0.12)); }
  door() { this.burst(480, 0.3, 0.16, 0); this.tone(140, 80, 0.12, 0.14, 'sine', 0.05); this.burst(2200, 0.24, 0.06, 0, 0.12); }

  private bird() { const base = 2300 + Math.random() * 1900, pan = Math.random() * 1.6 - 0.8, count = 2 + Math.floor(Math.random() * 4), gain = 0.03 + Math.random() * 0.04; for (let i = 0; i < count; i++) this.tone(base * (0.92 + Math.random() * 0.2), base * (1.05 + Math.random() * 0.35), gain, 0.06 + Math.random() * 0.07, 'sine', i * (0.1 + Math.random() * 0.05), pan, true); }
  /** A camera's shutter. */ shutter() { this.burst(3800, 0.3, 0.04, 0); this.burst(2400, 0.22, 0.05, 0, 0.09); }
  private out(gain: number, length: number, delay: number, pan: number, around = false) { const c = this.context!, t = c.currentTime + delay, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.008, length / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + length); g.connect(p).connect(around ? this.buses.ambience : this.buses.effects); return { g, t }; }
  private tone(from: number, to: number, gain: number, length: number, type: OscillatorType, delay = 0, pan = 0, around = false) { if (!this.running) return; const { g, t } = this.out(gain, length, delay, pan, around), o = this.context!.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length); o.connect(g); o.start(t); o.stop(t + length + 0.02); }
  private burst(cut: number, gain: number, length: number, pan: number, delay = 0) { if (!this.running) return; const { g, t } = this.out(gain, length, delay, pan), s = this.context!.createBufferSource(), f = this.context!.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = cut; s.connect(f).connect(g); s.start(t, Math.random() * 3); s.stop(t + length + 0.02); }
}
