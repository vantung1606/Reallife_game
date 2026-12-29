import { Vector3 } from 'three';
import { BIKE_FIT } from '../world/bicycle';
import type { RideRig } from '../world/moto';
import type { Character } from './character';
import type { Puppet } from './pose';

export interface RiderInput {
  rig: RideRig;
  speed: number;
  steer: number;
  crank: number;
  braking: boolean;
  /** 0..1 blend when mounting/dismounting; 1 = fully seated. */
  blend?: number;
  /** Behind the rider, as a passenger. */
  back?: boolean;
}

const REST_HIP = { y: 0.58, z: 0.008 };
const REST_FOOT = { x: 0.118, y: 0.085, z: -0.018 };
const GRIP_L = new Vector3();
const GRIP_R = new Vector3();
const PEDAL = new Vector3();

/**
 * Exact procedural IK pose for a Chibi character riding an Urban Sport Bicycle.
 * Seats hips firmly on the saddle, locks both hands onto the steered handlebar grips,
 * drives legs along the 180°-opposed crank circle, and plants the left foot flat on
 * the road when stopped.
 */
export function poseBicycleRider(body: Character, p: Puppet, input: RiderInput) {
  if (input.back) return posePillion(body, p, input);
  const { rig, speed, steer, crank, braking } = input;
  const sc = body.size;
  const sx = sc.x || 1, sy = sc.y || 1, sz = sc.z || 1;
  const absV = Math.abs(speed);
  const stopped = absV < 0.28;
  const pedalEnergy = Math.min(1, absV / 4.5);

  // Subtle hip sway when actively pedaling; slight shift back under braking
  const swayX = stopped ? 0 : Math.sin(crank) * 0.008 * pedalEnergy;
  const bobY = stopped ? -0.01 : Math.abs(Math.cos(crank)) * 0.006 * pedalEnergy;
  const brakeShift = braking ? -0.018 : 0;

  // Saddle top is at (0, 0.515, -0.145); hips rest high enough for athletic knee clearance & clean skirt fit
  const hipY = (BIKE_FIT.saddle[1] + 0.074 + bobY) / sy - REST_HIP.y;
  const hipZ = (BIKE_FIT.saddle[2] + 0.008 + brakeShift) / sz - REST_HIP.z;
  const hipX = swayX / sx;

  // Sporty forward lean; opens up slightly when stopped, tucks slightly at speed
  const torsoLean = stopped ? 0.30 : braking ? 0.28 : 0.42 + pedalEnergy * 0.08;
  const torsoYaw = -steer * 0.16;
  const torsoRoll = -steer * 0.08 * pedalEnergy;

  p.hips(hipX, hipY, hipZ, 0.08, 0, swayX * 1.4);
  p.spine(torsoLean, torsoYaw, torsoRoll);
  // Head stays level looking down the road and glances slightly into turns
  p.head(-torsoLean * 0.85 - 0.04, -steer * 0.42, -torsoRoll * 0.5);

  // Both hands locked cleanly onto the exact steered rubber handlebar grips (wrist behind palm so fingers wrap bar!)
  rig.gripWorld(1, GRIP_L);
  rig.gripWorld(-1, GRIP_R);

  for (const side of [1, -1] as const) {
    const g = side > 0 ? GRIP_L : GRIP_R;
    p.hand(side, ((g.x - side * 0.008) * side) / sx, (g.y + 0.014) / sy, (g.z - 0.008) / sz, {
      on: 'ground',
      elbow: [0.58, -0.26, -0.82],
      fingers: [-0.22, -0.86, 0.46],
      palm: [-0.08, -0.82, -0.56],
      curl: 1.0,
    });
  }

  // Feet: when stopped, plant left foot firmly on the road and keep right foot on ready pedal
  for (const side of [1, -1] as const) {
    if (stopped && side === 1) {
      const targetX = 0.225 / sx;
      const targetY = 0.082 / sy; // ankle height so flat shoe sole rests cleanly on y = 0
      const targetZ = -0.10 / sz;
      p.foot(side, targetX - REST_FOOT.x, targetY - REST_FOOT.y, targetZ - REST_FOOT.z, {
        pitch: 0.0,
        yaw: 0.2,
        knee: 0.30,
        toes: 0.0,
      });
      continue;
    }

    rig.pedalLocal(side, PEDAL);
    // While stopped, hold right pedal nicely near 2 o'clock push-off ready position
    const pY = stopped ? BIKE_FIT.bb[1] + 0.04 : PEDAL.y;
    const pZ = stopped ? BIKE_FIT.bb[2] + 0.115 : PEDAL.z;
    const phase = crank + (side > 0 ? Math.PI : 0);
    // Ball of foot sits flat on pedal grip pins
    const ankleX = (PEDAL.x * side + 0.014) / sx;
    const ankleY = (pY + 0.072) / sy;
    const ankleZ = (pZ - 0.032) / sz;
    const footPitch = stopped ? 0.05 : 0.08 + Math.sin(phase) * 0.1;
    p.foot(side, ankleX - REST_FOOT.x, ankleY - REST_FOOT.y, ankleZ - REST_FOOT.z, {
      pitch: footPitch,
      yaw: 0.06,
      knee: 0.22,
      toes: Math.max(-0.06, -footPitch * 0.35),
    });
  }
}

/** On the back seat of a motorbike: upright, hands at the rider's waist, feet on the pegs. */
function posePillion(body: Character, p: Puppet, { steer, braking }: RiderInput) {
  const s = body.size, sx = s.x || 1, sy = s.y || 1, sz = s.z || 1; p.hips(0, 0.6 / sy - REST_HIP.y, -0.42 / sz - REST_HIP.z, 0.06, 0, 0); p.spine(braking ? 0.2 : 0.1, -steer * 0.1, 0); p.head(-0.08, -steer * 0.3, 0);
  for (const side of [1, -1] as const) { p.hand(side, 0.125 / sx, 0.68 / sy, -0.2 / sz, { on: 'ground', elbow: [0.7, -0.4, -0.6], fingers: [-0.3, -0.3, 0.9], palm: [-1, 0, 0.1], curl: 0.5 }); p.foot(side, 0.17 / sx - REST_FOOT.x, 0.2 / sy - REST_FOOT.y, -0.24 / sz - REST_FOOT.z, { pitch: 0.1, yaw: 0.25, knee: 0.45, toes: 0 }); }
}

/** Places a Character object squarely aligned with the bicycle frame group (so it leans & pitches together). */
export function attachRiderToBike(body: Character, rig: RideRig) {
  rig.frame.updateMatrixWorld(true);
  const o = body.object;
  o.position.set(0, 0, 0);
  o.rotation.set(0, 0, 0);
  rig.frame.matrixWorld.decompose(o.position, o.quaternion, o.scale);
  o.scale.set(1, 1, 1);
}

