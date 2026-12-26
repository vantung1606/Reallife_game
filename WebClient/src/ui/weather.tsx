import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { WEATHER_NAMES, type WeatherKind } from '../world/weather';

const CLOUD = 'M7 17a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.500 1.300A3.400 3.400 0 0 1 17.500 17z', ICONS: Record<WeatherKind, string> = {
  clear: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400', cloudy: CLOUD,
  wind: 'M3 9h11a2.500 2.500 0 1 0-2.500-2.500M3 13h15a2.500 2.500 0 1 1-2.500 2.500M3 17h7', fog: 'M4 8h16M6 12h12M4 16h16M8 20h8', rain: 'M7 14a3.700 3.700 0 0 1 .3-7.400 5.200 5.200 0 0 1 10 1.200A3.200 3.200 0 0 1 17.500 14zM8 17l-1 3M12.500 17l-1 3M17 17l-1 3', storm: 'M7 14a3.700 3.700 0 0 1 .3-7.400 5.200 5.200 0 0 1 10 1.200A3.200 3.200 0 0 1 17.500 14zM12.500 13l-2.500 4h3.500l-2 4.500'
};
/** The weather beside the clock. */
export function Sky({ game }: { game: Game }) {
  const [kind, setKind] = useState(game.weather.kind); useEffect(() => game.on('weather', setKind), []);
  return <span class="sky" title={WEATHER_NAMES[kind]}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[kind]} /></svg><i>{WEATHER_NAMES[kind]}</i></span>;
}
