import type { Game } from '../game/game';
import { PITCH } from '../football/field';
import { PARK } from '../park/plan';
import { shoreline } from '../world/coast';
import { cropOf } from '../world/fields';
import { laneArea } from '../world/sites';
import { builtArea, type Lot, type Rect, type Waterway } from '../world/types';

/** Bright, high-contrast modern cartography palette matching REALM's sky-blue look. */
export const GRASS = '#d9eccb';
const WATER_DEEP = '#63b9ea', WATER_MID = '#88d0f4', WATER_SHALLOW = '#b6e6fa', FOAM = '#eef9ff';
const BANK = '#bdd9a7', SAND = '#faeac4', ROAD = '#ffffff', ROAD_EDGE = '#b7c7d4', ROAD_MARK = '#dce6ee';
const WOOD = '#c98e53', WOOD_EDGE = '#9b6734';
const FIELD = { green: '#9ad06a', ripe: '#f3d060', young: '#b8e090', bare: '#d7be96' };

const ROOFS: Record<string, [string, string]> = {
  tower: ['#8ebce0', '#6999c0'],
  shophouse: ['#f7c27c', '#d59648'],
  house: ['#f2a792', '#cc7b64'],
  cottage: ['#ee9a7f', '#c77054'],
  apartment: ['#d7ccb8', '#b0a28b'],
  hotel: ['#e1a8bf', '#b97892'],
  casino: ['#c39ad0', '#9668a6'],
  industrial: ['#b4c4cf', '#899ca8'],
  civic: ['#9fb4dc', '#7289b5'],
  hospital: ['#7fd3ce', '#50a9a3'],
  school: ['#f8d86b', '#cda838'],
  mall: ['#ee97b1', '#c76986'],
};

const lotFill = (l: Lot) =>
  l.kind === 'park' ? '#b8e3a1'
  : l.kind === 'farm' ? FIELD[cropOf(l)]
  : l.kind === 'plot' ? '#f3e7c8'
  : l.kind === 'yard' ? '#dee4e8'
  : l.starter && !l.building ? '#cde4b5'
  : l.setting ? '#d2e4bc'
  : '#e9eee9';

/** Metres of land and sea around the city that are painted, too. */
const MARGIN = 130;

/** As far as the map reaches: the city, farm land, racing world, sports ground, petrol & bus stations. */
export const mapped = (map: Game['map']): Rect => {
  const extras = [map.farm?.bounds, map.racing?.bounds, map.sports?.bounds, map.petrol?.bounds, map.bus?.hall].filter((r): r is Rect => !!r);
  return extras.reduce((acc, r) => ({
    x0: Math.min(acc.x0, r.x0), z0: Math.min(acc.z0, r.z0),
    x1: Math.max(acc.x1, r.x1), z1: Math.max(acc.z1, r.z1)
  }), { ...map.limits });
};

/** Helper for rounded rectangle paths. */
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.roundRect(x, y, w, h, cr);
}

