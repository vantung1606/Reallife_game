import type { Quality } from '../world/city';

/** Everything about the picture that a player can choose. Factors are relative to "medium", which is 1. */
export interface Graphics {
  /** Drawn pixels per CSS pixel, never more than the screen has. */ scale: number;
  /** 0 none, 1 low, 2 medium, 3 high. */ shadows: number;
  /** 0 small, 1 normal, 2 sharp. */ textures: number;
  /** How far buildings keep their detail. */ view: number;
  /** Metres the player sees. Nothing beyond is drawn on this machine, whoever may be there; EVERYTHING and more is the whole city. */ reach: number;
  /** How far trees keep their shape, and how many stand in gardens. */ trees: number;
  /** Lamps, benches, signals: how far they are drawn. */ street: number;
  /** How fine people are, how far they are drawn, and how many of them in full detail. */ people: number;
  /** How far cars keep their detail. */ cars: number;
  grass: number; rain: number;
  /** Smooth edges. */ smooth: boolean;
  /** Soft shade in corners and under things. */ corners: boolean;
  /** Lets the game see less far, leave out shadows and lower the resolution when frames take too long. */ steady: boolean;
}
/** From this many metres on nothing is left out. */ export const EVERYTHING = 3000;
export type PresetName = 'tiny' | 'low' | 'medium' | 'high' | 'ultra';
export const PRESETS: Record<PresetName, Graphics> = {
  tiny: { scale: 0.6, shadows: 0, textures: 0, view: 0.5, reach: 80, trees: 0.5, street: 0.5, people: 0.5, cars: 0.5, grass: 0, rain: 0.5, smooth: false, corners: false, steady: true },
  low: { scale: 0.75, shadows: 1, textures: 0, view: 0.5, reach: 110, trees: 0.5, street: 0.5, people: 0.5, cars: 0.5, grass: 0.5, rain: 0.5, smooth: true, corners: false, steady: true },
  medium: { scale: 1, shadows: 2, textures: 1, view: 1, reach: 260, trees: 1, street: 1, people: 1, cars: 1, grass: 1, rain: 1, smooth: true, corners: false, steady: true },
  high: { scale: 1.5, shadows: 3, textures: 2, view: 1.5, reach: 600, trees: 1.5, street: 1.5, people: 1.5, cars: 1.5, grass: 1.5, rain: 1.5, smooth: true, corners: false, steady: true },
  ultra: { scale: 2, shadows: 3, textures: 2, view: 2, reach: EVERYTHING, trees: 2, street: 2, people: 2, cars: 2, grass: 2, rain: 2, smooth: true, corners: true, steady: false }
};
/** Range and step of every slider. */
export const LIMITS = { scale: [0.5, 2, 0.05], shadows: [0, 3, 1], textures: [0, 2, 1], view: [0.5, 2, 0.5], reach: [80, EVERYTHING, 10], trees: [0.5, 2, 0.5], street: [0.5, 2, 0.5], people: [0.5, 2, 0.5], cars: [0.5, 2, 0.5], grass: [0, 2, 0.5], rain: [0, 2, 0.5] } as const;
/** The parts that have a quality of their own: 0.5 low, 1 medium, 1.5 high, 2 highest; grass and rain can be left out. */
export const PARTS = ['people', 'view', 'trees', 'street', 'cars', 'grass', 'rain'] as const;
/** These two are fixed when the picture is created. */
export const AFTER_RELOAD = ['smooth', 'textures'] as const;

const KEY = 'realm.graphics', OLD_KEY = 'realm.quality', isPreset = (q: unknown): q is PresetName => typeof q === 'string' && q in PRESETS;
/** Which preset these choices are, or null when the player made their own. */
export const presetOf = (g: Graphics): PresetName | null => (Object.keys(PRESETS) as PresetName[]).find(k => (Object.keys(g) as (keyof Graphics)[]).every(f => PRESETS[k][f] === g[f])) ?? null;

