import { wheel } from './parts';
import { LOOK, Part } from './shell';
import { bus, car, HATCH, SEDAN, SUV, van, type Body } from './toy';

/** Every vehicle the city has. Tools/art/build-vehicles.mjs turns them into the file the game loads. */
export const BODIES: Record<string, () => { body: Body; wheel: Part }> = {
  sedan: () => ({ body: car(SEDAN), wheel: wheel() }), suv: () => ({ body: car(SUV), wheel: wheel(LOOK.cocoa) }), van: () => ({ body: van(), wheel: wheel(LOOK.pink) }), bus: () => ({ body: bus(), wheel: wheel() }), hatch: () => ({ body: car(HATCH), wheel: wheel(LOOK.pink) })
};
