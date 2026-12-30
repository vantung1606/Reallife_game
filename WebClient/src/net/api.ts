import type { Feast } from '../world/holiday';
export class ApiError extends Error { constructor(readonly status: number, readonly code: string, message: string) { super(message); } }
interface Tokens { accessToken: string; refreshToken: string }
import type { CharacterLook, Gender } from '../people/look';
export interface CharacterSummary { id: string; name: string; age: number; displayGender: 'female' | 'male' | 'unspecified' }
export interface CharacterDetail { character: CharacterSummary; appearance: Record<string, number>; stats: { key: string; value: number }[] }
export interface Parameter { key: string; category: string; min: number; max: number; default: number; step: number }
export interface SavedLook { place: number; name: string | null; gender: Gender; appearance: Record<string, number>; items: string[] }
export interface Outfit { id: string; name: string; isEquipped: boolean; items: string[] }
export interface Parcel { parcelId: string; parcelCode: string; placeName: string | null; kind: string; address: string; position: { x: number; z: number }; areaM2: number; zoningCode: string; referencePrice: number; owner: { type: string; name: string | null; mine: boolean }; listing: { id?: string; listingId?: string; price: number } | null }
/** A racing car with what is the player's: built in parts, damage in percent, and what the next step costs. */
export interface RacingCar { code: string; name: string; class: string; about: string; price: number; rent: number; level: number; drive: number; loan: boolean; owned: boolean; until: string | null; color: number; rim: number; wing: number; decal: number; charm: number; damage: number[]; repair: number; parts: { part: string; step: number; price: number | null }[]; facts: { power: number; mass: number; top: number; grip: number; brake: number; loose: number; shift: number; nitro: number } }
export interface RacingInfo { xp: number; level: number; from: number; next: number | null; total: { races: number; won: number; earned: number; top: number; drift: number }; fee: number; style: number; rentMinutes: number; cars: RacingCar[]; boards: { track: string; rows: { rank: number; name: string; model: string; best: number; mine: boolean }[] }[]; last: { track: string; mode: string; endedAt: string; place: number; cars: number; timeMs: number | null; bestLapMs: number | null; score: number; reward: number; model: string }[] }
export interface RacketInfo { code: string; name: string; about: string; price: number | null; rent: number | null; rentMinutes: number | null; power: number; control: number; color: number; owned: boolean; until: string | null }
/** Everything about badminton that belongs to one player: their rackets, the courts that are rented, and what they played. */
export interface BadmintonInfo { xp: number; level: number; from: number; next: number | null; played: number; won: number; racket: string | null; rackets: RacketInfo[]; log: { id: string; other: string; level: number | null; score: [number, number][]; won: boolean; givenUp: boolean; longest: number; seconds: number; at: string }[] }
/** Something from the football shop. until: rented up to then. */
export interface FootballGood { code: string; kind: string; name: string; about: string; price: number; rent: number | null; rentMinutes: number | null; minLevel: number; owned: boolean; until: string | null }
export interface FootballKit { items: string[]; number: number }
export interface FootballInfo { xp: number; level: number; from: number; next: number | null; kit: FootballKit; total: { matches: number; won: number; goals: number; assists: number; saves: number; best: number }; goods: FootballGood[] }
export interface PlayedMatch { id: string; pitch: number; mode: string; level: number; endedAt: string; seconds: number; score: [number, number]; spots: [number, number]; winner: number; team: 0 | 1; goals: number; assists: number; saves: number; best: boolean }
export interface MatchPlayer { place: number; team: 0 | 1; me: boolean; person: boolean; name: string; number: number; goals: number; own: number; assists: number; shots: number; onTarget: number; passes: number; accurate: number; tackles: number; blocks: number; saves: number; fouls: number; best: boolean }
export interface MatchReport extends Omit<PlayedMatch, 'team' | 'goals' | 'assists' | 'saves' | 'best'> { possession: number; goals: { at: number; team: 0 | 1; who: number; by: number; own: boolean }[]; players: MatchPlayer[] }
/** Rods and baits: what the stall sells, and how much of it the player has. reach: metres; strength: what it holds; minLevel: level as an angler. */
export interface Gear { code: string; name: string; about: string; kind: 'rod' | 'bait'; price: number; pack: number; minLevel: number; strength: number; reel: number; reach: number; luck: number; quantity: number }
/** A page of the book of fish. name, about and baits are unknown until one is caught. */
export interface BookPage { code: string; name: string | null; about: string | null; waters: string[]; rarity: number; fromHour: number; toHour: number; seasons: string[]; baits: string[] | null; minCm: number; maxCm: number; caught: number; bestMm: number | null; bestG: number | null; firstAt: string | null; lastAt: string | null }
/** sold: what the stalls paid today; market: what they pay in a day at most. Both in cents. */
export interface Fishing { xp: number; level: number; from: number; next: number | null; season: string; room: number; sold: number; market: number; gear: Gear[]; basket: { id: string; code: string; water: string; mm: number; g: number; price: number; caughtAt: string }[]; book: BookPage[] }
/** Something that can be grown. seconds: time in moist soil until it is ripe; moist: seconds one watering lasts; quantity: how many are in the bag. */
export interface CropRow { code: string; name: string; about: string; seedPrice: number; seconds: number; moist: number; least: number; most: number; xp: number; minLevel: number; price: number; quantity: number; picked: number }
/** sold: what the van paid today; market: what it pays in a day at most. Both in cents. */
export interface FarmCropRow { code: string; name: string; about: string; family: 'rau' | 'qua' | 'congnghiep' | 'quy'; rarity: number; minLevel: number; seedPrice: number; price: number; seconds: number; moist: number; least: number; most: number; xp: number; harvests: number; again: number; bugs: number; picked: number }
export interface FarmPlotRow { id: number; name: string; size: number; paid: number; starter: boolean; resale: number; planted: number; works: number; boughtAt: string }
export interface FarmKind { kind: string; name: string; about: string; wide: number; deep: number; only: number; decor: boolean; levels: { price: number; minutes: number; minLevel: number }[] }
export interface FarmQuestRow { code: string; title: string; target: number; money: number; xp: number; item: string | null; items: number; done: number; claimed: boolean }
/** Everything a player sees about the own farm. */
export interface FarmInfo {
  id: string; name: string; owner: string; estate: number; xp: number; level: number; title: string; from: number; next: number | null; reward: { level: number; money: number; feed: number } | null; brush: number; area: number; stored: number; capacity: number; sold: number; market: number; stall: number; plots: FarmPlotRow[]; land: { kind: string; name: string; price: number; minLevel: number }[];
  items: Record<string, number>; supplies: { code: string; name: string; about: string; price: number }[]; store: { crop: string; quality: number; quantity: number; price: number }[]; crops: FarmCropRow[]; works: { id: string; kind: string; level: number; plot: number | null; cell: number | null; readyAt: string; scrap: number }[]; kinds: FarmKind[]; quests: FarmQuestRow[];
}
export interface FarmHistory { page: number; pages: number; rows: { kind: string; what: string; quantity: number; amount: number; at: string }[] }
export interface GardenInfo { xp: number; level: number; from: number; next: number | null; sold: number; market: number; crops: CropRow[] }
export interface FishRank { place: number; name: string; value: number; species: string | null; mine: boolean }
/** What taxis cost, in cents, and where they wait. */
export interface Travel { stands: { name: string; x: number; z: number }[]; start: number; perHundred: number; pickUp: number; atStand: number; shortest: number; homeRest: number }
export interface Feat { code: string; group: string; name: string; about: string; goal: number; value: number; xp: number; title: string | null; gifts: string[]; earnedAt: string | null }
export interface GemOrder { code: string; /** What was ordered: diamonds or a bundle. */ pack: string; gems: number; price: number; paidAt: string | null; bank: string; account: string; holder: string; /** What the picture code says. */ qr: string }
export interface Diamonds { balance: number; rate: number; most: number; weekEnds: string; quests: { code: string; name: string; about: string; goal: number; value: number; gems: number; claimed: boolean }[]; history: { amount: number; kind: string; createdAt: string }[]; /** Nothing while topping up is closed. */ topUp: { packs: { code: string; gems: number; price: number }[]; orders: GemOrder[]; bundles: BundleView[]; /** The owner looks at the account and confirms, instead of the bank. */ byHand: boolean } | null }
/** A page of the phone, or a place, that helps with a goal. */
export type Go = 'work' | 'talk' | 'food' | 'bank' | 'home' | 'guide' | 'cars' | 'events' | 'business' | 'city';
/** The numbers 113, 114 and 115: what a right call earns, what a false one costs, and what happened today. */
export interface Emergency { thanks: number; fine: number; helped: number; wrong: number; recent: { about: string; status: 'open' | 'responding' | 'resolved'; createdAt: string; mine: boolean }[] }
/** A fine; custody: the player is held at the station for it; served: waited out instead of paid. */
export interface Fine { id: string; law: string; reason: string; amount: number; status: 'unpaid' | 'paid' | 'cancelled' | 'refunded'; custody: boolean; served: boolean; issuedAt: string; dueAt: string }
/** missing: cents that are not in the purse; serve: seconds of waiting that would do instead; serving: seconds that are left. */
export interface PoliceView { held: boolean; serving: number | null; whole: number; cash: number; due: number; custody: number; missing: number; serve: number; fines: Fine[] }
export interface RoomLine { id: number; who: string; name: string; text: string; at: string; mine: boolean }
export interface ClubMove { do: string; name?: string; motto?: string; emblem?: number; open?: boolean; who?: string; role?: string; amount?: number }
export interface Clubs { mine: { id: string; name: string; role: string; motto: string; emblem: number; open: boolean; fund: number; /** What everybody does together this week. */ goal?: { points: number; need: number; amount: number; paid: boolean }; people: { id: string; name: string; role: string; gave: number; online: boolean; me: boolean }[]; waiting: { id: string; name: string }[] } | null; clubs: { id: string; name: string; motto: string; emblem: number; open: boolean; people: number; asked: boolean }[]; price: number; most: number }
interface Ware { kind: string; code: string; name: string; quality: number; quantity: number; grams: number | null }
export interface MarketThing extends Ware { worth: number; fish: string | null }
export interface MarketOffer extends Ware { id: string; seller: string; mine: boolean; forMe: boolean; reserved: boolean; price: number; status: string; at: string }
export interface Market { offers: MarketOffer[]; past: MarketOffer[]; bag: MarketThing[]; tax: number; most: number }
export interface Rankings { ends: string; prizes: number[]; boards: { code: string; name: string; unit: string; best: { place: number; name: string; score: number; me: boolean }[]; mine: { place: number; score: number } | null }[]; last: { board: string; place: number; name: string; score: number; amount: number }[] }
export interface Credit { savings: number; interest: number; rateBps: number; mostEarning: number; mostDays: number; loan: { principal: number; outstanding: number; dueAt: string; overdue: boolean } | null; limit: number; shifts: number; shiftsNeeded: number; feeBps: number; loanDays: number }
export interface CasinoBet { code: string; name: string; pays: number; chance: number; return: number }
export interface BlackjackHand { mine: number[]; dealer: number[]; sum: number; dealerSum: number; bet: number; over: boolean; pays: number; result: string; canDouble: boolean }
export interface PokerView { guests: { name: string; me: boolean; ready: boolean }[]; /** Seconds until something happens by itself. */ wait: number; playing: boolean; ready: boolean; hand: { board: number[]; pot: number; stage: string; over: boolean; myTurn: boolean; toCall: number; canRaise: boolean; step: number; rank: string | null; seats: { name: string; me: boolean; human: boolean; /** -1: face down. */ cards: number[]; put: number; folded: boolean; turn: boolean; last: string; won: number }[] } | null }
interface CasinoDetail { drawn: number[]; result?: string }
export interface CasinoRound { bet: number; payout: number; chips: number; detail: CasinoDetail }
export interface CasinoView { chips: number; gift: { amount: number; ready: boolean }; played: number; net: number; limits: { least: number; most: number; rounds: number; bets: number }; reel: string[]; slot: CasinoBet[]; roulette: CasinoBet[]; dice: CasinoBet[]; blackjack: { wins: number; ties: number; return: number }; stake: number; reserve: number; history: { game: string; bet: number; payout: number | null; at: string; detail: Partial<CasinoDetail> }[]; hand: BlackjackHand | null; poker: PokerView | null }
export interface UnitView { code: number; floor: number; kind: string; name: string; area: number; rooms: number; quality: number; price: number | null; /** For a day, or for a night in a hotel. */ rent: number | null; state: 'free' | 'taken' | 'mine' | 'owned' }
interface Spot2 { x: number; z: number }
export interface HouseView { parcel: string; name: string; address: string; hotel: boolean; floors: number; door: Spot2; units: UnitView[]; nightMinutes: number }
export interface SuiteView { parcel: string; unit: UnitView; building: string; address: string; hotel: boolean; door: Spot2; lives: boolean; owns: boolean; locked: boolean; style: number; quality: number; keys: { id: string; name: string }[]; paper: { certificate: string; price: number; boughtAt: string } | null; owner: string; tenant: string | null; lease: { ends: string; day: number; deposit: number; hotel: boolean; mine: boolean } | null; salePrice: number | null; rentPrice: number | null; fees: { days: number; amount: number; perDay: number } | null; feePerDay: number; suggested: { sale: number; rent: number }; styles: string[]; qualities: string[]; restyle: number; upgrade: number | null; terms: { days: number; price: number }[]; depositDays: number }
/** A flat seen from above: its door is at (0, -z), the balcony at +z. from numbers count through items. */
export interface SuiteLayout { x: number; z: number; walls: number[][]; doors: number[][]; items: { kind: string; x: number; z: number; turn: number; paid: number }[]; layout: number; own: boolean; shop: { code: string; name: string; price: number; category: string; w: number; d: number; /** Lies or hangs, and may overlap. */ flat: boolean }[]; most: number; resalePercent: number }
export interface MySuites { mine: { parcel: string; code: number; name: string; address: string; owns: boolean; tenant: string; hotel: boolean; ends: string | null; door: Spot2 }[]; houses: { parcel: string; name: string; ward: string; hotel: boolean; floors: number; free: number; from: number; door: Spot2 }[]; past: { code: string; hotel: boolean; paid: number; from: string; to: string; reason: string; address: string }[] }
export interface SuiteAsk { do: 'buy' | 'rent' | 'book' | 'extend' | 'end' | 'sell' | 'let' | 'fees' | 'lock' | 'key' | 'style' | 'upgrade'; expected?: number; days?: number; price?: number; on?: boolean; name?: string; style?: number }
export interface FuelView { car: { /** Percent. */ left: number; litres: number; range: number; full: number; atPump: boolean; filling: number | null; still: boolean; x: number; z: number } | null; perLitre: number; low: number; flow: number; can: number; canFills: number }
export interface BusView { every: number; lines: { code: string; name: string; about: string; fare: number; wait: number }[] }
export interface RepairView { car: { parts: { name: string; value: number }[]; level: number; state: string; cost: number; fast: number; seconds: number; fastSeconds: number; here: boolean; until: string | null; driving: boolean } | null; tow: number; garage: { name: string; x: number; z: number } | null; crashes: { against: 'traffic' | 'player' | 'wall' | 'post'; speed: number; blame: number; own: number; other: number; settled: number; owed: boolean; at: string }[] }
/** needs: food, water, cleanness, rest, mood, friendship; 100 is best. */
export interface PetRow { id: string; breed: string; name: string; needs: number[]; state: string; companion: boolean; walking: boolean; order: string | null; walked: number; adoptedAt: string }
export interface PetsPage { breeds: { code: string; kind: string; name: string; about: string; price: number }[]; most: number; here: boolean; prices: Record<string, number>; center: { name: string; x: number; z: number } | null; pets: PetRow[] }
/** What to do today, and the ten chapters of a life in the city. The amounts are cents. */
export interface JourneyView { dayEnds: string; at: number; reward: number; tasks: { code: string; name: string; about: string; goal: number; go: Go; value: number; claimed: boolean }[]; bonus: { gems: number; ready: boolean; claimed: boolean }; path: { code: string; name: string; story: string; opens: string; reward: number; done: boolean; ready: boolean; goals: { text: string; need: number; go: Go; value: number }[] }[] }
export interface OutfitForSale { code: string; name: string; price: number; gems: number; /** For diamonds only. */ vip: boolean }
export interface FashionSet { code: string; name: string; about: string; rarity: string; style: string; wornBy: 'all' | 'girl' | 'boy'; soldUntil: string | null; open: boolean; /** What the missing pieces cost one by one, and together. */ full: number; gems: number; items: { code: string; slot: string; name: string; gems: number; owned: boolean }[] }
/** The VIP shop. discount: percent off for all missing pieces at once. */
export interface Fashion { balance: number; discount: number; collections: FashionSet[]; history: { collection: string | null; names: string[]; gems: number; boughtAt: string }[] }
export interface Growth { level: number; xp: number; from: number; next: number | null; title: string | null; feats: Feat[] }
export interface Work { level: number; xp: number; nextLevelXp: number | null; shiftsToday: number; maxShifts: number; mealPrice: number; taxBps: number; jobs: { code: string; title: string; wage: number; tasks: number; taskSeconds: number; energyCost: number; minLevel: number; about: string }[]; care: number }
export interface Contact { id: string; name: string; state: 'friend' | 'incoming' | 'outgoing' | 'blocked'; online: boolean; lastText: string | null; lastAt: string | null; lastMine: boolean; unread: number }
/** What a player told the managers about another. total: how many reports there are about that person. */
export interface Complaint { id: string; category: string; reason: string; at: string; reporter: string; reported: string; total: number }
export interface HealthView { value: number; state: string; pay: number; signs: { code: string; name: string; advice: string }[]; /** The city pays for a checkup now. */ free: boolean; due: string | null; everyDays: number; price: number; past: { at: string; periodic: boolean; price: number; before: number; after: number; pulse: number; systolic: number; diastolic: number; findings: string[] }[] }
export interface Letter { id: number; mine: boolean; text: string; at: string }
export interface Good { /** The price without a sale; null in a shop of a player. */ usual: number | null; code: string; name: string; about: string; kind: 'food' | 'drink' | 'care'; price: number; satiety: number; hydration: number; hygiene: number; mood: number; energy: number; raw: boolean; inBar: boolean; inCafe: boolean; inShop: boolean; quantity: number; /** What is left on the shelf of a player's shop; null elsewhere. */ stock: number | null }
export interface Premises { parcelId: string; address: string; ward: string; own: boolean; lease: number; /** Expected visitors a day for each trade. */ cafe: number; shop: number; position: { x: number; z: number } }
export interface ShopView { id: string; name: string; style: 'cafe' | 'shop'; leased: boolean; staff: number; balance: number; parcelId: string; address: string; position: { x: number; z: number }; lease: number; visitors: number; goods: { code: string; name: string; usual: number; wholesale: number; price: number; stock: number }[]; days: { day: number; revenue: number; goods: number; wages: number; lease: number; customers: number; missed: number; profit: number }[] }
export interface Business { licence: number; wage: number; opens: number; closes: number; maxStaff: number; maxShops: number; shelf: number; perStaff: number; day: number; places: Premises[]; closed: { name: string; reason: string }[]; shops: ShopView[] }
export interface Home { parcelId: string; parcelCode: string; address: string; areaM2: number; referencePrice: number; setting: string; terrain: string; level: number; /** The way it is built: a number of HOME_STYLES. */ style: number; lightsOn: boolean; builtAt: string; gate: { x: number; z: number }; buildings: unknown[]; expansion: { maxFloors: number; maxCoveragePct: number; freeM2: number }; furniture: { id: string; code: string; name: string; referencePrice: number; parcelId: string | null; x: number | null; z: number | null; turn: number | null; floor: number; color: number }[]; look: { wall: number; roof: number; door: number; fence: number; floorStyle: number; roomColor: number; house: number }; /** Inner walls of every floor. */ plans: { walls: [number, number, number, number][]; doors: [number, number][] }[]; work: { level: number; kind: 'level' | 'style'; style: number | null; startedAt: string; endsAt: string; /** The server's clock. */ now: string } | null }
/** What can be built and bought for a home, with prices. */
export interface Catalogue { levels: { level: number; name: string; description: string; price: number; minutes: number; /** The level of the player from which it can be built. */ lifeLevel: number; floors: number }[]; styles: HomeStyle[]; items: { code: string; name: string; description: string; price: number; category: string }[]; resalePercent: number; prices: { wall: number; doorway: number; wallPaint: number; roofPaint: number; doorPaint: number; fence: number; floorCover: number; roomPaint: number; house: number } }
/** A way to build a house. Price and minutes are for one storey. */
export interface HomeStyle { id: number; name: string; about: string; category: 'basic' | 'modern' | 'luxury' | 'special'; price: number; minutes: number; minLevel: number }
/** The office of one's own house: whether the next level can be built, and everything that was built so far. */
export interface HomeOffice { next: { level: number; name: string; price: number; minutes: number; floors: number; checks: { code: string; name: string; ok: boolean; text: string; fix: string | null }[]; materials: { name: string; amount: number; unit: string }[] } | null; history: { id: string; kind: 'level' | 'style'; name: string; price: number; startedAt: string; endsAt: string; finishedAt: string | null; boosts: { percent: number; gems: number; seconds: number; at: string }[] }[] }
/** Work that diamonds can shorten. now: the server's clock. */
export interface SpeedView { balance: number; work: { price: number; startedAt: string; endsAt: string; now: string; options: { percent: number; gems: number; seconds: number }[] } | null }
export interface GuideRow { code: string; status: 'new' | 'active' | 'done' | 'skipped'; step: number }
export interface DesignBody { floor: number; items: { id?: string; code?: string; x: number; z: number; turn: number; color: number }[]; walls: number[][]; doors: number[][]; sell: string[]; wall: number; roof: number; door: number; fence: number; floorStyle: number; roomColor: number; house: number; expectedCost: number }
export interface Bank { accountNumber: string; balance: number; status: string; entries: { id: number; kind: string; description: string; amount: number; balanceAfter: number; createdAt: string }[]; week: { income: number; spending: number } }
/** Vehicles for sale (bicycles, motorbikes, cars) and what the player owns. */
export type VehicleCategory = 'bicycle' | 'motorbike' | 'car';
export interface VehicleModelInfo { code: string; name: string; description: string; category: VehicleCategory; available: boolean; price: number; topKmh: number; length: number }
export interface OwnedBikeInfo { number: number; model: string; name: string; color: number; acquiredAt: string; resale: number; position: { x: number; z: number } | null; inUse: boolean }
export interface Hearts { name: string; hearts: number; given: boolean }
export interface Garage { models: VehicleModelInfo[]; deliveryFee: number; bikeDeliveryFee?: number; car: { number: number; model: string; name: string; color: number; acquiredAt: string; resale: number; position: { x: number; z: number } | null; locked: boolean; inUse: boolean } | null; bike?: OwnedBikeInfo | null; moto?: OwnedBikeInfo | null; motoDeliveryFee?: number; paintFee?: number }
/** One plot in the order of the map: owner (0 city, 1 private, 2 the player, 3 kept for newcomers), land value, asking price. */
export type LotRow = [owner: number, value: number, price: number | null];
export interface WardView { name: string; district: string; population: number; housing: number; jobs: number; quality: number; occupancy: number; value: number; coverage: Record<string, number>; levels: Record<string, number>; capacity: number; users: number }
export interface ProposalView { id: string; kind: 'rezone' | 'public' | 'service' | 'lane'; title: string; reason: string; cost: number; ward: number; parcelId: string | null; proposer: string | null; office: boolean; status: string; outcome: string; closesIn: number; residentsYes: number; yes: number; no: number; vote: boolean | null }
export interface CityView {
  day: number; population: number; treasury: number; quality: number; employment: number; housing: number; jobs: number; asked: number; fee: number; levelCost: number; wards: WardView[]; zones: { code: string; name: string; about: string; maxFloors: number; coverage: number; valuePct: number; open: boolean }[];
  me: { rank: 'resident' | 'investor' | 'developer' | 'architect' | 'manager'; /** The chief architect has signed a plan today. */ signed: boolean; plots: number; built: number; invested: number; needBuilt: number; needInvested: number }; proposals: ProposalView[]; days: { day: number; population: number; housing: number; jobs: number; quality: number; treasury: number }[]; news: { id: number; body: string; parcelId: string | null; createdAt: string }[];
}
export interface Estate { land: number; building: number; people: number; jobs: number; daily: number; due: number; keeps: number; isProtected: boolean; /** A business that runs here. */ shop: string | null; reason: string | null; /** The lane that could be opened here, or why there is none. */ lane: { x: number; z0: number; z1: number; cost: number; from: string; to: string } | null; noLane: string | null }
/** A road between two junctions as the simulation measured it: ends, vehicles on it, metres per second. */
export type Stretch = [x0: number, z0: number, x1: number, z1: number, vehicles: number, speed: number];
export interface BuildOrder { type: string; floors: number; x0: number; z0: number; x1: number; z1: number; expectedPrice: number }
export interface Wallet { balance: number; entries: { id: number; description: string; amount: number; balanceAfter: number; createdAt: string }[] }