/** The whole city rendered cleanly at S pixels per metre with crisp road hierarchy, shadows & zone details. */
export function drawCity(game: Game, S: number) {
  const { map } = game, { x0, z0, x1, z1 } = mapped(map);
  const base = document.createElement('canvas');
  const g = base.getContext('2d')!;
  const px = (x: number) => (x - x0 + MARGIN) * S;
  const pz = (z: number) => (z - z0 + MARGIN) * S;
  const box = (r: Rect, c: string, rad = 0) => {
    g.fillStyle = c;
    if (rad > 0) { rr(g, px(r.x0), pz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S, rad * S); g.fill(); }
    else g.fillRect(px(r.x0), pz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S);
  };
  const strokeBox = (r: Rect, c: string, lw: number, rad = 0) => {
    g.strokeStyle = c; g.lineWidth = lw;
    if (rad > 0) { rr(g, px(r.x0), pz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S, rad * S); g.stroke(); }
    else g.strokeRect(px(r.x0), pz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S);
  };

  base.width = Math.ceil((x1 - x0 + MARGIN * 2) * S);
  base.height = Math.ceil((z1 - z0 + MARGIN * 2) * S);
  g.fillStyle = GRASS;
  g.fillRect(0, 0, base.width, base.height);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Soft sea coast with foam line
  if (map.sea) coast(game, g, base, px, pz);

  // Rivers & streams with grassy bank, shallow edge & deep center
  const flow = (w: Waterway, width: number, c: string) => {
    g.strokeStyle = c; g.lineWidth = width * S; g.beginPath();
    const [a, z] = [w.line[0], w.line[w.line.length - 1]];
    const ends: [number, number][] = [...(w.eastWest ? [[a[0] - MARGIN, a[1]] as [number, number]] : []), ...w.line, [z[0] + MARGIN, z[1]]];
    ends.forEach(([u, v], i) => (i ? g.lineTo : g.moveTo).call(g, w.eastWest ? px(u) : px(v), w.eastWest ? pz(v) : pz(u)));
    g.stroke();
  };
  for (const w of map.waters ?? []) {
    flow(w, w.half * 2 + 6, BANK);
    flow(w, w.half * 2 + 1.2, WATER_SHALLOW);
    flow(w, w.half * 2 - 2.2, WATER_DEEP);
  }

  // City blocks & lots (distinct cool-warm tones so white roads pop clearly)
  for (const l of map.lots) {
    box(l.bounds, lotFill(l));
    if (l.kind === 'park') strokeBox(l.bounds, '#91c97b', Math.max(0.8, 0.8 * S));
  }

  // Lakes & ponds with crisp shoreline rim and inner depth
  for (const l of map.lakes) {
    g.beginPath(); g.ellipse(px(l.x), pz(l.z), (l.rx + 2) * S, (l.rz + 2) * S, 0, 0, Math.PI * 2);
    g.fillStyle = l.kind === 'pond' ? BANK : '#d6dfe5'; g.fill();
    g.beginPath(); g.ellipse(px(l.x), pz(l.z), l.rx * S, l.rz * S, 0, 0, Math.PI * 2);
    g.fillStyle = WATER_SHALLOW; g.fill();
    g.beginPath(); g.ellipse(px(l.x), pz(l.z), Math.max(1, (l.rx - 2.5) * S), Math.max(1, (l.rz - 2.5) * S), 0, 0, Math.PI * 2);
    g.fillStyle = WATER_DEEP; g.fill();
  }

  // Roads: crisp slate casing -> pure white surface -> subtle dashed centerlines on avenues
  for (const [c, more] of [[ROAD_EDGE, 2.8], [ROAD, 0]] as const) {
    g.strokeStyle = c;
    for (const r of map.roads) {
      g.lineWidth = (r.width + more) * S;
      g.beginPath(); g.moveTo(px(r.x0), pz(r.z0)); g.lineTo(px(r.x1), pz(r.z1)); g.stroke();
    }
  }
  g.save();
  g.strokeStyle = ROAD_MARK;
  g.lineWidth = Math.max(0.8, 0.7 * S);
  g.setLineDash([6 * S, 6 * S]);
  for (const r of map.roads) {
    if (r.width < 9) continue;
    g.beginPath(); g.moveTo(px(r.x0), pz(r.z0)); g.lineTo(px(r.x1), pz(r.z1)); g.stroke();
  }
  g.restore();

  // Pedestrian lanes inside blocks
  for (const l of map.lots) if (l.grounds?.style === 'lane') box(laneArea(l, l.grounds), '#f8fafb');

  // Bridges over rivers
  for (const br of map.bridges ?? []) {
    box(br.deck, br.dragon ? '#f7d889' : ROAD);
    strokeBox(br.deck, br.dragon ? '#c69324' : '#94a7b5', Math.max(1, 0.9 * S));
  }

  // Buildings: soft drop shadow pass first, then crisp colored roofs with thin border
  const sh = Math.max(1.2, 2.1 * S);
  g.fillStyle = 'rgba(42, 68, 88, 0.16)';
  for (const l of map.lots) {
    if (!l.building) continue;
    const f = l.building.footprint;
    rr(g, px(f.x0) + sh, pz(f.z0) + sh * 1.15, (f.x1 - f.x0) * S, (f.z1 - f.z0) * S, 2 * S);
    g.fill();
  }
  for (const l of map.lots) {
    if (!l.building) continue;
    const f = l.building.footprint;
    const [fill, edge] = ROOFS[l.building.style] ?? ['#d0d7dd', '#9aa6b0'];
    box(f, fill, 2);
    strokeBox(f, edge, Math.max(0.7, 0.9 * S), 2);
    // Subtle ridge line on pitched homes & medical cross on hospitals for instant legibility
    const cx = px((f.x0 + f.x1) / 2), cz = pz((f.z0 + f.z1) / 2), bw = (f.x1 - f.x0) * S, bh = (f.z1 - f.z0) * S;
    if (l.kind === 'hospital' && Math.min(bw, bh) > 8) {
      const arm = Math.min(bw, bh) * 0.28, tk = Math.max(1.8, arm * 0.55);
      g.fillStyle = '#ffffff';
      g.fillRect(cx - tk / 2, cz - arm, tk, arm * 2);
      g.fillRect(cx - arm, cz - tk / 2, arm * 2, tk);
    } else if (isHouseStyle(l.building.style) && bw > 6 && bh > 6) {
      g.strokeStyle = 'rgba(255,255,255,0.42)';
      g.lineWidth = Math.max(0.7, 0.65 * S);
      g.beginPath();
      if (bw >= bh) { g.moveTo(cx - bw * 0.3, cz); g.lineTo(cx + bw * 0.3, cz); }
      else { g.moveTo(cx, cz - bh * 0.3); g.lineTo(cx, cz + bh * 0.3); }
      g.stroke();
    }
  }

  // Wooden fishing piers
  for (const p of map.piers ?? []) {
    for (const d of p.decks) {
      box(d, WOOD, 1);
      strokeBox(d, WOOD_EDGE, Math.max(0.7, 0.6 * S), 1);
    }
  }

  // Farm Land: structured estates, crisp lanes, plowed crop rows, red farmhouses
  if (map.farm) {
    const { farm } = map;
    box(farm.bounds, '#c8e2a8', 6);
    for (const e of farm.estates) { box(e.area, '#b6d88f', 3); strokeBox(e.area, '#8eb868', Math.max(0.7, 0.6 * S), 3); }
    for (const l of farm.lanes) { box(l, ROAD); strokeBox(l, ROAD_EDGE, Math.max(0.5, 0.45 * S)); }
    for (const p of farm.plots) {
      const mine = game.farm?.ownerOf(p.id)?.key === game.farm?.me && game.farm?.me;
      box(p.area, mine ? '#76be50' : '#dfca9d', 2);
      strokeBox(p.area, mine ? '#4c8e2d' : '#bea16c', Math.max(0.6, 0.55 * S), 2);
      // Tidy crop furrow stripes
      const rows = 4, step = (p.area.z1 - p.area.z0) / (rows + 1);
      g.strokeStyle = mine ? 'rgba(255,255,255,0.34)' : 'rgba(130,96,52,0.22)';
      g.lineWidth = Math.max(0.5, 0.5 * S);
      for (let i = 1; i <= rows; i++) {
        const y = pz(p.area.z0 + step * i);
        g.beginPath(); g.moveTo(px(p.area.x0 + 1.5), y); g.lineTo(px(p.area.x1 - 1.5), y); g.stroke();
      }
    }
    for (const h of farm.houses) { box(h.area, '#ef967b', 1.5); strokeBox(h.area, '#bd644a', Math.max(0.6, 0.6 * S), 1.5); }
    for (const r of farm.reserves) { box(r.area, '#d7ebc0', 2); }
  }

  // Racing World: green park campus, boulevard, pit buildings & crisp rounded asphalt circuit tracks
  if (map.racing) {
    const rc = map.racing;
    box(rc.bounds, '#b8d7c6', 8);
    strokeBox(rc.bounds, '#7ea391', Math.max(1, 1.2 * S), 8);
    box(rc.boulevard, ROAD);
    box(rc.parking, '#d5dee6', 2);
    for (const t of rc.tracks) {
      box(t, '#4e5d6c', 12);
      const inset: Rect = { x0: t.x0 + 7, z0: t.z0 + 7, x1: t.x1 - 7, z1: t.z1 - 7 };
      if (inset.x1 > inset.x0 && inset.z1 > inset.z0) {
        box(inset, '#8cc884', 8);
        g.save();
        g.strokeStyle = 'rgba(255,255,255,0.6)';
        g.lineWidth = Math.max(1, 1.1 * S);
        g.setLineDash([5 * S, 5 * S]);
        strokeBox({ x0: t.x0 + 3.5, z0: t.z0 + 3.5, x1: t.x1 - 3.5, z1: t.z1 - 3.5 }, 'rgba(255,255,255,0.6)', Math.max(0.9, 1 * S), 10);
        g.restore();
      }
    }
    for (const h of rc.houses) { box(h.area, '#f0715f', 2); strokeBox(h.area, '#b84839', Math.max(0.7, 0.6 * S), 2); }
  }

  // Sports Ground: realistic mini football pitches with crisp white turf markings
  if (map.sports) {
    const sp = map.sports;
    box(sp.bounds, '#a2d989', 5);
    strokeBox(sp.bounds, '#6da859', Math.max(0.8, 0.8 * S), 5);
    box(sp.parking, '#dce3e8', 2);
    for (const [cx, cz] of sp.pitches) {
      const pitch: Rect = { x0: cx - PITCH.Length / 2, z0: cz - PITCH.Width / 2, x1: cx + PITCH.Length / 2, z1: cz + PITCH.Width / 2 };
      box(pitch, '#5bb04f', 1.5);
      // Alternating mowing stripes
      g.fillStyle = 'rgba(255,255,255,0.09)';
      for (let i = 0; i < 4; i += 2) {
        const sw = PITCH.Length / 4;
        g.fillRect(px(pitch.x0 + i * sw), pz(pitch.z0), sw * S, PITCH.Width * S);
      }
      g.strokeStyle = 'rgba(255,255,255,0.92)';
      g.lineWidth = Math.max(0.8, 0.65 * S);
      strokeBox(pitch, 'rgba(255,255,255,0.92)', Math.max(0.8, 0.65 * S));
      g.beginPath(); g.moveTo(px(cx), pz(pitch.z0)); g.lineTo(px(cx), pz(pitch.z1)); g.stroke();
      g.beginPath(); g.arc(px(cx), pz(cz), PITCH.Circle * S, 0, Math.PI * 2); g.stroke();
    }
    for (const st of sp.stands) box(st, '#d7dee4', 1);
  }

  // Petrol station & bus terminal
  if (map.petrol) {
    box(map.petrol.bounds, '#e7ece8', 3);
    box(map.petrol.roof, '#e87e42', 2);
    strokeBox(map.petrol.roof, '#b8531f', Math.max(0.8, 0.8 * S), 2);
  }
  if (map.bus) {
    box(map.bus.hall, '#47a99d', 3);
    strokeBox(map.bus.hall, '#287a70', Math.max(0.8, 0.8 * S), 3);
  }

  // City Park: rounded jogging loop, badminton courts with white lines, pond & wooden bridge
  if (map.park) {
    const pk = map.park;
    box(pk.bounds, '#b8e3a1', 6);
    strokeBox(pk.track, '#f0be94', Math.max(2, PARK.track * 2 * S), PARK.corner);
    strokeBox(pk.track, '#d89b6e', Math.max(0.7, 0.5 * S), PARK.corner);
    box(pk.courtGround, '#58b482', 2);
    for (const [cx, cz] of pk.courts) {
      const cr: Rect = { x0: cx - PARK.courtX, z0: cz - PARK.courtZ, x1: cx + PARK.courtX, z1: cz + PARK.courtZ };
      box(cr, '#3c9870', 0.5);
      strokeBox(cr, 'rgba(255,255,255,0.9)', Math.max(0.7, 0.45 * S));
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = Math.max(0.7, 0.45 * S);
      g.beginPath(); g.moveTo(px(cr.x0), pz(cz)); g.lineTo(px(cr.x1), pz(cz)); g.stroke();
    }
    g.beginPath(); g.ellipse(px(pk.pond[0]), pz(pk.pond[1]), (pk.pond[2] + 1.5) * S, (pk.pond[3] + 1.5) * S, 0, 0, Math.PI * 2);
    g.fillStyle = BANK; g.fill();
    g.beginPath(); g.ellipse(px(pk.pond[0]), pz(pk.pond[1]), pk.pond[2] * S, pk.pond[3] * S, 0, 0, Math.PI * 2);
    g.fillStyle = WATER_DEEP; g.fill();
    box(pk.bridge, WOOD, 0.5);
    strokeBox(pk.bridge, WOOD_EDGE, Math.max(0.6, 0.5 * S), 0.5);
  }

  return { base, px, pz };
}

/** Checks roof ridge styles cleanly. */
const isHouseStyle = (style: string) => style === 'house' || style === 'cottage';

/** Sand from the edge of the town down to the sea, with smooth shallow bands and white foam. */
function coast({ map }: Game, g: CanvasRenderingContext2D, base: HTMLCanvasElement, px: (x: number) => number, pz: (z: number) => number) {
  const sea = map.sea!, top = pz(builtArea(map).z1), { x0, x1 } = mapped(map);
  g.fillStyle = SAND;
  g.fillRect(0, top, base.width, base.height - top);
  for (const [far, c] of [[0, FOAM], [2.5, WATER_SHALLOW], [11, WATER_MID], [32, WATER_DEEP]] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, base.height);
    for (let x = x0 - MARGIN; x <= x1 + MARGIN; x += 12) g.lineTo(px(x), pz(shoreline(sea, x) + far));
    g.lineTo(base.width, base.height);
    g.fill();
  }
}
