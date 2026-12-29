import { useEffect, useRef, useState } from 'preact/hooks';
import {
  aimPreview, BALL_R, HALF_H, HALF_W, HEAD_LINE, POCKETS, POOL_H, POOL_W, POOL_WORDS,
  type PoolBallState, type PoolRoomView,
} from '../../billiards/session';
import type { Game } from '../../game/game';
import { Icon } from '../mobile/icons';
import './billiards.css';

const BALL_HEX: Record<number, string> = {
  0: '#fbfaf5', 1: '#f2c938', 2: '#2462b8', 3: '#d9383a', 4: '#7b3fa0',
  5: '#e8732a', 6: '#217d4b', 7: '#8f2c2c', 8: '#1e1f22',
  9: '#f2c938', 10: '#2462b8', 11: '#d9383a', 12: '#7b3fa0',
  13: '#e8732a', 14: '#217d4b', 15: '#8f2c2c',
};

const CLOTH_THEME = [
  { felt: '#1f7a5c', deep: '#135640', rail: '#633923', railHi: '#855033' }, // Emerald
  { felt: '#215c9e', deep: '#153d6b', rail: '#4f3527', railHi: '#724d39' }, // Tournament Blue
  { felt: '#7c263b', deep: '#531827', rail: '#3d241c', railHi: '#5e382c' }, // VIP Burgundy
];

