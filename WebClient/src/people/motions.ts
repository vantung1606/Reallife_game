import type { Mood } from './face';
import type { Puppet, Triple } from './pose';

/** u: how far through the movement, from 0 to 1; t: seconds since it began. */
type Play = (p: Puppet, u: number, t: number) => void;
export interface Motion { loop: boolean; long: number; /** Metres per second at which the feet stand still on the ground. */ speed?: number; /** The face that goes with it when nothing else is felt. */ mood?: Mood; talks?: boolean; play: Play }

const TURN = Math.PI * 2, wave = (u: number, n = 1, shift = 0) => Math.sin(TURN * (u * n + shift)), mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 0, then 1 between two moments, then 0 again. */
const during = (u: number, from: number, to: number, soft = 0.06) => ease(from - soft, from + soft, u) * (1 - ease(to - soft, to + soft, u));
const both = (f: (side: 1 | -1) => void) => { f(1); f(-1); };

// --- what many movements share
/** Standing with the weight on one leg and then on the other. */
function stand(p: Puppet, t: number, { sway = 1, breath = 1 } = {}) {
  const s = Math.sin(t * 0.9 + p.seed * 6) * sway, b = Math.sin(t * 2.1 + p.seed * 9) * breath; p.hips(0.011 * s, -0.004 + 0.0018 * b, 0, 0, 0.03 * s, 0.03 * s); p.spine(-0.02 + 0.022 * b, -0.03 * s, -0.045 * s); p.head(0.02 - 0.015 * b, 0, 0.035 * s); both(k => p.foot(k, 0.002, 0, k > 0 ? 0.008 : -0.006, { yaw: 0.16 - 0.1 * p.girl, knee: 0.15 }));
}
/** Arms that hang beside the clothes; girls hold their hands a little away from the skirt. */
const hang = (p: Puppet, side: number, t: number, more = 0) => { const b = Math.sin(t * 2.1 + p.seed * 9 + side) * 0.02; if (p.girl > 0.5) p.arm(side, 0.02 + b, 0.5 + more + b, 0.22, { curl: 0.12, wrist: [0, 0, 0.42] }); else p.arm(side, 0.06 + b, 0.43 + more + b, 0.3, { curl: 0.42 }); };
/** Sitting: the hips at the height of the seat, the shins hanging down. */
const SEAT = 0.45, sitHeight = (p: Puppet) => SEAT / p.scale + 0.078 - 0.55;
function sit(p: Puppet, t: number, swing = 1) { const b = Math.sin(t * 1.9 + p.seed * 9); p.hips(0, sitHeight(p), -0.02, -0.04); p.spine(0.05 + 0.02 * b, 0, 0); p.head(0.0, 0, 0.03 * Math.sin(t * 0.6)); both(k => p.leg(k, 1.42, 0.10 + 0.06 * (1 - p.girl), 1.36 + 0.1 * swing * Math.sin(t * 2.6 + (k > 0 ? 0 : 2.2) + p.seed * 6), { pitch: 0.25 })); }
const lap = (p: Puppet, side: number, t: number) => p.hand(side, 0.075, 0.655 + 0.003 * Math.sin(t * 1.9), 0.135, { elbow: [0.9, -0.2, -0.6], fingers: [-0.35, -0.25, 1], palm: [0, -1, -0.2], curl: 0.2 });

