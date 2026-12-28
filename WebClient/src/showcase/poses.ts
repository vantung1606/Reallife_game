import { MOTIONS } from '../people/motions';
import type { Puppet } from '../people/pose';

/** Poses that ask the most of cloth. Used by the showcase and by Tools/art/chibi/fit.mjs, so that what is measured can also be looked at. */
export const EXTREMES: Record<string, (p: Puppet) => void> = {
  raise: p => { for (const k of [1, -1]) p.arm(k, 0, 2.7, 0.1, {}); }, spread: p => { for (const k of [1, -1]) p.arm(k, 0, 1.57, 0.05, {}); }, forward: p => { for (const k of [1, -1]) p.arm(k, 1.57, 0.15, 0.05, {}); },
  bow: p => { p.hips(0, -0.05, -0.05, 0.5); p.spine(0.7, 0, 0); for (const k of [1, -1]) { p.foot(k, 0, 0, 0); p.arm(k, 0.9, 0.2, 0.1, {}); } },
  twist: p => { p.spine(0, 0.8, 0); for (const k of [1, -1]) p.arm(k, 0.2 * k, 0.8, 0.5, {}); },
  punch: p => { p.hips(0, -0.03, 0, 0.05, 0.3); p.spine(0.1, 0.35, 0); p.arm(-1, 1.5, 0.1, 0.05, {}); p.arm(1, 0.6, 0.35, 2.1, {}); },
  step: p => { p.leg(1, 1.25, 0.1, 1.3); p.foot(-1, 0, 0, 0); p.spine(0.15, 0, 0); for (const k of [1, -1]) p.arm(k, -0.5 * k, 0.4, 0.8, {}); }
};
/** Makes the poses known as movements, so that a person can hold them. */
export function learnExtremes() { for (const [name, play] of Object.entries(EXTREMES)) MOTIONS[name] ??= { loop: true, long: 1, play }; }