/** Responsive HiDPI 2D top-down 8-ball pool table screen (vertical on portrait, horizontal on landscape & desktop). */
export function PoolTableScreen({ game, onLeave }: { game: Game; onLeave?: () => void }) {
  const [, redraw] = useState(0);
  const b = game.billiards;
  const room = b.room;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const aimRef = useRef(0);
  const powerRef = useRef(0.62);
  const spinRef = useRef({ x: 0, y: 0 });
  const [powerUi, setPowerUi] = useState(62);
  const [spinUi, setSpinUi] = useState({ x: 0, y: 0 });
  const [chatOpen, setChatOpen] = useState(false);
  const [clock, setClock] = useState(0);
  const [playingShot, setPlayingShot] = useState(false);
  const draggingCue = useRef(false);
  const transformRef = useRef({ cx: 0, cy: 0, scale: 100, vertical: false });
  const lastShotAt = useRef(-1);

  useEffect(() => game.on('billiards', () => redraw(n => n + 1)), [game]);
  useEffect(() => {
    if (!room) return;
    const t = setInterval(() => {
      setClock(Math.max(0, Math.ceil(b.turnEnds - performance.now() / 1000)));
      const busy = !!b.shot && (performance.now() / 1000 - b.shot.at) < ((b.shot.frames.at(-1)?.[0] ?? 0) + 0.25);
      setPlayingShot(busy);
    }, 150);
    return () => clearInterval(t);
  }, [room?.id, room?.phase, b.turnEnds, b.shot?.at]);

  // Trigger subtle audio click when balls fall into pockets during replay.
  useEffect(() => {
    const s = b.shot;
    if (!s || s.at === lastShotAt.current) return;
    lastShotAt.current = s.at;
    const timers: number[] = [];
    for (const [t] of s.pockets) {
      timers.push(window.setTimeout(() => game.sound.success(), Math.max(0, t * 1000)));
    }
    return () => timers.forEach(clearTimeout);
  }, [b.shot?.at]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !room) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const drawBall = (x: number, y: number, r: number, id: number, alpha = 1, scale = 1) => {
      const rr = r * scale;
      if (rr < 1) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      // Soft contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x + rr * 0.22, y + rr * 0.26, rr * 0.98, rr * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Base sphere color
      const isStripe = id >= 9 && id <= 15;
      ctx.fillStyle = isStripe ? '#faf8f2' : BALL_HEX[id] ?? '#fff';
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();

      if (isStripe) {
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = BALL_HEX[id];
        ctx.fillRect(x - rr, y - rr * 0.56, rr * 2, rr * 1.12);
        ctx.restore();
      }

      // Glossy 3D sphere shading
      const grad = ctx.createRadialGradient(x - rr * 0.32, y - rr * 0.34, rr * 0.1, x, y, rr);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)');
      grad.addColorStop(0.35, 'rgba(255,255,255,0.08)');
      grad.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();

      if (id > 0 && rr > 6) {
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath();
        ctx.arc(x, y, rr * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1f1b16';
        ctx.font = `800 ${Math.max(7, Math.round(rr * 0.62))}px "Be Vietnam Pro", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(id), x, y + 0.5);
      }
      ctx.restore();
    };

    const sampleBalls = (now: number, live: PoolRoomView): { balls: PoolBallState[]; anim: boolean; sunkMap: Map<number, number> } => {
      const s = live.match?.balls ?? [];
      const shot = b.shot;
      const sunkMap = new Map<number, number>();
      if (!shot || shot.frames.length < 2) return { balls: s, anim: false, sunkMap };
      const elapsed = now - shot.at;
      const end = shot.frames.at(-1)![0];
      if (elapsed < 0 || elapsed > end + 0.18) return { balls: s, anim: false, sunkMap };

      const t = Math.min(elapsed, end);
      for (const [pt, bid] of shot.pockets) {
        if (elapsed >= pt) sunkMap.set(bid, Math.min(1, (elapsed - pt) / 0.22));
      }
      let idx = 0;
      while (idx + 1 < shot.frames.length && shot.frames[idx + 1][0] <= t) idx++;
      const f0 = shot.frames[idx];
      const f1 = shot.frames[Math.min(idx + 1, shot.frames.length - 1)];
      const span = Math.max(0.0001, f1[0] - f0[0]);
      const k = Math.max(0, Math.min(1, (t - f0[0]) / span));

      const map0 = new Map<number, [number, number]>();
      const map1 = new Map<number, [number, number]>();
      for (let i = 0; i < f0[1].length; i += 3) map0.set(f0[1][i], [f0[1][i + 1], f0[1][i + 2]]);
      for (let i = 0; i < f1[1].length; i += 3) map1.set(f1[1][i], [f1[1][i + 1], f1[1][i + 2]]);

      const out: PoolBallState[] = [];
      for (let id = 0; id <= 15; id++) {
        const a = map0.get(id);
        const c = map1.get(id);
        if (a && c) out.push([id, a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, 0]);
        else if (a) out.push([id, a[0], a[1], sunkMap.has(id) ? 0 : 1]);
        else if (c) out.push([id, c[0], c[1], 0]);
      }
      return { balls: out, anim: true, sunkMap };
    };

    const frame = () => {
      const live = game.billiards.room;
      if (!live) { raf = requestAnimationFrame(frame); return; }
      const dpr = Math.min(2, devicePixelRatio || 1);
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 420;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Vertical table on portrait mobile maximizes clickable ball size; leave room for full mahogany rails & all 6 pockets!
      const vertical = h > w * 1.05;
      const padX = vertical ? 68 : 96;
      const padY = vertical ? 96 : 104;
      const tw = vertical ? POOL_H : POOL_W;
      const th = vertical ? POOL_W : POOL_H;
      const scale = Math.min((w - padX) / tw, (h - padY) / th);
      const cx = w / 2;
      const cy = h / 2 + (vertical ? 10 : 8);
      transformRef.current = { cx, cy, scale, vertical };

      // World (x, z) <-> Canvas (sx, sy)
      const toScreen = (x: number, z: number): [number, number] =>
        vertical ? [cx - z * scale, cy + x * scale] : [cx + x * scale, cy + z * scale];

      const theme = CLOTH_THEME[live.cloth] ?? CLOTH_THEME[0];
      const halfScreenW = (tw / 2) * scale;
      const halfScreenH = (th / 2) * scale;
      const rail = Math.max(12, Math.min(26, scale * 0.088));

      // Ground shadow under whole table
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.roundRect(cx - halfScreenW - rail - 4, cy - halfScreenH - rail + 4, (halfScreenW + rail) * 2 + 8, (halfScreenH + rail) * 2 + 12, rail * 0.9);
      ctx.fill();

      // Hardwood rail frame
      const woodGrad = ctx.createLinearGradient(cx - halfScreenW, cy - halfScreenH - rail, cx + halfScreenW, cy + halfScreenH + rail);
      woodGrad.addColorStop(0, theme.railHi);
      woodGrad.addColorStop(0.5, theme.rail);
      woodGrad.addColorStop(1, '#3b2114');
      ctx.fillStyle = woodGrad;
      ctx.beginPath();
      ctx.roundRect(cx - halfScreenW - rail, cy - halfScreenH - rail, (halfScreenW + rail) * 2, (halfScreenH + rail) * 2, rail * 0.72);
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 177, 100, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Diamond rail sights
      ctx.fillStyle = '#e5cf9b';
      for (const f of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) {
        for (const s of [-1, 1]) {
          const [dx, dy] = toScreen(f * HALF_W, s * (HALF_H + 0.044));
          ctx.beginPath(); ctx.arc(dx, dy, Math.max(1.8, scale * 0.011), 0, Math.PI * 2); ctx.fill();
        }
      }
      for (const f of [-0.5, 0.5]) {
        for (const s of [-1, 1]) {
          const [dx, dy] = toScreen(s * (HALF_W + 0.044), f * HALF_H);
          ctx.beginPath(); ctx.arc(dx, dy, Math.max(1.8, scale * 0.011), 0, Math.PI * 2); ctx.fill();
        }
      }

      // Cloth felt surface
      const feltGrad = ctx.createRadialGradient(cx, cy, halfScreenW * 0.1, cx, cy, Math.max(halfScreenW, halfScreenH) * 1.15);
      feltGrad.addColorStop(0, theme.felt);
      feltGrad.addColorStop(1, theme.deep);
      ctx.fillStyle = feltGrad;
      ctx.beginPath();
      ctx.roundRect(cx - halfScreenW, cy - halfScreenH, halfScreenW * 2, halfScreenH * 2, 4);
      ctx.fill();

      // Head string & foot spot
      const [h0x, h0y] = toScreen(HEAD_LINE, -HALF_H);
      const [h1x, h1y] = toScreen(HEAD_LINE, HALF_H);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(h0x, h0y); ctx.lineTo(h1x, h1y); ctx.stroke();
      ctx.setLineDash([]);
      const [fsx, fsy] = toScreen(HALF_W * 0.46, 0);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath(); ctx.arc(fsx, fsy, 3.2, 0, Math.PI * 2); ctx.fill();

      // Six pockets with brass rim
      for (const [px, pz, pr] of POCKETS) {
        const [sx, sy] = toScreen(px, pz);
        ctx.fillStyle = '#0f1210';
        ctx.strokeStyle = '#c8a258';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, pr * scale * 0.88, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      const now = performance.now() / 1000;
      const { balls, anim, sunkMap } = sampleBalls(now, live);
      const ballR = BALL_R * scale;
      const myTurn = !!live.match && !live.match.over && live.match.turn === live.me && !anim;

      // Highlight ball-in-hand legal zone softly
      if (myTurn && live.match?.ballInHand) {
        const maxX = live.match.breakScratch ? HEAD_LINE : HALF_W - BALL_R;
        const [a0x, a0y] = toScreen(-HALF_W + BALL_R, -HALF_H + BALL_R);
        const [a1x, a1y] = toScreen(maxX, HALF_H - BALL_R);
        ctx.fillStyle = 'rgba(255, 232, 130, 0.12)';
        ctx.strokeStyle = 'rgba(255, 232, 130, 0.52)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.fillRect(Math.min(a0x, a1x), Math.min(a0y, a1y), Math.abs(a1x - a0x), Math.abs(a1y - a0y));
        ctx.strokeRect(Math.min(a0x, a1x), Math.min(a0y, a1y), Math.abs(a1x - a0x), Math.abs(a1y - a0y));
        ctx.setLineDash([]);
      }

      // Aiming ray + ghost ball + animated cue stick when it's player's turn
      const cue = balls.find(x => x[0] === 0 && !x[3]);
      if (myTurn && cue && live.match) {
        const m = live.match;
        const myGroup = m.groups[live.me];
        const left = m.left[live.me];
        const canTarget = (id: number) => {
          if (m.isBreak) return id > 0;
          if (!myGroup) return id !== 8;
          if (left === 0) return id === 8;
          return myGroup === 'solid' ? id >= 1 && id <= 7 : id >= 9 && id <= 15;
        };
        const preview = aimPreview(balls, aimRef.current, canTarget);
        const [cx0, cy0] = toScreen(cue[1], cue[2]);
        const [gx, gy] = toScreen(preview.gx, preview.gz);

        ctx.save();
        ctx.strokeStyle = preview.legal ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 118, 98, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(gx, gy); ctx.stroke();
        ctx.setLineDash([]);

        // Ghost ball ring
        ctx.strokeStyle = preview.legal ? 'rgba(255, 240, 170, 0.92)' : '#ff6b5a';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(gx, gy, ballR, 0, Math.PI * 2); ctx.stroke();
        if (preview.hitId > 0 && preview.legal) {
          const [tx, ty] = toScreen(preview.gx + preview.ox * 0.24, preview.gz + preview.oz * 0.24);
          ctx.strokeStyle = 'rgba(130, 255, 175, 0.92)';
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(tx, ty); ctx.stroke();
        }

        // Wooden cue stick pulled back proportionally to power
        const screenAng = vertical ? Math.atan2(Math.cos(aimRef.current), -Math.sin(aimRef.current)) : aimRef.current;
        const pull = ballR * 1.45 + powerRef.current * scale * 0.26;
        const cueLen = scale * 0.92;
        ctx.translate(cx0, cy0);
        ctx.rotate(screenAng + Math.PI);
        // Cue shaft (maple)
        ctx.strokeStyle = '#e7c994';
        ctx.lineWidth = Math.max(3, ballR * 0.34);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(pull, 0); ctx.lineTo(pull + cueLen * 0.56, 0); ctx.stroke();
        // Butt handle (walnut)
        ctx.strokeStyle = '#4e2c1a';
        ctx.lineWidth = Math.max(4.5, ballR * 0.52);
        ctx.beginPath(); ctx.moveTo(pull + cueLen * 0.54, 0); ctx.lineTo(pull + cueLen, 0); ctx.stroke();
        // Blue chalk tip
        ctx.strokeStyle = '#3898c8';
        ctx.lineWidth = Math.max(3, ballR * 0.34);
        ctx.beginPath(); ctx.moveTo(pull - 1, 0); ctx.lineTo(pull + 4, 0); ctx.stroke();
        ctx.restore();
      }

      // Draw balls on top
      for (const [id, bx, bz, sunk] of balls) {
        if (sunk) continue;
        const shrink = sunkMap.get(id) ?? 0;
        const [sx, sy] = toScreen(bx, bz);
        drawBall(sx, sy, ballR, id, 1 - shrink, 1 - shrink * 0.55);
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [game, room?.id]);

  if (!room) return null;

  const toWorld = (clientX: number, clientY: number): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const { cx, cy, scale, vertical } = transformRef.current;
    const sx = clientX - rect.left - cx;
    const sy = clientY - rect.top - cy;
    return vertical ? [sy / scale, -sx / scale] : [sx / scale, sy / scale];
  };

  const myTurn = !!room.match && !room.match.over && room.match.turn === room.me && !playingShot;
  const ballInHand = myTurn && !!room.match?.ballInHand;

  const onPointer = (e: PointerEvent) => {
    if (!myTurn || !room.match) return;
    const [wx, wz] = toWorld(e.clientX, e.clientY);
    if (draggingCue.current && ballInHand) {
      b.place(wx, wz);
      return;
    }
    const cue = room.match.balls.find(x => x[0] === 0 && !x[3]);
    if (!cue) return;
    aimRef.current = Math.atan2(wz - cue[2], wx - cue[1]);
  };

  const onDown = (e: PointerEvent) => {
    if (!myTurn || !room.match) return;
    (e.currentTarget as HTMLCanvasElement | null)?.setPointerCapture(e.pointerId);
    const [wx, wz] = toWorld(e.clientX, e.clientY);
    const cue = room.match.balls.find(x => x[0] === 0 && !x[3]);
    if (ballInHand && cue && Math.hypot(wx - cue[1], wz - cue[2]) < BALL_R * 2.8) {
      draggingCue.current = true;
      return;
    }
    onPointer(e);
  };

  const shootNow = () => {
    if (!myTurn) return;
    b.shoot(aimRef.current, powerRef.current, spinRef.current.x, spinRef.current.y);
  };

  const s0 = room.seats[0], s1 = room.seats[1];
  const m = room.match;
  const now = performance.now() / 1000;
  const lastSay = [...b.said.values()].filter(v => now - v.at < 4).at(-1);
  const groupDots = (side: number) => {
    const g = m?.groups[side];
    const left = m?.left[side] ?? 7;
    if (!g) return <small style={{ fontSize: 10, opacity: 0.72 }}>Chưa chia nhóm</small>;
    if (left === 0) return <span class="pool-dots"><i class="eight" title="Bi 8" /></span>;
    return <span class="pool-dots">{Array.from({ length: left }, (_, k) => <i key={k} class={g === 'solid' ? 'solid' : 'stripe'} />)}</span>;
  };
  const leaveAll = () => { b.leave(); onLeave?.(); };

  return (
    <section class="pool-screen" aria-label={`Bàn bi-a #${room.id}`}>
      <header class="pool-hud-top">
        <div class={`pool-player${m?.turn === 0 && !m.over ? ' turn' : ''}`}>
          <div>
            <b>{s0?.name ?? 'Trống'}</b>
            {m && groupDots(0)}
          </div>
        </div>
        <div class="pool-center">
          <span>Bàn {room.id} · T{room.floor + 1}</span>
          {m && !m.over ? <time>{clock}s</time> : <span>{room.tier}</span>}
        </div>
        <div class={`pool-player right${m?.turn === 1 && !m.over ? ' turn' : ''}`}>
          <div>
            <b>{s1?.name ?? 'Đang chờ…'}</b>
            {m && groupDots(1)}
          </div>
        </div>
        <button type="button" class="pool-top-x" aria-label="Rời bàn" title="Rời bàn" onClick={leaveAll}>
          <Icon name="close" />
        </button>
      </header>

      <div class="pool-stage">
        <canvas
          ref={canvasRef}
          class="pool-canvas"
          onPointerDown={onDown}
          onPointerMove={e => { if (e.buttons || draggingCue.current) onPointer(e); }}
          onPointerUp={() => { draggingCue.current = false; }}
          onPointerCancel={() => { draggingCue.current = false; }}
        />
        <p class="pool-status" role="status">
          {room.phase === 'wait'
            ? 'Đang chờ người chơi vào bàn…'
            : playingShot
              ? (b.shot?.note || 'Đang lăn bi…')
              : m?.ballInHand && myTurn
                ? 'Chạm/kéo bi cái đặt chỗ, rồi ngắm bắn!'
                : m?.status ?? ''}
        </p>
        {lastSay && <p class="pool-say">{lastSay.text}</p>}
      </div>

      {room.me >= 0 && room.phase === 'play' && (
        <footer class="pool-hud-bottom">
          <div class="pool-power">
            <span>Lực {powerUi}%</span>
            <input
              type="range"
              min={10}
              max={100}
              value={powerUi}
              aria-label="Lực bắn"
              onInput={e => {
                const v = Number((e.currentTarget as HTMLInputElement).value);
                setPowerUi(v);
                powerRef.current = v / 100;
              }}
            />
          </div>
          <button
            type="button"
            class="pool-spin"
            title="Chỉnh xoáy bi cái (nhấn để đặt lại giữa)"
            aria-label="Chỉnh xoáy bi cái"
            onPointerDown={e => {
              const r = e.currentTarget.getBoundingClientRect();
              const nx = Math.max(-0.8, Math.min(0.8, ((e.clientX - r.left) / r.width) * 2 - 1));
              const ny = Math.max(-0.8, Math.min(0.8, -(((e.clientY - r.top) / r.height) * 2 - 1)));
              spinRef.current = { x: nx, y: ny };
              setSpinUi({ x: nx, y: ny });
            }}
            onDblClick={() => { spinRef.current = { x: 0, y: 0 }; setSpinUi({ x: 0, y: 0 }); }}
          >
            <i style={{ left: `${50 + spinUi.x * 38}%`, top: `${50 - spinUi.y * 38}%` }} />
          </button>
          <button type="button" class="pool-shoot" disabled={!myTurn} onClick={shootNow}>
            {myTurn ? 'Bắn!' : 'Chờ'}
          </button>
          <button type="button" class="pool-chat-btn" aria-label="Biểu cảm nhanh" onClick={() => setChatOpen(v => !v)}>
            <Icon name="chat" />
          </button>
        </footer>
      )}

      {chatOpen && (
        <div class="pool-chat-pop" role="menu">
          {POOL_WORDS.map((w, i) => (
            <button key={w} type="button" role="menuitem" onClick={() => { b.say(i); setChatOpen(false); }}>
              {w}
            </button>
          ))}
        </div>
      )}

      {room.phase === 'wait' && (
        <div class="pool-overlay">
          <div class="pool-sheet" role="dialog" aria-label="Đang chờ đối thủ">
            <h2>Bàn {room.id} · Tầng {room.floor + 1}</h2>
            <p>Đang chờ bạn hoặc người chơi khác vào bàn cùng đánh!</p>
            <div class="row">
              <button type="button" onClick={leaveAll}>Rời bàn</button>
            </div>
          </div>
        </div>
      )}

      {m?.over && (
        <div class="pool-overlay">
          <div class="pool-sheet" role="dialog" aria-label="Kết quả ván bi-a">
            <h2 class={m.winner === room.me ? 'won' : ''}>
              {room.me < 0
                ? `${room.seats[m.winner]?.name ?? 'Người chơi'} thắng!`
                : m.winner === room.me ? 'Bạn thắng!' : 'Bạn thua ván này'}
            </h2>
            <p>{m.status}</p>
            <div class="row">
              {room.me >= 0 && (
                <button type="button" class="primary" disabled={!!room.seats[room.me]?.again} onClick={() => b.again()}>
                  {room.seats[room.me]?.again ? 'Đang chờ…' : 'Ván nữa'}
                </button>
              )}
              <button type="button" onClick={leaveAll}>Rời bàn</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
