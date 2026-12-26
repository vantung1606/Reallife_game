import type { CameraMode } from '../game/camera';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Going } from '../game/autopilot';
import { SIGHTS, sightOf, type Sight } from './sights';
import { laneArea } from '../world/sites';
import type { Rect } from '../world/types';

/** A place the player is being shown the way to. */
export interface Target { label: string; position: { x: number; z: number } }
const COLORS: Record<string, string> = { tower: '#7f9fae', shophouse: '#d3a86f', house: '#c98566', cottage: '#c4764f', apartment: '#a99a86', industrial: '#8c979d', civic: '#e3d6b8', hospital: '#7fc0c2', school: '#e2c566', mall: '#b9707c' };

/** The whole city as a picture, S pixels to the metre, with a margin around it. */
function drawCity(game: Game, S: number) {
  const { x0, z0, x1, z1 } = game.map.limits, M = 60, base = document.createElement('canvas'), g = base.getContext('2d')!, px = (x: number) => (x - x0 + M) * S, pz = (z: number) => (z - z0 + M) * S; base.width = (x1 - x0 + M * 2) * S; base.height = (z1 - z0 + M * 2) * S; g.fillStyle = '#93a878'; g.fillRect(0, 0, base.width, base.height);
  const box = (r: Rect, c: string) => { g.fillStyle = c; g.fillRect(px(r.x0), pz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); };
  for (const l of game.map.lots) box(l.bounds, l.kind === 'park' ? '#6f9a57' : l.starter && !l.building ? '#b3bb8c' : l.setting ? '#b9c49a' : '#cfccc0'); for (const l of game.map.lakes) { g.fillStyle = '#5f93a0'; g.beginPath(); g.ellipse(px(l.x), pz(l.z), l.rx * S, l.rz * S, 0, 0, 7); g.fill(); }
  g.strokeStyle = '#f7f4ea'; for (const r of game.map.roads) { g.lineWidth = r.width * S; g.beginPath(); g.moveTo(px(r.x0), pz(r.z0)); g.lineTo(px(r.x1), pz(r.z1)); g.stroke(); } for (const l of game.map.lots) if (l.grounds?.style === 'lane') box(laneArea(l, l.grounds), '#f7f4ea'); for (const l of game.map.lots) if (l.building) box(l.building.footprint, COLORS[l.building.style] ?? '#999');
  return { base, px, pz };
}

