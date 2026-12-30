import type { CameraMode } from '../game/camera';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Going } from '../game/autopilot';
import type { Spot } from '../game/route';
import type { Place } from '../nav/places';
import { NavStrip, PlaceInfo } from './nav';
import { drawCity, GRASS, mapped } from './cityplan';
import { SIGHTS, spotsOf } from './sights';

/** A place the player is being shown the way to. */
export interface Target { label: string; position: { x: number; z: number }; /** Its entrance and the stop of the taxis, once they are known. */ place?: Place | null; /** The number of the place, where it is known. */ id?: string; /** Exactly this spot, such as a parked car, and not the door of the house beside it. */ exact?: boolean }
/** The door or gate that is meant, for the way finder and for taxis alike: never the middle of a plot. */
export function resolveTarget(game: Game, t: Target): Target { if (t.exact) return { ...t, place: null }; const place = game.places.find(t.id) ?? game.places.at(t.position.x, t.position.z); return place ? { ...t, position: place.entrance, place } : { ...t, place: null }; }

const MIN_ZOOM = 0.18, MAX_ZOOM = 3.2, ROUTE_COLOR = '#f25c24', ME_ARROW = '#1a73e8';

/** Draws a crisp small GPS navigation arrow pointing strictly along `angle` (0 = up / -Z). */
function drawPlayerArrow(o: CanvasRenderingContext2D, x: number, z: number, angle: number, size: number, withCone = true) {
  o.save();
  o.translate(x, z);
  o.rotate(angle);
  if (withCone) {
    const grad = o.createRadialGradient(0, 0, size * 0.15, 0, 0, size * 3.1);
    grad.addColorStop(0, 'rgba(26, 115, 232, 0.30)');
    grad.addColorStop(1, 'rgba(26, 115, 232, 0)');
    o.fillStyle = grad;
    o.beginPath();
    o.moveTo(0, 0);
    o.arc(0, 0, size * 3.1, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
    o.closePath();
    o.fill();
  }
  // Subtle shadow so the small arrow lifts cleanly off white roads & bright roofs
  o.save();
  o.translate(0, 1.3);
  o.beginPath();
  o.moveTo(0, -size);
  o.lineTo(size * 0.72, size * 0.78);
  o.lineTo(0, size * 0.38);
  o.lineTo(-size * 0.72, size * 0.78);
  o.closePath();
  o.fillStyle = 'rgba(18, 42, 74, 0.28)';
  o.fill();
  o.restore();

  // Sharp notched navigation arrowhead with clean white halo
  o.beginPath();
  o.moveTo(0, -size);
  o.lineTo(size * 0.72, size * 0.78);
  o.lineTo(0, size * 0.38);
  o.lineTo(-size * 0.72, size * 0.78);
  o.closePath();
  o.fillStyle = ME_ARROW;
  o.fill();
  o.lineWidth = Math.max(1.5, size * 0.22);
  o.lineJoin = 'round';
  o.strokeStyle = '#ffffff';
  o.stroke();
  o.restore();
}

/** Draws a solid Google-Maps-style route line with white casing and directional chevrons. */
function drawRouteLine(
  o: CanvasRenderingContext2D,
  way: readonly Spot[],
  toX: (x: number) => number,
  toZ: (z: number) => number,
  width: number,
  arrowGap: number
) {
  if (way.length < 2) return;
  const trace = () => {
    o.beginPath();
    o.moveTo(toX(way[0].x), toZ(way[0].z));
    for (let i = 1; i < way.length; i++) o.lineTo(toX(way[i].x), toZ(way[i].z));
  };
  o.save();
  o.lineCap = 'round';
  o.lineJoin = 'round';
  trace();
  o.strokeStyle = '#ffffff';
  o.lineWidth = width + 4;
  o.stroke();
  trace();
  o.strokeStyle = ROUTE_COLOR;
  o.lineWidth = width;
  o.stroke();

  if (arrowGap > 0) {
    o.strokeStyle = 'rgba(255,255,255,0.92)';
    o.lineWidth = Math.max(1.6, width * 0.28);
    let carry = arrowGap * 0.55;
    for (let i = 1; i < way.length; i++) {
      const x0 = toX(way[i - 1].x), z0 = toZ(way[i - 1].z);
      const x1 = toX(way[i].x), z1 = toZ(way[i].z);
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 1) continue;
      const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      let d = carry;
      while (d < len - arrowGap * 0.25) {
        const ax = x0 + ux * d, az = z0 + uz * d;
        const size = Math.max(3.4, width * 0.58);
        o.beginPath();
        o.moveTo(ax - ux * size - uz * size * 0.85, az - uz * size + ux * size * 0.85);
        o.lineTo(ax + ux * size * 0.55, az + uz * size * 0.55);
        o.lineTo(ax - ux * size + uz * size * 0.85, az - uz * size - ux * size * 0.85);
        o.stroke();
        d += arrowGap;
      }
      carry = Math.max(0, d - len);
    }
  }
  o.restore();
}

