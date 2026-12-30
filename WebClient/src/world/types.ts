import type { ParkPlan } from '../park/plan';
import type { BusPlan, PetrolPlan } from '../stations/plan';
import type { FarmMap } from '../farm/ground';
import type { RacingMap } from '../racing/ground';
import type { Sports } from '../football/field';
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface BuildingInfo { style: string; footprint: Rect; floors: number; seed: number; facing: number; /** Palette numbers of a player's house. */ wall?: number; roof?: number; level?: number; door?: number; fence?: number; /** The level being built, or 0. */ target?: number; /** The model the owner chose for a small house, counted from 1. */ house?: number; /** The way a player's house is built: a number of HOME_STYLES, or 0 as it was handed over. */ build?: number; /** The player who lives there. */ owner?: string; /** Its front door is drawn on its own just now, so that it can swing. */ open?: boolean }
export interface Lot { parcelId: string; code: string; kind: string; name: string | null; number: string; street: string; zone: string; bounds: Rect; ward: number; building: BuildingInfo | null; /** The kind of neighbourhood, for the small plots of the northern district. */ setting?: string | null; /** A newcomer's plot: empty until somebody lives there. */ starter?: boolean; /** From the edge of the plot to the kerb, for a lane that opens into the street. */ mouth?: number; /** Work in progress: what is being built, and its first and last moment by the server's clock. */ site?: SiteInfo | null; /** A public garden that lies on the plot. */ grounds?: BuildingInfo | null; /** The business of a player on the ground floor. */ shop?: { name: string; style: 'cafe' | 'shop' } | null; /** Rebuilt since the founding of the city. */ made?: boolean }
export interface SiteInfo { type: string; plan: BuildingInfo; start: number; end: number }
/** What the server says about a plot that was rebuilt or rezoned. */
export interface LotState { i: number; kind: string; zone: string; building: BuildingInfo | null; grounds: BuildingInfo | null; site: SiteInfo | null }
/** What stands on a plot now: the building site, the building, or the garden. */
export const standing = (l: Lot): BuildingInfo | null => l.site?.plan ?? l.building ?? l.grounds ?? null;
/** What people call the place: the shop in it, or the public name. */
export const placeName = (l: Lot): string | null => l.shop?.name ?? l.name;
export interface Road { name: string; x0: number; z0: number; x1: number; z1: number; width: number }
export interface Ward { name: string; district: string; bounds: Rect; /** How the ground between the houses is laid out. */ look?: 'city' | 'village' | 'fields' | 'new' | 'works' }
/** The kinds of water one can fish in. */
export type WaterKind = 'pond' | 'lake' | 'river' | 'stream' | 'sea';
export interface Lake { name: string; x: number; z: number; rx: number; rz: number; /** A pond has a grassy rim, a lake a quay of stone. */ kind?: 'lake' | 'pond' }
/** Planks over the water, made for fishing, and the stall beside them, whose counter looks towards yaw. With boat, the last piece is a moored boat. */
export interface Pier { name: string; kind: WaterKind; decks: Rect[]; boat: boolean; x: number; z: number; yaw: number }
/** Running water. line: pairs of the distance along and the place of the middle; x and z when it runs west to east, z and x otherwise. */
export interface Waterway { name: string; eastWest: boolean; line: [number, number][]; half: number }
/** A road over water; the deck includes the pavements. dragon: the landmark of the city. */
export interface Bridge { name: string; deck: Rect; eastWest: boolean; dragon: boolean }
/** A pile of containers. */
export interface Stack { ground: Rect; layers: number; seed: number }
/** Where taxis wait: the middle of the bay. */
export interface TaxiStand { name: string; x: number; z: number }
/** Streets for vehicles; anything narrower is a lane for people. */
export const MAIN_WIDTH = 10;
/** The house a player owns: lot index, level, colours of wall, roof and door, kind of fence, the level being built or 0, the name of the owner, and the way it is built. */
export type HomeState = [lot: number, level: number, wall: number, roof: number, door: number, fence: number, target: number, owner: string, /** Which model a small house has; 0 is the one it was handed over as. */ house?: number, build?: number];
export interface WorldMap { /** The petrol station and the bus station. */ petrol?: PetrolPlan; bus?: BusPlan; wards: Ward[]; roads: Road[]; lots: Lot[]; lakes: Lake[]; taxiStands: TaxiStand[]; /** Things that stand in the way and are no building, as the server blocks them. */ /** Edges of all water, and railings of bridges; see Collision.resolve. */ shores?: Rect[]; rails?: Rect[]; walls: Rect[]; /** The river first, then the stream that runs into it. */ waters?: Waterway[]; bridges?: Bridge[]; stacks?: Stack[]; /** South of the beach. */ sea?: Waterway; piers?: Pier[]; /** The city park with its courts and its pond. */ park?: ParkPlan; /** The football ground. */ sports?: Sports; /** Racing World, west of the city. */ racing?: RacingMap; /** The farm land, west of the village. */ farm?: FarmMap; /** The part with streets; the beach begins where it ends. */ town?: Rect; /** As far as anybody can go. */ limits: Rect; spawn: { x: number; z: number } }
/** The part of the world with streets and houses. */
export const builtArea = (map: Pick<WorldMap, 'town' | 'limits'>): Rect => map.town ?? map.limits;
export type Rgb = readonly [number, number, number];
export const rgb = (hex: number): Rgb => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const randomFrom = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