/** The city from above, for finding places. A tap chooses the plot under the finger. */
export function CityMap({ game, target, onPick }: { game: Game; target: Target | null; onPick: (parcelId: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef({ x: 0, z: 0, scale: 0.6 }), [zoom, setZoom] = useState(0.6), [only, setOnly] = useState(''), shown = useRef(only); shown.current = only; useEffect(() => { view.current.x = game.player.x; view.current.z = game.player.z; }, []); view.current.scale = zoom;
  useEffect(() => {
    const c = canvas.current!, o = c.getContext('2d')!, S = 0.8, { base, px, pz } = drawCity(game, S), home = game.map.lots.find(l => l.parcelId === game.home);
    const sights = game.map.lots.map(l => ({ l, s: sightOf(l), x: (l.bounds.x0 + l.bounds.x1) / 2, z: (l.bounds.z0 + l.bounds.z1) / 2 })).filter((e): e is typeof e & { s: Sight } => !!e.s), shapes = new Map(SIGHTS.map(s => [s.id, new Path2D(s.icon)]));
    /** Signs of the places people look for. When the whole city is in view only the chosen kind is shown. */
    const signs = () => { const v = view.current, want = shown.current; for (const { s, x, z } of sights) { if (want ? s.id !== want : v.scale < 0.5) continue; const r = want ? 13 : 10, cx = (x - v.x) * v.scale, cy = (z - v.z) * v.scale; if (Math.abs(cx) > c.width / 2 + r || Math.abs(cy) > c.height / 2 + r) continue; o.beginPath(); o.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.45); o.fillStyle = s.color; o.fill(); o.lineWidth = 1.5; o.strokeStyle = '#fff'; o.stroke(); o.save(); o.translate(cx - r * 0.8, cy - r * 0.8); o.scale(r * 1.6 / 24, r * 1.6 / 24); o.lineWidth = 2.4; o.lineCap = o.lineJoin = 'round'; o.stroke(shapes.get(s.id)!); o.restore(); } };
    const pin = (x: number, z: number, color: string, r: number) => { const v = view.current; o.beginPath(); o.arc((x - v.x) * v.scale, (z - v.z) * v.scale, r, 0, 7); o.fillStyle = color; o.fill(); o.lineWidth = 2.5; o.strokeStyle = '#fff'; o.stroke(); };
    const { limits } = game.map, keep = (p: number, a: number, b: number, half: number) => (b - a < half * 2 ? (a + b) / 2 : Math.min(b - half, Math.max(a + half, p)));
    const draw = () => { const v = view.current, k = v.scale / S; v.x = keep(v.x, limits.x0 - 40, limits.x1 + 40, c.width / 2 / v.scale); v.z = keep(v.z, limits.z0 - 40, limits.z1 + 40, c.height / 2 / v.scale); o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = '#93a878'; o.fillRect(0, 0, c.width, c.height); o.translate(c.width / 2, c.height / 2); o.drawImage(base, -px(v.x) * k, -pz(v.z) * k, base.width * k, base.height * k); signs(); if (home) pin((home.bounds.x0 + home.bounds.x1) / 2, (home.bounds.z0 + home.bounds.z1) / 2, '#2c6b4f', 8); if (game.parked && !game.car) pin(game.parked.x, game.parked.z, '#1f7f92', 7); if (target) pin(target.position.x, target.position.z, '#e2571c', 8); pin(game.player.x, game.player.z, '#12343b', 9); };
    draw(); const timer = setInterval(draw, 100); return () => clearInterval(timer);
  }, [target]);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null), ratio = () => canvas.current!.width / canvas.current!.getBoundingClientRect().width;
  /** Shows one kind of place, and takes the view to the nearest. */
  const look = (id: string) => { const next = only === id ? '' : id; setOnly(next); const s = SIGHTS.find(q => q.id === next), me = game.player; if (!s) return; let best: { x: number; z: number } | null = null, far = Infinity; for (const l of game.map.lots) if (sightOf(l) === s) { const x = (l.bounds.x0 + l.bounds.x1) / 2, z = (l.bounds.z0 + l.bounds.z1) / 2, d = Math.hypot(x - me.x, z - me.z); if (d < far) { far = d; best = { x, z }; } } if (best) { view.current.x = (best.x + me.x) / 2; view.current.z = (best.z + me.z) / 2; setZoom(Math.min(1.2, Math.max(0.2, 420 / Math.max(far, 1)))); } };
  return <div class="city-map"><div class="sights" role="group" aria-label="Tìm nơi cần đến">{SIGHTS.filter(s => game.map.lots.some(l => sightOf(l) === s)).map(s => <button key={s.id} aria-pressed={only === s.id} style={{ '--sight': s.color }} onClick={() => look(s.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={s.icon} /></svg>{s.name}</button>)}</div><div class="ground"><canvas ref={canvas} width={600} height={560} aria-label="Bản đồ thành phố" onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { const d = drag.current; if (!d) return; const q = ratio() / view.current.scale, dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 5) return; view.current.x -= dx * q; view.current.z -= dy * q; drag.current = { x: e.clientX, y: e.clientY, moved: true }; }}
    onPointerUp={e => { const d = drag.current; drag.current = null; if (!d || d.moved) return; const r = e.currentTarget.getBoundingClientRect(), q = ratio() / view.current.scale, x = view.current.x + (e.clientX - r.left - r.width / 2) * q, z = view.current.z + (e.clientY - r.top - r.height / 2) * q, lot = game.map.lots.find(l => x >= l.bounds.x0 && x < l.bounds.x1 && z >= l.bounds.z0 && z < l.bounds.z1); if (lot) onPick(lot.parcelId); }} />
    <div class="zoom"><button aria-label="Phóng to" onClick={() => setZoom(Math.min(3, zoom * 1.6))}>+</button><button aria-label="Thu nhỏ" onClick={() => setZoom(Math.max(0.2, zoom / 1.6))}>−</button></div></div><p class="legend"><i class="me" />Bạn {game.home && <><i class="home" />Nhà bạn</>}{game.parked && <><i class="car" />Xe</>}{target && <><i class="goal" />{target.label}</>}</p></div>;
}

