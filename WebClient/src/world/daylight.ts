import type { Rgb } from './types';
import { mix } from './types';

/** Game minutes per real second: a city day lasts 48 real minutes. The server uses the same rule (CityClock). */
export const CLOCK_RATE = 0.5;
export const cityMinute = (unixMs: number) => unixMs / 1000 * CLOCK_RATE % 1440;
export const clockText = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(Math.floor(minute) % 60).padStart(2, '0')}`;

export interface Daylight {
  sun: Rgb; light: Rgb; lightColor: Rgb; lightPower: number; zenith: Rgb; haze: Rgb; skyFill: Rgb; groundFill: Rgb; fillPower: number;
  /** 0 in daylight, 1 when lamps are on. */ night: number;
  /** Share of windows with a light on. */ lit: number;
}
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = (v: Rgb): Rgb => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };

/** Everything about the light at one minute of the day. Sunrise is at 6:00 and sunset at 18:00. */
export function daylight(minute: number): Daylight {
  const hour = minute / 60 % 24, a = (hour - 6) / 12 * Math.PI, sun = unit([Math.cos(a), Math.sin(a) * 1.05, 0.55]), y = sun[1], day = smooth(-0.1, 0.24, y), night = 1 - smooth(-0.1, 0.1, y), golden = Math.exp(-(((y - 0.02) / 0.15) ** 2)), up = y > 0;
  // Very low light would throw shadows across the whole city, so its angle stops a little above the horizon.
  const low = (v: Rgb): Rgb => unit([v[0], Math.max(0.16, v[1]), v[2]]), blend = (dark: Rgb, bright: Rgb, warm: Rgb, k: number) => mix(mix(dark, bright, day), warm, golden * k);
  return {
    sun, light: low(up ? sun : [-sun[0], -sun[1], 0.55]), lightColor: up ? mix([1, 0.55, 0.28], [1, 0.9, 0.76], smooth(0.02, 0.4, y)) : [0.55, 0.68, 1], lightPower: up ? 3.4 * smooth(0, 0.22, y) : 0.42 * smooth(0, 0.25, -y),
    zenith: blend([0.006, 0.011, 0.03], [0.13, 0.33, 0.68], [0.16, 0.22, 0.42], 0.6), haze: blend([0.075, 0.062, 0.072], [0.62, 0.72, 0.82], [0.72, 0.42, 0.26], 0.75),
    skyFill: blend([0.16, 0.24, 0.46], [0.62, 0.74, 0.88], [0.7, 0.55, 0.5], 0.5), groundFill: mix([0.1, 0.1, 0.13], [0.25, 0.22, 0.14], day), fillPower: 0.42 + 0.33 * day, night,
    // People come home in the evening and go to bed around midnight; early risers switch on before dawn.
    lit: hour >= 12 ? 0.62 - 0.3 * smooth(21.5, 24, hour) : 0.32 - 0.2 * smooth(0, 2, hour) + 0.5 * smooth(4.5, 11.5, hour)
  };
}