const MESSAGES: Record<string, string> = {
  invalid_login: 'Sai tên đăng nhập hoặc mật khẩu.', unauthorized: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.', rate_limited: 'Bạn thao tác quá nhanh. Chờ một phút rồi thử lại.', account_locked: 'Tài khoản tạm khóa do nhập sai nhiều lần. Thử lại sau.', account_disabled: 'Tài khoản này không thể đăng nhập.',
  invalid_credentials: 'Sai tên đăng nhập hoặc mật khẩu.', self_trade: 'Bạn không thể tự mua đất của mình.', character_limit: 'Bạn đã có đủ số nhân vật.', already_listed: 'Thửa đất này đang được rao bán.', not_tradable: 'Thửa đất này không được mua bán.',
  insufficient_funds: 'Bạn không đủ tiền.', price_changed: 'Giá vừa thay đổi. Hãy xem lại.', listing_closed: 'Lô đất này vừa được bán hoặc ngừng bán.', name_taken: 'Tên nhân vật này đã có người dùng.', starter_home: 'Đây là nhà khởi đầu của bạn nên không bán được.', self_transfer: 'Đây là tài khoản của chính bạn.', idempotency_mismatch: 'Giao dịch này đã được gửi với nội dung khác. Hãy thử lại.', account_frozen: 'Tài khoản ngân hàng đang bị khóa.', account_exists: 'Tên đăng nhập hoặc email đã được dùng.', offline: 'Không kết nối được máy chủ.'
};
const KEY = 'realm.session';

