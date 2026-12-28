import { Group, Mesh, type Material } from 'three';
import { Builder, Frame } from './builder';
import { DOORWAY } from './cottage';
import { DARK, WHITE } from './facade';
import { SURFACE } from './material';
import { archLeaf, COCOA } from './story';
import { KERB } from './streets';
import { squareLeaf } from './styles';
import { mix, type Rgb } from './types';

const THICK = 0.05, WIDE = Math.PI * 0.49, NEAR = 2.3;
/** The leaf of a front door, seen from both sides. Its hinge is at 0,0; it reaches along +x and looks along +z. */
function leaf(color: Rgb, square: boolean): Builder {
  const b = new Builder(), { half, low, top } = DOORWAY, l = half * 2 - 0.02, front = new Frame(0.01, 0, 1, 0), back = new Frame(0.01 + l, -THICK, -1, 0), spring = square ? top - 0.01 : top - half * 0.92;
  if (square) { squareLeaf(b, front, 0, l, low + 0.01, top - 0.01, color); squareLeaf(b, back, 0, l, low + 0.01, top - 0.01, mix(color, WHITE, 0.2)); b.box(0.01, 0.01 + l, top - 0.02, top - 0.01, -THICK, 0, SURFACE.plain, mix(color, COCOA, 0.3), 't'); }
  else { archLeaf(b, front, l / 2, low + 0.01, l / 2, top - 0.01, color); archLeaf(b, back, l / 2, low + 0.01, l / 2, top - 0.01, mix(color, WHITE, 0.2)); }
  for (const [f, u] of [[new Frame(0.01 + l, 0, 0, -1), THICK], [new Frame(0.01, -THICK, 0, 1), THICK]] as const) b.panel(f, 0, u, low + 0.01, spring, 0, SURFACE.plain, mix(color, COCOA, 0.3));
  for (const y of [low + 0.35, spring - 0.3]) b.box(-0.02, 0.03, y, y + 0.14, -THICK - 0.01, 0.01, SURFACE.metal, DARK, 'ftblrk'); return b;
}

/** A front door that swings into the house when somebody who may enter comes near. */
export class Porch {
  readonly object = new Group(); /** 0 shut, 1 wide open. */ swing = 0; private wanted = false; private readonly mesh: Mesh;
  /** set: how far the door stands before the front wall; square: it has no round top. */
  constructor(private readonly x: number, private readonly line: number, front: number, color: Rgb, material: Material, set = 0, square = false) {
    this.mesh = new Mesh(leaf(color, square).build(), material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.object.add(this.mesh);
    this.object.position.set(x - front * DOORWAY.half, KERB, line + front * (set - 0.13)); this.object.rotation.y = front > 0 ? 0 : Math.PI;
  }
  /** Returns 'open' or 'shut' in the moment the door starts to move that way. */
  update(dt: number, x: number, z: number): 'open' | 'shut' | null {
    const near = Math.abs(x - this.x) < (this.wanted ? 2.2 : 1.7) && Math.abs(z - this.line) < (this.wanted ? NEAR + 0.8 : NEAR), began = near !== this.wanted; this.wanted = near;
    this.swing += ((near ? 1 : 0) - this.swing) * (1 - Math.exp(-dt * (near ? 7 : 4))); if (Math.abs(this.swing - (near ? 1 : 0)) < 0.004) this.swing = near ? 1 : 0; this.mesh.rotation.y = this.swing * WIDE;
    return began ? (near ? 'open' : 'shut') : null;
  }
  dispose() { this.object.removeFromParent(); this.mesh.geometry.dispose(); }
}
