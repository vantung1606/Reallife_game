import type { Quality } from '../world/city';

/** Everything about the picture that a player can choose. Factors are relative to "medium", which is 1. */
export interface Graphics {
  /** Drawn pixels per CSS pixel, never more than the screen has. */ scale: number;
  /** 0 none, 1 low, 2 medium, 3 high. */ shadows: number;
  /** 0 small, 1 normal, 2 sharp. */ textures: number;
  /** How far buildings keep their detail. */ view: number;
  /** How far trees keep their shape, and how many stand in gardens. */ trees: number;
  /** Lamps, benches, signals: how far they are drawn. */ street: number;
  /** How fine people are, how far they are drawn, and how many of them in full detail. */ people: number;
  /** How far cars keep their detail. */ cars: number;
  grass: number; rain: number;
  /** Smooth edges. */ smooth: boolean;
  /** Soft shade in corners and under things. */ corners: boolean;
  /** Lets the game lower the resolution when frames take too long. */ steady: boolean;
}
export type PresetName = 'low' | 'medium' | 'high' | 'ultra';
export const PRESETS: Record<PresetName, Graphics> = {
  low: { scale: 0.75, shadows: 1, textures: 0, view: 0.5, trees: 0.5, street: 0.5, people: 0.5, cars: 0.5, grass: 0.5, rain: 0.5, smooth: true, corners: false, steady: true },
  medium: { scale: 1, shadows: 2, textures: 1, view: 1, trees: 1, street: 1, people: 1, cars: 1, grass: 1, rain: 1, smooth: true, corners: false, steady: true },
  high: { scale: 1.5, shadows: 3, textures: 2, view: 1.5, trees: 1.5, street: 1.5, people: 1.5, cars: 1.5, grass: 1.5, rain: 1.5, smooth: true, corners: false, steady: true },
  ultra: { scale: 2, shadows: 3, textures: 2, view: 2, trees: 2, street: 2, people: 2, cars: 2, grass: 2, rain: 2, smooth: true, corners: true, steady: false }
};
/** Range and step of every slider. */
export const LIMITS = { scale: [0.5, 2, 0.05], shadows: [0, 3, 1], textures: [0, 2, 1], view: [0.5, 2, 0.5], trees: [0.5, 2, 0.5], street: [0.5, 2, 0.5], people: [0.5, 2, 0.5], cars: [0.5, 2, 0.5], grass: [0, 2, 0.5], rain: [0, 2, 0.5] } as const;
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
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu) || cores <= 2 || (memory ?? 8) <= 2) return 'low';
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
  const s: Record<string, unknown> = { trees: old.view, street: old.view, grass: old.effects, rain: old.effects, ...old };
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
  return { detail: 85 * g.view, release: 85 * g.view + 25, props: g.street, trees: g.trees, grass: g.grass, rain: Math.round(1800 * g.rain), shadow: SHADOW_MAPS[g.shadows], shadowRadius: SHADOW_REACH[g.shadows], shadows: g.shadows > 0, pixelRatio: g.scale, people: g.people, cars: g.cars, fine: g.people >= 1, anisotropy: [1, 4, 8][g.textures] };
}

/**
 * Chooses the resolution from the frame rate. It goes down when the picture is not smooth, and tries to come back up;
 * a height that proved too much is not tried again soon, so the picture does not keep changing.
 */
export class Steady {
  ratio: number; private streak = 0; private ceiling = Infinity; private since = 0;
  constructor(private top: number) { this.ratio = top; }
  /** Another best resolution was chosen. */
  reset(top: number) { this.top = this.ratio = top; this.ceiling = Infinity; this.streak = 0; }
  /** Once a second. True when the resolution has to change. With a cap, being close to it means there is room. */
  tick(fps: number, cap = 0): boolean {
    this.since++; const way = fps < (cap ? cap * 0.87 : 28) ? -1 : fps > (cap ? cap * 0.96 : 52) ? 1 : 0; this.streak = way && Math.sign(this.streak) === -way ? way : this.streak + way; if (!way) this.streak = 0;
    if (this.streak <= -3 && this.ratio > 0.55 * this.top) { if (this.since < 30) this.ceiling = this.ratio * 0.99; this.ratio = Math.max(0.55 * this.top, this.ratio * 0.88); this.streak = this.since = 0; return true; }
    if (this.since > 180) this.ceiling = Infinity;
    if (this.streak >= 6 && this.ratio < this.top && Math.min(this.top, this.ratio * 1.1) < this.ceiling) { this.ratio = Math.min(this.top, this.ratio * 1.1); this.streak = this.since = 0; return true; }
    return false;
  }
}
