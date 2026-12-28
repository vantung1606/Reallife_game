import { type BufferGeometry, Group, type Material, Mesh, Vector3 } from 'three';
import type { Character } from '../people/character';
import { Builder } from '../world/builder';
import { SURFACE } from '../world/material';
import { rgb } from '../world/types';

/** A hoe in the hands of everybody who digs: its grip lies in the right hand and the shaft passes through the left one. */
export class Hoes {
  readonly object = new Group(); private readonly shape: BufferGeometry; private readonly hoes: Mesh[] = []; private readonly right = new Vector3(); private readonly left = new Vector3();
  constructor(private readonly material: Material) {
    // The shaft runs along +y; the blade hangs at its end, towards -z.
    const b = new Builder(), wood = rgb(0xc08a55), iron = rgb(0x8f999e); b.tube([[0, -0.22, 0], [0.004, 0.35, 0], [0, 0.98, 0]], [0.016, 0.018, 0.016], 7, SURFACE.oak, wood, true); b.tube([[0, 0.93, 0], [0, 1.0, 0]], [0.028, 0.028], 8, SURFACE.metal, iron, true); b.box(-0.075, 0.075, 0.955, 0.972, -0.2, 0.02, SURFACE.metal, iron, 'ftlrkb'); b.box(-0.082, 0.082, 0.957, 0.97, -0.235, -0.2, SURFACE.metal, rgb(0xcfd6d9), 'ftlrkb'); this.shape = b.build();
  }
  update(who: { body: Character; yaw: number }[]) {
    who.forEach((w, i) => { let m = this.hoes[i]; if (!m) { m = new Mesh(this.shape, this.material); m.castShadow = true; this.hoes.push(m); this.object.add(m); } m.visible = true; w.body.palm(-1, this.right); w.body.palm(1, this.left); m.position.copy(this.right); const along = this.left.clone().sub(this.right); if (along.lengthSq() < 1e-6) along.set(0, 1, 0); along.normalize(); const back = new Vector3(-Math.sin(w.yaw), 0, -Math.cos(w.yaw)), side = new Vector3().crossVectors(along, back).normalize(), out = new Vector3().crossVectors(side, along).normalize(); m.matrixAutoUpdate = false; m.matrix.makeBasis(side, along, out).setPosition(m.position); });
    for (let i = who.length; i < this.hoes.length; i++) this.hoes[i].visible = false;
  }
}
