import { clamp, during, ease, gait, hang, mix, MOTIONS, stand, wave, both, type Motion } from '../people/motions';
import type { Puppet } from '../people/pose';

// They look along +z, with their left at +x.
/** Two hands around a ball in front of the chest. */
const hug = (p: Puppet, y = 0.76, z = 0.2) => both(k => p.hand(k, 0.098, y, z, { elbow: [0.9, -0.7, -0.5], fingers: [-0.45, 0.2, 0.85], palm: [-0.9, 0.1, 0.3], curl: 0.3 }));
/** The seconds of a kick: the leg is all the way back, and the foot is at the ball. The game waits at the first until it knows when the second will be. */
export const KICK = { back: 0.12, hit: 0.2 } as const;
/** One kick: how far the leg swings, and how high it ends. side: the kicking leg, 1 left, -1 right. */
function kick(p: Puppet, side: 1 | -1, t: number, { back, through, twist, lean, end }: { back: number; through: number; twist: number; lean: number; end: number }) {
  // The other foot goes beside the ball, the leg swings back, comes through, and runs out after the ball has gone.
  const o = -side, b = ease(0, KICK.back, t) * (1 - ease(KICK.back, KICK.hit, t)), f = ease(KICK.back + 0.01, KICK.hit + 0.08, t) * (1 - ease(end * 0.72, end, t)), on = Math.min(1, b + f), over = ease(KICK.back, KICK.hit, t) * (1 - ease(end * 0.6, end, t));
  p.hips(0.02 * o * on, -0.035 - 0.012 * b, 0.05 * over, 0.05 * b - 0.05 * f, twist * o * (b * 0.8 - f)); p.spine(lean * over + 0.05 * b, twist * o * (f * 1.5 - b), 0.06 * o * on); p.head(0.18 * on, twist * 0.4 * o * (b - f), 0);
  p.foot(o, 0.012, 0, 0.1 * ease(0, KICK.back, t) * (1 - ease(end * 0.6, end, t)), { yaw: 0.14, knee: 0.3 }); p.leg(side, -back * b + through * f + 0.12 * (1 - on), 0.08 + 0.05 * f, 0.2 + 1.35 * b + 0.05 * f, { pitch: 0.55 * f + 0.4 * b });
  // The arms balance: the one opposite goes forward when the leg goes back.
  p.arm(o, 0.9 * b - 0.75 * f, 0.62 + 0.35 * on, 0.5, { curl: 0.35 }); p.arm(side, -0.55 * b + 0.55 * f, 0.7 + 0.25 * f, 0.55, { curl: 0.35 });
}
const SHOT = { back: 1.0, through: 1.25, twist: 0.38, lean: 0.16, end: 0.56 }, PASS = { back: 0.55, through: 0.72, twist: 0.22, lean: 0.07, end: 0.46 };
const once = (long: number, mood: Motion['mood'], play: Motion['play']): Motion => ({ loop: false, long, mood, play });
/** A leap to the side, stretched out, that ends on the ground. side: 1 to the own left. */
const dive = (side: 1 | -1) => once(0.62, 'focused', (p, _, t) => {
  const go = ease(0, 0.2, t), down = ease(0.26, 0.56, t), squat = ease(0, 0.06, t) * (1 - ease(0.06, 0.16, t)); p.hips(0.05 * side * go, 0.13 * Math.sin(Math.PI * clamp(t / 0.5)) - 0.08 * squat - 0.405 * down, 0, 0.05, 0.25 * side * go, -side * mix(0, 1.38, ease(0.03, 0.36, t))); p.spine(-0.06 * go, 0, -0.1 * side * go); p.head(-0.05, 0, -0.18 * side * go);
  p.arm(side, 2.45 * go, 0.42, 0.12, { curl: 0.06 }); p.arm(-side, 2.3 * go, 0.12, 0.25, { curl: 0.06 }); p.leg(side, 0.12 * go + 0.5 * squat, 0.05, 0.25 * go + squat, { pitch: 0.5 * go }); p.leg(-side, -0.2 * go + 0.4 * squat, 0.38 * go, 0.75 * go + 0.4 * squat, { pitch: 0.6 * go });
});