let lockTail: Promise<unknown> = Promise.resolve();
/** Uses Web Locks when supported, falling back to an in-memory promise queue for WebViews and HTTP LAN. */
export function withSessionLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('realm-session', fn) as Promise<T>;
  }
  const next = lockTail.then(fn, fn);
  lockTail = next.catch(() => {});
  return next;
}

const EXACT_ERROR_VI: Record<string, string> = {
  'Username must be 3-24 letters, digits or underscores.': 'Tên đăng nhập gồm 3–24 chữ cái không dấu, số hoặc dấu gạch dưới.',
  'Email address is not valid.': 'Địa chỉ email chưa hợp lệ.',
  'Email is already registered.': 'Email này đã được đăng ký.',
  'Username is already taken.': 'Tên đăng nhập này đã có người dùng.',
  'Password must not contain the username.': 'Mật khẩu không được chứa tên đăng nhập.',
  'Password is too repetitive.': 'Mật khẩu quá đơn giản hoặc lặp ký tự. Hãy chọn mật khẩu đa dạng hơn.',
  'Username/email or password is incorrect.': 'Sai tên đăng nhập/email hoặc mật khẩu.',
  'Current password is incorrect.': 'Mật khẩu hiện tại chưa đúng.',
  'The session is no longer valid. Sign in again.': 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
  'The reset code is invalid or has expired.': 'Mã đặt lại không hợp lệ hoặc đã hết hạn.',
  'The password was changed by another request. Sign in again.': 'Mật khẩu vừa thay đổi ở nơi khác. Hãy đăng nhập lại.',
  'This account cannot sign in.': 'Tài khoản này không thể đăng nhập.',
  'Name must be 2-40 letters.': 'Tên nhân vật gồm 2–40 chữ cái.',
  'Age must be between 18 and 100.': 'Tuổi nhân vật phải từ 18 đến 100.',
  'Display gender must be female, male or unspecified.': 'Giới tính hiển thị chưa hợp lệ.',
  'This character name is already taken.': 'Tên nhân vật này đã có người dùng.',
  'Appearance is not valid.': 'Thông số ngoại hình chưa hợp lệ.',
  'The character does not own every item.': 'Nhân vật chưa sở hữu tất cả món đồ đã chọn.',
  'Two items use the same body slot.': 'Có hai món đồ đang trùng vị trí mặc.',
  'Something for the upper and the lower body is missing.': 'Vui lòng chọn đủ áo và quần/váy (hoặc một bộ nguyên).',
  'Too many requests. Try again in a minute.': 'Bạn thao tác quá nhanh. Chờ một phút rồi thử lại.'
};