interface Gait { /** Half the way of a foot on the ground. */ s: number; /** Share of the time that a foot is on the ground. */ duty: number; lift: number; drop: number; bob: number; /** Highest over the standing foot (walking) or between the steps (running). */ run: boolean; lean: number; swing: number; bend: number; twist: number; roll: number; heel?: number; out?: number }
function gait(p: Puppet, u: number, g: Gait) {
  const girl = p.girl, beat = Math.cos(TURN * 2 * u), c = Math.cos(TURN * u), heel = g.heel ?? 0.75;
  p.hips(0.012 * wave(u) * (g.run ? 0.5 : 1), -g.drop + g.bob * (g.run ? beat : -beat), 0, g.lean * 0.4, -g.twist * c, -g.roll * (1 + 0.7 * girl) * wave(u)); p.spine(g.lean * 0.6, g.twist * 1.9 * c, g.roll * 1.5 * wave(u)); p.head(-g.lean * 0.75 + 0.02 * beat, -g.twist * 0.9 * c, -g.roll * 0.5 * wave(u));
  both(k => {
    const f = (u + (k > 0 ? 0 : 0.5)) % 1; let z: number, y = 0, pitch: number;
    if (f < g.duty) { const a = f / g.duty; z = g.s * (1 - 2 * a); pitch = a < 0.22 ? -0.32 * (1 - a / 0.22) * (g.run ? 0.4 : 1) : heel * Math.pow(clamp((a - 0.55) / 0.45), 1.6); }
    else { const w = (f - g.duty) / (1 - g.duty), e = w * w * (3 - 2 * w); z = mix(-g.s, g.s, e) - (g.run ? 0.08 * Math.sin(Math.PI * w) * (1 - w) : 0); y = g.lift * Math.pow(Math.sin(Math.PI * w), 0.9) * (g.run ? 1.35 - 0.6 * w : 1); pitch = mix(heel * 1.15, -0.32 * (g.run ? 0.4 : 1), ease(0.05, 0.95, w)); }
    // The foot rolls over its ball in front and its heel behind.
    const sin = Math.sin(pitch), cos = Math.cos(pitch), up = pitch > 0 ? 0.085 * (cos - 1) + 0.063 * sin : 0.085 * (cos - 1) - 0.05 * sin, on = pitch > 0 ? 0.063 * (1 - cos) + 0.085 * sin : 0.05 * (cos - 1) + 0.085 * sin;
    p.foot(k, -0.018 - 0.014 * girl, y + up, z + on, { pitch, knee: 0.1 - 0.06 * girl, toes: f < g.duty ? -Math.max(0, pitch) : 0 });
    const a = -c * k, out = (g.out ?? 0.42) + 0.1 * girl; p.arm(k, g.swing * a + (g.run ? 0.1 : 0.06), out, g.bend + (g.run ? 0.25 : 0.22) * Math.max(0, a), { inward: g.run ? 0.55 : 0.2, curl: g.run ? 0.75 : 0.35, wrist: girl > 0.5 && !g.run ? [0, 0, 0.4] : undefined });
  });
}
const paced = (g: Gait, speed: number, mood?: Mood): Motion => ({ loop: true, long: 2 * g.s / (g.duty * speed), speed, mood, play: (p, u) => gait(p, u, g) });
/** A hand that explains something in front of the chest. a: 0 at rest, 1 raised. */
const explain = (p: Puppet, side: number, a: number, t: number) => p.hand(side, mix(0.17, 0.2, a), mix(0.67, 0.83, a) + 0.012 * Math.sin(t * 5 + side), mix(0.1, 0.19, a), { elbow: [0.8, -0.6, -0.8], fingers: [mix(0, 0.45, a), mix(-0.3, 0.45, a), 1], palm: [mix(-1, -0.35, a), mix(-0.2, 0.9, a), 0], curl: mix(0.35, 0.12, a) });
const onHip = (p: Puppet, side: number) => p.hand(side, 0.178, 0.668, 0.035, { elbow: [1, -0.1, -0.55], fingers: [-0.55, -0.35, 0.75], palm: [-0.8, -0.3, -0.5], curl: 0.35 });

