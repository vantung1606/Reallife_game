/** What the browser knows about something that grows on farms. Times are seconds. */
export interface FarmCropInfo { code: string; name: string; family: string; seconds: number; moist: number; harvests: number; again: number; bugs: number; minLevel: number; least: number; most: number }
/** Soil: 0 as nature left it, 1 cleared, 2 dug over, 3 full of what the harvest left. */
export type Soil = 0 | 1 | 2 | 3;
/** A square as the server tells it (Farms.View): number, soil, and what grows there. Moments are milliseconds on the server's clock. */
export type CellState = readonly [cell: number, soil: Soil] | readonly [cell: number, soil: Soil, crop: string, grown: number, health: number, since: number, wet: number, fed: number, care: number, harvest: number, seed: number, pace: number];
export interface PlantView { crop: FarmCropInfo; /** 0 to 1. */ part: number; /** 0 to 7; the last one is ripe. */ stage: number; /** How far it is through this stage, 0 to 1. */ step: number; health: number; /** Seconds of moist soil left, and the part of a full watering. */ moist: number; wet: number; /** The part of a full feeding that is left. */ fed: number; weeds: boolean; bugs: boolean; ripe: boolean; thirsty: boolean; hungry: boolean; /** Seconds until it is ripe if nothing changes. */ left: number; yields: number; quality: number; harvest: number }

/** The same rules as FarmPlant on the server; tests/farm.json holds cases both must solve alike. */
const DRY = 0.4, TROUBLE = 0.85, FED = 1.25, WEAKEST = 30, THRIVE = 40, THIRST = -45, WEEDY = -25, EATEN = -60, FEEL_FED = 15;
export const STAGES = [0, 0.06, 0.18, 0.36, 0.54, 0.68, 0.82, 1];
export const stageOf = (part: number) => { let n = 0; while (n < 7 && part >= STAGES[n + 1] - 1e-9) n++; return n; };

/** One plant followed from the moment the server spoke of to another one. */
function follow(c: Extract<CellState, { length: 12 }>, crop: FarmCropInfo, now: number) {
  const [, , , , , since, wetUntil, fedUntil, care, harvest, seed, pace] = c, from = harvest ? 1 - crop.again / crop.seconds : 0, weedsAt = from + (1 - from) * (0.25 + seed % 10 * 0.01), bugsAt = Math.floor(seed / 10) % 100 < crop.bugs ? from + (1 - from) * 0.55 : 2;
  let grown = c[3], health = c[4], t = since; const ripe = () => grown >= crop.seconds - 1e-6, part = () => Math.min(1, grown / crop.seconds), weeds = () => !ripe() && !(care & 1) && part() >= weedsAt - 1e-9, bugs = () => !ripe() && !(care & 2) && part() >= bugsAt - 1e-9;
  let rate = 0; const look = () => { const wet = wetUntil > t, fed = fedUntil > t, w = weeds(), b = bugs(); rate = pace * (wet ? 1 : DRY) * (fed ? FED : 1) * (w ? TROUBLE : 1) * (b ? TROUBLE : 1); return { wet, fed, w, b }; };
  for (let guard = 0; guard < 24 && t < now && !ripe(); guard++) {
    const { wet, fed, w, b } = look(), feel = ((wet ? (w || b ? 0 : THRIVE) : THIRST) + (w ? WEEDY : 0) + (b ? EATEN : 0) + (fed ? FEEL_FED : 0)) / crop.seconds;
    let goal = crop.seconds; for (const at of [weedsAt, bugsAt]) if (at < 1 && part() < at - 1e-9) goal = Math.min(goal, at * crop.seconds);
    let left = (now - t) / 1000; if (wet) left = Math.min(left, (wetUntil - t) / 1000); if (fed) left = Math.min(left, (fedUntil - t) / 1000); const need = (goal - grown) / rate, reached = need <= left; if (reached) left = need;
    grown = reached ? goal : grown + rate * left; health = Math.min(100, Math.max(WEAKEST, health + feel * left)); t += Math.max(left, 0.001) * 1000;
  }
  if (ripe()) grown = crop.seconds; look(); return { grown, health, weeds: weeds(), bugs: bugs(), ripe: ripe(), part: part(), rate };
}
export function lookAt(c: CellState, crop: FarmCropInfo, now: number): PlantView | null {
  if (c.length === 2) return null; const p = follow(c, crop, now), stage = stageOf(p.part), moist = Math.max(0, (c[6] - now) / 1000), fed = Math.max(0, (c[7] - now) / 1000), a = STAGES[stage], b = STAGES[stage + 1] ?? 1;
  return { crop, part: p.part, stage, step: stage === 7 ? 1 : (p.part - a) / (b - a), health: p.health, moist, wet: p.ripe ? 1 : Math.min(1, moist / crop.moist), fed: Math.min(1, fed / (crop.seconds / 2)), weeds: p.weeds, bugs: p.bugs, ripe: p.ripe, thirsty: !p.ripe && moist < crop.moist / 2, hungry: !p.ripe && fed <= 0, left: p.ripe ? 0 : (crop.seconds - p.grown) / p.rate, yields: crop.least + Math.floor((crop.most - crop.least) * Math.min(1, Math.max(0, (p.health - 40) / 50)) + 0.5), quality: p.health >= 88 ? 3 : p.health >= 62 ? 2 : 1, harvest: c[9] };
}
export type FarmDeed = 'clear' | 'till' | 'sow' | 'water' | 'feed' | 'weed' | 'cure' | 'pick' | 'uproot';
/** What a square needs most now. The same rule as Farms.Needs on the server. */
export const needsOf = (soil: Soil, v: PlantView | null): FarmDeed | null => v ? (v.ripe ? 'pick' : v.bugs ? 'cure' : v.weeds ? 'weed' : v.thirsty ? 'water' : null) : soil === 1 ? 'till' : soil === 2 ? 'sow' : 'clear';
