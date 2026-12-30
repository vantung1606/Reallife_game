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

const MIN_ZOOM = 0.2, MAX_ZOOM = 3.2, ROUTE_COLOR = '#e2571c';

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
  // Crisp white outline so the path pops on both grass and cream roads
  trace();
  o.strokeStyle = '#ffffff';
  o.lineWidth = width + 4;
  o.stroke();
  // Solid vivid navigation line (no dots)
  trace();
  o.strokeStyle = ROUTE_COLOR;
  o.lineWidth = width;
  o.stroke();

  // White directional chevrons evenly spaced along the solid line
  if (arrowGap > 0) {
    o.strokeStyle = 'rgba(255,255,255,0.92)';
    o.lineWidth = Math.max(1.8, width * 0.3);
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
        const size = Math.max(3.6, width * 0.62);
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

/** Draws a clear teardrop destination pin at the end of the route. */
function drawGoalPin(o: CanvasRenderingContext2D, x: number, z: number, r: number) {
  o.save();
  o.translate(x, z);
  o.beginPath();
  o.moveTo(0, 0);
  o.bezierCurveTo(-r * 1.1, -r * 0.9, -r * 1.1, -r * 2.1, 0, -r * 2.2);
  o.bezierCurveTo(r * 1.1, -r * 2.1, r * 1.1, -r * 0.9, 0, 0);
  o.closePath();
  o.fillStyle = ROUTE_COLOR;
  o.fill();
  o.lineWidth = 2.2;
  o.strokeStyle = '#ffffff';
  o.stroke();
  o.beginPath();
  o.arc(0, -r * 1.35, r * 0.4, 0, Math.PI * 2);
  o.fillStyle = '#ffffff';
  o.fill();
  o.restore();
}

/** The city from above, for finding places. Pinch/wheel to zoom smoothly, drag to pan, tap a plot or pier to choose it. */
export function CityMap({ game, target, onPick, onSpot }: { game: Game; target: Target | null; onPick: (parcelId: string) => void; onSpot: (t: Target) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: 0, z: 0, scale: 0.6 });
  const [only, setOnly] = useState('');
  const shown = useRef(only);
  shown.current = only;
  const targetRef = useRef(target);
  targetRef.current = target;

  // Center on the player on open, or frame player + target nicely when a destination is active.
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
    const c = canvas.current!, o = c.getContext('2d')!, S = 0.8;
    const { base, px, pz } = drawCity(game, S);
    const home = game.map.lots.find(l => l.parcelId === game.home);
    const sights = SIGHTS.flatMap(s => spotsOf(game.map, s).map(q => ({ ...q, s })));
    const shapes = new Map(SIGHTS.map(s => [s.id, new Path2D(s.icon)]));

    const signs = () => {
      const v = view.current, want = shown.current;
      for (const { s, x, z } of sights) {
        if (want ? s.id !== want : v.scale < 0.5) continue;
        const r = want ? 13 : 10, cx = (x - v.x) * v.scale, cy = (z - v.z) * v.scale;
        if (Math.abs(cx) > c.width / 2 + r || Math.abs(cy) > c.height / 2 + r) continue;
        o.beginPath(); o.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.45);
        o.fillStyle = s.color; o.fill(); o.lineWidth = 1.5; o.strokeStyle = '#fff'; o.stroke();
        o.save(); o.translate(cx - r * 0.8, cy - r * 0.8); o.scale(r * 1.6 / 24, r * 1.6 / 24);
        o.lineWidth = 2.4; o.lineCap = o.lineJoin = 'round'; o.stroke(shapes.get(s.id)!); o.restore();
      }
    };

    const pin = (x: number, z: number, color: string, r: number) => {
      const v = view.current;
      o.beginPath(); o.arc((x - v.x) * v.scale, (z - v.z) * v.scale, r, 0, Math.PI * 2);
      o.fillStyle = color; o.fill(); o.lineWidth = 2.5; o.strokeStyle = '#fff'; o.stroke();
    };

    const limits = mapped(game.map);
    const keep = (p: number, a: number, b: number, half: number) => (b - a < half * 2 ? (a + b) / 2 : Math.min(b - half, Math.max(a + half, p)));

    const draw = () => {
      const v = view.current, k = v.scale / S;
      v.x = keep(v.x, limits.x0 - 40, limits.x1 + 40, c.width / 2 / v.scale);
      v.z = keep(v.z, limits.z0 - 40, limits.z1 + 40, c.height / 2 / v.scale);
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.fillStyle = GRASS;
      o.fillRect(0, 0, c.width, c.height);
      o.translate(c.width / 2, c.height / 2);
      o.drawImage(base, -px(v.x) * k, -pz(v.z) * k, base.width * k, base.height * k);
      signs();

      const t = targetRef.current;
      if (t) {
        const nav = game.navigator, pts = nav?.ahead ?? [];
        drawRouteLine(o, pts, x => (x - v.x) * v.scale, z => (z - v.z) * v.scale, 6.5, 34);
        for (const q of nav?.way?.turns ?? []) if (q.kind !== 'arrive' && q.at > nav!.progress) { o.beginPath(); o.arc((q.x - v.x) * v.scale, (q.z - v.z) * v.scale, 4, 0, 7); o.fillStyle = '#fff'; o.fill(); o.lineWidth = 2; o.strokeStyle = ROUTE_COLOR; o.stroke(); }
        // The stop of the taxis, where it does not lie under the pin.
        const d = t.place?.drop; if (d && Math.hypot(d.x - t.position.x, d.z - t.position.z) * v.scale > 13) pin(d.x, d.z, '#3fa877', 6);
      }

      if (home) pin((home.bounds.x0 + home.bounds.x1) / 2, (home.bounds.z0 + home.bounds.z1) / 2, '#588c62', 8);
      if (game.parked && !game.car) pin(game.parked.x, game.parked.z, '#4a89a6', 7);
      for (const peer of game.nearbyPlayers) pin(peer.x, peer.z, '#5a9978', 6);
      if (t) drawGoalPin(o, (t.position.x - v.x) * v.scale, (t.position.z - v.z) * v.scale, 10.5);
      pin(game.player.x, game.player.z, '#3b2f24', 9);
    };
    draw();
    const timer = setInterval(draw, 80);
    return () => clearInterval(timer);
  }, [game]);

  // Multi-pointer pan + pinch-to-zoom + wheel zoom (no +/- buttons!)
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: boolean; pinched: boolean; startX: number; startY: number; lastDist: number; lastMidX: number; lastMidY: number }>({
    moved: false, pinched: false, startX: 0, startY: 0, lastDist: 0, lastMidX: 0, lastMidY: 0
  });
  const lastTap = useRef(0);
  const ratio = () => canvas.current!.width / Math.max(1, canvas.current!.getBoundingClientRect().width);

  const zoomAt = (clientX: number, clientY: number, factor: number) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    const qOld = ratio() / view.current.scale;
    const worldX = view.current.x + (clientX - r.left - r.width / 2) * qOld;
    const worldZ = view.current.z + (clientY - r.top - r.height / 2) * qOld;
    const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.current.scale * factor));
    const qNew = ratio() / nextScale;
    view.current.scale = nextScale;
    view.current.x = worldX - (clientX - r.left - r.width / 2) * qNew;
    view.current.z = worldZ - (clientY - r.top - r.height / 2) * qNew;
  };

  /** Shows one kind of place, and frames both the player and the nearest spot. */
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
      view.current.scale = Math.min(1.4, Math.max(MIN_ZOOM, 420 / Math.max(far, 1)));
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
          width={600}
          height={560}
          aria-label="Bản đồ thành phố — kéo để di chuyển, chụm hoặc lăn chuột để phóng to/thu nhỏ"
          onWheel={e => {
            e.preventDefault();
            zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0016));
          }}
          onDblClick={e => {
            zoomAt(e.clientX, e.clientY, view.current.scale >= 2.2 ? 0.45 : 1.7);
          }}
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
              const q = ratio() / view.current.scale;
              view.current.x -= (midX - g.lastMidX) * q;
              view.current.z -= (midY - g.lastMidY) * q;
              if (g.lastDist > 6 && dist > 6) zoomAt(midX, midY, dist / g.lastDist);
              g.lastDist = dist; g.lastMidX = midX; g.lastMidY = midY; g.pinched = true; g.moved = true;
              return;
            }
            const g = gesture.current;
            if (g.pinched) return;
            if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < 5) return;
            const q = ratio() / view.current.scale;
            view.current.x -= (e.clientX - prev.x) * q;
            view.current.z -= (e.clientY - prev.y) * q;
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
            const q = ratio() / view.current.scale;
            const x = view.current.x + (e.clientX - r.left - r.width / 2) * q;
            const z = view.current.z + (e.clientY - r.top - r.height / 2) * q;
            const pier = game.map.piers?.find(b => Math.hypot(b.x - x, b.z - z) < 18 * q);
            if (pier) { onSpot({ label: pier.name, position: { x: pier.x, z: pier.z } }); return; }
            const lot = game.map.lots.find(l => x >= l.bounds.x0 && x < l.bounds.x1 && z >= l.bounds.z0 && z < l.bounds.z1);
            if (lot) onPick(lot.parcelId);
          }}
          onPointerCancel={e => { pointers.current.delete(e.pointerId); }}
        />
      </div>
      <p class="legend">
        <i class="me" />Bạn{' '}
        {game.home && <><i class="home" />Nhà bạn</>}
        {game.parked && <><i class="car" />Xe</>}
        {target && <><i class="goal" />Lối vào</>}{target?.place && <><i class="drop" />Taxi dừng</>}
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
    const LM_COLORS: Record<string, string> = { hospital: '#c45c4d', park: '#588c62', mall: '#c9a15a', school: '#e6b84c', restaurant: '#e07b42', hotel: '#b56c8e', police: '#2d539e', casino: '#8f3f63', bank: '#3b5b8c', garage: '#1f5c66', pet_center: '#c2703a', bar: '#1f7a5c' };
    const landmarks = [
      ...game.map.lots.filter(l => l.kind in LM_COLORS && (l.building || l.kind === 'park')).map(l => {
        const b = l.building?.footprint ?? l.bounds;
        return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, c: LM_COLORS[l.kind] };
      }),
      ...(game.map.racing ? [{ x: (game.map.racing.bounds.x0 + game.map.racing.bounds.x1) / 2, z: (game.map.racing.bounds.z0 + game.map.racing.bounds.z1) / 2, c: '#c0392b' }] : []),
      ...(game.map.sports ? [{ x: (game.map.sports.bounds.x0 + game.map.sports.bounds.x1) / 2, z: (game.map.sports.bounds.z0 + game.map.sports.bounds.z1) / 2, c: '#3f8f3a' }] : []),
      ...(game.map.petrol ? [{ x: (game.map.petrol.bounds.x0 + game.map.petrol.bounds.x1) / 2, z: (game.map.petrol.bounds.z0 + game.map.petrol.bounds.z1) / 2, c: '#d06a2a' }] : []),
      ...(game.map.bus ? [{ x: (game.map.bus.hall.x0 + game.map.bus.hall.x1) / 2, z: (game.map.bus.hall.z0 + game.map.bus.hall.z1) / 2, c: '#1c8a56' }] : [])
    ];
    let lastKey = '';
    const draw = () => {
      const c = canvas.current; if (!c) return;
      const p = game.player, car = game.car ? null : game.parked, aheadLen = game.navigator?.ahead?.length ?? 0;
      const key = `${Math.round(p.x * 2)}:${Math.round(p.z * 2)}:${Math.round(game.heading * 50)}:${Math.round(p.yaw * 50)}:${game.nearbyPlayers.length}:${car ? `${Math.round(car.x)}:${Math.round(car.z)}` : ''}:${target ? `${Math.round(target.position.x)}:${Math.round(target.position.z)}` : ''}:${aheadLen}:${big ? 1 : 0}`;
      if (key === lastKey) return;
      lastKey = key;
      const o = c.getContext('2d')!, W = c.width, zoom = big ? 0.68 : 0.88, k = zoom / S;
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
        if (Math.hypot(mx, mz) > W / 2) continue;
        o.fillStyle = m.c; o.strokeStyle = '#fff'; o.lineWidth = 1.5;
        o.beginPath(); o.arc(mx, mz, 3.6, 0, Math.PI * 2); o.fill(); o.stroke();
      }

      if (target) {
        drawRouteLine(o, game.navigator?.ahead ?? [], x => (x - p.x) * zoom, z => (z - p.z) * zoom, 5.2, 28);
      }

      if (home) {
        const hx = ((home.bounds.x0 + home.bounds.x1) / 2 - p.x) * zoom, hz = ((home.bounds.z0 + home.bounds.z1) / 2 - p.z) * zoom;
        if (Math.hypot(hx, hz) < W / 2 - 4) {
          o.fillStyle = '#588c62'; o.strokeStyle = '#fff'; o.lineWidth = 2;
          o.beginPath(); o.arc(hx, hz, 6.2, 0, Math.PI * 2); o.fill(); o.stroke();
        }
      }

      if (car) {
        o.fillStyle = '#4a89a6'; o.strokeStyle = '#fff'; o.lineWidth = 2;
        o.beginPath(); o.roundRect((car.x - p.x) * zoom - 5, (car.z - p.z) * zoom - 5, 10, 10, 3); o.fill(); o.stroke();
      }

      for (const peer of game.nearbyPlayers) {
        const dx = (peer.x - p.x) * zoom, dz = (peer.z - p.z) * zoom;
        if (Math.hypot(dx, dz) > W / 2 - 6) continue;
        o.fillStyle = '#5a9978'; o.strokeStyle = '#fff'; o.lineWidth = 1.8;
        o.beginPath(); o.arc(dx, dz, 4.6, 0, Math.PI * 2); o.fill(); o.stroke();
      }
      o.restore();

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
          o.beginPath(); o.moveTo(8, 0); o.lineTo(-6, -6); o.lineTo(-3, 0); o.lineTo(-6, 6); o.closePath();
          o.fillStyle = ROUTE_COLOR; o.fill(); o.lineWidth = 2; o.strokeStyle = '#fff'; o.stroke();
          o.restore();
        } else {
          drawGoalPin(o, dx, dz, 7.5);
        }
      }
      o.rotate(-p.yaw + Math.PI);
      o.fillStyle = 'rgba(201, 161, 90, 0.25)';
      o.beginPath(); o.moveTo(0, 0); o.arc(0, 0, 26, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42); o.closePath(); o.fill();
      o.fillStyle = '#3b2f24'; o.strokeStyle = '#fff'; o.lineWidth = 2;
      o.beginPath(); o.moveTo(0, -11); o.lineTo(7, 8); o.lineTo(0, 4); o.lineTo(-7, 8); o.closePath(); o.stroke(); o.fill();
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
          <canvas ref={canvas} width={big ? 264 : 208} height={big ? 264 : 208} />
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
