import { Auras, auraOf } from '../people/effects';
import { orderByCover } from '../world/order';
import { KeptShadows } from '../world/shade';
import { CylinderGeometry, Mesh, MeshBasicMaterial, NeutralToneMapping, TorusGeometry, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { Character, type CharacterLook } from '../people/character';
import { People } from '../people/people';
import { FacePictures } from '../studio/faces';
import { Stage } from '../studio/stage';
import type { Api } from '../net/api';
import { load } from '../net/files';
import { WorldSocket, type Achieved, type CityNews, type LevelInfo, type Place, type Quest, type ServerMessage, type ShopState, type SocialNews, type Shift, type Talk, type Task, type Trips } from '../net/socket';
import { BUILDING_NAMES } from '../ui/labels';
import { City } from '../world/city';
import { Corners } from '../world/corners';
import { warmUp } from './warmup';
import { loadCap, Pace, saveCap, pickedCap } from './pace';
import { type Graphics, loadGraphics, loadRung, readMachine, recommend, relieve, qualityOf, saveGraphics, saveRung, Steady } from './graphics';
import { riseAt } from '../world/floors';
import { partying } from '../world/party';
import { FLOOR, floorOf, InteriorView, RoomCollision, type Room } from '../world/interior';
import { Sky } from '../world/sky';
import { Drivers, sitInCar } from '../world/cars/drivers';
import { LIFT, pitchAt } from '../football/field';
import { isBadminton, type Stroke } from '../badminton/protocol';
import { Badminton } from '../badminton/session';
import { Cards, isCards } from '../cards/session';
import { Billiards, isBilliards } from '../billiards/session';
import { inPark } from '../park/plan';
import { atPump, farStop, stationAt, waitingBuses } from '../stations/plan';
import { isFootball } from '../football/protocol';
import { dressedFor } from '../football/kit';
import { KitPictures } from '../football/pictures';
import { type Button, Football, type MatchHud } from '../football/session';
import { isRacing } from '../racing/protocol';
import { Farm, type FarmNews, isFarm } from '../farm/session';
import { type RaceHud, Racing } from '../racing/session';
import { type Dress, RacerPictures } from '../racing/pictures';
import { away as awayFrom, BASE } from '../racing/ground';
import { KERB } from '../world/streets';
import { DOOR_HEX, DOORWAY, HOME_DOORS, ROOF_HEX, WALL_HEX } from '../world/cottage';
import { modelOf, TENT } from '../world/cottages';
import { SQUARE_DOORS } from '../world/styles';
import { Doorway } from '../world/doorway';
import { Porch } from '../world/porch';
import { loadVehicles } from '../world/cars/models';
import { HolidayView, type Feast } from '../world/holiday';
import { aroundStage, FestivalView, type FestivalState } from '../world/festival';
import { pushOut, TrafficView } from '../world/traffic';
import { atStand } from '../world/taxis';
import type { HomeState, Lot, LotState, WorldMap } from '../world/types';
import { builtArea, placeName } from '../world/types';
import { sandHeight } from '../world/coast';
import { Angler, type AnglerView } from '../fishing/angler';
import { Lines, type Noise } from '../fishing/view';
import { nearestPier, watersNear } from '../fishing/water';
import { FishPictures } from '../fishing/pictures';
import { BEDS, beforeBed } from '../world/beds';
import { type BedView, Gardens } from '../world/gardens';
import { WateringCans } from './cans';
import { Hoes } from './hoes';
import { TroubleView, type Incident } from '../world/trouble';
import { nightLight } from '../world/night';
import { Rain, Weather, type WeatherKind } from '../world/weather';
import { cityMinute, CLOCK_RATE, clockText } from '../world/daylight';
import { Actors, animate, fidget, HOP, hopHeight, hopTurn, LEAPS } from './actors';
import { Shallows, Splashes, SWIM_PACE } from '../world/swim';
import { lieDown } from './bed';
import { Sound } from './audio';
import { CAR_VIEWS, FollowCamera, type CameraMode, type Subject } from './camera';
import { CAR_MODELS, type CarState, Driving } from './driving';
import { BIKE_MODELS, BIKE_PHYSICS, BikeRide } from './bicycle';
import { BicycleView } from '../world/bicycle-view';
import { attachRiderToBike, poseBicycleRider } from '../people/bicycle-rider';
import { VEHICLES } from '../world/vehicles';
import { seeThrough } from '../world/trees';
import { loadCamera, saveCamera, type CameraSettings } from './camera-settings';
import { Collision, rayBox } from './collision';
import { Input, type StickView } from './input';
import { loadControls, saveControls, type Controls } from './controls';
import { Prediction, type Obstacles } from './prediction';
import { PlanSession } from '../city/planner';
import { BuildSession, type Side } from '../build/session';
import { BuildStage, siteOf } from '../build/stage';
import { boundsOf, floorsOf } from '../build/plan';
import { STOREY } from '../world/home-interior';
import { Portraits } from './portraits';
import type { Catalogue, Home } from '../net/api';
import { applyFilter, type Matrix } from './filters';
import { Autopilot, type Going } from './autopilot';
import { waitAtLight } from './crossing';
import { Street, type StreetNews } from './street';
import { JAB } from '../people/character';
import { careful, mapPosts, Standing, type Seat } from './standing';
import type { ExamState } from '../net/socket';
export type { ExamState };
import { Navigator, type NavState } from '../nav/navigator';
import { PlaceRegistry, type Place as Address } from '../nav/places';
import { RoutePlanner } from '../nav/planner';
import { Ribbon } from '../nav/ribbon';
import { frontOf, Mark, touches, walkingGround, type Picked } from './pick';

/** How well tyres hold in each weather; the same numbers as in Weather.cs on the server. */
const GRIP: Record<WeatherKind, number> = { clear: 1, cloudy: 1, wind: 1, fog: 0.95, rain: 0.75, storm: 0.62 };
/** Metres one sees in a match: the camera looks down on the court, so that what lies farther is out of the picture anyway. */
const COURT_SIGHT = 75;
export interface Line { id: number; name: string; text: string; system?: boolean }
/** The car the player sits in. */
export interface CarInfo { id: number; seat: 'driver' | 'passenger'; locked: boolean }
/** Another player, for the cards about people. chat: open the messages at once. */
export interface Person { key: string; name: string; chat?: boolean }
/** Metres per second on the badminton court; the same as WorldServer.CourtSpeeds. */
const COURT_PACE = [0, 3.6, 5.8, 7.2];
const SIT = 'Ngồi nghỉ', REPAIR = 'Sửa xe', FILL = 'Đổ xăng';
export interface Events extends StreetNews { /** An order for real money was paid. */ order: string; dooropen: 'open' | 'closed' | null; feast: Feast | null; trips: Trips; /** Something at the badminton courts is new. */ badminton: void; /** Something at the card tables is new. */ cards: void; /** Something at the billiards tables is new. */ billiards: void; /** A physical pool table opens the 4-floor table picker. */ pooltable: number; /** The run round the park. */ lap: Game['lap']; /** The tank of the car, and the bus somebody waits for. */ fuel: Game['fuel']; bus: Game['bus']; /** Somebody rings at the door of the player's flat. */ ring: Game['ring']; /** A desk or a door of a tall house opens this page. */ suitepage: { parcel: string; code?: number }; /** A desk or table of the casino. */ casinopage: string; /** A page of the phone to open. */ app: string; /** Somebody spoke to the whole city or in the club. */ said: { room: string; id: number; who: string; name: string; text: string; at: string }; /** The poker table one sits at. */ poker: import('../net/api').PokerView; /** The bus page opens; line: the one whose bay it is, or a negative number. */ buspage: number; /** A board or a counter in the park opens this page. */ park: { page: 'park' | 'badminton'; tab: string; court: number }; /** What the way finder says now. */ nav: NavState | null; /** The player has come to the place they were led to. */ arrived: string; /** A taxi or bus ride begins, or is over. */ ride: { to: string; bus?: boolean } | null; /** Something about farms is new. */ farm: void; /** A new level, the first land, or something ripe. */ farmnews: FarmNews; /** A counter or a plot of the farm land opens this page. */ farmpage: { tab: string; plot: number | null }; /** Something changed in the own garden or in one nearby. */ garden: void; /** What the player touched, or nothing any more. */ picked: Picked | null; /** The player is walking somewhere by themselves. */ going: Going | null; /** The touch stick is held, or let go. */ stick: StickView | null; festival: FestivalState; /** Something happens in the street, or is over. */ incidents: void; level: LevelInfo; feat: Achieved; weather: WeatherKind; /** Something changed in a shop of the player. */ business: void; /** A vote, a day or a plot of the city changed; with a text when it is news. */ city: CityNews | undefined; car: CarInfo | null; bike: number; lock: boolean; progress: number; ready: void; /** The graphics chip was taken away. */ dark: void; state: 'online' | 'connecting' | 'replaced' | 'closed'; online: number; chat: Line; parcel: Lot; place: string; key: string; clock: string; prompt: string; room: Room | null; act: { seconds: number; label: string; sleep: boolean }; shift: Shift | null; paid: { gross: number; tax: number; level: number; done: number; total: number; good: number; extra: number }; task: Task | null; answer: { done: boolean; right: number[] }; needs: number[]; health: number; exam: ExamState | null; bag: void; energy: number; money: void; near: { id: number; name: string; key?: string } | null; talk: Talk | null; person: Person; social: SocialNews; /** Something was done to the list of friends. */ contacts: void; target: Place; quest: Quest; step: number; view: CameraMode; reward: { amount: number; title: string; from?: string }; /** Houses were built somewhere in the city. */ homes: void; /** Something about the player's own house changed. */ house: void; /** Something in the world opens a window. */ open: string; /** The player's fishing; null when the rod is put away. */ fishing: AnglerView | null; /** Bait was used. */ tackle: void; /** A room, a pitch or an invitation has changed. */ football: void; /** The match the player is in, ten times a second; null outside of one. */ match: MatchHud | null; /** A counter of the football ground opens its page. */ ground: { tab: string; pitch: number }; /** A room, a race or an invitation at Racing World has changed. */ racing: void; /** The race the player drives in, ten times a second; null outside of one. */ race: RaceHud | null; /** A counter of Racing World opens its page. */ paddock: string }
type Handler<K extends keyof Events> = (value: Events[K]) => void;

/** Metres between the camera and the player's feet up to which the round outlines are worth their cost. */
const CLOSE_UP = 3;

/** Whoever looks through the player's own eyes does not turn round to hold up a fish. */
const eyesOnly = (mode: CameraMode, phase: string | undefined) => mode === 'eyes' && (phase === 'show' || phase === 'land');

/** Owns the renderer and the frame loop, and connects the city, the player and the network. */
/** A view of the city from above: where the eye rests and from which side. */
export interface TourStop { x: number; z: number; yaw: number; pitch: number; distance: number }
export class Game {
  readonly renderer: WebGLRenderer; map!: WorldMap; pack!: People;
  player = { x: 0, y: 0, z: 0, yaw: 0 };
  /** The parcel the player's house stands on. */ home: string | null = null;
  fps = 0; readonly sound = new Sound();
  /** Development only: shows a fixed hour instead of the server's time. */
  hour: number | null = null; private clock = { minute: cityMinute(Date.now()), at: performance.now() / 1000 }; private shownClock = '';
  /** The server's time, which the traffic lights follow. */
  private get cityTime() { return (this.clock.minute + (performance.now() / 1000 - this.clock.at) * CLOCK_RATE) % 1440; }
  get minute() { return this.racing?.track?.of.code === 'street' ? 21.5 * 60 : this.hour !== null ? this.hour * 60 : this.cityTime; }
  private readonly world = new Scene(); private sky!: Sky; private city!: City; private actors!: Actors; private view!: FollowCamera; private motion!: Prediction; private readonly input: Input;
  private mode: 'title' | 'studio' | 'play' = 'title'; private self: Character | null = null; /** The dressing room, while it is open. */ private dressing: Stage | null = null; private faces!: FacePictures; private look: CharacterLook | null = null; private socket: WorldSocket | null = null; private selfId = 0; private selfKey = ''; private emote = ''; private emoteUntil = 0; private shownView: CameraMode = 'follow';
  shade: KeptShadows | null = null;
  private choices = loadGraphics(); private quality = qualityOf(this.choices); private readonly steady = new Steady(1); private corners: Corners | null = null; private last = 0; private frames = 0; private since = 0; place = ''; private beacon: Mesh | null = null; private settled = false; private readonly ownBubble = document.createElement('div'); private bubbleUntil = 0;
  room: Room | null = null; shift: Shift | null = null; private inside: InteriorView | null = null; private outside!: Collision; private streets!: Obstacles; task: Task | null = null; /** Hunger, thirst, hygiene and mood; 100 is best. */ needs = [80, 80, 85, 70]; /** 0 to 100. */ health = 100; exam: ExamState | null = null; private readonly things = new Standing(); private thingsOld = true; private energy = 100; private tired = 20; prompt = ''; private marker: Mesh | null = null; private traffic!: TrafficView; private near: { id: number; name: string; key?: string } | null = null; private talk: Talk | null = null;
  /** Where the player's own car was last known to stand. */
  parked: { x: number; z: number } | null = null; car: CarInfo | null = null; private driving: Driving | null = null;
  /** Public urban sport bicycles in the city, and the one the player is riding (0 = on foot). */
  private bicycles!: BicycleView; bikeId = 0; private bikeRide: BikeRide | null = null;
  /** What the player does with a rod, and everybody's lines in the water. */
  readonly angler: Angler = new Angler(() => this.map, { send: m => this.socket?.send(m), pose: motion => { if (!motion && !this.emote) return; if (motion && motion === this.emote && motion === 'cast') this.self?.again(); this.emote = motion; this.emoteUntil = Infinity; }, face: yaw => { this.facing = yaw; if (this.view.mode === 'follow') { this.view.drift(yaw + Math.PI - 0.32); this.view.pitch = Math.max(this.view.pitch, 0.3); } }, at: () => this.player, heading: () => this.view.yaw + Math.PI, point: at => this.lines?.point(at), tighten: k => this.lines?.tighten(k), changed: v => this.fished(v) });
  private fishPictures: FishPictures | null = null;
  /** A picture of an animal, a rod, a bait or something from the garden. dark: only its outline. */
  fishPicture(code: string, dark = false, large = false): Promise<string> { this.fishPictures ??= new FishPictures(this.sky.studioLight, this.city.surface); return this.fishPictures.of(code, dark, large ? 384 : 144); }
  private racerPictures: RacerPictures | null = null; /** A picture of a racing car. */
  carPicture(d: Dress): Promise<string> { return (this.racerPictures ??= new RacerPictures(this.sky.studioLight)).of(d); }
  /** Puts the own cars into the garage of Racing World, for everybody to see how proud one is. */
  showGarage(cars: readonly { code: string; color: number; rim: number; wing: number; decal: number; charm: number }[]) { const order = ['kite', 'bao68', 'dune', 'vela', 'saobang', 'gt9', 'apex0', 'bubble']; this.city.racing?.cars(cars.map(c => ({ model: order.indexOf(c.code), color: c.color, rim: c.rim, wing: c.wing, decal: c.decal, charm: c.charm }))); }
  /** The badminton courts of the park; null where the city has none. */ badminton: Badminton | null = null; /** The tank of the car one drives: percent, metres still to go, and whether petrol runs in. */ fuel: { left: number; range: number; filling: boolean } | null = null; /** Who rang last at the player's door. */ ring: { parcel: string; code: number; who: string; name: string; label: string } | null = null; /** The bus one waits for, and when it comes, in seconds of performance.now. */ bus: { to: string; at: number } | null = null; /** The run round the park: seconds since it began, sides passed, and the last whole lap. */ lap: { at: number; done: number; time?: number; best?: number; record?: boolean; told: number } | null = null;
  /** Card tables; they are in the phone and need no place in the city. */ readonly cards = new Cards({ send: m => this.socket?.send(m), sound: this.sound, changed: () => this.emit('cards', undefined) });
  /** Multi-floor Billiards Club (13 tables across floors 1–4). */ readonly billiards = new Billiards({ send: m => this.socket?.send(m), sound: this.sound, changed: () => this.emit('billiards', undefined) });
  /** Something covers the whole picture: it is drawn only now and then, which spares the battery. */ resting = false; private rested = 0;
  /** Racing World; null where the city has none. */ racing: Racing | null = null;
  /** Metres to Racing World; 0 in it. */
  get toRacing() { const b = this.map.racing?.bounds; return b ? awayFrom(b, this.player.x, this.player.z) : Infinity; }
  /** Football; null where the city has no ground for it. */ football: Football | null = null; private readonly buttons: Record<string, Button> = { Space: 'shoot', KeyE: 'pass', KeyJ: 'pass', KeyQ: 'switch', KeyK: 'switch', KeyF: 'skill', KeyL: 'skill' };
  /** Height of the seat on a terrace the player sits on. */ private perch: number | null = null;
  private kitPictures: KitPictures | null = null; private get kits() { return this.kitPictures ??= new KitPictures(this.pack, this.sky.studioLight, this.city.surface); }
  /** A picture of something from the football shop in the colors of a team. */
  goodPicture(code: string, team = 0, size = 192): Promise<string> { return this.kits.of(code, team, size); }
  /** The player in their football clothes. */
  inKit(items: readonly string[], team: number, keeper: boolean, number: number, back: boolean): Promise<string> { return this.look ? this.kits.person({ ...this.look, items: dressedFor(items, team, keeper) }, number, back) : Promise.resolve(''); }
  /** Players close enough to be asked for a match. */
  get around() { return this.actors.players(); }
  /** Nearby players with world positions for minimap markers. */
  get nearbyPlayers() { return this.actors?.playerSpots() ?? []; }
  /** Metres to the football ground; 0 on it. */
  get toGround() { const b = this.map.sports?.bounds, { x, z } = this.player; return b ? Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) : Infinity; }
  /** The farm land; null where the city has none. */ farm: Farm | null = null; /** Squares along one side the player works at once; the page of the farm tells. */ farmBrush = 1; private farmHoes: Hoes | null = null;
  private gardens!: Gardens; private cans!: WateringCans; /** The plot of the own house on the map, or -1. */ private get ownLot() { if (this.ownPlace.of !== this.home) this.ownPlace = { of: this.home, lot: this.home ? this.map.lots.findIndex(l => l.parcelId === this.home) : -1 }; return this.ownPlace.lot; } private ownPlace: { of: string | null; lot: number } = { of: null, lot: -1 };
  /** The beds of the own garden from left to right, as seen from the house; number is how the server counts them. */
  get ownBeds(): { number: number; view: BedView | null }[] { const lot = this.ownLot; if (lot < 0) return []; const list = Array.from({ length: BEDS }, (_, number) => ({ number, view: this.gardens.at(lot, number) })); return this.map.lots[lot].building?.facing === -1 ? list.reverse() : list; }
  /** The own bed the player stands in front of. */
  get ownBed(): number | null { const at = this.room || this.car || this.bikeId ? null : this.gardens.before(this.player.x, this.player.z); return at && at.lot === this.ownLot ? at.bed : null; }
  /** Where one stands to work in the own garden: before the first free bed, or in the middle. */
  get gardenPlace() { const lot = this.ownLot, l = this.map.lots[lot]; if (!l?.building) return null; const free = this.ownBeds.find(b => !b.view)?.number ?? 2; return beforeBed(l, free); }
  /** Where one stands right in front of a specific bed in the own backyard garden. */
  bedPlace(bed: number) { const l = this.map.lots[this.ownLot]; return l?.building ? beforeBed(l, bed) : null; }
  /** Whether the player is on the plot of the own house. */
  get inGarden() { const b = this.map.lots[this.ownLot]?.bounds, { x, z } = this.player; return !!b && !this.room && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1; }
  sow(crop: string) { this.socket?.send({ t: 'sow', crop }); }
  /** Tells once when something in the own garden can be picked. */
  private ripe: Set<number> | null = null;
  private watchGarden() {
    const lot = this.ownLot; if (lot < 0) return; const now = new Set<number>(); let fresh = ''; for (let k = 0; k < BEDS; k++) { const v = this.gardens.at(lot, k); if (v?.ripe) { now.add(k); if (this.ripe && !this.ripe.has(k)) fresh = v.crop.name; } }
    if (fresh) this.emit('chat', { id: performance.now() / 1000, name: '', text: `${fresh} trong vườn đã chín.`, system: true }); if (fresh || (this.ripe && this.ripe.size !== now.size)) this.emit('garden', undefined); this.ripe = now;
  }
  changedTackle() { this.emit('tackle', undefined); }
  /** How close the sea and running water are. */
  private shores = { sea: 0, stream: 0 };
  private lines: Lines | null = null; private facing: number | null = null; /** How the view was before the catch was held up. */ private apart: { distance: number; pitch: number } | null = null;
  private fished(v: AnglerView | null) {
    const show = v?.phase === 'land' || v?.phase === 'show'; if (!v || v.phase === 'ready') this.facing = null;
    if (show && !this.apart && this.view.mode === 'follow') { this.apart = { distance: this.view.distance, pitch: this.view.pitch }; this.view.distance = Math.min(this.view.distance, innerHeight > innerWidth ? 3.7 : 3.1); this.view.pitch = 0.14; } else if (!show && this.apart) { this.view.distance = this.apart.distance; this.view.pitch = this.apart.pitch; this.apart = null; }
    this.emit('fishing', v);
  }
  /** What is heard of the lines around. */
  private noise(what: Noise, x: number, z: number, own: boolean) {
    const s = this.earshot(x, z); if (own && what === 'whoosh') this.sound.whoosh(); else if (own && what === 'bite') { this.sound.bite(); this.sound.splash(0.7, 0, s.pan); navigator.vibrate?.([50, 40, 90]); } else if (own && what === 'snap') { this.sound.snap(); navigator.vibrate?.(120); } else this.sound.splash({ whoosh: 0, plop: 0.5, nibble: 0.28, bite: 0.6, splash: 0.75, snap: 0.6, land: 1.1 }[what], own ? 0 : s.distance, s.pan);
  }
  readonly weather = new Weather(); private rain!: Rain; private readonly palm = new Vector3();
  building: BuildSession | null = null; planning: PlanSession | null = null; private stage: BuildStage | null = null; private ownState: HomeState | null = null; private portraits: Portraits | null = null;
  private readonly handlers = new Map<keyof Events, Set<Handler<never>>>();

  constructor(canvas: HTMLCanvasElement, private readonly labels: HTMLElement) {
    // An opaque picture: otherwise the page behind it shines through the soft edges of leaves and lettering.
    const wish = { alpha: false, antialias: this.choices.smooth && !(this.choices.steady && loadRung() >= 3), powerPreference: 'high-performance', stencil: false } as const, context = canvas.getContext('webgl2', wish) as WebGL2RenderingContext | null; this.renderer = new WebGLRenderer({ canvas, ...wish, ...(context && { context }) }); this.renderer.setClearColor('#b8e1ff', 1); this.renderer.clear(); this.renderer.debug.checkShaderErrors = import.meta.env.DEV; this.renderer.shadowMap.enabled = true; this.renderer.toneMapping = NeutralToneMapping;
    Character.fine = this.quality.fine; this.steady.reset(this.best, this.choices.steady ? loadRung() : 0); this.quality = relieve(this.quality, this.steady.relief); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.emit('dark', undefined); }); this.input = new Input(canvas); this.ownBubble.className = 'tag'; this.ownBubble.hidden = true; labels.append(this.ownBubble);
    const resize = () => { this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(innerWidth, innerHeight, false); const c = this.view?.camera; if (c) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); } }; addEventListener('resize', resize); this.resize = resize; resize();
  }
  private readonly resize: () => void;
  on<K extends keyof Events>(event: K, handler: Handler<K>) { const set = this.handlers.get(event) ?? new Set(); set.add(handler as Handler<never>); this.handlers.set(event, set); return () => { set.delete(handler as Handler<never>); }; }
  private emit<K extends keyof Events>(event: K, value: Events[K]) { this.handlers.get(event)?.forEach(h => (h as Handler<K>)(value)); }

  /** What the player chose about the picture. Most of it changes at once; smooth edges and textures after loading the page again. */
  get graphics() { return this.choices; }
  set graphics(g: Graphics) { this.choices = g; saveGraphics(g); this.quality = qualityOf(g); this.steady.reset(this.best); saveRung(0); this.applyQuality(); this.resize(); }
  /** Connected to the city; a screen that comes later than the news asks for this. */ linked = false; private readonly pace = new Pace(loadCap(matchMedia('(pointer: coarse)').matches && recommend(readMachine()) === 'low'));
  /** At most this many frames a second; 0 is as many as the screen shows. */
  get cap() { return this.pace.cap; } set cap(v: number) { this.pace.cap = v; saveCap(v); this.steady.reset(this.best); saveRung(0); this.quality = qualityOf(this.choices); this.applyQuality(); this.resize(); }
  private get ratio() { return this.steady.ratio; }
  private get best() { return Math.min(devicePixelRatio, this.quality.pixelRatio); }
  private applyQuality() {
    const q = this.quality; this.sky?.setShadows(q.shadows, q.shadow); this.city?.setQuality(q); this.thingsOld = true; if (this.rain) this.rain.drops = q.rain; if (this.actors) this.actors.reach = q.people; if (this.traffic) this.traffic.reach = q.cars; if (this.farm) { this.farm.fields.density = q.props; this.farm.fields.shade = this.farm.place.shade = q.shadowRadius > 30; this.farm.fields.stir(); }
    if (this.choices.corners) this.corners ??= new Corners(this.choices.smooth ? 4 : 0); else { this.corners?.dispose(); this.corners = null; }
  }
  /** How far one sees now, in metres from the player; Infinity for the whole city. What lies beyond is left out on this machine only. */
  private sight = Infinity;
  private see(wide: boolean) {
    const { reach } = this.quality, v = this.view, c = v.camera; this.sight = reach === Infinity ? reach : this.mode !== 'play' ? reach * 3 + 150 : this.racing?.me ? Math.max(240, reach * 1.8) : this.football?.me ? Math.max(130, reach) : this.badminton?.playing ? Math.min(COURT_SIGHT, reach) : wide || v.mode === 'sky' ? reach * 3 + v.distance * 1.5 : Math.max(reach, this.car ? 110 : 0) + (v.mode === 'follow' ? v.distance : 0);
    const far = this.sight === Infinity ? 6000 : this.sight * 1.05 + 5; if (Math.abs(c.far - far) > 0.5) { c.far = far; c.updateProjectionMatrix(); } if (this.traffic) this.traffic.sight = this.sight; if (this.actors) this.actors.sight = this.sight; return this.sight;
  }
  private shaded = 0;
  private draw() { const s = this.renderer.shadowMap; s.autoUpdate = this.quality.shadowEvery <= 1 || !!this.dressing || this.shaded++ % this.quality.shadowEvery === 0; this.paint(); s.autoUpdate = true; }
  private paint() { if (this.corners) this.corners.render(this.renderer, this.world, this.view.camera); else this.renderer.render(this.world, this.view.camera); }

  async load() {
    const response = await load('/api/v1/world/map');
    this.map = { taxiStands: [], walls: [], ...(await response.json()).data }; this.sky = new Sky(this.world, this.renderer, this.quality.shadow, this.quality.plain); this.shade = new KeptShadows(this.renderer, this.sky.sun); orderByCover(this.renderer); this.rain = new Rain(3600); this.world.add(this.rain.object); this.weather.onThunder = delay => this.sound.thunder(delay, !!this.room);
    this.view = new FollowCamera(this.map, loadCamera()); this.outside = new Collision(this.map); const walls = this.outside; { const resolve = (x: number, z: number) => walls.resolve(...aroundStage(...pushOut(x, z, this.traffic.solid()), this.fair?.stage ?? null), 0.35, true); this.streets = { resolve, step: (x, z, fx, fz) => { const at = resolve(x, z); return this.badminton?.hold(at[0], at[1], fx, fz) ?? at; } }; } this.motion = new Prediction(this.streets, [0, 1.5, 3.4, 5.8]); this.shallows = new Shallows(this.map); this.motion.drag = (x, z) => !this.room && !this.badminton?.playing && this.shallows.deep(x, z) !== null ? SWIM_PACE : 1; this.world.add(this.splashes.object); this.world.add(this.mark.object); const ground = walkingGround(this.map, (x, z, r) => { if (this.standing.hits(x, z)) return [x + 1, z]; const [a, b] = walls.resolve(x, z, r); return a === x && b === z ? this.streets.resolve(x, z) : [a, b]; }); this.places = new PlaceRegistry(this.map); this.places.taken = (x, z) => this.standing.hits(x, z, 0.55) || this.city.things.seats.some(s => Math.hypot(s.x - x, s.z - z) < 1.3); void this.places.ready(); this.planner = new RoutePlanner(this.map, ground, l => this.places.find(l.parcelId)); this.ribbon = new Ribbon((x, z) => this.city.height(x, z)); this.world.add(this.ribbon.object); this.navigator = new Navigator(this.planner, s => this.emit('nav', s), w => this.ribbon!.show(w), label => this.emit('arrived', label)); this.pilot = new Autopilot(ground, { ...this.map.limits, x0: Math.min(this.map.limits.x0, this.map.racing?.bounds.x0 ?? 0, this.map.farm?.bounds.x0 ?? 0) }, g => this.emit('going', g), label => this.emit('chat', { id: performance.now() / 1000, name: '', text: `Không tìm được đường đi bộ tới ${label}.`, system: true }), (at, way) => waitAtLight(this.map.roads, this.cityTime, at, way), async (from, to) => (await this.planner.plan(from, { ...to, place: this.places.at(to.x, to.z) }, 'foot'))?.points ?? null); this.resize(); this.bindInput();
    const pack = People.load(), vehicles = loadVehicles(); this.city = await City.create(this.map, this.quality, Math.min(this.quality.anisotropy, this.renderer.capabilities.getMaxAnisotropy()), p => this.emit('progress', p * 0.8)); this.world.add(this.city.object); this.traffic = new TrafficView(this.city.surface, await vehicles); this.traffic.park(this.map.taxiStands, [...(this.map.sports?.parked ?? []), ...waitingBuses(this.map.bus)], KERB + LIFT); if (this.map.sea) { const edge = builtArea(this.map).z1; this.traffic.ground = (x, z) => (z > edge ? sandHeight(this.map, x, z) : 0); } this.world.add(this.traffic.object); this.bicycles = new BicycleView(); this.bicycles.ground = (x, z) => this.traffic.ground(x, z); this.world.add(this.bicycles.object); this.fair = new FestivalView(this.city.surface, (x, z) => this.city.height(x, z)); this.world.add(this.fair.object); { const b = this.map.park?.bounds; this.feasts = new HolidayView(this.city.lampPosts, b ? { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 } : { x: 0, z: 0 }, (x, z) => this.city.height(x, z)); this.world.add(this.feasts.object); this.feasts.show(this.feast); } this.trouble = new TroubleView((x, z) => this.city.height(x, z)); this.world.add(this.trouble.object);
    this.pack = await pack; this.faces = new FacePictures(this.pack, this.sky.studioLight); this.traffic.drivers = new Drivers(this.pack); this.world.add(this.traffic.drivers.object); this.actors = new Actors(this.pack, this.labels, (x, z) => this.ground(x, z)); this.world.add(this.actors.object, this.actors.umbrellas.object); this.actors.level = (x, z) => this.shallows.deep(x, z); this.actors.stroke = (id, x, level, z, moving) => { if (this.splashes.stroke(id, performance.now() / 1000, x, level, z, moving)) { const at = this.earshot(x, z); this.sound.splash(0.35, at.distance, at.pan); } }; this.actors.onStep = (gain, pan) => this.sound.step(gain, pan); this.street = new Street({ labels: this.labels, sound: this.sound, map: this.map, actors: this.actors, traffic: this.traffic, ground: (x, z) => this.ground(x, z), earshot: (x, z) => this.earshot(x, z), selfId: () => this.selfId, send: m => this.socket?.send(m), shoulder: out => { if (!this.self || this.car || this.bikeId || !this.self.object.visible) return false; this.self.shoulder(out); return true; }, say: text => this.emit('chat', { id: performance.now() / 1000, name: '', text, system: true }), tell: (what, value) => this.emit(what, value as never), hurt: () => { this.reeled = performance.now() / 1000; }, struck: () => this.view.shake(2.2), woman: () => this.look?.gender !== 'male', shake: hard => this.view.shake(hard), tune: (top, pull, drift) => { if (this.driving) Object.assign(this.driving.build, { top, pull, drift }); } }); this.world.add(this.street.object); this.lines = new Lines(this.map, id => (id === this.selfId ? this.self && !this.car ? { body: this.self, yaw: this.player.yaw } : null : this.actors.holder(id)), (n, x, z, own) => this.noise(n, x, z, own), () => this.selfId); this.world.add(this.lines.object); this.gardens = new Gardens(this.map, this.city.surface, () => this.city.now); this.cans = new WateringCans(this.city.surface, (x, z) => { const s = this.earshot(x, z); this.sound.splash(0.16, s.distance, s.pan); }); this.world.add(this.gardens.object, this.cans.object); if (this.map.farm) { this.farm = new Farm(this.map.farm, this.city.surface, { send: m => this.socket?.send(m), clock: () => this.city.now, people: () => this.pack, changed: () => this.emit('farm', undefined), news: n => this.emit('farmnews', n), say: text => this.emit('chat', { id: performance.now() / 1000, name: '', text, system: true }), walls: (key, r) => this.outside.fill(key, r), sound: w => (w === 'level' ? this.sound.success() : w === 'done' ? this.sound.cash() : this.sound.click()) }); this.farmHoes = new Hoes(this.city.surface); this.world.add(this.farm.object, this.farmHoes.object); } if (this.city.sports) this.football = new Football({ send: m => this.socket?.send(m), number: () => this.motion.number(), people: this.pack, labels: this.labels, surface: this.city.surface, place: this.city.sports, sound: this.sound, earshot: (x, z) => this.earshot(x, z), around: () => [this.player, ...this.actors.spots()], changed: () => this.emit('football', undefined), hud: h => this.emit('match', h), left: () => { this.view.led = false; } }); this.city.people = this.pack; if (this.city.park) { this.badminton = new Badminton({ send: m => this.socket?.send(m), surface: this.city.surface, place: this.city.park, sound: this.sound, earshot: (x, z) => this.earshot(x, z), floor: (x, z) => this.city.height(x, z), body: id => (id === this.selfId ? this.self && { body: this.self, x: this.player.x, z: this.player.z } : (h => h && { body: h.body, x: h.body.object.position.x, z: h.body.object.position.z })(this.actors.holder(id))), own: () => this.selfId, aim: () => { const w = this.input.read(this.badminton!.yaw); return { x: w.x, z: w.z }; }, changed: () => { const on = !!this.badminton?.playing; if (this.self) this.self.racket = on; if (on) this.view.led = false; this.emit('badminton', undefined); }, say: text => this.emit('chat', { id: performance.now() / 1000, name: '', text, system: true }), leap: id => { const now = performance.now() / 1000; if (id === this.selfId) this.hopped = now; else this.actors.hop(id, now); } }); this.actors.onCourt = this.badminton.players; this.world.add(this.badminton.object); } if (this.city.racing) this.racing = new Racing({ send: m => this.socket?.send(m), people: this.pack, place: this.city.racing, sound: this.sound, earshot: (x, z) => this.earshot(x, z), look: () => this.look, changed: () => this.emit('racing', undefined), hud: h => this.emit('race', h), seated: on => { if (on) this.kickOff(); this.input.driving = on; this.view.camera.up.set(0, 1, 0); }, labels: this.labels, touch: matchMedia('(pointer: coarse)').matches }); this.applyQuality(); this.emit('progress', 0.86);
    this.sky.setTime(this.minute, this.weather); await this.renderer.compileAsync(this.world, this.view.camera); this.emit('progress', 0.92); const done = await warmUp(this.renderer, this.world, this.view.camera, this.pack); this.emit('progress', 0.98);
    await new Promise(r => setTimeout(r)); this.last = performance.now() / 1000; this.frame(this.last); done(); this.renderer.setAnimationLoop(t => { if (this.resting) { if (t - this.rested < 180) return; this.rested = t; this.settling = 5; this.frame(t / 1000); } else if (this.pace.take(t / 1000)) this.frame(t / 1000); }); this.emit('progress', 1); this.emit('ready', undefined);
  }
  get controls() { return this.input.controls; }
  set controls(c: Controls) { this.input.controls = c; saveControls(c); }
  /** Tells the stick where its picture rests. */
  restStick(x: number, y: number) { this.input.rest = { x, y }; }
  get running() { return this.input.run; }
  set running(on: boolean) { this.input.run = on; }
  /** Does what is most likely wanted here: the thing at hand, or a chat with whoever is near. */
  quick() { if (this.angler.view) return; if (this.prompt) this.use(); else if (this.near) this.greet(); }
  private photoWanted: ((c: HTMLCanvasElement) => void) | null = null; private poses = false;
  /** While the camera is out, names and bubbles stay out of the picture. */
  get posing() { return this.poses; }
  set posing(on: boolean) { this.poses = on; this.labels.hidden = on || this.mode !== 'play'; }
  /** What is on the screen now, drawn once more as sharp as the screen can show, with a filter over it. */
  async photo(filter: Matrix | null): Promise<Blob> {
    const c = await new Promise<HTMLCanvasElement>(give => { this.photoWanted = give; }); if (filter) { const o = c.getContext('2d')!, d = o.getImageData(0, 0, c.width, c.height); applyFilter(d.data, filter); o.putImageData(d, 0, 0); }
    return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.93));
  }
  private drawPhoto() {
    const give = this.photoWanted; if (!give) return; this.photoWanted = null; this.renderer.setPixelRatio(Math.min(2, devicePixelRatio)); this.renderer.setSize(innerWidth, innerHeight, false); this.draw();
    const from = this.renderer.domElement, c = document.createElement('canvas'); c.width = from.width; c.height = from.height; c.getContext('2d')!.drawImage(from, 0, 0); this.resize(); give(c);
  }
  /** Asked before a short touch on the picture does anything. */ aside: (() => boolean) | null = null;
  /** What open windows forbid the player to move. */ holdControls(h: 'none' | 'stick' | 'all') { this.input.lock = h; }
  /** The residents in the same room. */ get present() { return this.room ? this.actors.present() : []; }
  /** The plot of the building the player is in. */ get lotHere(): Lot | null { const r = this.room; if (!r) return null; const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2; return this.map.lots.find(l => { const f = l.building?.footprint; return f && x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1; }) ?? null; }
  private bindInput() {
    this.input.onAside = () => this.aside?.() ?? false;
    this.input.controls = loadControls(); this.input.onStick = s => this.emit('stick', s); this.input.onKeyUp = code => { this.racing?.key(code, false); const b = this.buttons[code]; if (b && this.football?.me) this.football.release(b); }; this.input.onDouble = () => { if (this.mode === 'play' && !this.table && !this.football?.me && !this.racing?.me) this.quick(); };
    this.input.onTurn = (dx, dy) => { if (this.football?.me || this.racing?.me) return; if (this.dressing) this.dressing.rotate(dx, dy); else { this.view.turn(dx, dy); if (this.mode === 'play' && (this.turned += Math.abs(dx)) > 250) { this.turned = 0; this.saw('look'); } } }; this.input.onZoom = s => { if (this.dressing) this.dressing.zoom(s); else if (this.football?.me) { const l = this.football.lens; l.near = Math.min(1.5, Math.max(0.7, l.near + s * 0.06)); } else this.view.zoom(s); };
    this.input.onGrab = (x, y, finger) => this.table?.grab(x, y, finger) ?? false; this.input.onDrag = (x, y) => this.table?.dragTo(x, y); this.input.onDrop = () => this.table?.drop(); this.input.onSlide = (dx, dy) => this.view.slide(dx, dy);
    this.input.onTap = (x, y, finger) => { if (this.football?.me || this.racing?.me) return; if (this.table) this.table.tap(x, y); else if (this.mode === 'play' && !this.room && !this.car && this.touchField(x, y)) return; else if (this.mode === 'play' && finger) this.pickUp(this.car ? null : this.choose(x, y)); else if (this.mode === 'play') { const lot = this.pick(x, y); if (lot) this.emit('parcel', lot); } };
    // A finger that rests opens the thing at once; on open ground it means: walk here.
    this.input.onHold = (x, y) => { if (this.mode !== 'play' || this.table || this.car || this.bikeId || this.football?.me || this.racing?.me) return; navigator.vibrate?.(12); const p = this.choose(x, y); if (p?.kind === 'person') { this.pickUp(p); if (p.key || p.talks) this.address(p); return; } if (p?.kind === 'lot' && this.pickAt(x, y).solid) { this.pickUp(p); this.emit('parcel', p.lot!); return; } if (p?.kind === 'car') { this.pickUp(p); this.approach(p); return; } const at = this.groundAt(x, y); if (at && !this.room) { this.pickUp({ kind: 'spot', id: 0, name: 'Chỗ này', note: '', ...at }); this.walkTo(at, 'chỗ đã chọn'); } }; this.input.onKey = code => { if (this.table) { this.emit('key', code); return; } if (this.racing?.me && !this.dressing) { if (!this.racing.key(code, true) && (code === 'Enter' || code === 'Escape' || code === 'Tab')) this.emit('key', code); return; } if (this.football?.me && !this.dressing) { const b = this.buttons[code]; if (b) this.football.press(b); else if (code === 'KeyC') { this.football.lens.next(); this.emit('football', undefined); } else if (code === 'Enter' || code === 'Escape' || code === 'Tab') this.emit('key', code); return; } if (this.mode === 'play' && this.badminton?.playing) { const k = ({ Space: 2, KeyL: 2, KeyE: 0, KeyK: 0, KeyQ: 1, KeyJ: 1 } as Record<string, Stroke>)[code]; if (k !== undefined) this.swing(k); else if (code === 'KeyW' || code === 'ArrowUp') this.spring(); else if (code === 'Enter' || code === 'Escape') this.emit('key', code); return; } if (code === 'KeyC') this.input.walk = !this.input.walk; if (this.mode === 'play' && this.car && code === 'KeyV') this.nextCarView(); else if (this.mode === 'play' && this.bikeId && code === 'KeyV') this.nextBikeView(); else if (this.mode === 'play') { if (code === 'Space' && !this.angler.view && !this.bikeId) this.jump(); if (code === 'KeyX') this.punch(); if (code === 'KeyH') { if (this.bikeId) this.ringBell(); else this.honk(); } if (code === 'KeyL') this.toggleLock(); const wanted = ({ KeyV: 'eyes', KeyK: 'cinema', KeyG: 'sky' } as Record<string, CameraMode>)[code]; if (wanted) this.watch(this.view.mode === wanted ? 'follow' : wanted); this.emit('key', code); } };
  }
  /** Finds the lot under the cursor from the map itself, so no triangle tests are needed. */
  private pick(x: number, y: number): Lot | null { return this.pickAt(x, y).lot; }
  private groundAt(x: number, y: number) { const ray = new Raycaster(); ray.setFromCamera(new Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.view.camera); const { origin: o, direction: d } = ray.ray, t = d.y < -0.02 ? o.y / -d.y : Infinity; return t < 160 ? { x: o.x + d.x * t, z: o.z + d.z * t } : null; }
  /** A touch on a plot of the farm land shows what grows there. People and cars in front of it come first. */
  private touchField(x: number, y: number) { const at = this.groundAt(x, y); if (!this.farm || !at || !this.farm.inside(at.x, at.z)) { this.farm?.forget(); return false; } const p = this.choose(x, y); if (p && p.kind !== 'lot') return false; if (!this.farm.touch(at.x, at.z)) return false; this.pickUp(null); this.sound.click(); return true; }
  /** near: how far away the building is; solid: a building, not just its garden. */
  private pickAt(x: number, y: number): { lot: Lot | null; near: number; solid: boolean } {
    const ray = new Raycaster(); ray.setFromCamera(new Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.view.camera); const { origin: o, direction: d } = ray.ray; let best: Lot | null = null, near = Infinity;
    let wall = Infinity, solid = false; for (const l of this.map.lots) { const b = l.building, w = b ? rayBox(o, d, b.footprint, 0, 4.2 + b.floors * 3.4) : Infinity, t = Math.min(w, rayBox(o, d, l.bounds, 0, 0.3)); wall = Math.min(wall, w); if (t < near) { near = t; best = l; solid = w <= t; } } return { lot: best, near: wall, solid };
  }

  // --- the dressing room
  /** Opens the room where somebody is made or gets dressed; the city waits meanwhile. */
  async openStudio(look: CharacterLook): Promise<Stage> {
    this.dressing?.dispose(); const stage = this.dressing = new Stage(this.pack, this.sky.studioLight, this.quality.fine); this.input.drop(); this.input.enabled = true; this.input.driving = true; this.labels.hidden = true; if (this.mode === 'title') this.mode = 'studio'; await stage.dress(look); return stage;
  }
  /** The even light in which things are shown in windows. */ get studio() { return this.sky.studioLight; }
  get inStudio() { return !!this.dressing; }
  closeStudio() { this.dressing?.dispose(); this.dressing = null; this.input.driving = this.car?.seat === 'driver' || !!this.bikeId; if (this.mode === 'studio') this.showTitle(); else if (this.mode === 'play') this.labels.hidden = this.poses; }
  /** A portrait of somebody, drawn with one of the next frames. */
  pictureOf(look: CharacterLook): Promise<string> { return this.faces.of(look); }
  /** The player's own face. */
  face(): Promise<string> { return this.look ? this.faces.of(this.look) : Promise.resolve(''); }
  showTitle() { this.mode = 'title'; this.input.enabled = false; this.labels.hidden = true; }

  // --- playing
  async enter(api: Api, characterId: string, look: CharacterLook) {
    this.self?.dispose(); this.self = new Character(this.pack, 'high'); await this.self.setLook(look); this.look = look; this.selfKey = characterId; this.world.add(this.self.object); this.settled = false; this.mode = 'play'; this.input.enabled = true; this.labels.hidden = false; this.connect(api, characterId);
  }
  private connect(api: Api, characterId: string) { this.socket = new WorldSocket(() => api.ticket(characterId), m => this.receive(m), s => { this.linked = s === 'online'; if (!this.linked) { this.actors.clear(); this.pilot.stop(); } this.emit('state', s); }); }
  /** New clothes: the server reads the look when a connection starts, so everyone sees the change after a quick reconnect. */
  async wear(api: Api, characterId: string, look: CharacterLook) { this.look = look; await this.self?.setLook(look); await this.socket?.close(); this.connect(api, characterId); }
  async leave() { this.cards.clear(); this.billiards.clear(); this.pilot.stop(); this.pickUp(null); this.stopBuilding(); this.stopPlanning(); this.football?.clear(); this.racing?.clear(); this.currentQuest = null; this.setCar(null); this.setBike(0); this.bicycles?.clear(); this.street.leave(); this.parked = null; this.setShift(null); this.tripGuests.clear(); this.trips = { duty: false, trip: null }; this.emit('trips', this.trips); this.showRoom(null); this.view.room = null; const s = this.socket; this.socket = null; this.actors.clear(); this.angler.close(); this.lines?.clear(); this.self?.dispose(); this.self = null; this.guide(null); this.showTitle(); await s?.close(); }
  private receive(m: ServerMessage) {
    const now = performance.now() / 1000; if (this.street.receive(m, now)) return; if (isFootball(m)) { if (m.t === 'fin' && m.p >= 0 && !this.football?.me) this.kickOff(); this.football?.receive(m, now); return; } if (isRacing(m)) { this.racing?.receive(m, now); return; } if (isCards(m)) { this.cards.receive(m, now); return; } if (isBilliards(m)) { if (m.t === 'biroom' && m.room) { this.angler.close(); this.pilot.stop(); this.pickUp(null); this.stopEmote(); if (this.prompt) this.emit('prompt', this.prompt = ''); } this.billiards.receive(m, now); return; } if (isBadminton(m)) { if (m.t === 'bplay' && m.court >= 0) { this.angler.close(); this.pilot.stop(); this.pickUp(null); this.stopEmote(); if (this.prompt) this.emit('prompt', this.prompt = ''); } this.badminton?.receive(m, now); return; } if (isFarm(m)) { this.farm?.receive(m, now); return; }
    switch (m.t) {
      case 'hello': this.selfId = m.id; this.football?.clear(); this.racing?.clear(); this.badminton?.clear(); this.billiards.clear(); this.lines!.clear(); this.angler.close(); this.trouble!.clear(); this.emit('incidents', undefined); if (this.car) { this.setCar(null); this.view.alight(this.player.yaw); } if (this.bikeId) { this.setBike(0); this.view.alight(this.player.yaw); } this.tripGuests.clear(); this.trips = { duty: false, trip: null }; this.emit('trips', this.trips); this.clock = { minute: m.minute, at: now }; this.showRoom(null); this.setShift(null); this.tired = m.tired; this.setEnergy(m.energy); this.setNeeds(m.needs); this.setHealth(m.health); this.setExam(null); this.traffic.announce(m.vehicles); this.street.begin(m.dents); this.settleHomes(m.homes); this.settleLots(m.now, m.lots); this.gardens.begin(m.crops, m.beds); this.farm?.begin(m.farms, m.farmcrops, m.farmland, this.selfKey); this.ripe = null; this.emit('garden', undefined); this.settleShops(m.shops); this.setWeather(m.weather); this.celebrate(m.festival); this.setTalk(null); this.motion.place(m.x, m.z, m.speeds); if (!this.settled) { this.settled = true; this.view.yaw = this.lookHome(m.x, m.z); this.view.focus.set(m.x, 1.5, m.z); this.city.settle(new Vector3(m.x, 0, m.z)); } break;
      case 's': if (this.driving && m.c) this.driving.confirm(m.q, { x: m.c[0], z: m.c[1], yaw: m.c[2], speed: m.c[3], steer: m.c[4] }); else if (this.bikeRide && m.myb) this.bikeRide.confirm(m.q, { x: m.myb[0], z: m.myb[1], yaw: m.myb[2], speed: m.myb[3], steer: m.myb[4] }); else if (!this.car && !this.bikeId && !this.football?.me && !this.racing?.me) this.motion.confirm(m.q, m.x, m.z); this.actors.receive(m.a, now); this.traffic.receive(m.v, now); this.traffic.receiveOwned(m.o, now); this.bicycles.receive(m.bk); this.street.seen(m.pt, now); { const mine = m.o.find(o => o[9] & 2); if (mine) { this.parked = { x: mine[3], z: mine[4] }; this.setLocked(!!(mine[9] & 1)); } } this.emit('online', m.n); break;
      case 'door': { this.closeDoor(); const lot = this.map.lots[m.lot]; if (lot && m.room) { m.room.mine = m.mine; this.setDoor(lot, m.room, m.lights ?? true, !!m.open); } else if (!this.room) this.city.open(''); if (!this.room) this.motion.collision = this.door?.way ?? this.streets; this.findPrompt(); break; }
      case 'doorstate': { if (this.door) this.door.way.open = m.open; if (this.porch) this.porch.open = m.open; this.findPrompt(); break; }
      case 'room': { if (m.walk) { this.stepOver(m.room, !!m.mine, m.lights ?? true); break; } this.stroll = null; this.stairFrom = 0; this.angler.close(); this.pilot.stop(); this.pickUp(null); if (!m.again) this.setExam(null); const from = this.room; if (m.room) m.room.mine = m.mine; else this.closeDoor(); this.showRoom(m.room, !!m.open); this.motion.jump(m.x, m.z, m.room ? this.door?.way ?? new RoomCollision(m.room) : this.streets); Object.assign(this.player, { x: m.x, z: m.z, yaw: m.yaw, y: this.ground(m.x, m.z) }); if (this.table) break; if (m.again) this.view.room = this.holding(m.room); else { this.enterView(m.yaw); const s = m.room?.front ?? 1; if (from && m.room && from.doorX === m.room.doorX && from.floor !== m.room.floor) this.view.yaw = (m.room.floor ?? 0) > (from.floor ?? 0) ? Math.atan2(-s, -0.5 * s) : Math.atan2(-0.35 * s, -s); else this.sound.door(); } this.lit = m.lights ?? true; this.inside?.lights(this.lit); this.setTask(null); if (!m.room && this.shift?.station !== -1) this.setShift(null); else this.placeMarker(); break; }
      case 'car': if (m.id) { this.angler.close(); this.board(m); } else { this.setCar(null); this.motion.jump(m.x, m.z, this.streets); Object.assign(this.player, { x: m.x, z: m.z, yaw: m.yaw }); this.view.alight(m.yaw); this.sound.door(); } break;
      case 'bike': if (m.id) { this.angler.close(); this.mountBike(m); } else { this.setBike(0); this.motion.jump(m.x, m.z, this.streets); Object.assign(this.player, { x: m.x, z: m.z, yaw: m.yaw }); this.view.alight(m.yaw); this.sound.click(); } break;
      case 'bell': { const s = this.earshot(m.x, m.z); this.sound.bell(s.distance, s.pan); break; }
      case 'lock': this.sound.click(); this.setLocked(m.locked); this.emit('chat', { id: now, name: '', text: m.locked ? 'Đã khóa xe.' : 'Đã mở khóa xe.', system: true }); break;
      case 'act': if (m.seconds) { this.player.yaw = m.yaw ?? this.player.yaw; this.emote = m.motion ?? ''; this.emoteUntil = now + m.seconds; } else this.emote = ''; this.emit('act', { seconds: m.seconds, label: m.label ?? '', sleep: m.motion === 'lie' }); break;
      case 'home': this.settleHomes([m.home]); break; case 'lots': this.settleLots(m.now, m.lots); break; case 'weather': this.setWeather(m.kind); break; case 'shops': this.settleShops(m.list); break; case 'business': this.emit('business', undefined); break; case 'city': this.emit('city', m.news); break; case 'light': this.lit = m.on; this.inside?.lights(m.on); this.sound.door(); break; case 'open': if (m.panel === 'billiards') { this.pilot.stop(); this.emit('pooltable', m.pitch ?? 1); break; } if (m.panel === 'fishing') { this.stopEmote(); this.pilot.stop(); this.angler.open(); } if (m.panel === 'farm') { this.pilot.stop(); this.emit('farmpage', { tab: m.tab ?? 'home', plot: m.plot ?? null }); } else if (m.panel === 'racing') { this.pilot.stop(); this.emit('paddock', m.tab ?? 'race'); } else if (m.panel === 'badminton' || m.panel === 'park') { this.pilot.stop(); this.emit('park', { page: m.panel, tab: m.tab ?? 'play', court: m.pitch ?? 0 }); } else if (m.panel === 'football') { this.pilot.stop(); this.emit('ground', { tab: m.tab ?? 'play', pitch: m.pitch ?? 0 }); } else if (m.panel === 'suites' || m.panel === 'suite') this.emit('suitepage', { parcel: m.tab ?? '', code: m.pitch }); else if (m.panel === 'casino') this.emit('casinopage', m.tab ?? 'chips'); else if (m.panel === 'bus') { this.pilot.stop(); this.emit('buspage', m.pitch ?? -1); } else this.emit('open', m.panel); break;
      case 'beds': this.gardens.receive(m.beds); this.emit('garden', undefined); break;
      case 'picked': this.sound.success(); this.emit('chat', { id: now, name: '', text: `Thu được ${m.quantity} ${m.name.toLowerCase()}, thêm ${m.xp} điểm làm vườn.${m.up ? ` Lên cấp làm vườn ${m.level}!` : ''}`, system: true }); this.emit('garden', undefined); break;
      case 'line': this.lines!.receive(m, now); if (m.id === this.selfId) this.angler.line(m); break; case 'pull': this.angler.pull(m); break; case 'tackle': this.emit('tackle', undefined); break;
      case 'catch': this.angler.caught(m); this.sound.success(); this.emit('tackle', undefined); break;
      case 'seat': { const near = (s: { x: number; z: number }) => Math.abs(s.x - m.x) < 0.05 && Math.abs(s.z - m.z) < 0.05, seat = this.room ? null : this.map.sports?.seats.find(near), high = this.room ? null : this.map.racing?.seats.find(near); this.perch = seat ? this.city.sports!.base + LIFT + seat.y : high ? BASE + high.y : null; this.motion.sit(m.x, m.z, m.rise); this.player.yaw = m.yaw; this.emote = 'sit'; this.emoteUntil = Infinity; } break;
      case 'shift': if (this.shift) this.sound.success(); this.setShift(m); break;
      case 'social': if (m.kind !== 'changed') this.sound.chat(); this.emit('social', m); break;
      case 'task': this.setTask(m); break; case 'needs': this.setNeeds(m.v); this.setHealth(m.h); break; case 'clinic': if (m.step) this.sound.success(); this.setExam(m); break; case 'bag': this.emit('bag', undefined); break;
      case 'answer': this.emit('answer', m); if (m.done) this.setTask(null); else this.sound.click(); break;
      case 'paid': this.setShift(null); if (m.gross) this.sound.cash(); this.emit('paid', m); this.emit('money', undefined); break;
      case 'order': this.emit('order', m.code); break;
      case 'energy': this.setEnergy(m.value); break; case 'money': this.sound.cash(); this.emit('money', undefined); break;
      case 'actor': this.actors.add(m); break; case 'gone': this.actors.remove(m.id); this.lines!.forget(m.id); break;
      case 'chat': this.sound.chat(); this.emit('chat', { id: now, name: m.name, text: m.text }); if (m.id === this.selfId) { this.ownBubble.replaceChildren(Object.assign(document.createElement('span'), { textContent: m.text })); this.bubbleUntil = now + 6; } else this.actors.say(m.id, m.text, now); break;
      case 'quest': if (m.praise) this.sound.success(); this.currentQuest = m; this.placeMarker(); this.emit('quest', m); break; case 'step': this.emit('step', m.amount); break;
      case 'festival': this.celebrate(m); break; case 'litter': this.fair!.clean(m.id); if (this.festival) this.emit('festival', this.festival); break;
      case 'cleaned': this.sound.success(); this.emit('chat', { id: now, name: '', text: `Công viên đã sạch, nhờ công của ${m.people} người.`, system: true }); break;
      case 'level': this.level = m; this.emit('level', m); break; case 'feat': this.sound.success(); this.emit('feat', m); break; case 'title': this.actors.title(m.id, m.title); break;
      case 'trip': { const was = this.trips.trip; if (was?.guestId && was.guestId !== m.trip?.guestId) this.tripGuests.set(was.guestId, now + 8); this.trips = { duty: m.duty, trip: m.trip }; this.emit('trips', this.trips); break; }
      case 'reward': this.sound.cash(); this.emit('reward', m); this.emit('money', undefined); break;
      case 'talk': this.setTalk(m); this.actors.say(m.id, m.text, now); this.sound.chat(); break;
      case 'poker': this.emit('poker', m.table); break;
      case 'said': this.emit('said', m); break;
      case 'ring': this.sound.door(); this.emit('ring', this.ring = { parcel: m.parcel, code: m.code, who: m.who, name: m.name, label: m.label }); break;
      case 'fuel': this.fuel = { left: m.left, range: m.range, filling: m.filling }; this.emit('fuel', this.fuel); break;
      case 'bus': this.bus = m.state === 'wait' ? { to: m.to ?? '', at: now + (m.left ?? 0) } : null; this.emit('bus', this.bus); if (m.state === 'wait') this.pilot.stop(); else if (m.state === 'ride') this.taxiRide({ to: m.to ?? '', bus: true }); else if (m.state === 'there' || m.state === 'off') this.taxiRide(null); break;
      case 'lap': if (m.s === null) this.lap = null; else { this.lap = { at: now - m.s, done: m.done ?? 0, time: m.time, best: m.best, record: m.record, told: now }; if (m.time) this.sound.success(); else if (!m.s && !m.done) this.sound.click(); } this.emit('lap', this.lap); break;
      case 'jump': this.actors.hop(m.id, now); break; case 'say': this.actors.say(m.id, m.text, now); break; case 'incident': this.alarm(m); break;
      case 'horn': { const s = this.earshot(m.x, m.z); this.sound.horn(s.distance, s.pan); break; }
      case 'notice': this.emit('chat', { id: now, name: '', text: m.text, system: true }); break;
    }
  }
  /** The own footballer takes over from the one who walks. */
  private kickOff() { this.angler.close(); this.pilot.stop(); this.pickUp(null); this.stopEmote(); this.setTalk(null); if (this.near) this.emit('near', this.near = null); if (this.prompt) this.emit('prompt', this.prompt = ''); this.perch = null; this.view.use('follow', this.subject(0)); }
  /** Someone who arrives in front of a house looks at it. */
  private lookHome(x: number, z: number) { for (const l of this.map.lots) if (l.starter && l.building) { const f = l.building.footprint, dx = (f.x0 + f.x1) / 2 - x, dz = (f.z0 + f.z1) / 2 - z; if (Math.hypot(dx, dz) < 14) return Math.atan2(-dx, -dz); } return 0; }
  private settleHomes(list: HomeState[]) { let changed = false; for (const h of list) { const [index, level] = h, l = this.map.lots[index], had = l.building?.level; if (l.parcelId === this.home) { this.ownState = h; this.emit('house', undefined); } if (this.city.showHome(h)) this.outside.house(l); else if (had !== level && l.building) this.outside.add(l.building.footprint); changed ||= had !== level; } this.thingsOld = true; if (changed) { this.cityChanged(); this.emit('homes', undefined); } }
  private setWeather(kind: WeatherKind) { this.weather.set(kind); if (this.driving) this.driving.build.grip = GRIP[kind]; if (this.bikeRide) this.bikeRide.grip = GRIP[kind]; this.emit('weather', kind); }
  private settleShops(list: ShopState[]) { const open = new Map(list.map(([i, name, style]) => [i, { name, style }])); let changed = false; this.map.lots.forEach((l, i) => { if ((l.shop || open.has(i)) && this.city.showShop(l, open.get(i) ?? null)) changed = true; }); if (changed) { this.emit('city', undefined); this.emit('business', undefined); } }
  private settleLots(now: number, list: LotState[]) { this.city.clock = now; let changed = false; for (const s of list) if (this.city.showLot(s)) { changed = true; this.outside.house(this.map.lots[s.i]); } this.thingsOld ||= changed; if (changed) { this.cityChanged(); this.emit('homes', undefined); this.emit('city', undefined); } }
  /** Height a foot stands on: the room's floor inside, the street or pavement outside. */
  private stairFrom = 0;
  private ground(x: number, z: number) { const r = this.room ?? this.door?.room, w = this.door?.way; if (w && Math.abs(x - w.x) < 1.15 && w.out(z) > -0.35 && w.out(z) < 1.8) return KERB + DOORWAY.low; return r && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 ? floorOf(r) + riseAt(r, x, z, this.stairFrom) : this.shallows.feet(x, z, this.city.height(x, z) + (this.fair?.rise(x, z) ?? 0)); }
  private shallows!: Shallows; private readonly splashes = new Splashes(); /** In deep water now. */ private wet = false; private jumps = 0; private flew = false; private still = 0;
  private trackStair(x: number, z: number) { const r = this.room; if (!r?.flights) { this.stairFrom = 0; return; } for (const [x0, z0, x1, z1, along, foot, head, , by] of r.flights) { if (x > x0 && x < x1 && z > z0 && z < z1) { if (by !== 0) { this.stairFrom = by > 0 ? 1 : -1; return; } if (this.stairFrom === 0) { const t = Math.min(1, Math.max(0, ((along ? x : z) - foot) / (head - foot))); this.stairFrom = t > 0.5 ? -1 : 1; } return; } } this.stairFrom = 0; }
  private limit<T extends { pace: number }>(go: T): T { return go.pace === 3 && this.energy < this.tired ? { ...go, pace: 2 } : go; }
  private setEnergy(value: number) { this.energy = value; this.emit('energy', value); }
  private lit = true;
  /** What holds the camera: the walls of a room, or only the railing far below on a roof. */
  private holding(r: Room | null) { return r && (r.style === 'roof' ? { x0: r.x0 - 9, z0: r.z0 - 9, x1: r.x1 + 9, z1: r.z1 + 9, floor: floorOf(r), height: 60 } : { ...r, floor: floorOf(r) }); }
  private enterView(yaw: number) { this.view.enter(this.holding(this.room), yaw); }
  /** The house whose front door the server opened for this player. While nothing else covers the street, `porch` is its leaf and `rooms` what one sees through it. */
  private door: { lot: Lot; room: Room; way: Doorway; lit: boolean } | null = null; private porch: Porch | null = null; private rooms: InteriorView | null = null; private stroll: { x: number; z: number }[] | null = null;
  private attachExterior(room: Room, lot: Lot | null | undefined) {
    const b = lot?.building; if (!b) return;
    if (room.style === 'cottage') {
      room.build = b.build ?? 0; room.house = modelOf(b);
      room.wallColor = WALL_HEX[b.wall ?? 0]; room.roofColor = ROOF_HEX[b.roof ?? 0]; room.doorColor = DOOR_HEX[b.door ?? 0];
      return;
    }
    room.extStyle = b.style; room.extSeed = b.seed;
    room.extW = b.footprint.x1 - b.footprint.x0; room.extD = b.footprint.z1 - b.footprint.z0;
    room.extFloors = b.floors;
  }
  private setDoor(lot: Lot, room: Room, lit: boolean, open = false) { this.attachExterior(room, lot); const way = new Doorway(room, this.streets, new RoomCollision(room)); way.open = open; this.door = { lot, room, way, lit }; this.motion.collision = this.door.way; if (!this.table) this.hang(open); }
  /** Puts the leaf in its frame and the rooms behind it. */
  private hang(open = false) {
    const d = this.door; if (!d) return; this.city.open(d.lot.code); const tent = modelOf(d.lot.building!) === TENT && (d.lot.building!.level ?? 1) < 3 && !d.lot.building!.build;
    this.porch = new Porch(d.way.x, d.way.line, d.way.front, HOME_DOORS[d.lot.building!.door ?? 0], this.city.surface, tent ? 0.14 : 0, SQUARE_DOORS.includes(d.lot.building!.build ?? 0));
    this.porch.open = open; this.porch.swing = open ? 1 : 0; this.world.add(this.porch.object);
    if (this.inside && this.room) { this.rooms = this.inside; } else { this.rooms = new InteriorView(d.room, this.city.surface); this.world.add(this.rooms.object); this.rooms.lights(d.lit); }
  }
  /** Takes the leaf and the rooms away again; forget: the server shut the door too. */
  private closeDoor(forget = true) { if (this.rooms && this.rooms !== this.inside) this.rooms.dispose(); this.rooms = null; this.porch?.dispose(); this.porch = null; this.view.gate = null; if (forget) this.door = null; }
  /** The same steps go on, only now they count inside, or outside again. */
  private stepOver(room: Room | null, mine: boolean, lit: boolean) {
    if (room) room.mine = mine; const d = this.door; this.room = this.actors.room = room; if (room) this.setExam(null); this.setTask(null); this.lit = lit;
    if (!this.table) { if (!d || !this.rooms) { this.showRoom(room); this.motion.collision = room ? new RoomCollision(room) : this.streets; } else { this.inside = room ? this.rooms : null; this.rooms.lights(room ? lit : d.lit); } this.view.room = this.holding(room); }
    if (!room && this.shift?.station !== -1) this.setShift(null); else this.placeMarker(); this.emit('room', room);
  }
  /** The leaf swings, and the house gives way to its rooms while the view is inside. */
  private frameDoor(dt: number) {
    const d = this.door, porch = this.porch; if (!d || !porch || !this.rooms) return; if (porch.update(dt)) this.sound.door();
    const r = d.way; this.view.gate = porch.swing > 0.6 ? { x: r.x, line: r.line, front: r.front, half: DOORWAY.half - 0.08, top: KERB + DOORWAY.top - 0.18, room: { ...d.room, floor: floorOf(d.room) } } : null;
  }
  /** What of the house is drawn, decided by where the view is, not the player: so nothing changes in the picture when somebody walks through. */
  private frameHouse() {
    const d = this.door; if (!d || !this.rooms || !this.porch) return; const within = this.view.gate ? this.view.indoors : !!this.room; this.within = within;
    this.city.hide(within ? d.lot.code : ''); this.sky.indoors = within; nightLight.indoors.value = within ? 1 : this.porch.swing > 0 ? 0.4 : 0; this.rooms.object.visible = within || this.porch.swing > 0;
  }
  /** The view is in a room. */ private within = false;
  private get held(): Room | null { return this.porch ? (this.within ? this.door!.room : null) : this.room; }
  /** Walks through the front door by itself, for those who would rather press a button. */
  private walkThrough(): boolean { const w = this.door?.way, p = this.player; if (!w || !w.open || !this.porch || (this.room && this.room !== this.door!.room && this.room.floor)) return false; const at = (u: number) => ({ x: w.x, z: w.line + w.front * u }), u = w.out(p.z); if (Math.abs(p.x - w.x) > 5 || Math.abs(u) > 4) return false; this.stroll = this.room ? [at(-1.1), at(1.1)] : [at(0.9), at(-1.5)]; return true; }
  toggleDoor() { this.socket?.send({ t: 'door' }); }
  stepDoor() { if (!this.walkThrough()) this.socket?.send({ t: 'u' }); }
  private doorState: 'open' | 'closed' | null = null;
  private strolling(): { x: number; z: number; pace: number } | null { const to = this.stroll?.[0], p = this.player; if (!to) return null; const dx = to.x - p.x, dz = to.z - p.z, l = Math.hypot(dx, dz); if (l > 0.18) return { x: dx / l, z: dz / l, pace: 1 }; this.stroll!.shift(); if (!this.stroll!.length) this.stroll = null; return this.strolling(); }
  private showRoom(room: Room | null, open = false) {
    // The front wall tells which house it is: a house that has just grown may be known here with its old back wall.
    // Rear-facing apartment flats / hotel suites sit on the opposite facade of their building (`b.facing === -room.front`).
    const street = room && (room.front > 0 ? room.z1 : room.z0), lot = room && (
      this.map.lots.find(({ building: b }) => b && room.doorX > b.footprint.x0 && room.doorX < b.footprint.x1 && b.facing > 0 === room.front > 0 && Math.abs((room.front > 0 ? b.footprint.z1 : b.footprint.z0) - street!) < 0.35)
      ?? (room.suite ? this.map.lots.find(({ building: b }) => b && room.doorX > b.footprint.x0 && room.doorX < b.footprint.x1 && Math.abs((room.front > 0 ? b.footprint.z1 : b.footprint.z0) - street!) < 0.35) : undefined)
    );
    // On the drawing board nothing of the room is drawn, but its walls and its door count from now on.
    if (this.table) { this.room = this.actors.room = room; if (room) { this.door = null; if (lot && room.style === 'cottage' && !room.floor) this.setDoor(lot, room, this.lit, open); } return; }
    const kept = this.door, same = !room && !!kept; this.closeDoor(!same); this.inside?.dispose(); this.inside = null; this.room = this.actors.room = room; this.sky.indoors = !!room && room.style !== 'roof'; this.city.hide(lot?.code ?? '');
    if (room) { this.attachExterior(room, lot); this.inside = new InteriorView(room, this.city.surface); this.world.add(this.inside.object); if (lot && room.style === 'cottage') this.city.open(lot.code); if (lot && room.style === 'cottage' && !room.floor) this.setDoor(lot, room, this.lit, open); } else if (this.door) { this.hang(this.door.way.open); this.motion.collision = this.door.way; } else this.city.open(''); this.emit('room', room);
  }
  setTask(task: Task | null) { if (this.task === task) return; this.task = task; this.emit('task', task); }
  answer(picks: number[]) { this.socket?.send({ t: 'answer', picks }); }
  /** Takes the lift the player stands in front of. */
  ride(floor: number) { this.socket?.send({ t: 'floor', n: floor }); }
  /** Eats, drinks or uses something from the bag. */
  take(code: string) { this.socket?.send({ t: 'take', code }); }
  private setHealth(v: number) { if (v !== this.health) this.emit('health', this.health = v); }
  private setExam(e: ExamState | null) { if (!e && !this.exam) return; this.exam = e; this.placeMarker(); this.emit('exam', e); }
  closeExam() { this.setExam(null); }
  private setNeeds(v: number[]) { this.needs = v; this.emit('needs', v); }
  private setShift(shift: Shift | null) {
    if (this.shift !== shift) this.setTask(null); this.shift = shift; this.placeMarker(); this.emit('shift', shift);
  }
  /** A ring over the place the current task, or else the guide, is about. */
  private placeMarker() {
    this.marker?.removeFromParent(); this.marker?.geometry.dispose(); if (this.marker) (this.marker.material as MeshBasicMaterial).dispose(); this.marker = null; const p = this.player, wanted = this.currentQuest?.station, s = this.shift ? this.room?.stations[this.shift.station] : this.exam ? this.room?.stations.find(q => q.id === this.exam!.station) : wanted ? this.room?.stations.filter(q => q.action === wanted).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] : undefined;
    if (s) { this.marker = new Mesh(new TorusGeometry(0.16, 0.045, 12, 28), new MeshBasicMaterial({ color: '#ffb238', fog: false })); this.marker.position.set(s.x + Math.sin(s.yaw) * 0.5, this.player.y + 1.9, s.z + Math.cos(s.yaw) * 0.5); this.world.add(this.marker); }
  }
  /** Trees, lamps, benches and bushes, gathered again after something was planted or built. */
  get standing() { if (this.thingsOld && this.city) { this.thingsOld = false; const { posts, seats } = this.city.things; this.things.fill([...posts, ...mapPosts(this.map)], seats); } return this.things; }
  /** What the action key does here. The server decides again when it is pressed. */
  private findPrompt() {
    const p = this.player, r = this.room, drop = this.shift?.target; let text = ''; let dState: 'open' | 'closed' | null = null; if (this.task) { const s = r?.stations[this.shift?.station ?? -1]; if (!s || Math.hypot(s.x - p.x, s.z - p.z) > 1.1) this.setTask(null); }
    if (this.angler.view) this.angler.check(); else if (this.motion.seated && !this.task && this.emote === 'sit') text = 'Đứng dậy'; else if (this.emote && performance.now() / 1000 < this.emoteUntil && (this.emote === 'sit' || Number.isFinite(this.emoteUntil)) || this.task) text = ''; else if (!r && !this.car && drop && !this.view.wide && this.map.lots.some(l => { const b = l.building; if (!b) return false; const f = b.footprint, out = b.facing > 0 ? p.z - f.z1 : f.z0 - p.z; return drop.x > f.x0 && drop.x < f.x1 && drop.z > f.z0 - 2 && drop.z < f.z1 + 2 && out >= 0 && out <= 3.5 && p.x > f.x0 - 0.5 && p.x < f.x1 + 0.5; })) text = 'Trao hàng';
    else if (r) { const s = r.stations.map(q => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).filter(q => q.d < 1.1).sort((a, b) => a.d - b.d)[0]?.q; if (s && (s.action !== 'work' || this.shift?.station === s.id)) text = s.label; else if (!r.floor && Math.abs(p.x - r.doorX) < 1.3 && Math.abs(p.z - (r.front > 0 ? r.z1 : r.z0)) < 1.5) { if (this.door && r.style === 'cottage') { dState = this.door.way.open ? 'open' : 'closed'; text = dState === 'open' ? 'Đóng cửa' : 'Mở cửa'; } else text = 'Ra ngoài'; } }
    else if (this.car || this.bikeId) text = this.car?.seat === 'driver' && Math.abs(this.carSpeed) < 0.5 ? this.atGarage ? REPAIR : atPump(this.map.petrol, p.x, p.z) && (this.fuel?.left ?? 100) < 99 && !this.fuel?.filling ? FILL : '' : ''; else if (!this.view.wide && (this.beside = this.traffic.carAt(p.x, p.z, 1.35)) && (this.beside.mine || !this.beside.locked)) text = this.beside.mine ? 'Lên xe' : this.beside.full ? '' : 'Ngồi ghế bên';
    else if (!this.view.wide && this.bicycles?.near(p.x, p.z, 1.65)) text = this.bicycles.near(p.x, p.z, 1.65)!.moto ? 'Lên xe máy' : 'Lên xe đạp'; else if (!this.view.wide && this.bicycles?.seat(p.x, p.z)) text = 'Ngồi sau xe';
    else if (!this.view.wide && this.fair?.reach(p.x, p.z)) text = 'Nhặt rác';
    else if (!this.view.wide && (text = this.bedPrompt(p.x, p.z))) { /* a bed of a garden */ }
    else if (!this.view.wide) { const d = this.door; if (d && Math.abs(p.x - d.way.x) < 2.2 && d.way.out(p.z) >= -0.35 && d.way.out(p.z) <= 2.8) { dState = d.way.open ? 'open' : 'closed'; text = dState === 'open' ? 'Đóng cửa' : 'Mở cửa'; } else { const l = this.map.lots.find(q => { const b = q.building; if (!b || (b.style === 'cottage' && !q.starter)) return false; const f = b.footprint, out = b.facing > 0 ? p.z - f.z1 : f.z0 - p.z; return out >= 0 && out <= 3.5 && p.x > f.x0 - 0.5 && p.x < f.x1 + 0.5; }); if (l) text = l.parcelId === this.home ? 'Vào nhà của bạn' : `Vào ${placeName(l) ?? `${BUILDING_NAMES[l.building!.style] ?? 'nhà'} số ${l.number}`}`; else if (text = (stationAt(this.map.petrol, p.x, p.z) ?? stationAt(this.map.bus, p.x, p.z))?.label ?? (farStop(this.map.bus, p.x, p.z) ? 'Đi xe buýt' : '')) { /* a counter, a bay or a far stop */ } else if (atStand(this.map.taxiStands, p.x, p.z)) text = 'Đi taxi'; else if (this.farm && (text = this.farm.prompt(p.x, p.z, p.yaw))) { /* a square, a plot or a counter of the farm land */ } else if (this.map.racing && (text = this.paddockPrompt(p.x, p.z))) { /* a counter or a seat of Racing World */ } else if (inPark(this.map.park, p.x, p.z) && (text = this.parkPrompt(p.x, p.z))) { /* a machine, a board or a counter of the park */ } else if (this.map.sports && (text = this.groundPrompt(p.x, p.z))) { /* a counter, a gate or a seat of the football ground */ } else if (Angler.near(this.map, p.x, p.z, p.yaw)) text = 'Câu cá'; else if (this.seat = this.standing.seat(p.x, p.z, [...this.actors.spots()])) text = SIT; } }
    if (this.street.caught || this.badminton?.playing) { text = ''; dState = null; }
    if (dState !== this.doorState) this.emit('dooropen', this.doorState = dState);
    if (text !== this.prompt) this.emit('prompt', this.prompt = text);
  }
  /** At the football ground; the server looks for the same places in SportsGround. */
  private groundPrompt(x: number, z: number) { const s = this.map.sports!, at = s.stations.map(q => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter(q => q.d < 1.3).sort((a, b) => a.d - b.d)[0]?.q; return at ? at.label : s.seats.some(q => Math.abs(q.fromX - x) < 0.9 && Math.abs(q.fromZ - z) < 0.9) ? 'Ngồi xem' : ''; }
  /** In the park; the server looks for the same places in ParkGround. */
  private parkPrompt(x: number, z: number) { const at = this.map.park!.stations.map(q => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter(q => q.d < 1.3).sort((a, b) => a.d - b.d)[0]?.q; return at?.label ?? ''; }
  /** Metres to the city park, 0 inside. */ get toPark() { const b = this.map.park?.bounds, p = this.player; return !b || this.room ? Infinity : Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1)); }
  /** At Racing World; the server looks for the same places in RacingGround. */
  private paddockPrompt(x: number, z: number) { const r = this.map.racing!; if (awayFrom(r.bounds, x, z) > 2) return ''; const at = r.stations.map(q => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter(q => q.d < 1.6).sort((a, b) => a.d - b.d)[0]?.q; return at ? at.label : r.seats.some(q => Math.abs(q.fromX - x) < 1.6 && Math.abs(q.fromZ - z) < 1.1) ? 'Ngồi xem đua' : ''; }
  /** What there is to do at the bed in front of the player; the server decides by the same rules in Gardens.Use. */
  private bedPrompt(x: number, z: number) { const at = this.gardens.before(x, z); if (!at) return ''; const mine = at.lot === this.ownLot, v = at.view; return !v ? (mine ? 'Gieo hạt' : '') : v.thirsty ? (mine ? 'Tưới nước' : 'Tưới giúp') : !mine ? '' : v.ripe ? `Thu hoạch ${v.crop.name.toLowerCase()}` : 'Xem vườn'; }
  /** Distance and left-right direction of something heard. */
  private earshot(x: number, z: number) { const dx = x - this.player.x, dz = z - this.player.z, distance = Math.hypot(dx, dz), yaw = this.view.yaw; return { distance, pan: distance < 0.5 ? 0 : Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance)) * 0.8 }; }
  private setTalk(talk: Talk | null) { this.talk = talk; this.emit('talk', talk); }
  changedContacts() { this.emit('contacts', undefined); }
  greet() { if (this.near?.key) { this.emit('person', { key: this.near.key, name: this.near.name }); return; } if (this.near) this.socket?.send({ t: 't', id: this.near.id, topic: 'hello' }); }
  ask(topic: string) { if (!this.talk) return; this.socket?.send({ t: 't', id: this.talk.id, topic }); if (topic === 'bye') this.setTalk(null); }
  /** A taxi closes the screen on its way, and opens it at the other end. */ taxiRide(r: { to: string; bus?: boolean } | null) { if (!r && this.view.mode === 'follow' && this.view.distance < 3) this.view.distance = Math.max(3, this.view.settings.distance); this.emit('ride', r); }
  emitTarget(place: Place) { this.emit('target', place); }
  private findPeople() {
    const p = this.player, r = this.view.wide || this.bikeId || this.car ? null : this.actors.player(p.x, p.z, 3) ?? this.actors.resident(p.x, p.z, 3); if (r?.id !== this.near?.id) { this.near = r; this.emit('near', r); }
    if (this.talk) { const w = this.actors.resident(p.x, p.z, 5); if (!w) this.setTalk(null); }
  }
  private beside: ReturnType<TrafficView['carAt']> = null;
  /** At the wheel or beside the own car, where L is its key. */
  get atOwnCar() { return !!this.car || (!this.room && !!this.traffic?.carAt(this.player.x, this.player.z, 1.35)?.mine); }
  private setCar(car: CarInfo | null) { this.car = car; if (!car) { this.fuel = null; this.driving = null; this.traffic.own = null; } this.input.driving = car?.seat === 'driver' || !!this.bikeId; this.emit('car', car); }
  private setBike(id: number) { this.bikeId = id; if (!id) { this.bikeRide = null; this.bicycles.own = null; if (this.self) this.self.postPose = null; } this.input.driving = !!id || this.car?.seat === 'driver'; this.emit('bike', id); }
  /** Taking passengers, and what is under way. */ trips: Trips = { duty: false, trip: null };
  /** Recent trip passenger actor IDs kept non-blocking for client car physics (matches server garage.People). */
  private readonly tripGuests = new Map<number, number>();
  private skipTripGuests(): Set<number> {
    const now = performance.now() / 1000, skip = new Set<number>();
    if (this.trips.trip?.guestId) skip.add(this.trips.trip.guestId);
    for (const [id, until] of this.tripGuests) { if (now < until) skip.add(id); else this.tripGuests.delete(id); }
    return skip;
  }
  /** Begins or ends taking passengers, in the own car or on the own motorbike. */ takeFares() { this.socket?.send({ t: 'v', a: 'fares' }); }
  dropTrip() { this.socket?.send({ t: 'v', a: 'drop' }); }
  private bikeBack = false;
  private mountBike(m: Extract<ServerMessage, { t: 'bike' }>) {
    this.pilot.stop(); this.pickUp(null); this.emote = ''; this.sound.click();
    this.bikeRide = new BikeRide({ x: m.x, z: m.z, yaw: m.yaw, speed: m.speed ?? 0, steer: m.steer ?? 0, lean: 0, pitch: 0, wheel: 0, crank: 0, braking: false }, (x, z, r) => this.outside.resolve(...pushOut(x, z, this.traffic.solid(), r), r), BIKE_MODELS[m.model ?? 0]);
    this.bikeRide.grip = GRIP[this.weather.kind];
    this.bikeBack = !!m.back; this.setBike(m.id); if (m.back) this.input.driving = false;
    this.view.ride(0, this.bikeSubject());
  }
  get onMoto() { return !!this.bikeRide?.model.moto; }
  get riding() { return !!this.bikeId && !this.bikeBack; }
  get bikeSpeed() { return this.bikeRide ? this.bikeRide.state.speed : 0; }
  get bikeYaw() { return this.bikeRide ? this.bikeRide.state.yaw : this.player.yaw; }
  nextBikeView() { if (!this.bikeId) return; if (this.view.mode === 'sky' || this.view.mode === 'cinema') this.view.mode = 'follow'; this.view.ride((this.view.carView + 1) % CAR_VIEWS.length, this.bikeSubject()); this.emit('view', this.shownView = this.view.mode); }
  ringBell() { if (this.bikeId) this.socket?.send({ t: 'v', a: 'bell' }); }
  private bikeSubject(): Subject {
    const p = this.player, eye = new Vector3(p.x, p.y + 1.24, p.z);
    return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, height: 1.45, pace: 0, car: { speed: Math.abs(this.bikeSpeed), long: 1.4, eye } };
  }
  private locked = true;
  private setLocked(locked: boolean) { if (this.locked === locked) return; this.locked = locked; this.emit('lock', locked); if (this.car?.seat === 'driver') { this.car = { ...this.car, locked }; this.emit('car', this.car); } }
  private board(m: Extract<ServerMessage, { t: 'car' }>) {
    if (m.d) this.street.damage = m.d; const kind = (CAR_MODELS[m.model ?? 0] ?? CAR_MODELS[1]).kind, size = VEHICLES[kind], id = m.id; this.pilot.stop(); this.pickUp(null); this.setCar({ id, seat: m.seat!, locked: this.locked }); this.emote = ''; this.sound.door();
    if (m.seat === 'driver') this.driving = new Driving({ x: m.x, z: m.z, yaw: m.yaw, speed: m.speed ?? 0, steer: m.steer ?? 0 }, { length: size.length, width: size.width, top: m.top!, pull: m.pull!, drift: m.drift, grip: GRIP[this.weather.kind] }, (x, z, r) => this.outside.resolve(...pushOut(x, z, this.traffic.solid(id), r), r), () => this.actors.walkers(this.skipTripGuests()));
    this.view.ride(this.view.carView, this.carSubject());
  }
  get carSpeed() { return this.driving ? this.driving.state.speed : this.car ? this.traffic.shown(this.car.id)?.speed ?? 0 : 0; }
  nextCarView() { if (!this.car) return; if (this.view.mode === 'sky' || this.view.mode === 'cinema') this.view.mode = 'follow'; this.view.ride((this.view.carView + 1) % CAR_VIEWS.length, this.carSubject()); this.emit('view', this.shownView = this.view.mode); }
  honk() { if (this.car?.seat === 'driver') this.socket?.send({ t: 'v', a: 'horn' }); }
  toggleLock() { this.socket?.send({ t: 'v', a: 'lock' }); }
  press(what: 'steer' | 'gas' | 'brake' | 'hand', value: number) { this.input.touch[what] = value; }
  private carSubject(): Subject {
    const p = this.player, id = this.car!.id, at = this.traffic.shown(id), size = VEHICLES[at?.kind ?? 0], rider = this.traffic.riders.get(this.selfId), eye = rider ? new Vector3(...rider.seat).add(new Vector3(0, 0.56, 0.12)).applyMatrix4(rider.matrix) : new Vector3(p.x, 1.3, p.z);
    return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, height: 1.5, pace: 0, car: { speed: Math.abs(this.carSpeed), long: size.length, eye } };
  }
  /** In the yard of the repair garage. */
  get atGarage() { const p = this.player; return this.map.lots.some(l => l.kind === 'garage' && p.x > l.bounds.x0 - 4 && p.x < l.bounds.x1 + 4 && p.z > l.bounds.z0 - 4 && p.z < l.bounds.z1 + 4); }
  use() { if (this.angler.view) return; if (this.prompt === REPAIR) { this.emit('open', 'garage'); return; } if (this.prompt === FILL) { this.emit('open', 'petrol'); return; } if (this.motion?.seated) { this.rise = performance.now() / 1000 + 0.15; return; } if (this.prompt === SIT && this.seat) { this.pilot.stop(); this.socket?.send({ t: 'bench', ...this.seat }); return; } if (this.doorState !== null && /^(Mở cửa|Đóng cửa)$/.test(this.prompt)) { this.toggleDoor(); return; } if ((this.prompt === 'Ra ngoài' || this.prompt.startsWith('Vào ')) && this.walkThrough()) return; this.socket?.send({ t: 'u' }); }
  private seat: Seat | null = null; /** On a seat in the last picture. */ private sat = false;
  /** Fists, police, accidents and pets. */ street!: Street; private swung = -9; private reeled = -9;
  private rise = 0; private pilot!: Autopilot; private readonly mark = new Mark(); picked: Picked | null = null;
  /** Marks what lies under the finger. People come first, then cars, then the plot. */
  private choose(x: number, y: number): Picked | null {
    const c = this.view.camera, hit = this.pickAt(x, y), person = this.actors.at(c, x, y); if (person && person.far < hit.near + 2) return { kind: 'person', note: person.key ? 'Người chơi' : person.talks ? 'Cư dân' : 'Cư dân, đang bận', ...person }; if (this.room) return null;
    const car = this.traffic.owned().map(v => ({ v, far: touches(c, x, y, { x: v.x, y: 0, z: v.z }, 1.5, 1.1) })).filter(q => q.far !== null && q.far < hit.near + 2).sort((a, b) => a.far! - b.far!)[0]?.v; if (car) return { kind: 'car', id: car.id, name: ['Xe con', 'Xe gầm cao', 'Xe tải nhỏ'][car.kind] ?? 'Ô tô', note: car.mine ? 'Xe của bạn' : 'Xe của người khác', x: car.x, z: car.z, mine: car.mine, locked: car.locked };
    const l = hit.lot; if (!l) return null; const at = frontOf(l), place = placeName(l), address = `${l.number} ${l.street}`; return { kind: 'lot', id: this.map.lots.indexOf(l), name: l.parcelId === this.home ? 'Nhà của bạn' : place ?? address, note: place || l.parcelId === this.home ? address : l.building ? 'Nhà' : 'Đất trống', ...at, lot: l };
  }
  pickUp(p: Picked | null) { this.picked = p; this.mark.hide(); if (p) { if (p.kind === 'lot') this.mark.frame(p.lot!.bounds, this.ground(p.x, p.z)); this.sound.click(); } this.emit('picked', p); }
  /** Keeps the mark under whoever moves, and lets go of what is out of sight. */
  private followPicked(now: number) {
    const to = this.toward; if (to && !this.pilot.active) this.toward = null; else if (to && !this.trace(to)) { this.toward = null; this.pilot.stop(); this.emit('chat', { id: performance.now() / 1000, name: '', text: `${to.name} đã đi khuất.`, system: true }); }
    const p = this.picked; if (!p) return; if (this.table || !this.trace(p)) { this.pickUp(null); return; }
    this.mark.update(now); if (p.kind !== 'lot') this.mark.round(p.x, this.ground(p.x, p.z), p.z, p.kind === 'car' ? 2.7 : 0.62);
  }
  /** Brings the place of a person or car up to date. False when they are out of sight. */
  private trace(p: Picked): boolean {
    const q = p.kind === 'person' ? this.actors.where(p.id) : p.kind === 'car' ? this.traffic.shown(p.id) : p, me = this.player; if (!q || Math.hypot(q.x - me.x, q.z - me.z) > (p.kind === 'lot' || p.kind === 'spot' ? 400 : 90)) return false;
    p.x = q.x; p.z = q.z; return true;
  }
  /** Walks there without the player steering. Touching the stick or a movement key takes over again. */
  walkTo(to: { x: number; z: number }, label: string, near = 0.8, then: (() => void) | null = null) { if (this.car || this.bikeId || this.room || this.table || this.angler.busy || !this.settled) return; if (this.view.mode === 'sky') this.watch('follow'); this.stopEmote(); this.toward = null; void this.pilot.go({ x: this.player.x, z: this.player.z }, to, label, near, then); }
  stopWalking() { this.pilot?.stop(); }
  /** Goes to a chosen person, car or place; people walk on meanwhile, so it looks again on arrival. */
  private toward: Picked | null = null;
  approach(p: Picked, then: (() => void) | null = null, again = 4) { const near = p.kind === 'person' ? 1.9 : p.kind === 'car' ? 2.4 : 0.8; this.walkTo({ x: p.x, z: p.z }, p.name, near, () => { if (p.kind === 'person' && again && Math.hypot(p.x - this.player.x, p.z - this.player.z) > 3) { this.approach(p, then, again - 1); return; } this.player.yaw = Math.atan2(p.x - this.player.x, p.z - this.player.z); then?.(); }); this.toward = p; }
  /** Speaks to a chosen person, walking up to them first. */
  address(p: Picked) { const speak = () => { this.findPeople(); if (p.key) this.emit('person', { key: p.key, name: p.name }); else this.socket?.send({ t: 't', id: p.id, topic: 'hello' }); }; if (p.key || Math.hypot(p.x - this.player.x, p.z - this.player.z) < 3) speak(); else this.approach(p, speak); }
  private hopped = -9;
  /** A small jump, for the fun of it; it leads over nothing. */
  jump() { const now = performance.now() / 1000; if (this.mode !== 'play' || this.car || this.bikeId || this.table || this.motion.seated || this.angler.busy || this.task || this.view.mode === 'sky' || now - this.hopped < 0.9 || (this.emote && Number.isFinite(this.emoteUntil) && now < this.emoteUntil)) return; if (this.wet) return; this.stopEmote(); this.hopped = now; this.jumps++; this.socket?.send({ t: 'j' }); this.sound.hop(); this.splashes.puff(this.player.x, this.player.y, this.player.z, 5, false); }
  /** Swings a fist, standing or on the move. Whether it hits anybody is decided by the server. */
  punch() {
    const now = performance.now() / 1000; if (this.mode !== 'play' || this.car || this.bikeId || this.table || this.motion.seated || this.angler.busy || this.angler.view || this.task || this.football?.me || this.racing?.me || this.view.mode === 'sky' || !this.linked || (this.emote && Number.isFinite(this.emoteUntil) && now < this.emoteUntil)) return;
    const p = this.player, swing = this.street.punch(now, p); if (!swing) return; this.stopEmote(); this.swung = now; if (!this.input.read(this.view.yaw).pace) p.yaw = swing.yaw; this.self?.strike(); if (this.self?.playing === 'punch') this.self.again();
  }
  /** What lies before the bumper of the own car is no post but a crash: the browser knows where trees stand, the server how fast the car was. */
  private ram(at: { x: number; z: number; yaw: number; speed: number }, size: { length: number }) { const d = this.driving!, way = Math.sign(at.speed), x = at.x + Math.sin(at.yaw) * way * (size.length / 2 + 0.15), z = at.z + Math.cos(at.yaw) * way * (size.length / 2 + 0.15); d.state = { ...d.state, speed: 0 }; this.socket?.send({ t: 'post', x, z }); }
  /** The last thing the guide said; kept for screens that open later. */
  private feasts: HolidayView | null = null; feast: Feast | null = null;
  /** The feast of the real calendar: lanterns under the lamps and fireworks in the evening. */ celebrates(f: Feast | null) { this.feast = f; this.feasts?.show(f); this.emit('feast', f); }
  private fair: FestivalView | null = null; festival: FestivalState | null = null; /** When it was told, on the page's own clock. */ festivalAt = 0; get litterLeft() { return this.fair?.left ?? 0; }
  private trouble: TroubleView | null = null;
  /** What happens in the streets nearby. */
  get incidents(): Incident[] { return this.trouble?.all ?? []; }
  private alarm(i: Incident) {
    const s = this.earshot(i.x, i.z); this.trouble!.show(i); if (i.state === 'open' && !this.room) this.sound.click(); if (i.state === 'coming') this.sound.siren(i.service, s.distance, s.pan); if (i.state === 'over') setTimeout(() => { this.trouble?.forget(i.id); this.emit('incidents', undefined); }, 9000); this.emit('incidents', undefined);
  }
  private celebrate(f: FestivalState) { this.festival = f; this.festivalAt = performance.now(); this.fair!.show(f); this.emit('festival', f); }
  currentQuest: Quest | null = null; level: LevelInfo | null = null;
  quest(action: 'skip' | 'stop' | 'start', id = 0) { this.socket?.send({ t: 'quest', a: action, id }); }
  /** Tells the guide which screen was opened or that the player looked around. Nothing of value depends on it. */
  saw(name: string) { if (this.currentQuest?.status === 'active') this.socket?.send({ t: 'ui', name }); }
  private turned = 0;
  work(action: 'start' | 'stop' | 'courier') { this.socket?.send({ t: 'w', a: action }); }
  chat(text: string) { this.socket?.send({ t: 'c', text }); }
  playEmote(name: string) { if (this.angler.busy) return; this.emote = name; const once = !this.pack.motions[name]?.loop; this.emoteUntil = once ? performance.now() / 1000 + (this.self?.duration(name) ?? 2) : Infinity; this.socket?.send({ t: 'e', name }); }
  private stopEmote() { if (!this.emote) return; this.emote = ''; this.socket?.send({ t: 'e', name: '' }); }
  /** The entrances and stops of the city, the streets, and the one who leads the player along them. */
  places!: PlaceRegistry; planner!: RoutePlanner; navigator: Navigator | null = null; private ribbon: Ribbon | null = null; private navAt = 0;
  /** What was built changes doors and lanes. */ private replan = 0;
  private cityChanged() { clearTimeout(this.replan); this.replan = window.setTimeout(() => { this.places.outdate(); void this.places.ready().then(() => { this.planner.rebuild(); this.navigator?.renew(); }); }, 400); }
  private lead(now: number) {
    const nav = this.navigator!, away = !!this.room || !!this.table || !!this.football?.me || !!this.racing?.me || !this.settled; if (!away && now - this.navAt > 0.2) { this.navAt = now; nav.update(now, this.player, this.car || this.bikeId ? 'car' : 'foot', this.player.yaw); } this.ribbon!.update(nav.progress, now, !away);
  }
  /** Leads the player to an address, with a light column over its entrance. */
  guide(target: { x: number; z: number; label?: string; place?: Address | null } | null) {
    this.navigator?.aim(target && { x: target.x, z: target.z, label: target.label ?? '', place: target.place ?? null });
    if (this.beacon) { this.beacon.removeFromParent(); this.beacon.geometry.dispose(); (this.beacon.material as MeshBasicMaterial).dispose(); this.beacon = null; }
    if (target) { this.beacon = new Mesh(new CylinderGeometry(1.2, 1.2, 160, 24, 1, true), new MeshBasicMaterial({ color: '#ffb238', transparent: true, opacity: 0.35, depthWrite: false, fog: false })); this.beacon.position.set(target.x, 80, target.z); this.world.add(this.beacon); }
  }
  /** Below 2 m this is a portrait, so the camera moves in front of the character. */
  zoomTo(distance: number) { if (this.view.mode !== 'follow') this.watch('follow'); this.view.distance = distance; if (distance < 2) { this.view.yaw = this.player.yaw + 0.25; this.view.pitch = 0.05; } if (distance > 350) this.view.yaw = 0; }
  /** Changes how the player sees the world. */
  watch(mode: CameraMode) { this.view.use(mode, this.subject(0)); this.emit('view', this.view.mode); }
  /** Back behind the shoulder, at the player's own distance. */
  resetView() { this.view.use('follow', this.subject(0)); if (this.car) this.view.ride(1, this.carSubject()); else if (this.bikeId) this.view.ride(0, this.bikeSubject()); else this.view.alight(this.player.yaw); this.emit('view', this.shownView = 'follow'); }
  get cameraSettings() { return this.view.settings; }
  set cameraSettings(s: CameraSettings) { this.view.settings = s; saveCamera(s); if (this.view.mode === 'follow' && this.view.distance < 20) { this.view.distance = s.distance; this.view.pitch = s.tilt; } }
  private subject(pace: number) { const p = this.player; return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, height: this.self?.height ?? 1.45, pace }; }
  get heading() { return this.view?.yaw ?? 0; }
  get distance() { return this.view?.distance ?? 0; }
  get diagnostics() { const i = this.renderer.info; return { fps: this.fps, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, actors: this.actors?.count ?? 0, vehicles: this.traffic?.count ?? 0, corrections: (this.motion?.corrections ?? 0) + (this.driving?.corrections ?? 0), ratio: this.ratio, ...this.city?.stats, player: this.player, mode: this.mode }; }

  private frame(now: number) {
    const dt = Math.min(0.1, Math.max(0.001, now - this.last)); this.last = now; this.measure(now, dt);
    const studio = this.dressing, minute = this.minute; if (!studio) { this.weather.update(dt); this.sky.setTime(minute, this.weather); } this.renderer.toneMappingExposure = studio ? 1 : 1 + 0.3 * this.sky.now.night;
    const clock = clockText(minute); if (clock !== this.shownClock) this.emit('clock', this.shownClock = clock);
    if (studio) { this.faces.draw(this.renderer); studio.draw(this.renderer, dt); return; }
    if (this.mode === 'play' && this.self) this.framePlay(now, dt); else { const q = now * 0.025; this.view.camera.near = 1; this.view.camera.position.set(330 + Math.sin(q) * 210, 74 + Math.sin(q * 1.7) * 14, 230 + Math.cos(q) * 200); this.view.camera.lookAt(330, 18, 200); this.view.camera.updateProjectionMatrix(); const sight = this.see(true); this.city.update(new Vector3(330, 0, 200), now, true, undefined, false, sight); this.sky.update(new Vector3(330, 0, 200), 190, now, 74, sight); }
    this.portraits?.draw(this.renderer); this.fishPictures?.draw(this.renderer); this.kitPictures?.draw(this.renderer); this.racerPictures?.draw(this.renderer); if (this.mode === 'play') this.street.draw(this.renderer, dt); this.faces.draw(this.renderer); this.drawPhoto(); this.draw();
  }
  /** What the player wants: their own steering, or the way they are being led. */
  private flight: { from: TourStop; to: TourStop; at: number } | null = null; /** While the city is shown to a newcomer. */ touring = false;
  /** Flies over the city to a place. Far ways take no longer than short ones: nobody wants to wait. */
  /** Asking has found a paid order that no message spoke of. */
  orderPaid(code: string) { this.emit('order', code); }
  flyTo(to: TourStop) { if (this.room || this.car || this.bikeId || this.mode !== 'play') return; const v = this.view, p = this.player; if (!this.touring) { this.touring = true; this.pilot.stop(); this.stopEmote(); v.use('sky', this.subject(0)); v.over.set(p.x, 1, p.z); v.distance = 16; v.pitch = 0.35; v.yaw = p.yaw + Math.PI; } const turn = Math.atan2(Math.sin(to.yaw - v.yaw), Math.cos(to.yaw - v.yaw)); this.flight = { from: { x: v.over.x, z: v.over.z, yaw: v.yaw, pitch: v.pitch, distance: v.distance }, to: { ...to, yaw: v.yaw + turn }, at: performance.now() / 1000 }; }
  endTour() { if (!this.touring) return; this.touring = false; this.flight = null; const v = this.view; if (v.mode === 'sky') v.use('follow', this.subject(0)); v.yaw = this.player.yaw + Math.PI; }
  private frameTour(now: number) { const f = this.flight; if (!f) return; const far = Math.hypot(f.to.x - f.from.x, f.to.z - f.from.z), t = Math.min(1, (now - f.at) / 1.25), k = t * t * t * (t * (t * 6 - 15) + 10), v = this.view, mix = (a: number, b: number) => a + (b - a) * k; v.over.set(mix(f.from.x, f.to.x), 1, mix(f.from.z, f.to.z)); v.focus.copy(v.over); v.yaw = mix(f.from.yaw, f.to.yaw) + Math.max(0, now - f.at - 1.25) * 0.05; v.pitch = mix(f.from.pitch, f.to.pitch) + Math.sin(Math.PI * k) * 0.25; v.distance = mix(f.from.distance, f.to.distance) + Math.sin(Math.PI * k) * Math.min(120, far * 0.14); }
  private intent(now: number, dt: number) {
    // Without the city nobody knows whether a step is possible, and the player would only be put back.
    if (!this.linked || this.touring) return { x: 0, z: 0, pace: 0 };
    if ((this.angler.busy && this.view.mode !== 'sky') || this.street.caught) return { x: 0, z: 0, pace: 0 };
    const own = this.input.read(this.view.yaw); if (this.rise > now) return { x: Math.sin(this.player.yaw), z: Math.cos(this.player.yaw), pace: 1 }; if (own.pace) this.stroll = null; const through = this.strolling(); if (through) return through; if (own.pace && this.pilot.active && this.view.mode !== 'sky') this.pilot.stop();
    const led = this.pilot.steer(dt, this.player); this.view.led = !!led; return led && this.view.mode !== 'sky' ? { ...led, pace: led.x || led.z ? this.input.run ? 3 : 2 : 0 } : own;
  }
  private filmed = false;
  /** Swings the racket. */
  spring() { const now = performance.now() / 1000; if (now - this.hopped < 0.75 || !this.badminton?.leap()) return; this.hopped = now; this.socket?.send({ t: 'j' }); }
  swing(stroke: Stroke) { const now = performance.now() / 1000; if (this.badminton?.hit(stroke, now, this.self) && now - this.hopped > 0.6) this.hopped = now; }
  private framePlay(now: number, dt: number) {
    if (this.football?.me) return this.framePitch(now, dt); if (this.racing?.me) return this.frameRace(now, dt); if (this.car) return this.frameCar(now, dt); if (this.bikeId) return this.frameBike(now, dt); if (this.building) return this.frameBuilding(now, dt); if (this.planning) return this.framePlanning(now, dt); if (this.touring) this.frameTour(now);
    const rally = this.badminton?.playing ? this.badminton : null; if (!!rally !== !!this.matching) this.match(!!rally); if (rally) { if (this.view.mode !== 'follow') this.view.use('follow', this.subject(0)); this.view.yaw = rally.yaw; } const self = this.self!, v = this.view, own = this.intent(now, dt), /* seen from the side only to and from the net; the server keeps the player in line with the shuttle */ rawAim = rally ? Math.abs(own.z) > 0.35 ? { x: 0, z: Math.sign(own.z), pace: Math.max(2, own.pace) } : { x: 0, z: 0, pace: 0 } : own, aim = this.limit(rawAim), around = (g: typeof aim) => this.standing.bend(this.motion, g, [0, 1.5, 3.4, 5.8][g.pace] * 0.05 + 0.03), wish = this.room || rally || v.mode === 'sky' || this.motion.seated ? aim : around(aim), flying = v.mode === 'sky', go = flying ? { x: 0, z: 0, pace: 0 } : wish, online = this.settled; if (flying) v.pan(dt, wish.x, wish.z, wish.pace); if (go.pace && !this.motion.seated) this.stopEmote(); if (this.emote && now > this.emoteUntil) this.stopEmote();
    this.motion.haste = this.badminton?.playing ? COURT_PACE : null; if (online) this.motion.update(dt, flying ? go : aim, flying ? 0 : aim.pace, i => this.socket?.send({ t: 'i', ...i }), this.room ? undefined : around); const at = this.motion.view, p = this.player; const surface = this.room || rally ? null : this.shallows.deep(at.x, at.z); if ((surface !== null) !== this.wet) { this.wet = surface !== null; this.splashes.splash(at.x, surface ?? this.shallows.deep(p.x, p.z) ?? p.y, at.z, this.wet ? 1 : 0.4); this.sound.splash(this.wet ? 1 : 0.5, 0, 0); if (this.wet) this.stopEmote(); /* over the edge of a quay in one jump */ if (Math.abs(this.ground(at.x, at.z) - p.y) > 0.8) this.hopped = now - 0.12; } if (surface !== null) { if (this.splashes.stroke(-1, now, at.x, surface, at.z, !!go.pace)) this.sound.splash(0.3, 0, 0); } else this.sound.walk(Math.min(1, Math.hypot(at.x - p.x, at.z - p.z)), hopHeight(now - this.hopped, !!rally) ? 0 : go.pace); p.x = at.x; p.z = at.z; this.trackStair(at.x, at.z); if (this.sat && !this.motion.seated) this.stopEmote(); this.sat = this.motion.seated; if (!this.motion.seated) this.perch = null; p.y += ((this.perch ?? this.ground(at.x, at.z)) - p.y) * (1 - Math.exp(-dt * 14));
    /* against the edge of the own half nobody runs on the spot */ const runs = go.pace && !(rally && this.motion.going < 0.8), paces = rally ? COURT_PACE : [0, 1.5, 3.4, 5.8];
    if (runs && !(rally && self.swinging)) { const want = Math.atan2(go.x, go.z); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * (1 - Math.exp(-dt * 12)); }
    { const phase = this.angler.view?.phase, to = phase === 'show' || phase === 'land' ? v.yaw : this.facing; if (to !== null && !go.pace && !eyesOnly(v.mode, phase)) p.yaw += Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)) * (1 - Math.exp(-dt * 14)); }
    if (rally && (!runs || self.swinging)) { const net = rally.net; p.yaw += Math.atan2(Math.sin(net - p.yaw), Math.cos(net - p.yaw)) * (1 - Math.exp(-dt * 16)); }
    const eyes = v.mode === 'eyes'; if (eyes && !go.pace && !this.emote) { const off = Math.atan2(Math.sin(v.yaw + Math.PI - p.yaw), Math.cos(v.yaw + Math.PI - p.yaw)); if (Math.abs(off) > 0.6) p.yaw += (off - Math.sign(off) * 0.6) * (1 - Math.exp(-dt * 10)); } self.headless = eyes;
    if (go.pace || this.emote || this.talk || this.task) this.still = now; const rest = now - this.still > 2.2 && !this.actors.rains && !rally ? fidget(now, this.selfId) : 'idle';
    const air = now - this.hopped, lift = hopHeight(air, !!rally), kind = this.jumps % 3; if (lift) this.flew = true; else if (this.flew) { this.flew = false; if (!rally) { this.sound.landing(); this.splashes.puff(p.x, p.y, p.z, 9, true); } } this.splashes.update(dt);
    animate(self, this.street.caught ? 'cuffed' : this.wet ? (go.pace ? 'swim' : 'float') : lift ? (rally ? 'jump' : go.pace > 1 ? 'leap' : LEAPS[kind]) : !go.pace && now - this.reeled < 0.5 ? 'hit' : !go.pace && now - this.swung < JAB ? 'punch' : !go.pace && !this.emote && air < HOP + 0.22 ? 'land' : runs ? ['', rally ? 'jog' : 'walk', rally ? 'sprint' : 'jog', 'sprint'][go.pace] : this.emote || rest, this.wet ? paces[go.pace] * SWIM_PACE : paces[go.pace]); self.object.visible = true; if (this.emote !== 'lie' || !lieDown(self.object, this.room, p.x, p.y, p.z, self.height)) { self.object.position.set(p.x, p.y + lift, p.z); self.object.rotation.set(0, p.yaw + (rally ? 0 : hopTurn(air, kind)), 0); } const ahead0 = v.yaw + Math.PI - p.yaw, turned = Math.atan2(Math.sin(ahead0), Math.cos(ahead0)); self.look = go.pace || this.emote || v.closeUp ? null : { yaw: Math.abs(turned) < 1.5 ? turned * 0.7 : 0, pitch: v.pitch * -0.2 }; self.mood = this.energy < this.tired ? 'tired' : this.talk ? 'happy' : 'calm'; self.update(dt);
    this.frameDoor(dt); const mode = v.mode; v.update(dt, this.subject(go.pace)); if (this.wet && v.mode === 'follow') { const c = v.camera.position, low = Math.max(this.city.height(c.x, c.z), this.shallows.deep(c.x, c.z) ?? -9) + 0.7; if (c.y < low) { c.y = low; v.camera.lookAt(p.x, p.y + 1, p.z); } } if (rally) { rally.film(v.camera, dt, p); this.filmed = true; } else if (this.filmed) { this.filmed = false; v.camera.near = 0.1; v.camera.updateProjectionMatrix(); } this.frameHouse(); if (v.mode !== mode || this.shownView !== v.mode) this.emit('view', this.shownView = v.mode); this.rooms?.clear(v.camera.position.x, v.camera.position.z, p.x, p.z); this.inside?.clear(v.camera.position.x, v.camera.position.z, p.x, p.z); const wide = v.wide; self.setLod(wide || (v.mode === 'follow' && v.distance > 40) ? 2 : rally ? 1 : 0, v.camera.position.distanceTo(self.object.position) < CLOSE_UP); this.frameWorld(now, dt, wide);
  }
  /** On a pitch: the match moves the player, and has its own camera. */
  private framePitch(now: number, dt: number) {
    const f = this.football!, v = this.view, p = this.player, at = f.steer(dt, this.dressing ? { x: 0, z: 0, pace: 0 } : this.input.read(f.lens.yaw), this.linked); this.self!.object.visible = false; Object.assign(p, at); p.y = this.ground(at.x, at.z); this.drawFootball(now, dt); v.yaw = f.lens.yaw; v.focus.set(p.x, p.y + 1, p.z); this.frameWorld(now, dt, false);
  }
  private drawFootball(now: number, dt: number) { this.football?.update(now, dt, this.view.camera, this.quality.people); }
  /** On a track: the race moves the player, and has its own cameras. */
  private frameRace(now: number, dt: number) {
    const r = this.racing!, v = this.view, p = this.player; this.self!.object.visible = false; r.update(now, dt, v.camera, this.linked); const at = r.where; if (at) Object.assign(p, at); v.yaw = r.lens.heading; v.focus.set(p.x, p.y + 1, p.z); this.frameWorld(now, dt, false);
  }
  /** At a crawl the car stops before a tree or a lamp by itself; faster than that it is up to the driver, and hits it. */
  private steerClear(feet: ReturnType<Input['pedals']>, c: CarState, d: Driving) {
    const room = (back: boolean, far: number) => this.standing.room(c, d.build.length, d.build.width, back, far), v = Math.abs(c.speed); if (v < 3.2) return careful(feet, c.speed, d.build.grip ?? 1, room); if (room(c.speed < 0, v * 0.05 + 0.4) < v * 0.05 + 0.3) { this.ram(c, d.build); return { steer: feet.steer, pedal: 0, hand: true }; } return feet;
  }
  /** At the wheel or beside the driver: the car moves, and the player with it. */
  private frameCar(now: number, dt: number) {
    const self = this.self!, v = this.view, p = this.player, d = this.driving, id = this.car!.id;
    if (v.mode === 'sky') { const w = this.input.read(v.yaw); v.pan(dt, w.x, w.z, w.pace); }
    if (d) { const feet = this.input.pedals(); d.update(dt, c => this.linked && !this.fuel?.filling ? this.steerClear(feet, c, d) : { steer: 0, pedal: 0, hand: true }, () => this.motion.number(), i => this.socket?.send({ t: 'i', ...i })); const at = d.view; this.traffic.own = { id, ...at }; }
    // The car first, so the body and the camera are never a frame behind it.
    this.traffic.update(now, dt, v.camera.position); const at = d ? d.view : this.traffic.shown(id); if (at) { p.x = at.x; p.z = at.z; p.yaw = at.yaw; p.y = this.traffic.ground(at.x, at.z); }
    const rider = this.traffic.riders.get(this.selfId); self.headless = v.mode === 'eyes'; self.look = null; animate(self, d ? 'drive' : 'ride', 0); self.update(dt); self.object.visible = !!rider; if (rider) sitInCar(self, rider);
    const mode = v.mode; v.update(dt, this.carSubject()); if (v.mode !== mode || this.shownView !== v.mode) this.emit('view', this.shownView = v.mode); self.setLod(v.wide || v.distance > 40 ? 2 : 0, false); this.frameWorld(now, dt, v.wide, true);
  }
  /** On the Urban Sport Bicycle: bike physics, wheel/crank/fork animation, and Chibi rider IK stay synced every frame. */
  private frameBike(now: number, dt: number) {
    const self = this.self!, v = this.view, p = this.player, ride = this.bikeRide!;
    if (v.mode === 'sky') { const w = this.input.read(v.yaw); v.pan(dt, w.x, w.z, w.pace); }
    const feet = this.input.pedals(); if (!this.bikeBack) ride.update(dt, s => this.linked ? careful(feet, s.speed, ride.grip, (back, far) => this.standing.room(s, BIKE_PHYSICS.length, BIKE_PHYSICS.width, back, far)) : { steer: 0, pedal: 0, hand: true }, () => this.motion.number(), i => this.socket?.send({ t: 'i', ...i }));
    this.bicycles.own = this.bikeBack ? null : { id: this.bikeId, state: ride.view, rider: this.selfId };
    this.bicycles.update(dt, v.camera.position, this.sky.now.night); const at = this.bikeBack ? this.bicycles.shown(this.bikeId) ?? ride.view : ride.view; if (this.bikeBack) { ride.state.speed = at.speed; ride.state.yaw = at.yaw; }
    p.x = at.x; p.z = at.z; p.yaw = at.yaw; p.y = this.traffic.ground(at.x, at.z);
    const rig = this.bicycles.getRig(this.bikeId);
    self.headless = v.mode === 'eyes'; self.look = null; self.hold = false;
    animate(self, 'idle', 0);
    self.postPose = rig ? pp => poseBicycleRider(self, pp, { rig, speed: at.speed, steer: at.steer, crank: at.crank, braking: at.braking, back: this.bikeBack }) : null;
    self.update(dt);
    self.object.visible = !!rig;
    if (rig) attachRiderToBike(self, rig);
    const mode = v.mode; v.update(dt, this.bikeSubject()); if (v.mode !== mode || this.shownView !== v.mode) this.emit('view', this.shownView = v.mode);
    self.setLod(v.wide || v.distance > 40 ? 2 : 0, false);
    this.frameWorld(now, dt, v.wide, false);
  }
  // --- planning the city
  /** Whatever takes the place of walking: the drawing board of the own house, or the planning table. */
  private get table() { return this.building ?? this.planning; }
  startPlanning(): PlanSession | null {
    if (this.car || this.bikeId || !this.city || this.building) return null; this.stopPlanning(); this.stopEmote(); this.closeDoor(false); this.inside?.dispose(); this.inside = null; this.city.open(''); this.sky.indoors = false; this.city.hide(''); this.input.building = true; const p = this.player, area = builtArea(this.map);
    const home = { x: p.x, z: p.z }, s = this.planning = new PlanSession(this.map, this.city.surface, { camera: this.view.camera, tint: of => this.city.tint(of), hide: code => this.city.hide(code), pick: (x, y) => this.pick(x, y), clock: () => this.city.now, look: (l, at, close) => { const b = l.bounds, size = Math.max(b.x1 - b.x0, b.z1 - b.z0), tall = innerHeight > innerWidth ? 1.5 : 1; this.view.goTo((at.x0 + at.x1) / 2, (at.z0 + at.z1) / 2, close ? (size * 1.35 + 14) * tall : Math.min(this.view.place.distance, size * 4 * tall), close ? 0.75 : undefined); } });
    this.world.add(s.object); this.view.survey(area, { x: home.x, y: 0, z: home.z }, 0, 0.95, 260, [18, 1500]); return s;
  }
  stopPlanning() { if (!this.planning) return; this.planning.dispose(); this.planning = null; this.input.building = false; this.view.alight(this.player.yaw); this.showRoom(this.room); this.inside?.lights(this.lit); this.enterView(this.player.yaw); this.placeMarker(); }
  planAngle(angle: 'free' | 'top') { this.view.angle(angle === 'top' ? 1.5 : 0.75); }
  private framePlanning(now: number, dt: number) {
    const w = this.input.read(this.view.yaw), v = this.view; v.pan(dt, w.x, w.z, w.pace); if (this.settled) this.motion.update(dt, { x: 0, z: 0 }, 0, i => this.socket?.send({ t: 'i', ...i })); const self = this.self!, p = this.player; self.object.visible = !this.room; self.object.position.set(p.x, p.y, p.z); self.setLod(2); animate(self, 'idle', 0); self.update(dt); v.update(dt, this.subject(0)); this.frameWorld(now, dt, v.wide);
  }
  // --- building one's own house
  /** again: a new drawing of the same visit; the view and the floor stay. */
  startBuilding(home: Home, catalogue: Catalogue, again = false): BuildSession | null {
    const index = this.map.lots.findIndex(l => l.parcelId === home.parcelId), lot = this.map.lots[index]; if (!lot?.building || this.car || !this.city) return null; const old = again ? this.building : null, floor = old ? old.floor : this.room?.mine ? this.room.floor ?? 0 : 0; if (old) this.stage?.dispose(); else this.stopBuilding(); this.stopEmote();
    const { building: b } = lot; this.ownState ??= [index, home.level, home.look.wall, home.look.roof, home.look.door, home.look.fence, home.work?.level ?? 0, lot.building?.owner ?? '', home.look.house, home.style]; this.closeDoor(false); this.inside?.dispose(); this.inside = null; this.city.open(''); this.sky.indoors = false; this.city.hide(lot.code);
    const stage = this.stage = new BuildStage(siteOf(b), this.city.surface); this.world.add(stage.object); this.input.building = true;
    const session: BuildSession = new BuildSession(home, catalogue, index, stage, { camera: this.view.camera, owner: lot.building.owner ?? '', seed: lot.building.seed, centre: () => { const c = this.view.centre!; return stage.toLocal(c.x, c.z); }, preview: h => this.city.showHome(h ?? this.ownState!), look: side => { this.city.hide(side === 'inside' ? lot.code : ''); this.surveyHome(side, home.level); } }, floor);
    this.building = session; if (old) { const at = this.view.place; if (old.side === 'outside') session.show('outside'); if (old.home.level === home.level) this.view.survey(this.plotOf(home.level), at, at.yaw, at.pitch, at.distance); } else this.surveyHome('inside', home.level); return session;
  }
  private plotOf(level: number) { const { x, z, front } = this.stage!.site, b = boundsOf(level), mid = (b.z0 + b.z1) / 2 * front + z; return { x0: x - 5, x1: x + 5, z0: mid - 9, z1: mid + 9 }; }
  private surveyHome(side: Side, level: number) {
    const { x, z, front } = this.stage!.site, b = boundsOf(level), mid = (b.z0 + b.z1) / 2 * front + z, inside = side === 'inside', tall = innerHeight > innerWidth ? 1.65 : 1;
    this.view.survey(this.plotOf(level), { x, y: inside ? FLOOR : floorsOf(level) * STOREY * 0.45, z: mid }, (front > 0 ? 0 : Math.PI) + 0.45, inside ? 0.95 : 0.24, (inside ? 11 + (b.z1 - b.z0) * 0.35 : 19 + floorsOf(level) * 2.5) * tall);
  }
  stopBuilding() {
    if (!this.building) return; if (this.ownState) this.city.showHome(this.ownState); this.building = null; this.stage?.dispose(); this.stage = null; this.input.building = false; this.view.alight(this.player.yaw); this.showRoom(this.room); this.inside?.lights(this.lit); this.enterView(this.player.yaw); this.placeMarker();
  }
  /** How the view goes round the house: slanted, from above or from the side. */
  buildAngle(angle: 'free' | 'top' | 'side') { this.view.angle({ free: 0.95, top: 1.5, side: 0.12 }[angle]); }
  /** Tells the camera how much of the screen a panel covers. */
  coverScreen(right: number, bottom: number, top = 0) { this.view.inset = { right, bottom, top }; }
  /** The same while walking, for a drawer: the player stays in the free part of the picture. */
  coverWalk(bottom: number, right: number) { this.view.cover.bottom = Math.min(bottom, innerHeight * 0.6); this.view.cover.right = right; }
  /** A small picture of a piece of furniture. */
  /** A small picture of a whole house in one of the styles, in the colours of the drawing. */
  housePicture(style: number, level: number, look: { wall: number; roof: number; door: number; house: number }): Promise<string> { return this.portrait(`house:${style}:${level}:${look.wall}:${look.roof}:${look.door}:${look.house}`); }
  portrait(kind: string, color = 0): Promise<string> { this.portraits ??= new Portraits(this.city.surface, this.sky.studioLight); return this.portraits.of(kind, color); }
  private frameBuilding(now: number, dt: number) {
    const w = this.input.read(this.view.yaw), v = this.view; v.pan(dt, w.x, w.z, w.pace); if (this.settled) this.motion.update(dt, { x: 0, z: 0 }, 0, i => this.socket?.send({ t: 'i', ...i })); this.self!.object.visible = false; v.update(dt, this.subject(0)); this.frameWorld(now, dt, false);
  }

  /** The player opens an umbrella when it rains, too, unless both hands or legs are busy. */
  private ownUmbrella(wide: boolean) {
    const s = this.self!, still = s.playing, on = s.hold = this.actors.rains && !this.badminton?.playing && !this.car && !this.bikeId && ['walk', 'idle', 'idle2', 'talk', 'hum', 'sway', 'bounce'].includes(still); const { umbrellas } = this.actors;
    if (on && !wide && s.object.visible && s.hand(this.palm)) umbrellas.add(this.palm, this.player.yaw, this.selfId, still.startsWith('walk')); umbrellas.end();
  }
  /** The band in the park; and at the football ground a loudspeaker over the counter, softer while a match is on. */
  private music() {
    const s = this.festival?.paused ? null : this.fair!.stage, g = this.map.sports, near = (at: { x: number; z: number }, k: number) => { const e = this.earshot(at.x, at.z); return { distance: e.distance * k + (k > 1 ? 34 : 0), pan: e.pan }; }, band = s && near(s, 1), hall = g ? near({ x: 51, z: g.front }, this.football?.me ? 2.4 : 1.5) : null; this.sound.concert(hall && (!band || hall.distance < band.distance) ? hall : band, !!this.room);
  }
  /** From dusk to early morning the DJ plays: loud on the floor, a thud through the door outside. By day there is quiet music inside. */
  private bar() {
    const minute = this.minute, on = partying(minute), l = this.map.lots.find(q => q.kind === 'bar' && q.building), f = l?.building?.footprint, inside = this.room?.style === 'bar'; this.inside?.tick(on, this.lit); let at: { distance: number; pan: number } | null = null;
    if (inside) { const dj = this.room!.items.find(i => i[0] === 'djbooth')!, e = this.earshot(dj[1], dj[2]); at = { distance: on ? 4 + e.distance * 1.6 : 52, pan: e.pan * 0.5 }; } else if (on && f && !this.room) { const e = this.earshot((f.x0 + f.x1) / 2, l!.building!.facing > 0 ? f.z1 : f.z0); if (e.distance < 42) at = { distance: 8 + e.distance * 2.1, pan: e.pan }; } this.sound.dj(at, !inside);
  }
  private readonly auras = new Auras();
  /** Snow, blossoms and stars around whoever wears something of a season. */
  private frameAuras(now: number, wide: boolean) { const a = this.auras; if (!a.object.parent) this.world.add(a.object); a.begin(); if (!wide && !this.touring) { const own = this.look && auraOf(this.look.items), me = this.self; if (own && me?.object.visible && !me.headless) a.add(own, me.object, me.height, now, 1); for (const w of this.actors.dressedUp()) a.add(w.aura, w.body.object, w.body.height, now, w.id); } a.end(); }
  /** Everything around the player. */
  private frameWorld(now: number, dt: number, wide: boolean, moved = false) {
    this.frameAuras(now, wide);
    const v = this.view, p = this.player, self = this.self!; seeThrough.value = v.mode === 'build' || (v.mode === 'follow' && v.distance < 40) ? v.camera.position.distanceTo(v.focus) : 0; const here = v.centre ? new Vector3(v.centre.x, 0, v.centre.z) : new Vector3(p.x, 0, p.z); const sight = this.see(wide); if (this.city.park) { const all = this.actors.doing('swinging').map(q => q.body); if (this.emote === 'swinging' && this.self) all.push(this.self); this.city.played = new Set([...this.actors.doings, this.emote]); this.city.swinging = all.map(body => ({ body, x: body.object.position.x, z: body.object.position.z })); } this.city.update(here, now, wide, v.camera, wide, sight); this.fair!.object.visible = !this.room && !this.table; this.fair!.update(now, p.x, p.z); this.feasts!.update(here, this.sky.now.night, this.minute / 60, innerHeight, !this.room && !this.table && this.quality.props > 0.2); this.trouble!.object.visible = !this.room && !this.table; this.trouble!.update(now, dt, p.x, p.z, nightLight.night.value); { const outside = !this.room && !this.table && !this.building; this.gardens.update(here.x, here.z, now, this.ownLot, outside && !wide); this.farm?.update(this.touring ? here.x : p.x, this.touring ? here.z : p.z, p.yaw, now, dt, { wide, outside: !this.room && !this.table, foot: !this.car && !this.bikeId && !this.football?.me && !this.racing?.me, brush: this.farmBrush, sight }); this.farmHoes?.update(outside && this.farm?.inside(p.x, p.z) ? [...this.actors.doing('hoe'), ...(this.emote === 'hoe' && now < this.emoteUntil ? [{ body: self, yaw: p.yaw }] : [])] : []); this.cans.update(now, dt, outside ? [...this.actors.doing('water'), ...(this.emote === 'water' && now < this.emoteUntil && !this.car ? [{ body: self, yaw: p.yaw }] : [])] : [], nightLight.night.value); if (this.frames % 60 === 0) this.watchGarden(); } this.music(); this.bar();
    const ahead = new Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)).multiplyScalar(this.quality.shadowRadius * 0.55).add(here); const room = this.table ? null : this.held, sheltered = !!room && room.style !== 'roof'; this.sky.update(room ? new Vector3((room.x0 + room.x1) / 2, 0, (room.z0 + room.z1) / 2) : wide ? here : ahead, room ? Math.max(room.x1 - room.x0, room.z1 - room.z0) * 0.62 : wide ? Math.min(420, v.distance * 0.7) : this.quality.shadowRadius, now, v.camera.position.y, sight); this.sound.surround(now, { night: this.sky.now.night, altitude: v.camera.position.y, indoors: sheltered, rain: this.weather.air.rain, wind: this.weather.air.wind, ...this.shores }); if (this.frames % 20 === 0 && this.weather.air.rain > 0.03) this.rain.under(this.city.roofs(v.camera.position.x, v.camera.position.z)); this.rain.drops = this.badminton?.playing ? Math.round(this.quality.rain / 2) : this.quality.rain; this.rain.update(v.camera, this.weather, this.sky.now.night, sheltered || !!this.table); if (this.marker) { this.marker.position.y = (this.room ? floorOf(this.room) : FLOOR) + 1.9 + Math.sin(now * 3) * 0.08; this.marker.rotation.y = now * 2; } if (this.frames % 8 === 0 && !this.table && !this.football?.me && !this.racing?.me) { this.findPrompt(); this.findPeople(); this.shores = watersNear(this.map, p.x, p.z); } this.city.setSignals(this.cityTime, p.x, p.z); if (!moved) this.traffic.update(now, dt, v.camera.position); if (!this.bikeId) this.bicycles.update(dt, v.camera.position, this.sky.now.night); const car = this.traffic.nearest(p.x, p.z); this.sound.engine(this.onMoto ? { distance: 4, pan: 0, speed: 3 + Math.abs(this.bikeSpeed) * 1.2, heavy: false } : car && { ...this.earshot(p.x + car.dx, p.z + car.dz), speed: car.speed, heavy: car.heavy }, !!room); this.street.object.visible = !this.table; this.street.update(now, dt, v.camera, wide || !!this.table, !!room, this.weather.air.wind); this.actors.rains = !this.room && this.weather.air.rain > 0.1; this.actors.update(now, dt, v.camera, here, wide, this.traffic.riders, this.bicycles); this.ownUmbrella(wide); this.lines!.update(now, dt, v.camera, p, !this.room && !this.table && !wide, this.sky.now.night);
    this.badminton?.update(now, dt, wide || !!this.room, v.camera.position);
    if (!this.football?.me) this.drawFootball(now, dt); if (!this.racing?.me) this.racing?.update(now, dt, v.camera, this.linked);
    this.lead(now);
    if (this.beacon) { const b = this.beacon.position, d = Math.hypot(b.x - p.x, b.z - p.z); (this.beacon.material as MeshBasicMaterial).opacity = 0.35 * Math.min(1, Math.max(0, (d - 5) / 25)); }
    this.followPicked(now); this.ownBubble.hidden = now > this.bubbleUntil || wide; if (!this.ownBubble.hidden) { const q = new Vector3(p.x, p.y + self.height + 0.22, p.z).project(v.camera); this.ownBubble.style.transform = `translate(${(q.x + 1) / 2 * innerWidth}px,${(1 - q.y) / 2 * innerHeight}px) translate(-50%,-100%)`; }
    if (this.frames % 30 === 0) { const w = this.map.wards.find(k => p.x >= k.bounds.x0 - 20 && p.x < k.bounds.x1 + 20 && p.z >= k.bounds.z0 - 20 && p.z < k.bounds.z1 + 20), road = this.map.roads.find(r => r.z0 === r.z1 ? Math.abs(p.z - r.z0) < 17 && p.x > r.x0 && p.x < r.x1 : Math.abs(p.x - r.x0) < 19), pier = nearestPier(this.map, p.x, p.z), g = this.map.sports, pitch = g ? pitchAt(g, p.x, p.z) : -1, text = !this.room && this.farm?.inside(p.x, p.z) ? this.farm.nameAt(p.x, p.z) : !this.room && this.toRacing <= 0 ? this.racing?.track ? `${this.map.racing!.name}, ${this.racing.track.of.name}` : this.map.racing!.name : !room && g && p.x > g.bounds.x0 && p.x < g.bounds.x1 && p.z > g.bounds.z0 && p.z < g.bounds.z1 ? pitch < 0 ? g.name : `${g.name}, Sân ${pitch + 1}` : room ? room.name : !room && inPark(this.map.park, p.x, p.z) ? this.map.park.name : pier && pier.far < 32 ? pier.pier.name : p.z > builtArea(this.map).z1 ? 'Bãi biển Nova' : [road?.name, w?.name, w?.district].filter(Boolean).join(', '); if (text !== this.place) this.emit('place', this.place = text); }
  }
  /** A match of quick strokes needs a quick picture more than a rich one: on a phone the view gets lighter at once, during the count before the match, and a limit of 30 pictures that the player did not choose is lifted. Afterwards everything is as before. */
  private matching: { cap: number; rung: number } | null = null;
  private match(on: boolean) {
    if (on) { this.matching = { cap: this.pace.cap, rung: this.steady.rung }; const weak = this.pace.cap === 30 && !pickedCap(); if (weak) this.pace.cap = 0; if (!this.choices.steady || !matchMedia('(pointer: coarse)').matches) return; this.steady.reset(this.best, Math.max(this.steady.rung, weak ? 3 : 1)); }
    else { const was = this.matching!; this.matching = null; this.pace.cap = was.cap; this.steady.reset(this.best, this.choices.steady ? was.rung : 0); }
    this.quality = relieve(qualityOf(this.choices), this.steady.relief); this.applyQuality(); this.resize();
  }
  /** Seconds of play; the first ones, while things are still being made ready, do not count. */ private settling = 0;
  /** What the game has left out by itself because the machine could not keep up, 0 to 3. */ get relief() { return this.steady.relief; }
  /** Draws less when frames take too long, and more again when there is room. */
  private measure(now: number, dt: number) {
    this.frames++; if (now - this.since >= 1) { this.fps = Math.round(this.frames / (now - this.since)); this.frames = 0; this.since = now; if (this.choices.steady && !document.hidden && this.mode === 'play' && !this.dressing && ++this.settling > 8 && this.steady.tick(this.fps, this.pace.cap, this.badminton?.playing || this.football?.me ? 42 : 28)) { if (!this.matching) saveRung(this.steady.rung); this.quality = relieve(qualityOf(this.choices), this.steady.relief); this.applyQuality(); this.resize(); } if (document.hidden) this.settling = 4; } void dt;
  }
}