/** Draws a crisp teardrop destination pin with ground shadow. */
function drawGoalPin(o: CanvasRenderingContext2D, x: number, z: number, r: number) {
  o.save();
  o.translate(x, z);
  o.fillStyle = 'rgba(24, 36, 48, 0.22)';
  o.beginPath(); o.ellipse(0, 1, r * 0.55, r * 0.24, 0, 0, Math.PI * 2); o.fill();
  o.beginPath();
  o.moveTo(0, 0);
  o.bezierCurveTo(-r * 1.05, -r * 0.88, -r * 1.05, -r * 2.05, 0, -r * 2.15);
  o.bezierCurveTo(r * 1.05, -r * 2.05, r * 1.05, -r * 0.88, 0, 0);
  o.closePath();
  o.fillStyle = ROUTE_COLOR;
  o.fill();
  o.lineWidth = 2;
  o.strokeStyle = '#ffffff';
  o.stroke();
  o.beginPath();
  o.arc(0, -r * 1.32, r * 0.38, 0, Math.PI * 2);
  o.fillStyle = '#ffffff';
  o.fill();
  o.restore();
}

/** Draws crisp white-haloed Vietnamese map labels for readability without clutter. */
function drawHaloText(o: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, fill: string, halo = 3.5) {
  o.font = font;
  o.textAlign = 'center';
  o.textBaseline = 'middle';
  o.lineJoin = 'round';
  o.lineWidth = halo;
  o.strokeStyle = 'rgba(255,255,255,0.92)';
  o.strokeText(text, x, y);
  o.fillStyle = fill;
  o.fillText(text, x, y);
}

/** Picks a human-friendly metric scale bar length (in metres) for the current zoom. */
function niceScale(pxPerMetre: number) {
  const candidates = [20, 50, 100, 200, 300, 500];
  return candidates.find(m => m * pxPerMetre >= 46 && m * pxPerMetre <= 120) ?? (pxPerMetre > 1.5 ? 20 : 500);
}

