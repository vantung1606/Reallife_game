import type { Travel } from '../net/api';

type Spot = { x: number; z: number };
/** Along the streets, as Taxi.Distance on the server measures. */
export const wayTo = (a: Spot, b: Spot) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
/** What the ride will cost. The same sum as Taxi.Fare on the server, which decides. */
export function fareTo(t: Travel, from: Spot, to: Spot): number { return t.start + t.perHundred * Math.ceil(wayTo(from, to) / 100) + (t.stands.some(s => wayTo(s, from) <= t.atStand) ? 0 : t.pickUp); }
export const metres = (d: number) => (d < 950 ? `${Math.max(10, Math.round(d / 10) * 10)} m` : `${(d / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`);