/** Walking there without steering: to be started, or to be stopped. */
export function Walk({ game, target }: { game: Game; target: Target | null }) {
  const [going, setGoing] = useState<Going | null>(null), [blocked, setBlocked] = useState(!!game.room || !!game.car); useEffect(() => { const look = () => setBlocked(!!game.room || !!game.car), off = [game.on('going', setGoing), game.on('room', look), game.on('car', look)]; return () => off.forEach(f => f()); }, []);
  if (going) return <button class="auto" aria-pressed="true" onClick={() => game.stopWalking()}>Dừng ({going.left} m)</button>; return target && !blocked ? <button class="auto" onClick={() => game.walkTo(target.position, target.label)}>Tự đi</button> : null;
}
export function Minimap({ game, target, online, homes, onClear, onOpen }: { /** A touch opens the large map; the choices of view are elsewhere then. */ onOpen?: () => void; homes: number; game: Game; target: Target | null; online: number; onClear: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), [away, setAway] = useState(0), [view, setView] = useState<CameraMode>('follow'); useEffect(() => game.on('view', setView), []);
  useEffect(() => {
    const S = 1.2, { base, px, pz } = drawCity(game, S);
    const draw = () => { const c = canvas.current; if (!c) return; const o = c.getContext('2d')!, W = c.width, p = game.player, k = 0.85 / S; o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = '#93a878'; o.fillRect(0, 0, W, W); o.translate(W / 2, W / 2); o.rotate(game.heading); o.scale(k, k); o.translate(-px(p.x), -pz(p.z)); o.drawImage(base, 0, 0);
      o.setTransform(1, 0, 0, 1, W / 2, W / 2); o.rotate(game.heading); const car = game.car ? null : game.parked; if (car) { o.fillStyle = '#1f7f92'; o.strokeStyle = '#fff'; o.lineWidth = 2; o.beginPath(); o.roundRect((car.x - p.x) * 0.85 - 5, (car.z - p.z) * 0.85 - 5, 10, 10, 3); o.fill(); o.stroke(); } if (target) { let dx = (target.position.x - p.x) * 0.85, dz = (target.position.z - p.z) * 0.85; const l = Math.hypot(dx, dz), m = W / 2 - 12; if (l > m) { dx *= m / l; dz *= m / l; } o.fillStyle = '#e2571c'; o.beginPath(); o.arc(dx, dz, 7, 0, 7); o.fill(); o.lineWidth = 2; o.strokeStyle = '#fff'; o.stroke(); setAway(Math.round(Math.hypot(target.position.x - p.x, target.position.z - p.z))); }
      o.rotate(-p.yaw + Math.PI); o.fillStyle = '#12343b'; o.strokeStyle = '#fff'; o.lineWidth = 2; o.beginPath(); o.moveTo(0, -11); o.lineTo(7, 8); o.lineTo(0, 4); o.lineTo(-7, 8); o.closePath(); o.stroke(); o.fill(); }; const timer = setInterval(draw, 66); return () => clearInterval(timer);
  }, [target, homes]);
  if (onOpen) return <div class="map"><button class="radar" aria-label="Mở bản đồ lớn" onClick={onOpen}><canvas ref={canvas} width={208} height={208} /></button>{target && <p><span>{target.label}</span>: còn {away} m <Walk game={game} target={target} /><button aria-label="Bỏ chỉ đường" onClick={onClear}>×</button></p>}{!target && <Walk game={game} target={null} />}</div>;
  return <div class="map"><canvas ref={canvas} width={208} height={208} aria-label="Bản đồ quanh bạn" /><div class="views"><button onClick={() => game.zoomTo(0.75)}>Mặt</button><button onClick={() => game.zoomTo(4.2)}>Người</button><button onClick={() => game.zoomTo(45)}>Phố</button><button onClick={() => game.zoomTo(1500)}>Toàn cảnh</button></div><div class="views modes">{([['eyes', 'Mắt nhìn', 'V'], ['cinema', 'Điện ảnh', 'K'], ['sky', 'Bay', 'G']] as const).map(([m, n, k]) => <button key={m} title={`Phím ${k}`} aria-pressed={view === m} onClick={() => game.watch(view === m ? 'follow' : m)}>{n}</button>)}</div>{target && <p>{target.label}: còn {away} m <Walk game={game} target={target} /><button onClick={onClear}>Bỏ</button></p>}<small>{online} người đang chơi</small></div>;
}
