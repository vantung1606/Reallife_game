import { wheel } from './parts';
import { HATCH, saloon, SEDAN, SUV, type Body } from './saloon';
import { coach, van } from './tall';
import { Part } from './shell';

/** Every vehicle the city has. Tools/art/build-vehicles.mjs turns them into the file the game loads. */
export const BODIES: Record<string, () => { body: Body; wheel: Part }> = {
  sedan: () => ({ body: saloon(SEDAN), wheel: wheel() }), suv: () => ({ body: saloon(SUV), wheel: wheel() }), van: () => ({ body: van(), wheel: wheel('steel') }), bus: () => ({ body: coach(), wheel: wheel('steel') }), hatch: () => ({ body: saloon(HATCH), wheel: wheel() })
};