/** The city from above, HiDPI-rendered with zone labels, scale bar, recenter button & crisp small player arrow. */
export function CityMap({ game, target, onPick, onSpot }: { game: Game; target: Target | null; onPick: (parcelId: string) => void; onSpot: (t: Target) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: 0, z: 0, scale: 0.65 });
  const [only, setOnly] = useState('');
  const [scaleMetres, setScaleMetres] = useState(100);
  const [scalePx, setScalePx] = useState(65);
  const shown = useRef(only);
  shown.current = only;
  const targetRef = useRef(target);
  targetRef.current = target;

  // Frame player on open, or player + target when navigating.
  useEffect(() => {
    if (target) {
      view.current.x = (game.player.x + target.position.x) / 2;
      view.current.z = (game.player.z + target.position.z) / 2;
      const dist = Math.hypot(target.position.x - game.player.x, target.position.z - game.player.z);
      view.current.scale = Math.min(1.6, Math.max(MIN_ZOOM, 380 / Math.max(dist, 80)));
    } else {
      view.current.x = game.player.x;
      view.current.z = game.player.z;
    }
  }, [target?.position.x, target?.position.z]);

  useEffect(() => {
    const c = canvas.current!;
    const o = c.getContext('2d')!;
    const S = 0.85;
    const { base, px, pz } = drawCity(game, S);
    const home = game.map.lots.find(l => l.parcelId === game.home);
    const sights = SIGHTS.flatMap(s => spotsOf(game.map, s).map(q => ({ ...q, s })));
    const shapes = new Map(SIGHTS.map(s => [s.id, new Path2D(s.icon)]));

    // Major area labels drawn cleanly over the map canvas (immune to image blur).
    const areaLabels: { text: string; x: number; z: number; color: string; minScale: number; size: number; yOff?: number }[] = [
      ...game.map.wards.map(w => ({
        text: w.name,
        x: (w.bounds.x0 + w.bounds.x1) / 2,
        z: (w.bounds.z0 + w.bounds.z1) / 2,
        color: '#2c4a60',
        minScale: 0.16,
        size: 12
      })),
      ...(game.map.racing ? [{ text: 'Khu đua xe', x: (game.map.racing.bounds.x0 + game.map.racing.bounds.x1) / 2, z: game.map.racing.bounds.z0 - 10, color: '#9c2c20', minScale: 0.16, size: 12 }] : []),
      ...(game.map.sports ? [{ text: 'Sân bóng', x: (game.map.sports.bounds.x0 + game.map.sports.bounds.x1) / 2, z: game.map.sports.bounds.z0 - 10, color: '#276624', minScale: 0.16, size: 12 }] : []),
      ...(game.map.farm ? [{ text: 'Nông trại', x: (game.map.farm.bounds.x0 + game.map.farm.bounds.x1) / 2, z: game.map.farm.bounds.z0 - 10, color: '#3b6a21', minScale: 0.16, size: 12 }] : []),
      ...(game.map.park ? [{ text: 'Công viên', x: (game.map.park.bounds.x0 + game.map.park.bounds.x1) / 2, z: (game.map.park.bounds.z0 + game.map.park.bounds.z1) / 2, color: '#2b6b33', minScale: 0.25, size: 11, yOff: 22 }] : []),
      ...(game.map.petrol ? [{ text: 'Trạm xăng', x: (game.map.petrol.bounds.x0 + game.map.petrol.bounds.x1) / 2, z: (game.map.petrol.bounds.z0 + game.map.petrol.bounds.z1) / 2, color: '#994717', minScale: 0.45, size: 10.5, yOff: 22 }] : []),
      ...(game.map.bus ? [{ text: 'Bến xe buýt', x: (game.map.bus.hall.x0 + game.map.bus.hall.x1) / 2, z: (game.map.bus.hall.z0 + game.map.bus.hall.z1) / 2, color: '#1b6d62', minScale: 0.4, size: 10.5, yOff: 22 }] : []),
    ];

    // Keep backing store matched to CSS size * DPR for razor-sharp rendering on mobile & desktop.
    let cssW = 600, cssH = 440, dpr = 1;
    const syncSize = () => {
      const r = c.getBoundingClientRect();
      cssW = Math.max(200, Math.round(r.width || 600));
      cssH = Math.max(200, Math.round(r.height || 440));
      dpr = Math.min(2, Math.max(1, devicePixelRatio || 1));
      const bw = Math.round(cssW * dpr), bh = Math.round(cssH * dpr);
      if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(c);

    const drawDot = (x: number, z: number, color: string, r: number) => {
      const v = view.current;
      const cx = (x - v.x) * v.scale, cy = (z - v.z) * v.scale;
      o.save();
      o.fillStyle = 'rgba(20,40,60,0.22)';
      o.beginPath(); o.arc(cx, cy + 1.2, r, 0, Math.PI * 2); o.fill();
      o.beginPath(); o.arc(cx, cy, r, 0, Math.PI * 2);
      o.fillStyle = color; o.fill(); o.lineWidth = 2; o.strokeStyle = '#fff'; o.stroke();
      o.restore();
    };

    const drawSights = () => {
      const v = view.current, want = shown.current;
      for (const { s, x, z } of sights) {
        if (want ? s.id !== want : v.scale < 0.5) continue;
        const r = want ? 12.5 : 9.5, cx = (x - v.x) * v.scale, cy = (z - v.z) * v.scale;
        if (Math.abs(cx) > cssW / 2 + r + 24 || Math.abs(cy) > cssH / 2 + r + 24) continue;
        o.save();
        o.fillStyle = 'rgba(20,40,60,0.2)';
        o.beginPath(); o.arc(cx, cy + 1.4, r, 0, Math.PI * 2); o.fill();
        o.beginPath(); o.arc(cx, cy, r, 0, Math.PI * 2);
        o.fillStyle = s.color; o.fill(); o.lineWidth = 2; o.strokeStyle = '#fff'; o.stroke();
        o.translate(cx - r * 0.62, cy - r * 0.62);
        o.scale((r * 1.24) / 24, (r * 1.24) / 24);
        o.strokeStyle = '#fff'; o.lineWidth = 2.4; o.lineCap = o.lineJoin = 'round';
        o.stroke(shapes.get(s.id)!);
        o.restore();
        if (want && v.scale >= 0.35) drawHaloText(o, s.name, cx, cy + r + 9, '600 10.5px "Be Vietnam Pro", sans-serif', '#1b384c', 3);
      }
    };

    const limits = mapped(game.map);
    const keep = (p: number, a: number, b: number, half: number) => (b - a < half * 2 ? (a + b) / 2 : Math.min(b - half, Math.max(a + half, p)));
    let lastScale = 0;

    const draw = () => {
      const v = view.current, k = v.scale / S;
      v.x = keep(v.x, limits.x0 - 40, limits.x1 + 40, cssW / 2 / v.scale);
      v.z = keep(v.z, limits.z0 - 40, limits.z1 + 40, cssH / 2 / v.scale);

      o.setTransform(dpr, 0, 0, dpr, 0, 0);
      o.fillStyle = GRASS;
      o.fillRect(0, 0, cssW, cssH);
      o.translate(cssW / 2, cssH / 2);
      o.drawImage(base, -px(v.x) * k, -pz(v.z) * k, base.width * k, base.height * k);

      // Major district & zone labels (hidden when filtering or colliding with nearby pins)
      if (!shown.current) {
        const pxMe = (game.player.x - v.x) * v.scale, pyMe = (game.player.z - v.z) * v.scale;
        for (const lb of areaLabels) {
          if (v.scale < lb.minScale) continue;
          const lx = (lb.x - v.x) * v.scale, ly = (lb.z - v.z) * v.scale + (lb.yOff ?? 0);
          if (Math.abs(lx) > cssW / 2 + 60 || Math.abs(ly) > cssH / 2 + 24) continue;
          if (!lb.yOff && Math.hypot(lx - pxMe, ly - pyMe) < 26) continue;
          if (!lb.yOff && v.scale >= 0.5 && sights.some(q => Math.hypot((q.x - v.x) * v.scale - lx, (q.z - v.z) * v.scale - ly) < 26)) continue;
          drawHaloText(o, lb.text, lx, ly, `700 ${lb.size}px "Be Vietnam Pro", sans-serif`, lb.color, 3.6);
        }
      }

      drawSights();

      const t = targetRef.current;
      if (t) {
        const nav = game.navigator, pts = nav?.ahead ?? [];
        drawRouteLine(o, pts, x => (x - v.x) * v.scale, z => (z - v.z) * v.scale, 5.5, 34);
        for (const q of nav?.way?.turns ?? []) {
          if (q.kind !== 'arrive' && q.at > nav!.progress) {
            o.beginPath(); o.arc((q.x - v.x) * v.scale, (q.z - v.z) * v.scale, 3.5, 0, Math.PI * 2);
            o.fillStyle = '#fff'; o.fill(); o.lineWidth = 2; o.strokeStyle = ROUTE_COLOR; o.stroke();
          }
        }
        const d = t.place?.drop;
        if (d && Math.hypot(d.x - t.position.x, d.z - t.position.z) * v.scale > 13) drawDot(d.x, d.z, '#2fb076', 5);
      }

      if (home) drawDot((home.bounds.x0 + home.bounds.x1) / 2, (home.bounds.z0 + home.bounds.z1) / 2, '#4ea04b', 6.5);
      if (game.parked && !game.car) drawDot(game.parked.x, game.parked.z, '#2c8cb5', 5.5);
      for (const peer of game.nearbyPlayers) drawDot(peer.x, peer.z, '#629f7a', 4.5);
      if (t) drawGoalPin(o, (t.position.x - v.x) * v.scale, (t.position.z - v.z) * v.scale, 9.5);

      // Small sleek directional arrow for the player's current position & heading
      drawPlayerArrow(o, (game.player.x - v.x) * v.scale, (game.player.z - v.z) * v.scale, -game.player.yaw + Math.PI, 8, true);

      if (Math.abs(v.scale - lastScale) > 0.005) {
        lastScale = v.scale;
        const m = niceScale(v.scale);
        setScaleMetres(m);
        setScalePx(Math.round(m * v.scale));
      }
    };
    draw();
    const timer = setInterval(draw, 80);
    return () => { clearInterval(timer); ro.disconnect(); };
  }, [game]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: boolean; pinched: boolean; startX: number; startY: number; lastDist: number; lastMidX: number; lastMidY: number }>({
    moved: false, pinched: false, startX: 0, startY: 0, lastDist: 0, lastMidX: 0, lastMidY: 0
  });
  const lastTap = useRef(0);

  const zoomAt = (clientX: number, clientY: number, factor: number) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    const worldX = view.current.x + (clientX - r.left - r.width / 2) / view.current.scale;
    const worldZ = view.current.z + (clientY - r.top - r.height / 2) / view.current.scale;
    const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.current.scale * factor));
    view.current.scale = nextScale;
    view.current.x = worldX - (clientX - r.left - r.width / 2) / nextScale;
    view.current.z = worldZ - (clientY - r.top - r.height / 2) / nextScale;
  };

  const recenter = () => {
    view.current.x = game.player.x;
    view.current.z = game.player.z;
    view.current.scale = Math.max(0.7, view.current.scale);
  };

  const look = (id: string) => {
    const next = only === id ? '' : id;
    setOnly(next);
    const s = SIGHTS.find(q => q.id === next), me = game.player;
    if (!s) return;
    let best: { x: number; z: number } | null = null, far = Infinity;
    for (const { x, z } of spotsOf(game.map, s)) {
      const d = Math.hypot(x - me.x, z - me.z);
      if (d < far) { far = d; best = { x, z }; }
    }
    if (best) {
      view.current.x = (best.x + me.x) / 2;
      view.current.z = (best.z + me.z) / 2;
      view.current.scale = Math.min(1.4, Math.max(MIN_ZOOM, 340 / Math.max(far, 1)));
    }
  };

  return (
    <div class="city-map">
      <div class="sights" role="group" aria-label="Tìm nơi cần đến">
        {SIGHTS.filter(s => spotsOf(game.map, s).length).map(s => (
          <button key={s.id} aria-pressed={only === s.id} style={{ '--sight': s.color }} onClick={() => look(s.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={s.icon} /></svg>
            {s.name}
          </button>
        ))}
      </div>
      <div class="ground">
        <canvas
          ref={canvas}
          aria-label="Bản đồ thành phố — kéo để di chuyển, chụm hoặc lăn chuột để phóng to/thu nhỏ"
          onWheel={e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0016)); }}
          onDblClick={e => { zoomAt(e.clientX, e.clientY, view.current.scale >= 2.2 ? 0.45 : 1.7); }}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const pts = [...pointers.current.values()];
            if (pts.length === 1) {
              gesture.current = { moved: false, pinched: false, startX: e.clientX, startY: e.clientY, lastDist: 0, lastMidX: e.clientX, lastMidY: e.clientY };
            } else if (pts.length === 2) {
              gesture.current.pinched = true;
              gesture.current.moved = true;
              gesture.current.lastDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
              gesture.current.lastMidX = (pts[0].x + pts[1].x) / 2;
              gesture.current.lastMidY = (pts[0].y + pts[1].y) / 2;
            }
          }}
          onPointerMove={e => {
            if (!pointers.current.has(e.pointerId)) return;
            const prev = pointers.current.get(e.pointerId)!;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const pts = [...pointers.current.values()];
            if (pts.length >= 2) {
              const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
              const midX = (pts[0].x + pts[1].x) / 2;
              const midY = (pts[0].y + pts[1].y) / 2;
              const g = gesture.current;
              view.current.x -= (midX - g.lastMidX) / view.current.scale;
              view.current.z -= (midY - g.lastMidY) / view.current.scale;
              if (g.lastDist > 6 && dist > 6) zoomAt(midX, midY, dist / g.lastDist);
              g.lastDist = dist; g.lastMidX = midX; g.lastMidY = midY; g.pinched = true; g.moved = true;
              return;
            }
            const g = gesture.current;
            if (g.pinched) return;
            if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < 5) return;
            view.current.x -= (e.clientX - prev.x) / view.current.scale;
            view.current.z -= (e.clientY - prev.y) / view.current.scale;
            g.moved = true;
          }}
          onPointerUp={e => {
            const wasSingleTap = pointers.current.size === 1 && !gesture.current.moved && !gesture.current.pinched;
            pointers.current.delete(e.pointerId);
            if (pointers.current.size === 1) {
              const left = [...pointers.current.values()][0];
              gesture.current.lastMidX = left.x; gesture.current.lastMidY = left.y;
              gesture.current.lastDist = 0;
            }
            if (!wasSingleTap) return;
            const now = performance.now();
            if (e.pointerType === 'touch' && now - lastTap.current < 280) {
              zoomAt(e.clientX, e.clientY, view.current.scale >= 2.2 ? 0.45 : 1.7);
              lastTap.current = 0;
              return;
            }
            lastTap.current = now;
            const r = e.currentTarget.getBoundingClientRect();
            const x = view.current.x + (e.clientX - r.left - r.width / 2) / view.current.scale;
            const z = view.current.z + (e.clientY - r.top - r.height / 2) / view.current.scale;
            const pier = game.map.piers?.find(b => Math.hypot(b.x - x, b.z - z) < 18 / view.current.scale);
            if (pier) { onSpot({ label: pier.name, position: { x: pier.x, z: pier.z } }); return; }
            const lot = game.map.lots.find(l => x >= l.bounds.x0 && x < l.bounds.x1 && z >= l.bounds.z0 && z < l.bounds.z1);
            if (lot) onPick(lot.parcelId);
          }}
          onPointerCancel={e => { pointers.current.delete(e.pointerId); }}
        />
        <span class="map-north" aria-hidden="true">B</span>
        <div class="map-scale" aria-hidden="true"><i style={{ width: `${scalePx}px` }} /><span>{scaleMetres} m</span></div>
        <button type="button" class="map-locate" aria-label="Về vị trí của tôi" title="Về vị trí của tôi" onClick={recenter}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l7 19-7-4-7 4z" /></svg>
        </button>
      </div>
      <p class="legend">
        <span class="lg-item"><svg class="lg-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2l6 15-6-3.2L4 17z" /></svg>Bạn</span>
        {game.home && <span class="lg-item"><i class="home" />Nhà bạn</span>}
        {game.parked && <span class="lg-item"><i class="car" />Xe</span>}
        {target && <span class="lg-item"><i class="goal" />Lối vào</span>}
        {target?.place && <span class="lg-item"><i class="drop" />Taxi dừng</span>}
      </p>
      {target && <PlaceInfo game={game} target={target} />}
    </div>
  );
}