export const MOTIONS: Record<string, Motion> = {
  idle: { loop: true, long: 14, play: (p, _, t) => { stand(p, t); both(k => hang(p, k, t)); } },
  /** Looks around, rises on the toes, hands behind the back. */
  idle2: { loop: true, long: 9, play: (p, u, t) => {
    stand(p, t, { sway: 0.6 }); const left = during(u, 0.08, 0.3), right = during(u, 0.38, 0.58), up = during(u, 0.7, 0.82, 0.05) * 0.03; p.head(0.03 - 0.1 * right, 0.46 * left - 0.42 * right, 0.1 * left - 0.13 * right); if (up > 0.001) { p.hips(0, up - 0.004, 0.004); p.spine(-0.05, 0, 0); both(k => p.foot(k, 0, up, 0.01, { pitch: up * 14, toes: -up * 14 })); }
    both(k => p.hand(k, 0.045, 0.665, -0.155, { elbow: [1, 0, -0.4], fingers: [-1, -0.3, -0.1], palm: [0, 0, -1], curl: 0.3 }));
  } },
  walk: paced({ s: 0.185, duty: 0.52, lift: 0.055, drop: 0.026, bob: 0.011, run: false, lean: 0.05, swing: 0.55, bend: 0.32, twist: 0.13, roll: 0.045 }, 1.4), stroll: paced({ s: 0.14, duty: 0.56, lift: 0.04, drop: 0.018, bob: 0.008, run: false, lean: 0.02, swing: 0.36, bend: 0.26, twist: 0.09, roll: 0.04 }, 0.9),
  jog: paced({ s: 0.25, duty: 0.36, lift: 0.11, drop: 0.045, bob: 0.024, run: true, lean: 0.16, swing: 0.85, bend: 1.45, twist: 0.17, roll: 0.03, out: 0.5 }, 3.3), sprint: paced({ s: 0.3, duty: 0.29, lift: 0.15, drop: 0.055, bob: 0.028, run: true, lean: 0.3, swing: 1.1, bend: 1.55, twist: 0.2, roll: 0.03, heel: 0.95, out: 0.5 }, 5.6, 'focused'),
  /** In the air; the game lifts the body itself. */
  jump: { loop: false, long: 0.62, mood: 'happy', play: (p, u) => { const tuck = Math.sin(Math.PI * clamp(u * 1.05)), push = 1 - ease(0, 0.18, u); p.hips(0, -0.05 * push, 0, 0.06 * tuck); p.spine(0.12 * push - 0.06 * tuck, 0, 0); p.head(-0.1 * tuck, 0, 0); both(k => { p.leg(k, 0.25 + 0.75 * tuck * (k > 0 ? 1 : 0.55), 0.12, 0.35 + 1.15 * tuck, { pitch: 0.45 * tuck }); p.arm(k, 0.5 * tuck, 0.6 + 1.25 * ease(0, 0.35, u) * (1 - 0.5 * ease(0.6, 1, u)), 0.35, { curl: 0.1 }); }); } },
  land: { loop: false, long: 0.22, play: (p, u) => { const low = Math.sin(Math.PI * clamp(u * 0.95 + 0.05)) * 0.075; p.hips(0, -low, -0.01, low * 1.6); p.spine(low * 2.6, 0, 0); p.head(-low * 2.4, 0, 0); both(k => { p.foot(k, 0.012, 0, 0, { yaw: 0.16, knee: 0.3 }); p.arm(k, 0.15, 0.95 - 0.4 * u, 0.4, { curl: 0.2 }); }); } },
  sit: { loop: true, long: 13, play: (p, _, t) => { sit(p, t); both(k => lap(p, k, t)); } },
  sitTalk: { loop: true, long: 7, talks: true, mood: 'happy', play: (p, u, t) => { sit(p, t, 0.6); p.head(0.03 * Math.sin(t * 2.3), 0.12 * wave(u), 0.06 * wave(u, 2)); lap(p, 1, t); explain(p, -1, during(u, 0.1, 0.45) + during(u, 0.6, 0.9), t); } },
  drive: { loop: true, long: 9, play: (p, u, t) => { p.hips(0, sitHeight(p), 0, 0); p.spine(0.02, 0, 0); p.head(0.02, 0.14 * during(u, 0.3, 0.4) - 0.14 * during(u, 0.65, 0.75), 0); both(k => { p.leg(k, 1.4, 0.12, 0.75 + 0.08 * k * Math.sin(t * 0.7), { pitch: -0.2 }); p.hand(k, 0.1, 0.8 + 0.01 * k * Math.sin(t * 0.9), 0.24, { elbow: [0.7, -1, -0.4], fingers: [-0.25, 0.75, 0.6], palm: [-0.8, -0.1, 0.5], curl: 0.85 }); }); } },
  /** On the ground, hugging the knees. */
  /** On the back in a bed; whoever draws it lays the whole body down. */
  lie: { loop: true, long: 4.4, mood: 'asleep', play: (p, u) => { const b = wave(u); p.spine(0.012 * b, 0, 0); p.head(0.06, 0, 0.1); both(k => { p.foot(k, -0.004, 0, 0.01, { pitch: 0.55, knee: 0.1 }); p.hand(k, 0.062, 0.7, 0.152 + 0.004 * b, { elbow: [1, -0.25, -0.35], fingers: [-1, 0.15, 0.25], palm: [0, 0, -1], curl: 0.2 }); }); } },
  groundSit: { loop: true, long: 8, mood: 'tired', play: (p, u, t) => { const b = Math.sin(t * 2.2); p.hips(0, -0.452, -0.1, -0.12); p.spine(0.34 + 0.02 * b, 0, 0); p.head(-0.05 + 0.02 * b, 0.22 * wave(u), 0.05 * wave(u, 2)); both(k => { p.foot(k, -0.05, 0, 0.13, { knee: 0.12 }); p.hand(k, 0.035, 0.2, 0.235, { on: 'ground', elbow: [1, 0.1, -0.2], fingers: [-1, -0.1, 0.1], palm: [0, 0, -1], curl: 0.3 }); }); } },
  sleep: { loop: true, long: 4.4, mood: 'asleep', play: (p, u) => { const b = wave(u), nod = ease(0.25, 0.75, u) - ease(0.86, 0.98, u); p.hips(0, -0.452, -0.1, -0.1); p.spine(0.42 + 0.03 * b, 0, 0.03); p.head(0.16 + 0.14 * nod, 0.05, 0.16 + 0.05 * nod); both(k => { p.foot(k, -0.05, 0, 0.13, { knee: 0.12 }); p.hand(k, 0.03, 0.215, 0.23, { on: 'ground', elbow: [1, 0.1, -0.2], fingers: [-1, -0.1, 0.1], palm: [0, 0, -1], curl: 0.3 }); }); } },
  talk: { loop: true, long: 8, talks: true, play: (p, u, t) => { stand(p, t); p.head(0.03 + 0.05 * Math.sin(t * 3.1) * during(u, 0.1, 0.8), 0.12 * wave(u), 0.07 * wave(u, 2, 0.1)); explain(p, -1, during(u, 0.06, 0.4) + during(u, 0.62, 0.92), t); explain(p, 1, during(u, 0.2, 0.55) + 0.6 * during(u, 0.7, 0.92), t + 1); } },
  listen: { loop: true, long: 6, play: (p, u, t) => { stand(p, t); const nod = during(u, 0.2, 0.38) + during(u, 0.66, 0.84); p.head(0.04 + 0.12 * nod * Math.abs(Math.sin(t * 6)), 0, 0.12 * wave(u, 1, 0.1)); both(k => p.hand(k, 0.028, 0.7, 0.175, { elbow: [1, -0.3, -0.5], fingers: [-0.85, -0.3, 0.3], palm: [0, -0.3, -1], curl: 0.35 })); } },
  wave: { loop: true, long: 1.5, mood: 'happy', play: (p, u, t) => { const s = wave(u, 2); stand(p, t, { sway: 0.4 }); p.spine(-0.03, 0.05, 0.07); p.head(-0.02, 0.05, 0.14 + 0.03 * s); hang(p, 1, t, 0.12); p.hand(-1, 0.3 + 0.022 * s, 1.0, 0.075, { elbow: [0.7, -1, -0.2], fingers: [0.18 + 0.42 * s, 1, 0.05], palm: [0, 0.05, 1], curl: 0.02 }); } },
  celebrate: { loop: true, long: 0.95, mood: 'laugh', play: (p, u) => { const air = clamp((u - 0.28) / 0.5), up = u > 0.28 && u < 0.78 ? 0.17 * 4 * air * (1 - air) : 0, low = 0.06 * (during(u, 0.1, 0.2, 0.09) + during(u, 0.86, 0.9, 0.08)), fly = up / 0.17; p.hips(0, up - low, 0, low * 1.5); p.spine(-0.1 * fly + low * 2, 0, 0.05 * wave(u)); p.head(-0.12 * fly, 0, 0.08 * wave(u)); both(k => { p.foot(k, 0.02 + 0.05 * fly, up + 0.02 * fly, -0.05 * fly, { pitch: 0.6 * fly, knee: 0.35, yaw: 0.2 }); p.hand(k, 0.29 + 0.02 * wave(u, 2), mix(0.9, 1.05, fly), 0.07, { elbow: [1, -0.7, -0.2], fingers: [0.35, 1, 0.05], palm: [-0.1, 0.1, 1], curl: mix(0.6, 0.05, fly) }); }); } },
  clap: { loop: true, long: 0.62, mood: 'happy', play: (p, u, t) => { const open = 0.5 + 0.5 * Math.cos(TURN * u); stand(p, t, { sway: 0.5 }); p.hips(0, -0.012 + 0.008 * open, 0); p.spine(-0.02, 0, 0); p.head(0.02 * open, 0, 0.09 * Math.sin(t * 2.5)); both(k => { p.foot(k, 0, 0, 0, { yaw: 0.14 }); p.hand(k, 0.018 + 0.085 * open, 0.84, 0.205, { elbow: [1, -0.5, -0.4], fingers: [-0.12, 0.75, 0.65], palm: [-1, 0, 0], curl: 0.02 }); }); } },
  nod: { loop: true, long: 1.6, mood: 'happy', play: (p, u, t) => { stand(p, t, { sway: 0.5 }); const n = Math.max(0, Math.sin(TURN * u * 2)) * (1 - ease(0.7, 0.95, u)); p.head(0.3 * n - 0.03, 0, 0); p.spine(0.05 * n, 0, 0); both(k => hang(p, k, t)); } },
  /** Eight beats: side steps with rolling hands, then hands in the air. */
  dance: { loop: true, long: 4, mood: 'laugh', play: (p, u) => {
    const beat = u * 8, i = Math.floor(beat), f = beat - i, side = i % 2 ? -1 : 1, bounce = Math.abs(Math.sin(Math.PI * beat)), go = Math.cos(Math.PI * beat), up = ease(0.46, 0.54, u) * (1 - ease(0.96, 1, u));
    p.hips(0.045 * go, -0.035 + 0.026 * bounce, 0, 0, 0.12 * go, -0.09 * go); p.spine(0.03, -0.16 * go, 0.14 * go); p.head(0.05 * bounce - 0.03, 0, 0.13 * go); both(k => { const free = k === side ? Math.sin(Math.PI * f) : 0; p.foot(k, 0.035, 0.045 * free, 0.01, { pitch: 0.35 * free, yaw: 0.18, knee: 0.35 }); });
    both(k => { const a = TURN * (beat * 0.5 + (k > 0 ? 0 : 0.5)), roll: Triple = [0.05, 0.82 + 0.035 * Math.sin(a), 0.19 + 0.035 * Math.cos(a)], high: Triple = [0.285 + 0.03 * go * k, 1.0 + 0.02 * bounce, 0.06]; p.hand(k, mix(roll[0], high[0], up), mix(roll[1], high[1], up), mix(roll[2], high[2], up) + 0.06 * Math.sin(Math.PI * up), { elbow: [1, -0.6, -0.4], fingers: [mix(-0.9, 0.3 + 0.35 * go * k, up), mix(0.15, 1, up), mix(0.2, 0.05, up)], palm: [0, mix(-0.3, 0.05, up), mix(-1, 1, up)], curl: mix(0.75, 0.05, up) }); });
  } },
  phone: { loop: true, long: 9, talks: true, play: (p, u, t) => { stand(p, t); p.head(0.04, 0.14 * wave(u), -0.12); p.hand(-1, 0.232, 1.02, 0.105, { elbow: [0.6, -1, 0.1], fingers: [-0.05, 1, -0.25], palm: [-1, 0, -0.35], curl: 0.45 }); if (during(u, 0.3, 0.7) > 0) explain(p, 1, during(u, 0.36, 0.64), t); else hang(p, 1, t); } },
  texting: { loop: true, long: 5, mood: 'focused', play: (p, _, t) => { stand(p, t, { sway: 0.7 }); p.head(0.3, 0, 0.04); both(k => p.hand(k, 0.038, 0.815 + 0.002 * Math.sin(t * 9 + k), 0.2, { elbow: [0.7, -1, -0.4], fingers: [-0.5, 0.45, 0.75], palm: [-0.3, 0.7, -0.6], curl: 0.55 })); } },
  carry: { loop: true, long: 8, play: (p, _, t) => { stand(p, t, { sway: 0.5 }); p.spine(-0.08, 0, 0); both(k => p.hand(k, 0.1, 0.72, 0.205, { elbow: [0.6, -0.9, -0.7], fingers: [-0.3, 0.05, 1], palm: [-0.35, 1, 0], curl: 0.35 })); } },
  use: { loop: true, long: 2.6, mood: 'focused', play: (p, u, t) => { const go = during(u, 0.2, 0.72, 0.14); stand(p, t, { sway: 0.3 }); p.spine(0.08 * go, 0.16 * go, 0); p.head(0.08, -0.05, 0); hang(p, 1, t); p.hand(-1, mix(0.16, 0.05, go), mix(0.74, 0.86, go), mix(0.14, 0.27, go) + 0.008 * Math.sin(t * 16) * go, { elbow: [0.5, -1, -0.5], fingers: [0, 0.2, 1], palm: [0, -1, 0.25], curl: 0.3 }); } },
  openDoor: { loop: false, long: 1.1, play: (p, u, t) => { const go = ease(0, 0.35, u) - ease(0.75, 1, u), pull = ease(0.4, 0.7, u); stand(p, t, { sway: 0 }); p.spine(0.1 * go - 0.12 * pull * go, 0.2 * go, 0); hang(p, 1, t); p.hand(-1, 0.09, mix(0.68, 0.8, go), mix(0.1, 0.27, go) - 0.09 * pull * go, { elbow: [0.6, -0.8, -0.6], fingers: [0, 0, 1], palm: [-1, 0, 0], curl: 0.8 }); } },
  /** A bowl in the left hand, a spoon in the right. */
  eat: { loop: true, long: 2.6, mood: 'happy', play: (p, u, t) => { const up = during(u, 0.3, 0.55, 0.16); stand(p, t, { sway: 0.4 }); p.head(0.12 - 0.02 * up + 0.025 * Math.sin(t * 11) * (1 - up), 0, 0); p.hand(1, 0.055, 0.8, 0.19, { elbow: [0.8, -1, -0.4], fingers: [-0.9, 0.1, 0.45], palm: [0, 1, -0.1], curl: 0.45 }); p.hand(-1, mix(0.0, 0.035, up), mix(0.85, 0.975, up), mix(0.2, 0.225, up), { elbow: [1, mix(-0.7, -0.4, up), -0.3], fingers: [-0.75, mix(-0.2, 0.35, up), 0.4], palm: [0, -0.5, -1], curl: 0.7 }); } },
  fix: { loop: true, long: 1.8, mood: 'focused', play: (p, u, t) => { p.hips(0, -0.018, -0.02, 0.1); p.spine(0.2 + 0.02 * wave(u), 0.03 * wave(u), 0); p.head(0.14, 0.05 * wave(u, 1, 0.3), 0); both(k => { p.foot(k, 0.012, 0, k > 0 ? 0.03 : -0.02, { yaw: 0.15, knee: 0.25 }); p.hand(k, 0.055 + 0.03 * wave(u, 1, k > 0 ? 0 : 0.5), 0.76 + 0.02 * wave(u, 2, k > 0 ? 0.25 : 0), 0.235 + 0.018 * wave(u, 1, 0.25), { elbow: [0.9, -0.6, -0.5], fingers: [-0.4, -0.35, 0.9], palm: [-0.4, -1, 0], curl: 0.55 }); }); void t; } },
  /** Throws a line: the rod over the right shoulder, then down towards the water. The rod itself follows the same clock (`swing` in fishing/view.ts). */
  cast: { loop: false, long: 1.1, mood: 'focused', play: (p, _, t) => {
    const back = ease(0, 0.32, t) * (1 - ease(0.38, 0.54, t)), out = ease(0.38, 0.54, t) * (1 - ease(0.66, 1.08, t)), home = 1 - Math.max(back, out);
    p.hips(-0.01 * back, -0.012 - 0.016 * out, -0.03 * back + 0.045 * out, 0.03 * out, -0.3 * back + 0.16 * out); p.spine(-0.1 * back + 0.2 * out + 0.02, -0.28 * back + 0.24 * out, 0.05 * back); p.head(0.02 - 0.06 * out, 0.32 * back - 0.22 * out, 0); p.foot(1, 0.02, 0, 0.075, { yaw: 0.14, knee: 0.18 }); p.foot(-1, 0.03, 0.028 * out, -0.065, { yaw: 0.4, knee: 0.2, pitch: 0.42 * out, toes: -0.42 * out });
    p.hand(-1, 0.045 * home + 0.27 * back + 0.09 * out, 0.745 * home + 0.99 * back + 0.86 * out, 0.225 * home + 0.045 * back + 0.29 * out, { elbow: [0.9, -0.7, -0.5], fingers: [-0.35 * home, 0.25 + 0.75 * back, 0.9 - 1.1 * back], palm: [-0.9, 0.1, -0.2], curl: 0.92 });
    p.hand(1, 0.02 * home + 0.3 * back + 0.27 * out, 0.665 * home + 0.82 * back + 0.72 * out, 0.12 * home + 0.12 * back - 0.05 * out, { elbow: [1, -0.5, -0.4], fingers: [-0.5 * home + 0.4 * (1 - home), 0.2, 0.8], palm: [-0.6 * home, -home * 0.2 - (1 - home), -0.5 * home], curl: 0.3 + 0.6 * home });
  } },
  /** Holds a rod with both hands and watches the float. */
  fishing: { loop: true, long: 9, mood: 'focused', play: (p, u, t) => { stand(p, t, { sway: 0.55 }); const b = Math.sin(t * 2.1 + p.seed * 9) * 0.004, peek = during(u, 0.42, 0.56); p.spine(0.03 + 0.05 * peek, 0.03 * wave(u), 0); p.head(0.13 - 0.05 * peek, 0.1 * wave(u), 0.08 * wave(u, 2)); p.hand(-1, 0.045, 0.745 + b, 0.225, { elbow: [0.9, -0.8, -0.5], fingers: [-0.35, 0.25, 0.9], palm: [-0.9, 0.1, -0.2], curl: 0.92 }); p.hand(1, 0.02, 0.665 + b, 0.12, { elbow: [1, -0.5, -0.5], fingers: [-0.7, 0.1, 0.6], palm: [-0.4, -0.2, -0.8], curl: 0.9 }); } },
  /** Leans back against a fish while the left hand cranks. */
  reel: { loop: true, long: 0.62, mood: 'focused', play: (p, u, t) => {
    const tug = 0.5 + 0.5 * Math.sin(t * 4.3), a = TURN * u; p.hips(0.006 * Math.sin(t * 9), -0.035 - 0.01 * tug, -0.045 - 0.012 * tug, -0.08); p.spine(-0.1 - 0.06 * tug, 0.05 * Math.sin(t * 2.1), 0.03 * Math.sin(t * 3.7)); p.head(0.16 + 0.05 * tug, 0, 0.05 * Math.sin(t * 2.6)); p.foot(1, 0.035, 0, 0.085, { yaw: 0.18, knee: 0.22 }); p.foot(-1, 0.045, 0, -0.05, { yaw: 0.42, knee: 0.3 });
    p.hand(-1, 0.05, 0.79 + 0.015 * tug, 0.175, { elbow: [0.9, -0.7, -0.5], fingers: [-0.35, 0.45, 0.8], palm: [-0.9, 0.1, -0.2], curl: 0.95 }); p.hand(1, 0.075, 0.795 + 0.05 * Math.sin(a), 0.255 + 0.05 * Math.cos(a), { elbow: [1, -0.6, -0.4], fingers: [-0.9, 0, 0.35], palm: [-0.2, -0.6, -0.7], curl: 0.8 });
  } },
  /** Holds up what was caught. */
  showfish: { loop: false, long: 60, mood: 'laugh', play: (p, _, t) => { const joy = Math.max(0, 1 - t / 1.1), hop = 0.05 * Math.abs(Math.sin(t * 8)) * joy, b = Math.sin(t * 2.6); stand(p, t, { sway: 0.7 }); p.hips(0.01 * b, hop - 0.008, 0); p.spine(-0.09, 0, 0.03 * b); p.head(-0.02, 0, 0.1 * b); if (hop > 0.004) both(k => p.foot(k, 0.01, hop, 0, { pitch: hop * 8, knee: 0.2 })); both(k => p.hand(k, 0.115, 0.67 + 0.01 * b, 0.225, { elbow: [0.9, -0.8, -0.6], fingers: [-0.45, 0.15, 0.9], palm: [-0.2, 1, -0.1], curl: 0.28 })); } },
  write: { loop: true, long: 3, mood: 'focused', play: (p, u, t) => { stand(p, t, { sway: 0.4 }); p.head(0.27, 0.03, 0.04); p.hand(1, 0.05, 0.81, 0.195, { elbow: [0.8, -1, -0.4], fingers: [-0.9, 0.15, 0.4], palm: [0, 1, -0.2], curl: 0.4 }); p.hand(-1, -0.01 + 0.022 * wave(u, 1), 0.855 + 0.006 * Math.sin(t * 13), 0.2 + 0.005 * Math.sin(t * 17), { elbow: [1, -0.6, -0.3], fingers: [-0.6, -0.45, 0.6], palm: [-0.4, -0.8, -0.4], curl: 0.65 }); } },
  /** A finger at the chin, the other hand under the elbow. */
  confused: { loop: true, long: 5, mood: 'sad', play: (p, u, t) => { stand(p, t, { sway: 0.6 }); p.spine(0.03, 0.08 * wave(u), 0.04); p.head(-0.03, 0.3 * wave(u), 0.17 + 0.04 * wave(u, 2)); p.hand(-1, 0.055, 0.945, 0.2, { elbow: [0.5, -1, 0], fingers: [-0.35, 0.95, 0.15], palm: [-0.2, 0.2, -1], curl: 0.55 }); p.hand(1, -0.045, 0.77, 0.185, { elbow: [1, -0.4, -0.4], fingers: [-1, 0, 0.2], palm: [0, 0.4, -1], curl: 0.3 }); } },
  angry: { loop: true, long: 2.4, mood: 'angry', play: (p, u, t) => { const stamp = during(u, 0.1, 0.2, 0.05) + during(u, 0.35, 0.45, 0.05); p.hips(0.012 * stamp, -0.012, 0); p.spine(0.13, 0.04 * wave(u, 2), 0); p.head(0.02, 0.1 * wave(u, 3) * ease(0.5, 0.6, u), 0); p.foot(1, 0.015, 0, 0.01, { yaw: 0.2 }); p.foot(-1, 0.015, 0.06 * stamp, 0.02 * stamp, { yaw: 0.2, pitch: -0.2 * stamp, knee: 0.2 }); both(k => onHip(p, k)); void t; } },
  /** Arms crossed, shaking the head. */
  refuse: { loop: true, long: 2.8, mood: 'angry', play: (p, u, t) => { stand(p, t, { sway: 0.3 }); p.spine(-0.04, 0, 0); p.head(0.02, 0.3 * wave(u, 2) * during(u, 0.1, 0.75, 0.08), 0); both(k => p.hand(k, -0.055, 0.785 + 0.022 * k, 0.17 + 0.026 * k, { elbow: [1, -0.5, -0.1], fingers: [-1, 0.12, -0.1], palm: [0, 0.1, -1], curl: 0.3 })); } }
};
