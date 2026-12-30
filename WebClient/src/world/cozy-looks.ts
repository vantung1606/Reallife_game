import { SURFACE, type Surface } from './material';
import { rgb, type Rgb } from './types';

/** Colours of a room: walls, the wainscot under them, wood or stone below, and one strong colour for lamps and curtains. */
export interface Sweet { wall: Rgb; lower: Rgb; accent: Rgb; curtain: Rgb; floor: Surface; floorColor: Rgb; /** The second colour of a chequered floor. */ check?: Rgb; ceiling: Rgb }
export const PETALS_SOFT = [0xffa9bf, 0xffd37f, 0xa6dfc6, 0xc3b0f2, 0x9fd0f5].map(rgb);
const look = (wall: number, lower: number, accent: number, curtain: number, floorColor: number, check?: number, ceiling = 0xfffbf4): Sweet => ({ wall: rgb(wall), lower: rgb(lower), accent: rgb(accent), curtain: rgb(curtain), floor: check === undefined ? SURFACE.oak : SURFACE.plain, floorColor: rgb(floorColor), check: check === undefined ? undefined : rgb(check), ceiling: rgb(ceiling) });
const WOOD = 0xf6dcb8, CREAM = 0xfff6e8;
/** Bars and billiard clubs are not here: they stay dark and neon. */
export const SWEETS: Readonly<Record<string, Sweet>> = {
  lobby: look(0xfff0ec, 0xffc9cf, 0xf58f9d, 0xffb9c4, CREAM, 0xffe3e2), hotel: look(0xf3fbf6, 0xbfe9da, 0xff9fb8, 0xffc3d2, CREAM, 0xd9f1e6), corridor: look(0xfff4e6, 0xffd9c2, 0xf5a07f, 0xffcfa8, WOOD), flat: look(0xfff4ea, 0xffdccf, 0xf59b8f, 0xffc9b8, WOOD), hotelroom: look(0xf6f1ff, 0xdccff7, 0xa98be0, 0xcdbcf4, WOOD),
  casino: look(0xf5edff, 0xd9c2f6, 0xf58fb5, 0xffb4d0, 0xfdf3ff, 0xe9d9fb), office: look(0xf1f8ff, 0xc3dff7, 0x79b5ea, 0xffd99a, WOOD), open: look(0xf2fbf4, 0xc2e8d0, 0x7cc9a2, 0xffd99a, WOOD), meeting: look(0xf4f0ff, 0xd3c9f5, 0x9f8be0, 0xffc3d2, WOOD), civic: look(0xfff6e2, 0xffdba8, 0xf0a766, 0xbfe3d2, CREAM, 0xffecc9), post: look(0xfff8e4, 0xbfe0f5, 0x6fb1e8, 0xffd27f, CREAM, 0xdceefa),
  hospital: look(0xf6fdfb, 0xbfeadf, 0xff9fae, 0xffd3da, 0xfbfffd, 0xddf4ee), ward: look(0xfff6f7, 0xffd3da, 0x6cc7b4, 0xc9efe5, 0xfffdfd, 0xffe9ec), school: look(0xfffae6, 0xffe08f, 0xf4806e, 0xa9dcb6, WOOD), class: look(0xf3fbec, 0xc3e6ac, 0xf4a15e, 0xffe08f, WOOD), library: look(0xfdf4e6, 0xc9e0ae, 0xe59a62, 0xffcfa8, WOOD),
  mall: look(0xfff4f6, 0xffc4d2, 0xf58aa5, 0xffd99a, CREAM, 0xffe4ea), cafe: look(0xfff5ea, 0xf3cba9, 0xf5977f, 0xffc0b0, WOOD), canteen: look(0xfff7e6, 0xffcfa3, 0xf5977f, 0xffe08f, CREAM, 0xffecd0), seats: look(0xfff3ea, 0xbfe3cd, 0xf59b8f, 0xffd1b0, WOOD), lounge: look(0xfff0f4, 0xf3c2d8, 0xc98be0, 0xe2cdf8, WOOD), furniture: look(0xfff6ec, 0xffcfc0, 0xf59b8f, 0xc9e6f5, WOOD), bedrooms: look(0xf2f8ff, 0xc9dff7, 0x8fb4ee, 0xffd3da, WOOD),
  factory: look(0xf6f8ff, 0xffd59a, 0x6fb1e8, 0xffe08f, 0xf6efe6, 0xece2d6), hall: look(0xf4f6ff, 0xc9d3f8, 0x8b9ff0, 0xffd3a8, CREAM, 0xe3e8fb), home: look(0xfff4e6, 0xffd9c2, 0xf5a07f, 0xffc9b8, WOOD), roof: look(0xffeedd, 0xffd3c0, 0xf59b8f, 0xffc9b8, WOOD)
};
