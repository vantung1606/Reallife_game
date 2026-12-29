import { Group, Vector3 } from 'three';
import { BIKE_PAINTS, buildBicycle } from './bicycle';
import { buildMoto, MOTOS, type RideRig } from './moto';
import type { BikeState } from '../game/bicycle';

/** [id, color, x, z, yaw, speed, steer, braking(0/1), riderActorId(0=parked), flags(2=mine, from 4 on: number of the model), who sits behind the rider] */
export type BikeNetState = [number, number, number, number, number, number, number, number, number, number?, number?];

interface ShownBike {
  id: number;
  color: number;
  moto: boolean;
  rig: RideRig;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  lean: number;
  pitch: number;
  wheel: number;
  crank: number;
  braking: boolean;
  rider: number;
  back: number;
  mine: boolean;
  target: { x: number; z: number; yaw: number; speed: number; steer: number; braking: boolean; rider: number; mine: boolean };
}

/** Manages all urban sport bicycles rendered in the city, plus local rider override. */
export class BicycleView {
  readonly object = new Group();
  private readonly bikes = new Map<number, ShownBike>();
  /** When the player is riding a bike, its predicted client state drives that bike every frame. */
  own: { id: number; state: BikeState; rider: number } | null = null;
  ground: (x: number, z: number) => number = () => 0;

  receive(list: BikeNetState[] | undefined) {
    if (!list) return;
    const seen = new Set<number>();
    for (const [id, color, x, z, yaw, speed, steer, braking, rider, flags = 0, back = 0] of list) {
      const mine = !!(flags & 2), model = flags >> 2;
      seen.add(id);
      let b = this.bikes.get(id);
      if (b && b.color !== color) { b.rig.root.removeFromParent(); b.rig.dispose(); this.bikes.delete(id); b = undefined; }
      if (!b) {
        const paint = BIKE_PAINTS[color % BIKE_PAINTS.length], rig = model > 1 ? buildMoto(MOTOS[model - 2] ?? 'moto_scooter', paint) : buildBicycle(paint);
        this.object.add(rig.root);
        b = {
          id, color, rig, moto: model > 1, x, z, yaw, speed, steer, lean: 0, pitch: 0, wheel: 0, crank: 0,
          braking: !!braking, rider, back, mine,
          target: { x, z, yaw, speed, steer, braking: !!braking, rider, mine },
        };
        this.bikes.set(id, b);
      }
      b.back = back;
      b.target = { x, z, yaw, speed, steer, braking: !!braking, rider, mine };
    }
    for (const [id, b] of this.bikes) {
      if (!seen.has(id) && this.own?.id !== id) {
        b.rig.root.removeFromParent();
        b.rig.dispose();
        this.bikes.delete(id);
      }
    }
  }

  getRig(id: number): RideRig | null { return this.bikes.get(id)?.rig ?? null; }

  riderInfo(actorId: number): { rig: RideRig; speed: number; steer: number; crank: number; braking: boolean; back?: boolean } | null {
    if (this.own && this.own.rider === actorId) {
      const b = this.bikes.get(this.own.id);
      if (!b) return null;
      return { rig: b.rig, speed: this.own.state.speed, steer: this.own.state.steer, crank: this.own.state.crank, braking: this.own.state.braking };
    }
    for (const b of this.bikes.values()) {
      if (b.rider === actorId) {
        return { rig: b.rig, speed: b.speed, steer: b.steer, crank: b.crank, braking: b.braking };
      }
      if (b.back === actorId) return { rig: b.rig, speed: b.speed, steer: b.steer, crank: 0, braking: b.braking, back: true };
    }
    return null;
  }

  /** Behind somebody who waits on a motorbike there is room for one more. */
  seat(x: number, z: number, reach = 1.65): boolean { for (const b of this.bikes.values()) if (b.moto && b.rider && !b.back && Math.abs(b.speed) < 1 && Math.hypot(b.x - x, b.z - z) < reach) return true; return false; }

  /** Finds the closest unmounted bicycle owned by the player within reach to show "Lên xe đạp". */
  near(x: number, z: number, reach = 1.65): { id: number; x: number; z: number; yaw: number; moto: boolean } | null {
    let best: ShownBike | null = null, bestD = reach * reach;
    for (const b of this.bikes.values()) {
      if (b.rider || !b.mine) continue;
      const dx = b.x - x, dz = b.z - z, d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = b; }
    }
    return best && { id: best.id, x: best.x, z: best.z, yaw: best.yaw, moto: best.moto };
  }

  shown(id: number) {
    const b = this.bikes.get(id);
    return b ? { x: b.x, z: b.z, yaw: b.yaw, speed: b.speed, steer: b.steer, crank: b.crank, braking: b.braking, lean: b.lean, pitch: b.pitch } : null;
  }

  /** All bicycles visible near the camera (used for map dots or picking). */
  all(): { id: number; x: number; z: number; rider: number }[] {
    return [...this.bikes.values()].map(b => ({ id: b.id, x: b.x, z: b.z, rider: b.rider }));
  }

  update(dt: number, eye: Vector3, night: number) {
    const ease = 1 - Math.exp(-dt * 12);
    for (const b of this.bikes.values()) {
      if (this.own && this.own.id === b.id) {
        const s = this.own.state;
        b.x = s.x; b.z = s.z; b.yaw = s.yaw; b.speed = s.speed; b.steer = s.steer;
        b.lean = s.lean; b.pitch = s.pitch; b.wheel = s.wheel; b.crank = s.crank;
        b.braking = s.braking; b.rider = this.own.rider;
      } else {
        const t = b.target;
        b.x += (t.x - b.x) * ease;
        b.z += (t.z - b.z) * ease;
        b.yaw += Math.atan2(Math.sin(t.yaw - b.yaw), Math.cos(t.yaw - b.yaw)) * ease;
        b.speed += (t.speed - b.speed) * ease;
        b.steer += (t.steer - b.steer) * ease;
        b.braking = t.braking;
        b.rider = t.rider;
        b.mine = t.mine;
        const yawRate = -b.speed / 0.86 * Math.tan(b.steer);
        const wantLean = Math.abs(b.speed) < 0.15 ? 0 : Math.max(-0.42, Math.min(0.42, b.speed * yawRate / 9.81 * 0.95));
        b.lean += (wantLean - b.lean) * ease;
        b.pitch += (b.braking && Math.abs(b.speed) > 0.4 ? 0.045 : 0 - b.pitch) * ease;
        b.wheel += (b.speed * dt) / 0.275;
        if (b.speed > 0.2 && !b.braking && !b.moto) b.crank += (b.speed * dt) / (0.275 * 2.15);
      }

      const far = Math.hypot(b.x - eye.x, b.z - eye.z);
      b.rig.root.visible = far < 170;
      if (!b.rig.root.visible) continue;
      b.rig.root.position.set(b.x, this.ground(b.x, b.z), b.z);
      b.rig.root.rotation.set(0, b.yaw, 0);
      b.rig.update({
        steer: b.steer,
        lean: b.lean,
        pitch: b.pitch,
        wheel: b.wheel,
        crank: b.crank,
        braking: b.braking,
        parked: !b.rider && Math.abs(b.speed) < 0.15,
        night,
      });
    }
  }

  clear() {
    for (const b of this.bikes.values()) {
      b.rig.root.removeFromParent();
      b.rig.dispose();
    }
    this.bikes.clear();
    this.own = null;
  }
}