/** Everything that happens on a football pitch and nowhere else. Lengths follow the times in Backend/src/Realm.Domain/Football. */
export const FOOTBALL: Record<string, Motion> = {
  shoot: once(SHOT.end, 'focused', (p, _, t) => kick(p, -1, t, SHOT)), shootL: once(SHOT.end, 'focused', (p, _, t) => kick(p, 1, t, SHOT)),
  pass: once(PASS.end, 'focused', (p, _, t) => kick(p, -1, t, PASS)), passL: once(PASS.end, 'focused', (p, _, t) => kick(p, 1, t, PASS)),
  /** Up, back, and forward with the forehead. */
  header: once(0.5, 'focused', (p, u, t) => {
    const up = Math.sin(Math.PI * clamp(u * 1.05)), back = ease(0, 0.12, t) * (1 - ease(0.12, 0.2, t)), nod = ease(0.13, 0.2, t) * (1 - ease(0.3, 0.46, t)); p.hips(0, 0.2 * up - 0.03 * (1 - up), 0, -0.12 * back); p.spine(-0.42 * back + 0.4 * nod, 0, 0); p.head(-0.3 * back + 0.35 * nod, 0, 0); both(k => { p.leg(k, -0.25 * up + 0.12, 0.12, 0.25 + 0.95 * up, { pitch: 0.6 * up }); p.arm(k, 0.75 * back - 0.35 * nod + 0.1, 0.9, 0.9, { curl: 0.7 }); });
  }),
  /** On the hip with the right leg stretched out in front. */
  slide: once(0.6, 'focused', (p, _, t) => {
    const go = ease(0, 0.17, t); p.hips(-0.03 * go, -0.415 * go, -0.1 * go, -0.42 * go, 0.3 * go, 0.2 * go); p.spine(-0.12 * go, -0.2 * go, -0.18 * go); p.head(0.32 * go, 0, 0.05); p.leg(-1, mix(0.3, 1.12, go), 0.12, 0.1, { pitch: -0.15 }); p.leg(1, mix(0.1, 0.92, go), 0.45 * go, mix(0.3, 1.9, go), { pitch: 0.5 * go });
    p.hand(1, mix(0.3, 0.33, go), mix(0.7, 0.62, go), mix(0, -0.13, go), { elbow: [0.5, -0.2, -1], curl: 0.15 }); p.arm(-1, 0.5 * go, 1.25 * go + 0.4, 0.5, { curl: 0.3 });
  }),
  diveLeft: dive(1), diveRight: dive(-1),
  /** From the ground back on the feet. */
  getup: once(0.46, 'focused', (p, u) => {
    const up = ease(0.1, 1, u), push = Math.sin(Math.PI * clamp(u * 1.1)); p.hips(0, mix(-0.38, -0.02, up), mix(-0.06, 0, up), mix(0.1, 0.05, up) + 0.35 * push); p.spine(0.5 * push + 0.1, 0, 0); p.head(-0.35 * push, 0, 0); p.foot(1, 0.03, 0, 0.1 * (1 - up), { knee: 0.4 }); p.foot(-1, 0.03, 0.02 * push, -0.17 * (1 - up), { knee: 0.45, pitch: 0.7 * (1 - up), toes: -0.7 * (1 - up) });
    both(k => p.hand(k, 0.23, mix(0.17, 0.62, up), mix(0.24, 0.1, up), { on: 'ground', elbow: [0.9, 0.2, -0.6], fingers: [0.2, -0.3 + 0.1 * up, 0.9], palm: [0, -1, -0.2], curl: 0.1 }));
  }),
  /** Tripped: flat on the seat, rubbing the leg, and up again. */
  fallen: once(0.95, 'sad', (p, u, t) => {
    const up = ease(0.62, 1, u), shake = Math.sin(t * 22) * 0.03 * (1 - up); p.hips(0, mix(-0.44, -0.02, up), mix(-0.12, 0, up), mix(-0.32, 0.1, up)); p.spine(mix(0.3, 0.12, up), shake, 0); p.head(mix(0.02, 0, up), shake * 3, 0.1 * (1 - up)); p.leg(-1, mix(1.5, 0.1, up), 0.25, mix(1.25, 0.2, up)); p.leg(1, mix(1.35, 0.1, up), 0.3, mix(0.25, 0.2, up), { pitch: -0.2 * (1 - up) }); both(k => p.hand(k, k > 0 ? -0.03 : 0.1, mix(0.62, 0.7, up), mix(0.3, 0.12, up), { elbow: [0.9, -0.3, -0.5], curl: 0.45 }));
  }),
  /** The inside of the foot takes the ball out of the air. */
  trap: once(0.3, 'focused', (p, u) => { const a = Math.sin(Math.PI * clamp(u)); p.hips(0.02 * a, -0.03, -0.01, 0); p.spine(0.08, 0.1 * a, 0); p.head(0.2, 0, 0); p.foot(1, 0.01, 0, -0.01, { knee: 0.3, yaw: 0.15 }); p.leg(-1, 0.55 * a + 0.1, 0.12, 0.7 * a + 0.2, { pitch: -0.25 * a }); both(k => p.arm(k, 0.15, 0.75, 0.6, { curl: 0.35 })); }),
  /** A long quick step that pokes the ball away. */
  tackle: once(0.36, 'focused', (p, u) => { const a = Math.sin(Math.PI * clamp(u * 1.05)); p.hips(0, -0.07 * a, 0.08 * a, 0.1 * a, 0.2 * a); p.spine(0.16 * a, -0.2 * a, 0); p.head(0.12 * a, 0, 0); p.foot(1, 0.03, 0, -0.09 * a, { knee: 0.3, pitch: 0.45 * a, toes: -0.45 * a }); p.leg(-1, 0.95 * a + 0.1, 0.12, 0.35 * a + 0.15, { pitch: -0.2 * a }); p.arm(1, 0.7 * a, 0.7, 0.6, { curl: 0.4 }); p.arm(-1, -0.6 * a, 0.8, 0.5, { curl: 0.4 }); }),
  /** The shoulder drops to one side, the feet go to the other. */
  feint: once(0.46, 'focused', (p, u) => { const a = Math.sin(Math.PI * 2 * clamp(u)), b = Math.sin(Math.PI * clamp(u)); p.hips(0.075 * a, -0.055 * b, 0, 0.08 * b, 0.35 * a, -0.16 * a); p.spine(0.12 * b, 0.35 * a, -0.28 * a); p.head(0.05, -0.3 * a, 0.12 * a); p.foot(1, 0.05 * b, 0.05 * Math.max(0, -a), 0.04 * a, { knee: 0.4 }); p.foot(-1, 0.05 * b, 0.05 * Math.max(0, a), -0.04 * a, { knee: 0.4 }); both(k => p.arm(k, 0.2 * a * k, 0.85, 0.7, { curl: 0.35 })); }),
  /** The keeper waits on bent knees, hands ready. */
  guard: { loop: true, long: 1.1, mood: 'focused', play: (p, u) => { const b = wave(u), c = Math.abs(wave(u, 1)); p.hips(0.018 * b, -0.075 + 0.02 * c, -0.03, 0.16); p.spine(0.16, 0, 0); p.head(-0.2, 0, 0); both(k => { p.foot(k, 0.055, 0.012 * Math.max(0, b * k), 0, { yaw: 0.22, knee: 0.5 }); p.hand(k, 0.24, 0.79 + 0.012 * b * k, 0.17, { elbow: [0.9, -0.9, -0.4], fingers: [0.25, 0.85, 0.5], palm: [-0.35, 0, 1], curl: 0.08 }); }); } },
  holdBall: { loop: true, long: 6, mood: 'focused', play: (p, u, t) => { stand(p, t, { sway: 0.5 }); p.head(0, 0.35 * wave(u), 0); hug(p); } },
  holdRun: { ...MOTIONS.jog, play: (p, u) => { gait(p, u, JOG); hug(p); } },
  /** The keeper bowls the ball out with the right arm. */
  throwBall: once(0.44, 'focused', (p, _, t) => { const b = ease(0, 0.12, t) * (1 - ease(0.13, 0.22, t)), f = ease(0.14, 0.24, t) * (1 - ease(0.32, 0.44, t)); p.hips(0, -0.03, 0.03 * f, 0.05 * f, -0.35 * b + 0.3 * f); p.spine(-0.08 * b + 0.25 * f, -0.45 * b + 0.4 * f, 0); p.head(0, 0.4 * b - 0.3 * f, 0); p.foot(1, 0.02, 0, 0.09, { knee: 0.3 }); p.foot(-1, 0.02, 0, -0.08, { knee: 0.25, pitch: 0.4 * f, toes: -0.4 * f }); p.arm(-1, mix(0.4, -0.9, b) + 2.0 * f, 0.55 + 0.3 * b, 0.35, { curl: 0.2 }); p.arm(1, 0.8 * b, 0.65, 0.4); }),
  /** Arms wide like wings, a run for joy. */
  cheerRun: { ...MOTIONS.jog, mood: 'laugh', play: (p, u, t) => { gait(p, u, JOG); const tilt = 0.22 * Math.sin(t * 3.4); p.spine(-0.06, 0, tilt); both(k => p.arm(k, 0.12, 1.5 + tilt * k, 0.12, { curl: 0.05 })); } },
  cheerJump: MOTIONS.celebrate,
  /** Both hands on the head, looking at the ground. */
  dismay: { loop: true, long: 4, mood: 'sad', play: (p, u, t) => { stand(p, t, { sway: 0.6 }); p.hips(0, -0.02, -0.01, 0.06); p.spine(0.2, 0, 0); p.head(0.24, 0.12 * wave(u), 0); both(k => hang(p, k, t, -0.12)); } },
  /** Bends down, touches the toes; warms up beside the pitch. */
  stretch: { loop: true, long: 5.2, mood: 'focused', play: (p, u, t) => { const down = during(u, 0.12, 0.42, 0.1), side = during(u, 0.6, 0.9, 0.08) * Math.sin(t * 2.4); p.hips(0, -0.01, -0.03 * down, 0.3 * down); p.spine(0.75 * down, 0, 0.3 * side); p.head(0.1 * down, 0, 0.1 * side); both(k => { p.foot(k, 0.045, 0, 0, { yaw: 0.2, knee: 0.15 }); if (down > 0.01 && u < 0.52) p.arm(k, 0.25 + 0.75 * down, 0.35, 0.15, { curl: 0.1 }); else p.arm(k, 0.1, 0.5 + 0.5 * during(u, 0.6, 0.9, 0.08), 1.5, { inward: 0.7 }); }); } },
  juggle: { loop: true, long: 0.72, mood: 'happy', play: (p, u) => { const a = Math.max(0, Math.sin(Math.PI * 2 * u)); p.hips(0.02, -0.02, 0); p.spine(0.05, 0.08 * a, 0); p.head(0.24, 0, 0); p.foot(1, 0.01, 0, 0, { knee: 0.25, yaw: 0.15 }); p.leg(-1, 0.25 + 0.72 * a, 0.1, 0.5 + 0.35 * a, { pitch: -0.3 }); both(k => p.arm(k, 0.12 * k * a, 0.8, 0.55, { curl: 0.3 })); } }
};
/** The run of motions.ts, for legs under other arms. */
const JOG = { s: 0.25, duty: 0.36, lift: 0.11, drop: 0.045, bob: 0.024, run: true, lean: 0.12, swing: 0.85, bend: 1.45, twist: 0.13, roll: 0.03, out: 0.5 };
Object.assign(MOTIONS, FOOTBALL);
