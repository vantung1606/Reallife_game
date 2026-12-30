import type { Game } from '../game/game';
import { cropOf } from '../world/fields';
import { shoreline } from '../world/coast';
import { laneArea } from '../world/sites';
import { builtArea, type Lot, type Rect, type Waterway } from '../world/types';

/** Colours of the painted map: the same mood as the city itself. */
export const GRASS = '#bfdd95';
const WATER = '#83cde2', BANK = '#a6cc7e', ROAD = '#fffaf0', EDGE = '#dcc794', SAND = '#f9e5b6', WOOD = '#d79a5b', FIELD = { green: '#a9d06b', ripe: '#f4d36b', young: '#c6e3a0', bare: '#cfb793' };
const HOUSES: Record<string, string> = { tower: '#8fb9d6', shophouse: '#f0b978', house: '#ef9a7d', cottage: '#e98a66', apartment: '#cdb79c', hotel: '#e2a89a', casino: '#b0799f', industrial: '#a9b9c0', civic: '#f3d98f', hospital: '#8fd3d1', school: '#f6cf62', mall: '#e08a9c' };
const ground = (l: Lot) => l.kind === 'park' ? '#94cf6e' : l.kind === 'farm' ? FIELD[cropOf(l)] : l.kind === 'plot' ? '#f1e0b0' : l.kind === 'yard' ? '#d6dad4' : l.starter && !l.building ? '#cfe3a5' : l.setting ? '#d3e4b2' : '#f0e8d4';
/** Metres of land and sea around the city that are painted, too. */
const MARGIN = 130;

/** As far as the map reaches: the city, farm land, racing world, sports ground, petrol & bus stations. */
export const mapped = (map: Game['map']): Rect => {
  const extras = [map.farm?.bounds, map.racing?.bounds, map.sports?.bounds, map.petrol?.bounds, map.bus?.hall].filter((r): r is Rect => !!r);
  return extras.reduce((acc, r) => ({ x0: Math.min(acc.x0, r.x0), z0: Math.min(acc.z0, r.z0), x1: Math.max(acc.x1, r.x1), z1: Math.max(acc.z1, r.z1) }), { ...map.limits });
};
/** The whole city as a picture, S pixels to the metre. */
export function drawCity(game: Game, S: number) {
  const { map } = game, { x0, z0, x1, z1 } = mapped(map), base = document.createElement('canvas'), g = base.getContext('2d')!, px = (x: number) => (x - x0 + MARGIN) * S, pz = (z: number) => (z - z0 + MARGIN) * S;
  base.width = (x1 - x0 + MARGIN * 2) * S; base.height = (z1 - z0 + MARGIN * 2) * S; g.fillStyle = GRASS; g.fillRect(0, 0, base.width, base.height); g.lineJoin = 'round';
  const box = (r: Rect, c: string) => { g.fillStyle = c; g.fillRect(px(r.x0), pz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); };
  if (map.sea) coast(game, g, base, px, pz);
  const flow = (w: Waterway, width: number, c: string) => { g.strokeStyle = c; g.lineWidth = width * S; g.beginPath(); const [a, z] = [w.line[0], w.line[w.line.length - 1]], ends: [number, number][] = [...(w.eastWest ? [[a[0] - MARGIN, a[1]] as [number, number]] : []), ...w.line, [z[0] + MARGIN, z[1]]]; ends.forEach(([u, v], i) => (i ? g.lineTo : g.moveTo).call(g, w.eastWest ? px(u) : px(v), w.eastWest ? pz(v) : pz(u))); g.stroke(); };
  for (const w of map.waters ?? []) { flow(w, w.half * 2 + 5, BANK); flow(w, w.half * 2, WATER); }
  for (const l of map.lots) box(l.bounds, ground(l));
  for (const l of map.lakes) { g.beginPath(); g.ellipse(px(l.x), pz(l.z), l.rx * S, l.rz * S, 0, 0, 7); g.fillStyle = WATER; g.fill(); g.lineWidth = 1.5 * S; g.strokeStyle = BANK; g.stroke(); }
  for (const [c, more] of [[EDGE, 2.4], [ROAD, 0]] as const) for (const r of map.roads) { g.strokeStyle = c; g.lineWidth = (r.width + more) * S; g.beginPath(); g.moveTo(px(r.x0), pz(r.z0)); g.lineTo(px(r.x1), pz(r.z1)); g.stroke(); }
  for (const l of map.lots) if (l.grounds?.style === 'lane') box(laneArea(l, l.grounds), ROAD); for (const l of map.lots) if (l.building) box(l.building.footprint, HOUSES[l.building.style] ?? '#c9bda8');
  for (const p of map.piers ?? []) for (const d of p.decks) box(d, WOOD);
  if (map.farm) { const { farm } = map; for (const e of farm.estates) box(e.area, '#a9cb80'); for (const l of farm.lanes) box(l, ROAD); for (const p of farm.plots) box(p.area, game.farm?.ownerOf(p.id)?.key === game.farm?.me && game.farm?.me ? '#6fae45' : '#d9bd8c'); for (const h of farm.houses) box(h.area, '#e98a66'); for (const r of farm.reserves) box(r.area, '#cfe3a5'); }
  if (map.racing) { box(map.racing.bounds, '#c7d2dc'); box({ x0: map.racing.bounds.x0 + 8, z0: map.racing.bounds.z0 + 8, x1: map.racing.bounds.x1 - 8, z1: map.racing.bounds.z1 - 8 }, '#6b7a8c'); }
  if (map.sports) { box(map.sports.bounds, '#78b865'); }
  if (map.petrol) { box(map.petrol.bounds, '#e2d7c3'); box(map.petrol.roof, '#d9783f'); }
  if (map.bus) { box(map.bus.hall, '#5aa9a0'); }
  if (map.park) { const pk = map.park; box(pk.track, '#f0b88f'); box(pk.courtGround, '#5fae82'); g.fillStyle = WATER; g.beginPath(); g.ellipse(px(pk.pond[0]), pz(pk.pond[1]), pk.pond[2] * S, pk.pond[3] * S, 0, 0, Math.PI * 2); g.fill(); }
  return { base, px, pz };
}
/** Sand from the edge of the town down to the sea, which is lighter where it is shallow. */
function coast({ map }: Game, g: CanvasRenderingContext2D, base: HTMLCanvasElement, px: (x: number) => number, pz: (z: number) => number) {
  const sea = map.sea!, top = pz(builtArea(map).z1), { x0, x1 } = mapped(map); g.fillStyle = SAND; g.fillRect(0, top, base.width, base.height - top);
  for (const [far, c] of [[0, '#c3edec'], [7, '#a1dfe8'], [26, WATER]] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(0, base.height); for (let x = x0 - MARGIN; x <= x1 + MARGIN; x += 12) g.lineTo(px(x), pz(shoreline(sea, x) + far)); g.lineTo(base.width, base.height); g.fill(); }
}
