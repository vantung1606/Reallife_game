import { MOTIONS } from './motions';
import { Rig } from './rig';

/** What everybody shares: the skeleton and the movements. */
export class People {
  private constructor(readonly rig: Rig) {}
  static async load(): Promise<People> { return new People(await Rig.load()); }
  get motions() { return MOTIONS; }
}
