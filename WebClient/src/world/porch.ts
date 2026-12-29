import { Group, Mesh, type Material } from 'three';
import { Builder, Frame } from './builder';
import { DOORWAY } from './cottage';
import { WHITE } from './facade';
import { SURFACE } from './material';
import { archLeaf, COCOA } from './story';
import { KERB } from './streets';
import { squareLeaf } from './styles';
import { mix, rgb, type Rgb } from './types';

const THICK = 0.055, WIDE = Math.PI * 0.49, BRASS = rgb(0xdcb96e);
/** The leaf of a front door, seen from both sides with matching joinery, brass barrel hinges and finished edges. Its hinge is at 0,0; it reaches along +x and looks along +z. */
function leaf(color: Rgb, square: boolean): Builder {
  const b = new Builder(), { half, low, top } = DOORWAY, l = half * 2 - 0.02, front = new Frame(0.01, 0, 1, 0), back = new Frame(0.01 + l, -THICK, -1, 0), spring = square ? top - 0.01 : top - half * 0.92;
  const edgeCol = mix(color, COCOA, 0.28);
  if (square) {
    squareLeaf(b, front, 0, l, low + 0.01, top - 0.01, color);
    squareLeaf(b, back, 0, l, low + 0.01, top - 0.01, mix(color, WHITE, 0.14));
    b.box(0.01, 0.01 + l, top - 0.022, top - 0.01, -THICK, 0, SURFACE.oak, edgeCol, 't');
  } else {
    archLeaf(b, front, l / 2, low + 0.01, l / 2, top - 0.01, color);
    archLeaf(b, back, l / 2, low + 0.01, l / 2, top - 0.01, mix(color, WHITE, 0.14));
  }
  for (const [f, u] of [[new Frame(0.01 + l, 0, 0, -1), THICK], [new Frame(0.01, -THICK, 0, 1), THICK]] as const) b.panel(f, 0, u, low + 0.01, spring, 0, SURFACE.oak, edgeCol);
  // Three slim brushed-brass barrel hinges matching the door hardware.
  for (const y of [low + 0.34, (low + spring) * 0.5, spring - 0.3]) b.tube([[0.0, y, -THICK * 0.5], [0.0, y + 0.12, -THICK * 0.5]], [0.015, 0.015], 8, SURFACE.metal, BRASS, true);
  return b;
}

/** A front door controlled explicitly by Open/Close actions; it never swings open by itself. */
export class Porch {
  readonly object = new Group(); /** 0 shut, 1 wide open. */ swing = 0; open = false; private wasOpen = false; private readonly mesh: Mesh;
  /** set: how far the door stands before the front wall; square: it has no round top. */
  constructor(x: number, line: number, front: number, color: Rgb, material: Material, set = 0, square = false) {
    this.mesh = new Mesh(leaf(color, square).build(), material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.object.add(this.mesh);
    this.object.position.set(x - front * DOORWAY.half, KERB, line + front * (set - 0.13)); this.object.rotation.y = front > 0 ? 0 : Math.PI;
  }
  /** Returns 'open' or 'shut' in the moment the door starts to move that way. */
  update(dt: number): 'open' | 'shut' | null {
    const began = this.open !== this.wasOpen; this.wasOpen = this.open;
    const goal = this.open ? 1 : 0;
    this.swing += (goal - this.swing) * (1 - Math.exp(-dt * (this.open ? 7 : 4.5)));
    if (Math.abs(this.swing - goal) < 0.004) this.swing = goal;
    this.mesh.rotation.y = this.swing * WIDE;
    return began ? (this.open ? 'open' : 'shut') : null;
  }
  dispose() { this.object.removeFromParent(); this.mesh.geometry.dispose(); }
}