/** Translates known server error codes and raw English validation messages into Vietnamese. */
export function localizeError(code: string, message: string): string {
  if (MESSAGES[code]) return MESSAGES[code];
  if (EXACT_ERROR_VI[message]) return EXACT_ERROR_VI[message];
  const minPw = /^Password must have at least (\d+) characters\.$/i.exec(message);
  if (minPw) return `Mật khẩu phải có ít nhất ${minPw[1]} ký tự.`;
  const maxPw = /^Password must have at most (\d+) characters\.$/i.exec(message);
  if (maxPw) return `Mật khẩu tối đa ${maxPw[1]} ký tự.`;
  const maxChars = /^An account can have at most (\d+) characters\.$/i.exec(message);
  if (maxChars) return `Mỗi tài khoản tối đa ${maxChars[1]} nhân vật.`;
  const wearCount = /^Between 1 and (\d+) things can be worn\.$/i.exec(message);
  if (wearCount) return `Chỉ có thể mặc từ 1 đến ${wearCount[1]} món cùng lúc.`;
  if (/^Height and weight give a body mass index/i.test(message)) return 'Chiều cao và cân nặng chưa cân đối. Hãy chỉnh lại vóc dáng.';
  if (/body slot|own every item/i.test(message)) return 'Trang phục chọn chưa hợp lệ. Hãy kiểm tra lại tủ đồ.';
  if (code === 'invalid_session') return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
  if (code === 'password_changed') return 'Mật khẩu vừa thay đổi ở nơi khác. Hãy đăng nhập lại.';
  if (code === 'not_found') return 'Không tìm thấy dữ liệu yêu cầu.';
  return message;
}

/** How many orders (anything but a question) wait for their answer. */
let underway = 0;
export const sending = () => underway > 0;

/** Talks to the REST API. The short-lived access token stays in memory; only the rotating refresh token is kept for the next visit. */
export class Api {
  private access = '';
  private renewing: Promise<boolean> | null = null;
  onSignedOut: () => void = () => {};