export interface Machine { gpu: string; cores: number; /** Gigabytes as the browser tells, or undefined. */ memory?: number; phone: boolean }
/** A sensible start for a machine. Names of graphics chips tell most; anything unknown gets "medium". */
export function recommend({ gpu, cores, memory, phone }: Machine): PresetName {
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu) || cores <= 2 || (memory ?? 8) <= 2) return 'tiny';
  if (/mali-(t|4|g3|g5)|adreno \(tm\) ([345]|6[01])|powervr|intel.*(hd graphics [2-5]?\d{3}\b|hd graphics\b(?! 6))/i.test(gpu) && !/uhd|iris/i.test(gpu)) return 'low';
  if (/rtx|radeon rx (6[6-9]|7|9)\d+|arc.*[ab][57]\d\d|apple m\d+ (pro|max|ultra)/i.test(gpu)) return 'ultra';
  if (/gtx 1[0-9]\d\d|radeon rx|radeon pro|arc|apple m\d|quadro/i.test(gpu)) return 'high';
  return phone && (memory ?? 4) <= 3 ? 'low' : 'medium';
}
export function readMachine(): Machine {
  let gpu = ''; try { const gl = document.createElement('canvas').getContext('webgl2'), e = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl?.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* the name is only a hint */ }
  return { gpu, cores: navigator.hardwareConcurrency || 4, memory: (navigator as { deviceMemory?: number }).deviceMemory, phone: matchMedia('(pointer: coarse)').matches };
}
/** What was saved, made safe: anything missing or out of range falls back to the preset it was based on. */
export function repair(saved: unknown, base: Graphics): Graphics {
  if (!saved || typeof saved !== 'object') return base; const old = saved as Record<string, unknown>, out = { ...base };
  // Before trees, streets, grass and rain had settings of their own, they followed these two.
  // Choices from before one could choose how far to see: the distance of the preset they came from, or of the nearest one.
  const like = (Object.keys(PRESETS) as PresetName[]).slice(1).find(k => presetOf({ ...out, ...(old as Partial<Graphics>), reach: PRESETS[k].reach }) === k) ?? (typeof old.view === 'number' ? (['low', 'medium', 'high', 'ultra'] as const)[Math.min(3, Math.max(0, Math.round(old.view * 2) - 1))] : null);
  const s: Record<string, unknown> = { ...(like && { reach: PRESETS[like].reach }), trees: old.view, street: old.view, grass: old.effects, rain: old.effects, ...old };
  for (const [k, [min, max]] of Object.entries(LIMITS)) { const v = s[k]; if (typeof v === 'number' && Number.isFinite(v)) out[k as keyof typeof LIMITS] = (PARTS as readonly string[]).includes(k) ? Math.round(Math.min(max, Math.max(min, v)) * 2) / 2 : Math.min(max, Math.max(min, v)); }
  for (const k of ['smooth', 'corners', 'steady'] as const) if (typeof s[k] === 'boolean') out[k] = s[k]; return out;
}
export function loadGraphics(): Graphics {
  const text = localStorage.getItem(KEY), old = localStorage.getItem(OLD_KEY); let saved: unknown; try { saved = text && JSON.parse(text); } catch { saved = null; }
  if (saved) return repair(saved, PRESETS.medium); const first = PRESETS[isPreset(old) ? old : recommend(readMachine())]; saveGraphics(first); return first;
}
export function saveGraphics(g: Graphics) { localStorage.setItem(KEY, JSON.stringify(g)); }