/** Walking there without steering: to be started, or to be stopped. */
export function Walk({ game, target }: { game: Game; target: Target | null }) {
  const [going, setGoing] = useState<Going | null>(null), [blocked, setBlocked] = useState(!!game.room || !!game.car);
  useEffect(() => { const look = () => setBlocked(!!game.room || !!game.car), off = [game.on('going', setGoing), game.on('room', look), game.on('car', look)]; return () => off.forEach(f => f()); }, []);
  if (going) return <button class="auto" aria-pressed="true" onClick={() => game.stopWalking()}>Dừng ({going.left} m)</button>;
  return target && !blocked ? <button class="auto" onClick={() => game.walkTo(target.position, target.label)}>Tự đi</button> : null;
}

export function Minimap({ game, target, online, homes, onClear, onOpen }: { /** Click/tap opens the large map on both desktop and mobile. */ onOpen: () => void; homes: number; game: Game; target: Target | null; online: number; onClear: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), [lens, setLens] = useState(false), [view, setView] = useState<CameraMode>('follow'), [mini, setMini] = useState(false), [big, setBig] = useState(false), mobile = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
  useEffect(() => game.on('view', setView), []);
  useEffect(() => {
    if (mini) return;
    const S = 1, { base, px, pz } = drawCity(game, S);
    const home = game.map.lots.find(l => l.parcelId === game.home);
    const LM_COLORS: Record<string, string> = { hospital: '#50a9a3', park: '#58b482', mall: '#e07a9c', school: '#e6be41', restaurant: '#e07b42', hotel: '#c77aa4', police: '#5579b8', casino: '#9b6ba8', bank: '#3b6ca3', garage: '#2b7a85', pet_center: '#cf7d46', bar: '#1f8a68' };
    const landmarks = [
      ...game.map.lots.filter(l => l.kind in LM_COLORS && (l.building || l.kind === 'park')).map(l => {
        const b = l.building?.footprint ?? l.bounds;
        return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, c: LM_COLORS[l.kind] };
      }),
      ...(game.map.racing ? [{ x: (game.map.racing.bounds.x0 + game.map.racing.bounds.x1) / 2, z: (game.map.racing.bounds.z0 + game.map.racing.bounds.z1) / 2, c: '#d04638' }] : []),
      ...(game.map.sports ? [{ x: (game.map.sports.bounds.x0 + game.map.sports.bounds.x1) / 2, z: (game.map.sports.bounds.z0 + game.map.sports.bounds.z1) / 2, c: '#48a443' }] : []),
      ...(game.map.petrol ? [{ x: (game.map.petrol.bounds.x0 + game.map.petrol.bounds.x1) / 2, z: (game.map.petrol.bounds.z0 + game.map.petrol.bounds.z1) / 2, c: '#e07736' }] : []),
      ...(game.map.bus ? [{ x: (game.map.bus.hall.x0 + game.map.bus.hall.x1) / 2, z: (game.map.bus.hall.z0 + game.map.bus.hall.z1) / 2, c: '#2d9d8f' }] : [])
    ];
    let lastKey = '';
    const draw = () => {
      const c = canvas.current; if (!c) return;
      const p = game.player, car = game.car ? null : game.parked, aheadLen = game.navigator?.ahead?.length ?? 0;
      const key = `${Math.round(p.x * 2)}:${Math.round(p.z * 2)}:${Math.round(game.heading * 50)}:${Math.round(p.yaw * 50)}:${game.nearbyPlayers.length}:${car ? `${Math.round(car.x)}:${Math.round(car.z)}` : ''}:${target ? `${Math.round(target.position.x)}:${Math.round(target.position.z)}` : ''}:${aheadLen}:${big ? 1 : 0}`;
      if (key === lastKey) return;
      lastKey = key;
      const o = c.getContext('2d')!, W = c.width, zoom = big ? 0.78 : 0.96, k = zoom / S;
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.fillStyle = GRASS;
      o.fillRect(0, 0, W, W);
      o.save();
      o.beginPath(); o.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); o.clip();
      o.translate(W / 2, W / 2);
      o.rotate(game.heading);
      o.scale(k, k);
      o.translate(-px(p.x), -pz(p.z));
      o.drawImage(base, 0, 0);
      o.restore();

      o.save();
      o.beginPath(); o.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); o.clip();
      o.setTransform(1, 0, 0, 1, W / 2, W / 2);
      o.rotate(game.heading);

      for (const m of landmarks) {
        const mx = (m.x - p.x) * zoom, mz = (m.z - p.z) * zoom;
        if (Math.hypot(mx, mz) > W / 2 - 4) continue;
        o.fillStyle = m.c; o.strokeStyle = '#fff'; o.lineWidth = 1.6;
        o.beginPath(); o.arc(mx, mz, 3.8, 0, Math.PI * 2); o.fill(); o.stroke();
      }

      if (target) {
        drawRouteLine(o, game.navigator?.ahead ?? [], x => (x - p.x) * zoom, z => (z - p.z) * zoom, 5, 28);
      }

      if (home) {
        const hx = ((home.bounds.x0 + home.bounds.x1) / 2 - p.x) * zoom, hz = ((home.bounds.z0 + home.bounds.z1) / 2 - p.z) * zoom;
        if (Math.hypot(hx, hz) < W / 2 - 6) {
          o.fillStyle = '#4ea04b'; o.strokeStyle = '#fff'; o.lineWidth = 2;
          o.beginPath(); o.arc(hx, hz, 5.5, 0, Math.PI * 2); o.fill(); o.stroke();
        }
      }

      if (car) {
        o.fillStyle = '#2c8cb5'; o.strokeStyle = '#fff'; o.lineWidth = 1.8;
        o.beginPath(); o.roundRect((car.x - p.x) * zoom - 4.5, (car.z - p.z) * zoom - 4.5, 9, 9, 2.8); o.fill(); o.stroke();
      }

      for (const peer of game.nearbyPlayers) {
        const dx = (peer.x - p.x) * zoom, dz = (peer.z - p.z) * zoom;
        if (Math.hypot(dx, dz) > W / 2 - 6) continue;
        o.fillStyle = '#629f7a'; o.strokeStyle = '#fff'; o.lineWidth = 1.6;
        o.beginPath(); o.arc(dx, dz, 4, 0, Math.PI * 2); o.fill(); o.stroke();
      }
      o.restore();

      // Subtle inner compass ring gloss
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      o.lineWidth = 3;
      o.beginPath(); o.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); o.stroke();

      o.setTransform(1, 0, 0, 1, W / 2, W / 2);
      o.rotate(game.heading);
      if (target) {
        const dx = (target.position.x - p.x) * zoom, dz = (target.position.z - p.z) * zoom;
        const l = Math.hypot(dx, dz), m = W / 2 - 12;
        if (l > m) {
          const ang = Math.atan2(dz, dx);
          o.save();
          o.translate(Math.cos(ang) * m, Math.sin(ang) * m);
          o.rotate(ang);
          o.beginPath(); o.moveTo(8, 0); o.lineTo(-5.5, -5.5); o.lineTo(-2.5, 0); o.lineTo(-5.5, 5.5); o.closePath();
          o.fillStyle = ROUTE_COLOR; o.fill(); o.lineWidth = 1.8; o.strokeStyle = '#fff'; o.stroke();
          o.restore();
        } else {
          drawGoalPin(o, dx, dz, 7);
        }
      }
      // Small sleek cobalt directional arrow showing exact player heading
      drawPlayerArrow(o, 0, 0, -p.yaw + Math.PI, big ? 8.5 : 7.5, true);
    };
    draw();
    const timer = setInterval(draw, 80);
    return () => clearInterval(timer);
  }, [target, homes, mini, big]);

  if (mini) {
    return (
      <div class="map mini">
        <div class="radar-mini-pill">
          <button type="button" class="radar-mini-open" aria-label="Mở bản đồ lớn (M)" onClick={onOpen}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5 3.5 7v13L9 17.5l6 2.5 5.5-2.5v-13L15 7zM9 4.5v13M15 7v13" /></svg>
            <span>Bản đồ</span>
          </button>
          <button type="button" class="radar-mini-expand" aria-label="Hiện minimap" title="Hiện minimap" onClick={() => setMini(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" /></svg>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class={`map${big ? ' is-big' : ''}`}>
      <div class="radar-wrap">
        <button type="button" class="radar" aria-label="Mở bản đồ lớn (M)" title="Nhấn để mở bản đồ lớn (M)" onClick={onOpen}>
          <canvas ref={canvas} width={big ? 288 : 228} height={big ? 288 : 228} />
          <span class="radar-north" aria-hidden="true">B</span>
          <span class="radar-open-hint" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" /></svg></span>
        </button>
        <button type="button" class="radar-size" aria-label={mobile ? 'Thu gọn minimap' : big ? 'Thu gọn minimap' : 'Phóng to minimap'} title={mobile ? 'Thu gọn minimap' : big ? 'Thu gọn minimap' : 'Phóng to minimap'} onClick={e => { e.stopPropagation(); if (mobile) setMini(true); else if (!big) setBig(true); else { setBig(false); setMini(true); } }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={big || mobile ? 'M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6' : 'M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6'} /></svg>
        </button>
      </div>
      <div class="under">
        <button class="lens-open" aria-expanded={lens} onClick={() => setLens(!lens)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8" /></svg>Góc nhìn</button>
        <small>{online} người chơi</small>
      </div>
      {lens && <div class="lens-menu" role="group" aria-label="Góc nhìn">{([['Mặt', 0.75], ['Người', 4.2], ['Phố', 45], ['Toàn cảnh', 1500]] as const).map(([n, far]) => <button key={n} onClick={() => game.zoomTo(far)}>{n}</button>)}{([['eyes', 'Mắt nhìn', 'V'], ['cinema', 'Điện ảnh', 'K'], ['sky', 'Bay', 'G']] as const).map(([m, n, key]) => <button key={m} aria-pressed={view === m} onClick={() => game.watch(view === m ? 'follow' : m)}>{n}<kbd>{key}</kbd></button>)}</div>}
      {target && <p><NavStrip game={game} target={target} /><Walk game={game} target={target} /><button aria-label="Bỏ chỉ đường" onClick={onClear}>×</button></p>}
      {!target && mobile && <Walk game={game} target={null} />}
    </div>
  );
}
