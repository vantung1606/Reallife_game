import type { Lot, Rect } from './types';

/** Beds behind a cottage, metres between the middles of two of them, half the length of the row and half its depth. */
export const BEDS = 6, BED_STEP = 2.4, BED_ROW = 6.95, BED_DEEP = 0.65;
/** The middle of the row of vegetable beds along the back fence. The same rule as WorldMap.Beds on the server. */
export function bedsOf(lot: Lot): { middle: number; z: number } {
  const b = lot.bounds, f = lot.building!.footprint; return { middle: Math.min(Math.max((f.x0 + f.x1) / 2, b.x0 + BED_ROW + 0.85), b.x1 - BED_ROW - 0.85), z: lot.building!.facing > 0 ? b.z0 + 1.25 : b.z1 - 1.25 };
}
/** The whole row is one thing nobody walks over. */
export function bedRow(lot: Lot): Rect { const { middle, z } = bedsOf(lot); return { x0: middle - BED_ROW, x1: middle + BED_ROW, z0: z - BED_DEEP, z1: z + BED_DEEP }; }
/** The bed somebody at this place stands in front of, counted along the x axis; the same rule as WorldMap.BedAt. */
export function bedAt(lot: Lot, x: number, z: number): number | null {
  const row = bedsOf(lot), ahead = (z - row.z) * (lot.building!.facing > 0 ? 1 : -1); return ahead > 0.5 && ahead < 2.1 && Math.abs(x - row.middle) <= BED_ROW + 0.3 ? Math.min(BEDS - 1, Math.max(0, Math.floor((x - row.middle) / BED_STEP + 3))) : null;
}
/** The place in front of a bed, a step away from its edge. */
export function beforeBed(lot: Lot, bed: number) { const { middle, z } = bedsOf(lot); return { x: middle + (bed - 2.5) * BED_STEP, z: z + (lot.building!.facing > 0 ? 1.1 : -1.1) }; }