const SHADOW_MAPS = [512, 1024, 2048, 4096], SHADOW_REACH = [30, 30, 45, 80];
/** The numbers the drawing code works with. */
export function qualityOf(g: Graphics): Quality {
  const detail = 85 * g.view * (g.reach <= 100 ? 0.65 : 1); return { reach: g.reach >= EVERYTHING ? Infinity : g.reach, shadowEvery: g.shadows === 1 ? 2 : 1, plain: g.textures === 0, detail, release: detail + 25, props: g.street, trees: g.trees, grass: g.grass, rain: Math.round(1800 * g.rain), shadow: SHADOW_MAPS[g.shadows], shadowRadius: SHADOW_REACH[g.shadows], shadows: g.shadows > 0, pixelRatio: g.scale, people: g.people, cars: g.cars, fine: g.people >= 1, anisotropy: [1, 4, 8][g.textures] };
}

/** What is left of the picture when the machine cannot keep up: 0 all of it, 1 a shorter view, 2 also no shadows and grass, 3 only what is close. */
export function relieve(q: Quality, level: number): Quality {
  if (level <= 0) return q; const reach = Math.min(q.reach, level === 1 ? Math.min(260, Math.max(100, q.reach * 0.6)) : level === 2 ? 100 : 70); if (level === 1) return { ...q, reach, grass: Math.min(0.5, q.grass), shadowEvery: 2 };
  return { ...q, reach, grass: 0, shadows: false, plain: true, detail: Math.min(q.detail, 28), release: Math.min(q.release, 50), props: Math.min(q.props, 0.5), people: Math.min(q.people, 0.5), cars: Math.min(q.cars, 0.5) };
}
/** The steps down, each lighter than the one before: part of the chosen resolution, and what is left out (see relieve). The view gets shorter before the picture gets blurred. */
const RUNGS = [[1, 0], [1, 1], [0.85, 1], [0.85, 2], [0.7, 2], [0.55, 2], [0.55, 3]] as const;
/**
 * Chooses how much is drawn from the frame rate. It goes down when the picture is not smooth, and tries to come back up;
 * a step that proved too much is not tried again soon, and each time later, so the picture does not keep changing.
 */
export class Steady {
  rung = 0; private streak = 0; private ceiling = -1; private since = 0; private lock = 180; private climbed = false;
  constructor(private top: number) {}
  get ratio() { return this.top * RUNGS[this.rung][0]; }
  /** See relieve. */ get relief() { return RUNGS[this.rung][1]; }
  /** Another best resolution was chosen; rung: where to begin. */
  reset(top: number, rung = 0) { this.top = top; this.rung = Math.min(RUNGS.length - 1, Math.max(0, Math.round(rung) || 0)); this.ceiling = -1; this.streak = this.since = 0; this.lock = 180; this.climbed = false; }
  /** Once a second. True when something has to change. With a cap, being close to it means there is room. least: fewer pictures than this are too few; a match of quick strokes needs more than a walk. */
  tick(fps: number, cap = 0, least = 28): boolean {
    this.since++; const way = fps < (cap ? cap * 0.87 : least) ? -1 : fps > (cap ? cap * 0.96 : 52) ? 1 : 0; this.streak = way && Math.sign(this.streak) === -way ? way : this.streak + way; if (!way) this.streak = 0;
    if (this.streak <= -3 && this.rung < RUNGS.length - 1) { if (this.climbed && this.since < 30) { this.ceiling = this.rung; this.lock *= 2; } this.climbed = false; this.rung = Math.min(RUNGS.length - 1, this.rung + (fps < 14 ? 2 : 1)); this.streak = this.since = 0; return true; }
    if (this.since > this.lock) this.ceiling = -1;
    if (this.streak >= 8 && this.rung > 0 && this.rung - 1 > this.ceiling) { this.rung--; this.climbed = true; this.streak = this.since = 0; return true; }
    return false;
  }
}
const RUNG_KEY = 'realm.relief';
/** The step this machine ended on last time, so that it does not have to stutter down again. */
export function loadRung() { try { return Number(localStorage.getItem(RUNG_KEY)) || 0; } catch { return 0; } }
export function saveRung(rung: number) { try { localStorage.setItem(RUNG_KEY, String(rung)); } catch { /* found again next time */ } }