  private async send(...a: Parameters<Api['ask']>): ReturnType<Api['ask']> { if (a[0] === 'GET') return this.ask(...a); underway++; try { return await this.ask(...a); } finally { underway--; } }
  private async ask(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; json: { success: boolean; data: unknown; error: { code: string; message: string } | null; meta: { total: number } | null } }> {
    let r: Response;
    try { r = await fetch(`/api/v1${path}`, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(this.access ? { Authorization: `Bearer ${this.access}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { throw new ApiError(0, 'offline', MESSAGES.offline); }
    const json = await r.json().catch(() => null);
    if (!json) throw new ApiError(r.status, 'offline', MESSAGES.offline);
    return { status: r.status, json };
  }
  /** Signing in needs no session; the other calls about the account do. */
  private static free(path: string) { return path.startsWith('/auth/') && path !== '/auth/change-password' && path !== '/auth/logout' && path !== '/auth/delete-account'; }
  private async call<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<{ data: T; total: number }> {
    let r = await this.send(method, path, body, headers);
    if (r.status === 401 && !Api.free(path) && await this.renew()) r = await this.send(method, path, body, headers);
    if (!r.json.success) { const e = r.json.error!; if (r.status === 401 && !Api.free(path)) { if (localStorage.getItem(KEY)) throw new ApiError(0, 'offline', MESSAGES.offline); this.forget(); this.onSignedOut(); } throw new ApiError(r.status, e.code, localizeError(e.code, e.message)); }
    return { data: r.json.data as T, total: r.json.meta?.total ?? 0 };
  }
  private accept(t: Tokens) { this.access = t.accessToken; localStorage.setItem(KEY, t.refreshToken); }
  private forget() { this.access = ''; localStorage.removeItem(KEY); }

  /** One renewal at a time: a refresh token works once, and using it twice signs the account out. Other tabs are kept out by a lock. */
  private renew(): Promise<boolean> {
    return this.renewing ??= withSessionLock(async () => {
      const refreshToken = localStorage.getItem(KEY); if (!refreshToken) return false;
      const r = await this.send('POST', '/auth/refresh', { refreshToken });
      if (!r.json.success) { if (r.status === 401 || r.status === 403) this.forget(); return false; }
      this.accept(r.json.data as Tokens); return true;
    }).finally(() => { this.renewing = null; });
  }
  /** False when somebody has to sign in; an error when the server cannot be asked now, for then the session is still good. */
  async resume(): Promise<boolean> { if (!localStorage.getItem(KEY)) return false; if (await this.renew()) return true; if (localStorage.getItem(KEY)) throw new ApiError(0, 'offline', MESSAGES.offline); return false; }
  async login(identifier: string, password: string) { this.accept((await this.call<Tokens>('POST', '/auth/login', { identifier, password })).data); }
  async register(username: string, email: string, password: string) { this.accept((await this.call<Tokens>('POST', '/auth/register', { username, email, password })).data); }
  async forgotPassword(email: string) { await this.call('POST', '/auth/forgot-password', { email }); }
  async resetPassword(token: string, newPassword: string) { await this.call('POST', '/auth/reset-password', { token, newPassword }); }
  /** Signs every other device out. */
  async changePassword(currentPassword: string, newPassword: string) { try { await this.call('POST', '/auth/change-password', { currentPassword, newPassword }); } catch (e) { throw e instanceof ApiError && e.code === 'invalid_credentials' ? new ApiError(e.status, e.code, 'Mật khẩu hiện tại chưa đúng.') : e; } }
  /** Permanently deletes and anonymizes the account after password verification. */
  async deleteAccount(password: string) { try { await this.call('POST', '/auth/delete-account', { password }); this.forget(); } catch (e) { throw e instanceof ApiError && e.code === 'invalid_credentials' ? new ApiError(e.status, e.code, 'Mật khẩu hiện tại chưa đúng.') : e; } }
  /** Whether this account may look at reports. The server asks again; this only decides what is shown. */
  get officer(): boolean { try { const role = (JSON.parse(atob(this.access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string | string[] }).role; return [role].flat().some(r => r === 'moderator' || r === 'admin'); } catch { return false; } }
  async reports() { return (await this.call<Complaint[]>('GET', '/moderation/reports')).data; }
  async closeReport(id: string, justified: boolean) { await this.call('POST', `/moderation/reports/${id}`, { justified }); }
  async logout() { try { await this.call('POST', '/auth/logout'); } finally { this.forget(); } }

  async characters() { return (await this.call<CharacterSummary[]>('GET', '/characters')).data; }
  async character(id: string) { return (await this.call<CharacterDetail>('GET', `/characters/${id}`)).data; }
  async createCharacter(c: { name: string; age: number; displayGender: Gender; appearance: Record<string, number>; items: string[] }) { return (await this.call<CharacterDetail>('POST', '/characters', c)).data; }
  async wardrobe(id: string) { return (await this.call<{ items: string[]; outfits: Outfit[] }>('GET', `/characters/${id}/wardrobe`)).data; }
  async favourites(id: string) { return (await this.call<string[]>('GET', `/characters/${id}/favourites`)).data; }
  async favour(id: string, parcel: string, on: boolean) { await this.call(on ? 'PUT' : 'DELETE', `/characters/${id}/favourites/${parcel}`); }
  async health(id: string) { return (await this.call<HealthView>('GET', `/characters/${id}/health`)).data; }
  async wallet(id: string) { return (await this.call<Wallet>('GET', `/characters/${id}/wallet`)).data; }
  async search(query: string, page: number, limit = 8) { return this.call<Parcel[]>('GET', `/addresses/search?q=${encodeURIComponent(query)}&page=${page}&limit=${limit}`); }
  async parcel(id: string) { return (await this.call<Parcel>('GET', `/parcels/${id}`)).data; }
  async properties(character: string) { return (await this.call<Parcel[]>('GET', `/characters/${character}/parcels`)).data; }
  async history(id: string) { return (await this.call<{ acquiredAt: string; releasedAt: string | null; ownerType: string; ownerName: string | null; certificateNumber: string; price: number | null }[]>('GET', `/parcels/${id}/history`)).data; }
  async buy(listing: string, characterId: string, expectedPrice: number, key: string) { await this.call('POST', `/listings/${listing}/purchase`, { characterId, expectedPrice }, { 'Idempotency-Key': key }); }
  async sell(parcel: string, characterId: string, price: number) { await this.call('POST', `/parcels/${parcel}/listings`, { characterId, price }); }
  async home(id: string) { return (await this.call<Home | null>('GET', `/characters/${id}/home`)).data; }
  async catalogue() { return (await this.call<Catalogue>('GET', '/world/home-catalogue')).data; }
  async design(id: string, body: DesignBody, key: string) { return (await this.call<Home>('POST', `/characters/${id}/home/design`, body, { 'Idempotency-Key': key })).data; }
  async restyleHome(id: string, style: number, expectedPrice: number, key: string) { return (await this.call<Home>('POST', `/characters/${id}/home/style`, { style, expectedPrice }, { 'Idempotency-Key': key })).data; }
  async homeOffice(id: string) { return (await this.call<HomeOffice>('GET', `/characters/${id}/home/works`)).data; }
  /** parcel: a plot of one's own where something is being built; without it, the own house. */
  async speed(id: string, parcel?: string) { return (await this.call<SpeedView>('GET', `/characters/${id}/${parcel ? `estate/${parcel}` : 'home'}/speed`)).data; }
  async hurry(id: string, parcel: string | undefined, percent: number, expectedGems: number, endsAt: string, key: string) { return (await this.call<SpeedView>('POST', `/characters/${id}/${parcel ? `estate/${parcel}` : 'home'}/speed`, { percent, expectedGems, endsAt }, { 'Idempotency-Key': key })).data; }
  async guides(id: string) { return (await this.call<GuideRow[]>('GET', `/characters/${id}/guides`)).data; }
  async markGuide(id: string, code: string, status: 'active' | 'done' | 'skipped', step: number) { await this.call('PUT', `/characters/${id}/guides/${code}`, { status, step }); }
  async upgradeHome(id: string, expectedPrice: number, key: string) { return (await this.call<Home>('POST', `/characters/${id}/home/upgrade`, { expectedPrice }, { 'Idempotency-Key': key })).data; }
  async bank(id: string, before?: number) { return (await this.call<Bank>('GET', `/characters/${id}/bank${before ? `?before=${before}` : ''}`)).data; }
  async moveMoney(id: string, way: 'deposit' | 'withdraw', amount: number, key: string) { return (await this.call<Bank>('POST', `/characters/${id}/bank/${way}`, { amount }, { 'Idempotency-Key': key })).data; }
  async transfer(id: string, accountNumber: string, amount: number, note: string, key: string) { return (await this.call<{ to: string }>('POST', `/characters/${id}/bank/transfer`, { accountNumber, amount, note }, { 'Idempotency-Key': key })).data.to; }
  async garage(id: string) { return (await this.call<Garage>('GET', `/characters/${id}/vehicle`)).data; }
  private async order(id: string, what: string, body: object, key: string) { return (await this.call<Garage>('POST', `/characters/${id}/vehicle/${what}`, body, { 'Idempotency-Key': key })).data; }
  buyCar(id: string, model: string, color: number, key: string) { return this.order(id, 'buy', { model, color }, key); }
  sellCar(id: string, key: string, category: VehicleCategory = 'car') { return this.call<Garage>('POST', `/characters/${id}/vehicle/sell?category=${category}`, {}, { 'Idempotency-Key': key }).then(r => r.data); }
  paintCar(id: string, color: number, key: string, category: VehicleCategory) { return this.order(id, 'paint', { category, color }, key); }
  /** Whose home one is in and its hearts; null anywhere else. */
  async hearts(id: string) { return (await this.call<Hearts | null>('GET', `/characters/${id}/hearts`)).data; }
  async giveHeart(id: string) { return (await this.call<Hearts | null>('POST', `/characters/${id}/hearts`, {})).data; }
  fetchCar(id: string, to: 'here' | 'home', key: string, category: VehicleCategory = 'car') { return this.order(id, 'fetch', { to, category }, key); }
  async travel() { return (await this.call<Travel>('GET', '/travel')).data; }
  async garden(id: string) { return (await this.call<GardenInfo>('GET', `/characters/${id}/garden`)).data; }
  async sellProduce(id: string, code: string, quantity: number, key: string) { return (await this.call<{ paid: number }>('POST', `/characters/${id}/garden/sales`, { code, quantity }, { 'Idempotency-Key': key })).data.paid; }
  async farm(id: string) { return (await this.call<FarmInfo>('GET', `/characters/${id}/farm`)).data; }
  /** Everything that changes a farm: plots/3/buy, purchases, works and so on. The key makes a repeated request harmless. */
  async farmDo(id: string, what: string, key: string, body: unknown = {}) { return (await this.call<FarmInfo>('POST', `/characters/${id}/farm/${what}`, body, { 'Idempotency-Key': key })).data; }
  async farmSell(id: string, crop: string, quality: number, quantity: number, key: string) { return (await this.call<{ paid: number }>('POST', `/characters/${id}/farm/sales`, { crop, quality, quantity }, { 'Idempotency-Key': key })).data.paid; }
  async farmName(id: string, name: string) { return (await this.call<{ name: string }>('PUT', `/characters/${id}/farm/name`, { name })).data.name; }
  async farmHistory(id: string, kind: string, page: number) { return (await this.call<FarmHistory>('GET', `/characters/${id}/farm/history?kind=${kind}&page=${page}`)).data; }
  async racing(id: string) { return (await this.call<RacingInfo>('GET', `/characters/${id}/racing`)).data; }
  /** what: buy, rent, repair, style or parts/engine and so on. */
  async racingCar(id: string, model: string, what: string, key: string, body: unknown = {}) { return (await this.call<RacingInfo>('POST', `/characters/${id}/racing/cars/${model}/${what}`, body, { 'Idempotency-Key': key })).data; }
  async badminton(id: string) { return (await this.call<BadmintonInfo>('GET', `/characters/${id}/badminton`)).data; }
  async racket(id: string, code: string, how: 'buy' | 'rent' | 'use', key: string) { return (await this.call<BadmintonInfo>('POST', `/characters/${id}/badminton/rackets/${code}`, { how }, { 'Idempotency-Key': key })).data; }
  async football(id: string) { return (await this.call<FootballInfo>('GET', `/characters/${id}/football`)).data; }
  async footballGood(id: string, code: string, rent: boolean, key: string) { return (await this.call<FootballInfo>('POST', `/characters/${id}/football/goods/${code}`, { rent }, { 'Idempotency-Key': key })).data; }
  async saveKit(id: string, kit: FootballKit) { return (await this.call<FootballKit>('PUT', `/characters/${id}/football/kit`, kit)).data; }
  async matches(id: string) { return (await this.call<PlayedMatch[]>('GET', `/characters/${id}/football/matches`)).data; }
  async match(id: string, match: string) { return (await this.call<MatchReport>('GET', `/characters/${id}/football/matches/${match}`)).data; }
  async fishing(id: string) { return (await this.call<Fishing>('GET', `/characters/${id}/fishing`)).data; }
  async fishRanks(id: string, by: string) { return (await this.call<FishRank[]>('GET', `/characters/${id}/fishing/ranks?by=${by}`)).data; }
  async buyGear(id: string, code: string, key: string) { await this.call('POST', `/characters/${id}/fishing/gear`, { code }, { 'Idempotency-Key': key }); }
  async sellFish(id: string, ids: string[], key: string) { return (await this.call<{ paid: number }>('POST', `/characters/${id}/fishing/sales`, { ids }, { 'Idempotency-Key': key })).data.paid; }
  async releaseFish(id: string, ids: string[]) { await this.call('POST', `/characters/${id}/fishing/releases`, { ids }); }
  /** Tells everybody nearby about the best one of a kind. */
  async boastFish(id: string, code: string) { await this.call('POST', `/characters/${id}/fishing/boasts`, { code }); }
  async goHome(id: string) { await this.call('POST', `/characters/${id}/travel/home`, {}); }
  /** place: the number of a place; where the taxi stops there is the server's business. */
  async taxi(id: string, place: string, stop: number, expectedFare: number, key: string) { return (await this.call<{ fare: number; x: number; z: number }>('POST', `/characters/${id}/travel/taxi`, { place, stop, expectedFare }, { 'Idempotency-Key': key })).data; }
  async city(character: string) { return (await this.call<CityView>('GET', `/city?character=${character}`)).data; }
  async lots() { return (await this.call<LotRow[]>('GET', '/city/lots')).data; }
  async traffic() { return (await this.call<Stretch[]>('GET', '/city/traffic')).data; }
  async estate(id: string, parcel: string) { return (await this.call<Estate>('GET', `/characters/${id}/estate/${parcel}`)).data; }
  async construct(id: string, parcel: string, order: BuildOrder, key: string) { await this.call('POST', `/characters/${id}/estate/${parcel}/build`, order, { 'Idempotency-Key': key }); }
  async collectRent(id: string, parcel: string, key: string) { return (await this.call<{ amount: number }>('POST', `/characters/${id}/estate/${parcel}/rent`, {}, { 'Idempotency-Key': key })).data.amount; }
  async propose(characterId: string, p: { kind: ProposalView['kind']; parcelId?: string; zone?: string; building?: BuildOrder; ward?: number; service?: string; reason: string }, key: string) { await this.call('POST', '/city/proposals', { characterId, ...p }, { 'Idempotency-Key': key }); }
  async vote(proposal: string, inFavour: boolean) { await this.call('POST', `/city/proposals/${proposal}/vote`, { inFavour }); }
  async sign(characterId: string, proposal: string) { await this.call('POST', `/city/proposals/${proposal}/sign`, { characterId }); }
  async veto(proposal: string) { await this.call('POST', `/city/proposals/${proposal}/veto`, {}); }
  async bag(id: string) { return (await this.call<Good[]>('GET', `/characters/${id}/bag`)).data; }
  async buyGoods(id: string, items: { code: string; quantity: number }[], expectedTotal: number, key: string, deliver = false) { await this.call('POST', `/characters/${id}/bag`, { items, expectedTotal, deliver }, { 'Idempotency-Key': key }); }
  async emergency(id: string) { return (await this.call<Emergency>('GET', `/characters/${id}/emergency`)).data; }
  /** Fines: open ones, those one is held for, and what is missing to pay them. */
  async police(id: string) { return (await this.call<PoliceView>('GET', `/characters/${id}/police`)).data; }
  async payFine(id: string, fine: string | null) { return (await this.call<PoliceView>('POST', `/characters/${id}/police/pay`, { fine })).data; }
  async serveTime(id: string) { return (await this.call<PoliceView>('POST', `/characters/${id}/police/serve`, {})).data; }
  async room(id: string, room: string, before?: number) { return (await this.call<RoomLine[]>('GET', `/characters/${id}/rooms/${room}${before ? `?before=${before}` : ''}`)).data; }
  async say(id: string, room: string, text: string) { return (await this.call<RoomLine>('POST', `/characters/${id}/rooms/${room}`, { text })).data; }
  async clubs(id: string, find = '') { return (await this.call<Clubs>('GET', `/characters/${id}/clubs${find ? `?find=${encodeURIComponent(find)}` : ''}`)).data; }
  async foundClub(id: string, m: ClubMove, key: string) { return (await this.call<Clubs>('POST', `/characters/${id}/clubs`, m, { 'Idempotency-Key': key })).data; }
  async clubAct(id: string, club: string, m: ClubMove, key: string) { return (await this.call<Clubs>('POST', `/characters/${id}/clubs/${club}`, m, { 'Idempotency-Key': key })).data; }
  async market(id: string) { return (await this.call<Market>('GET', `/characters/${id}/market`)).data; }
  async offer(id: string, o: { kind: string; code: string | null; quality: number; fish: string | null; quantity: number; price: number; for: string | null }, key: string) { return (await this.call<Market>('POST', `/characters/${id}/market`, o, { 'Idempotency-Key': key })).data; }
  async buyOffer(id: string, offer: string, expected: number, key: string) { return (await this.call<Market>('POST', `/characters/${id}/market/${offer}/buy`, { expected }, { 'Idempotency-Key': key })).data; }
  async takeBack(id: string, offer: string) { return (await this.call<Market>('DELETE', `/characters/${id}/market/${offer}`)).data; }
  /** The feast of the real calendar, if there is one, and its present of the day. */
  async seasons(id: string) { return (await this.call<SeasonsView>('GET', `/characters/${id}/seasons`)).data; }
  async takeLogin(id: string) { return (await this.call<{ cash: number; gems: number }>('POST', `/characters/${id}/seasons/login`, {})).data; }
  async claimSeason(id: string, season: string, task: string) { return (await this.call<{ badges: number }>('POST', `/characters/${id}/seasons/${season}/tasks/${task}`, {})).data.badges; }
  async tradeSeason(id: string, season: string, trade: string, expected: number) { await this.call('POST', `/characters/${id}/seasons/${season}/trades/${trade}`, { expected }); }
  async fetchVoucher(id: string, voucher: string, color: number) { await this.call('POST', `/characters/${id}/seasons/vouchers/${voucher}`, { color }); }
  async holiday(id: string) { return (await this.call<Feast | null>('GET', `/characters/${id}/holiday`)).data; }
  async takeGift(id: string) { return (await this.call<Feast | null>('POST', `/characters/${id}/holiday`, {})).data; }
  async rankings(id: string) { return (await this.call<Rankings>('GET', `/characters/${id}/rankings`)).data; }
  async credit(id: string) { return (await this.call<Credit>('GET', `/characters/${id}/credit`)).data; }
  async creditAct(id: string, what: string, amount: number, key: string) { return (await this.call<Credit>('POST', `/characters/${id}/credit`, { do: what, amount }, { 'Idempotency-Key': key })).data; }
  async casino(id: string) { return (await this.call<CasinoView>('GET', `/characters/${id}/casino`)).data; }
  async casinoGift(id: string) { return (await this.call<CasinoView>('POST', `/characters/${id}/casino/gift`, {})).data; }
  async casinoPlay(id: string, game: string, bets: { on: string; chips: number }[], key: string) { return (await this.call<CasinoRound>('POST', `/characters/${id}/casino/play`, { game, bets }, { 'Idempotency-Key': key })).data; }
  async casinoBlackjack(id: string, what: string, bet: number, key: string) { return (await this.call<{ hand: BlackjackHand; chips: number }>('POST', `/characters/${id}/casino/blackjack`, { do: what, bet }, { 'Idempotency-Key': key })).data; }
  async casinoPoker(id: string, what: string) { return (await this.call<PokerView | null>('POST', `/characters/${id}/casino/poker`, { do: what })).data; }
  async suites(id: string) { return (await this.call<MySuites>('GET', `/characters/${id}/suites`)).data; }
  async suiteHouse(id: string, parcel: string) { return (await this.call<HouseView>('GET', `/characters/${id}/suites/${parcel}`)).data; }
  async suite(id: string, parcel: string, code: number) { return (await this.call<SuiteView>('GET', `/characters/${id}/suites/${parcel}/${code}`)).data; }
  async suiteAct(id: string, parcel: string, code: number, ask: SuiteAsk, key: string) { return (await this.call<SuiteView>('POST', `/characters/${id}/suites/${parcel}/${code}`, ask, { 'Idempotency-Key': key })).data; }
  async suiteLayout(id: string, parcel: string, code: number) { return (await this.call<SuiteLayout>('GET', `/characters/${id}/suites/${parcel}/${code}/layout`)).data; }
  async furnishSuite(id: string, parcel: string, code: number, body: { layout: number; items: { from?: number; kind?: string; x: number; z: number; turn: number }[]; expected: number }, key: string) { return (await this.call<SuiteLayout>('POST', `/characters/${id}/suites/${parcel}/${code}/layout`, body, { 'Idempotency-Key': key })).data; }
  async suiteParty(id: string, parcel: string, code: number) { return (await this.call<{ told: number }>('POST', `/characters/${id}/suites/${parcel}/${code}/party`, {})).data; }
  async suitePark(id: string, parcel: string, code: number) { await this.call('POST', `/characters/${id}/suites/${parcel}/${code}/park`, {}); }
  async ringSuite(id: string, parcel: string, code: number) { await this.call('POST', `/characters/${id}/suites/${parcel}/${code}/ring`, {}); }
  async lookSuite(id: string, parcel: string, code: number) { await this.call('POST', `/characters/${id}/suites/${parcel}/${code}/look`, {}); }
  async admitGuest(id: string, parcel: string, code: number, guest: string) { await this.call('POST', `/characters/${id}/suites/${parcel}/${code}/admit`, { guest }); }
  async fuel(id: string) { return (await this.call<FuelView>('GET', `/characters/${id}/vehicle/fuel`)).data; }
  /** to: percent of the tank; can: somebody brings petrol to where the car stands. */
  async refuel(id: string, to: number, expectedCost: number, can: boolean, key: string) { return (await this.call<FuelView>('POST', `/characters/${id}/vehicle/fuel`, { to, expectedCost, can }, { 'Idempotency-Key': key })).data; }
  async buses() { return (await this.call<BusView>('GET', '/travel/bus')).data; }
  /** Waits for the next bus of a line; null: no longer. */
  async boardBus(id: string, line: string | null) { await this.call('POST', `/characters/${id}/travel/bus`, { line }); }
  async repairs(id: string) { return (await this.call<RepairView>('GET', `/characters/${id}/vehicle/repair`)).data; }
  async repair(id: string, fast: boolean, expectedCost: number, key: string) { return (await this.call<RepairView>('POST', `/characters/${id}/vehicle/repair`, { fast, expectedCost }, { 'Idempotency-Key': key })).data; }
  async towToGarage(id: string, key: string) { return (await this.call<RepairView>('POST', `/characters/${id}/vehicle/repair/tow`, {}, { 'Idempotency-Key': key })).data; }
  async pets(id: string) { return (await this.call<PetsPage>('GET', `/characters/${id}/pets`)).data; }
  async adopt(id: string, breed: string, name: string, key: string) { return (await this.call<PetsPage>('POST', `/characters/${id}/pets`, { breed, name }, { 'Idempotency-Key': key })).data; }
  async namePet(id: string, pet: string, name: string) { return (await this.call<PetsPage>('POST', `/characters/${id}/pets/${pet}/name`, { name })).data; }
  async favourPet(id: string, pet: string) { return (await this.call<PetsPage>('POST', `/characters/${id}/pets/${pet}/companion`, {})).data; }
  async carePet(id: string, pet: string, care: string, key: string) { return (await this.call<{ text: string; view: PetsPage }>('POST', `/characters/${id}/pets/${pet}/care`, { care }, { 'Idempotency-Key': key })).data; }
  async walkPet(id: string, pet: string) { return (await this.call<PetsPage>('POST', `/characters/${id}/pets/${pet}/walk`, {})).data; }
  async callPetHome(id: string) { return (await this.call<PetsPage>('DELETE', `/characters/${id}/pets/walk`)).data; }
  async callHelp(id: string, service: string) { return (await this.call<{ outcome: 'coming' | 'wait' | 'warning' | 'fined'; text: string }>('POST', `/characters/${id}/emergency`, { service })).data; }
  async journey(id: string) { return (await this.call<JourneyView>('GET', `/characters/${id}/journey`)).data; }
  async claimDaily(id: string, code: string) { return (await this.call<{ amount: number }>('POST', `/characters/${id}/journey/daily/${code}`, {})).data.amount; }
  async claimDailyBonus(id: string) { return (await this.call<{ gems: number }>('POST', `/characters/${id}/journey/daily`, {})).data.gems; }
  async finishChapter(id: string, code: string) { return (await this.call<{ amount: number }>('POST', `/characters/${id}/journey/path/${code}`, {})).data.amount; }
  async growth(id: string) { return (await this.call<Growth>('GET', `/characters/${id}/growth`)).data; }
  async diamonds(id: string) { return (await this.call<Diamonds>('GET', `/characters/${id}/gems`)).data; }
  async claimWeekly(id: string, code: string) { return (await this.call<{ gems: number }>('POST', `/characters/${id}/gems/weekly/${code}`, {})).data.gems; }
  async exchangeGems(id: string, gems: number, key: string) { await this.call('POST', `/characters/${id}/gems/exchange`, { gems }, { 'Idempotency-Key': key }); }
  async orderGems(id: string, pack: string) { return (await this.call<GemOrder>('POST', `/characters/${id}/gems/orders`, { pack })).data; }
  async changeLook(id: string, look: CharacterLook) { return (await this.call<CharacterDetail>('PUT', `/characters/${id}/look`, { displayGender: look.gender, appearance: look.appearance, items: look.items })).data; }
  /** Looks that the account keeps in six places. */
  async looks() { return (await this.call<SavedLook[]>('GET', '/character-creator/looks')).data; }
  async saveLook(place: number, gender: Gender, appearance: Record<string, number>, items: string[], name: string | null = null) { await this.call('PUT', `/character-creator/looks/${place}`, { gender, appearance, items, name }); }
  async dropLook(place: number) { await this.call('DELETE', `/character-creator/looks/${place}`); }
  async outfitShop(id: string) { return (await this.call<OutfitForSale[]>('GET', `/characters/${id}/outfits/shop`)).data; }
  async buyOutfit(id: string, code: string, withGems: boolean, expected: number, key: string) { await this.call('POST', `/characters/${id}/outfits/shop`, { code, withGems, expected }, { 'Idempotency-Key': key }); }
  async fashion(id: string) { return (await this.call<Fashion>('GET', `/characters/${id}/fashion`)).data; }
  async buySet(id: string, code: string, expected: number, key: string) { await this.call('POST', `/characters/${id}/fashion/${code}`, { expected }, { 'Idempotency-Key': key }); }
  async wearTitle(id: string, code: string | null) { await this.call('POST', `/characters/${id}/title`, { code }); }
  async business(id: string) { return (await this.call<Business>('GET', `/characters/${id}/business`)).data; }
  async openShop(id: string, parcelId: string, name: string, style: string, capital: number, expectedCost: number, key: string) { await this.call('POST', `/characters/${id}/business`, { parcelId, name, style, capital, expectedCost }, { 'Idempotency-Key': key }); }
  async shopPrice(shop: string, code: string, price: number) { await this.call('POST', `/business/${shop}/price`, { code, price }); }
  async shopOrder(shop: string, items: { code: string; quantity: number }[], expectedTotal: number, key: string) { await this.call('POST', `/business/${shop}/order`, { items, expectedTotal }, { 'Idempotency-Key': key }); }
  async shopStaff(shop: string, staff: number) { await this.call('POST', `/business/${shop}/staff`, { staff }); }
  async shopMoney(shop: string, amount: number, key: string) { await this.call('POST', `/business/${shop}/money`, { amount }, { 'Idempotency-Key': key }); }
  async closeShop(shop: string) { await this.call('POST', `/business/${shop}/close`, {}); }
  async contacts(id: string) { return (await this.call<Contact[]>('GET', `/characters/${id}/contacts`)).data; }
  async findPeople(id: string, name: string) { return (await this.call<{ id: string; name: string }[]>('GET', `/characters/${id}/people?name=${encodeURIComponent(name)}`)).data; }
  async befriend(id: string, characterId: string) { await this.call('POST', `/characters/${id}/friends`, { characterId }); }
  async part(id: string, other: string) { await this.call('DELETE', `/characters/${id}/friends/${other}`); }
  async block(id: string, characterId: string) { await this.call('POST', `/characters/${id}/blocks`, { characterId }); }
  async unblock(id: string, other: string) { await this.call('DELETE', `/characters/${id}/blocks/${other}`); }
  async letters(id: string, other: string, before?: number) { return (await this.call<Letter[]>('GET', `/characters/${id}/messages/${other}${before ? `?before=${before}` : ''}`)).data; }
  async write(id: string, other: string, text: string) { return (await this.call<Letter>('POST', `/characters/${id}/messages/${other}`, { text })).data; }
  async report(id: string, characterId: string, category: string, reason: string) { await this.call('POST', `/characters/${id}/reports`, { characterId, category, reason }); }
  /** Opens the own front door to a friend for half an hour. */
  async invite(id: string, characterId: string) { await this.call('POST', `/characters/${id}/invitations`, { characterId }); }
  async sendGuestsHome(id: string) { await this.call('DELETE', `/characters/${id}/invitations`); }
  async work(id: string) { return (await this.call<Work>('GET', `/characters/${id}/work`)).data; }
  async notices(id: string) { return (await this.call<{ items: StoredNotice[]; unread: number }>('GET', `/characters/${id}/notices`)).data; }
  async readNotices(id: string) { await this.call('POST', `/characters/${id}/notices/read`, {}); }
  async cityEvents() { return (await this.call<CityEventView[]>('GET', '/city/events')).data; }
  async ticket(characterId: string) { return (await this.call<{ ticket: string }>('POST', '/realtime/tickets', { characterId })).data.ticket; }
}
export const money = (cents: number) => `${(cents / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} RC`;

/** A season with its badges: what earns them and what they buy. value: how far this character has come. */
export interface SeasonTaskView { code: string; name: string; goal: number; badges: number; daily: boolean; go: Go; value: number; claimed: boolean }
export interface SeasonTradeView { code: string; name: string; kind: 'wear' | 'car' | 'gems' | 'cash'; codes: string[]; amount: number; badges: number; most: number; taken: number }
export interface SeasonView { code: string; name: string; badge: string; from: string; last: string; open: boolean; balance: number; tasks: SeasonTaskView[]; trades: SeasonTradeView[] }
/** A vehicle that was won and waits to be fetched. */
export interface Voucher { id: string; code: string; name: string; category: VehicleCategory; createdAt: string }
export interface SeasonsView { dayEnds: string; login: { taken: boolean; step: number; days: number; gifts: { cash: number; gems: number }[] }; seasons: SeasonView[]; vouchers: Voucher[] }
/** Things for one transfer. worth: what they cost one by one. */
export interface BundleView { code: string; name: string; wear: { code: string; name: string }[]; car: { code: string; name: string } | null; gems: number; price: number; worth: number }
export interface StoredNotice { id: number; text: string; app: 'friends' | 'messages' | 'feats' | 'bank' | 'events' | 'quests' | 'city' | 'market' | 'business' | null; read: boolean; createdAt: string }
export interface CityEventView { id: string; kind: string; title: string; description: string; startsAt: string; endsAt: string; live: boolean }
