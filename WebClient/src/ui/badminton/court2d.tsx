import { useEffect, useRef } from 'preact/hooks';
import type { Game } from '../../game/game';
import { PARK } from '../../park/plan';

const hex = (c: number) => `#${(c >>> 0).toString(16).padStart(6, '0')}`;

/** Crisp 2D side-view badminton arena rendered on a responsive HiDPI canvas. Player is always on the left (u < 0), opponent on the right (u > 0). */
export function Court2D({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastTime = performance.now() / 1000;
    let myPrevU = -3.5;
    let oppPrevU = 3.5;
    let myStride = 0;
    let oppStride = 0;
    let myLean = 0;
    let oppLean = 0;
    let lastHitAt = -1;
    let burst: { u: number; y: number; at: number; hard: boolean; label: string } | null = null;
    let shake = 0;

    const resize = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      const w = canvas.clientWidth || innerWidth;
      const h = canvas.clientHeight || innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const drawPlayer = (
      sx: number, sy: number, pxPerM: number,
      facing: 1 | -1,
      jersey: string, shorts: string, hair: string, racketColor: string,
      stride: number, lean: number, jumpM: number,
      swingAge: number, swingStroke: number,
      isSelf: boolean, inReach: boolean,
    ) => {
      const footY = sy - jumpM * pxPerM;
      const shadowScale = Math.max(0.45, 1 - jumpM * 0.25);

      // Soft ground contact shadow
      ctx.save();
      ctx.fillStyle = 'rgba(20, 56, 48, 0.28)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, 0.56 * pxPerM * shadowScale, 0.14 * pxPerM * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle reach ring around player's feet (kept calm so the green landing ring stands out)
      if (isSelf) {
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = inReach ? 'rgba(255, 250, 210, 0.72)' : 'rgba(255, 245, 210, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, 0.92 * pxPerM, 0.22 * pxPerM, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      const h = 1.62 * pxPerM;
      const swing = swingAge >= 0 && swingAge < 0.36 ? Math.sin((swingAge / 0.36) * Math.PI) : 0;
      const legA = Math.sin(stride) * 0.46;
      const legB = -legA;

      ctx.save();
      ctx.translate(sx, footY);
      ctx.rotate(lean * 0.14);

      // Back leg
      const DrawLeg = (ang: number, tint: string) => {
        ctx.save();
        ctx.translate(0, -h * 0.36);
        ctx.rotate(ang);
        ctx.strokeStyle = tint;
        ctx.lineCap = 'round';
        ctx.lineWidth = h * 0.11;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, h * 0.31);
        ctx.stroke();
        // Cute rounded shoe
        ctx.fillStyle = '#fffaf0';
        ctx.strokeStyle = '#3b2f24';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(facing * h * 0.05, h * 0.33, h * 0.1, h * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      DrawLeg(legB, '#eec39e');

      // Shorts
      ctx.fillStyle = shorts;
      ctx.beginPath();
      ctx.roundRect(-h * 0.19, -h * 0.43, h * 0.38, h * 0.15, h * 0.06);
      ctx.fill();

      // Front leg
      DrawLeg(legA, '#f6d2b3');

      // Torso (jersey)
      ctx.fillStyle = jersey;
      ctx.strokeStyle = 'rgba(59, 47, 36, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-h * 0.2, -h * 0.72, h * 0.4, h * 0.34, h * 0.11);
      ctx.fill();
      ctx.stroke();

      // Racket arm + racket
      const restAngle = facing > 0 ? -0.55 : Math.PI + 0.55;
      let armAngle = restAngle;
      if (swing > 0) {
        const arc = swingStroke === 2 ? 2.1 : swingStroke === 1 ? 0.9 : 1.75;
        armAngle = facing > 0 ? -2.1 + swing * arc : -1.04 - swing * arc;
      }
      ctx.save();
      ctx.translate(facing * h * 0.12, -h * 0.64);
      ctx.rotate(armAngle);
      // Arm
      ctx.strokeStyle = '#f6d2b3';
      ctx.lineWidth = h * 0.09;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(h * 0.32, 0);
      ctx.stroke();
      // Racket handle & shaft
      ctx.strokeStyle = '#3f4650';
      ctx.lineWidth = Math.max(2, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(h * 0.28, 0);
      ctx.lineTo(h * 0.42, 0);
      ctx.stroke();
      ctx.strokeStyle = '#f4f4f4';
      ctx.lineWidth = Math.max(1.5, h * 0.025);
      ctx.beginPath();
      ctx.moveTo(h * 0.42, 0);
      ctx.lineTo(h * 0.72, 0);
      ctx.stroke();
      // Racket oval head
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.strokeStyle = racketColor;
      ctx.lineWidth = Math.max(2.5, h * 0.045);
      ctx.beginPath();
      ctx.ellipse(h * 0.87, 0, h * 0.17, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Swing motion arc trailing behind the racket head (never crossing through the frame)
      if (swing > 0.18) {
        ctx.strokeStyle = swingStroke === 2 ? 'rgba(255, 138, 92, 0.72)' : 'rgba(255, 252, 224, 0.68)';
        ctx.lineWidth = Math.max(2, h * 0.055 * swing);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, h * 0.92, -0.78 * facing, -0.22 * facing, facing < 0);
        ctx.stroke();
      }
      ctx.restore();

      // Head (chibi proportions)
      const headY = -h * 0.9;
      const headR = h * 0.225;
      ctx.fillStyle = '#fae0c7';
      ctx.strokeStyle = 'rgba(59, 47, 36, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hair cap
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.arc(0, headY - headR * 0.18, headR * 1.03, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();

      // Headband
      ctx.fillStyle = isSelf ? '#2f8f83' : '#fff8e9';
      ctx.fillRect(-headR * 0.95, headY - headR * 0.34, headR * 1.9, headR * 0.2);

      // Cute eyes + blush
      ctx.fillStyle = '#3b2f24';
      const ex = facing * headR * 0.32;
      ctx.beginPath();
      ctx.arc(ex - headR * 0.18, headY + headR * 0.06, headR * 0.11, 0, Math.PI * 2);
      ctx.arc(ex + headR * 0.22, headY + headR * 0.06, headR * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 120, 110, 0.4)';
      ctx.beginPath();
      ctx.ellipse(ex - headR * 0.28, headY + headR * 0.28, headR * 0.14, headR * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawShuttle = (x: number, y: number, ang: number, scale: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.scale(scale, scale);
      // Feather skirt
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#9aa8a4';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-17, -9);
      ctx.lineTo(-14, 0);
      ctx.lineTo(-17, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Feather lines
      ctx.strokeStyle = 'rgba(130, 150, 145, 0.55)';
      ctx.beginPath();
      ctx.moveTo(-2, -1); ctx.lineTo(-15, -6);
      ctx.moveTo(-2, 0); ctx.lineTo(-14, 0);
      ctx.moveTo(-2, 1); ctx.lineTo(-15, 6);
      ctx.stroke();
      // Band & cork
      ctx.fillStyle = '#3f9d76';
      ctx.fillRect(-3, -4.5, 3, 9);
      ctx.fillStyle = '#f6e7c8';
      ctx.strokeStyle = '#8b6a45';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(3.5, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const frame = () => {
      const b = game.badminton;
      const s = b?.state;
      const me = b?.me;
      const { w, h } = resize();
      const now = performance.now() / 1000;
      const dt = Math.min(0.05, Math.max(0.001, now - lastTime));
      lastTime = now;

      if (!b || !s || !me) { raf = requestAnimationFrame(frame); return; }
      const snap = b.snapshot2d(now);
      if (!snap) { raf = requestAnimationFrame(frame); return; }

      // Track running stride & lean smoothly
      const myVel = (snap.meU - myPrevU) / dt;
      const oppVel = (snap.oppU - oppPrevU) / dt;
      myPrevU = snap.meU; oppPrevU = snap.oppU;
      if (Math.abs(myVel) > 0.35) myStride += dt * Math.min(18, Math.abs(myVel) * 2.6);
      if (Math.abs(oppVel) > 0.35) oppStride += dt * Math.min(18, Math.abs(oppVel) * 2.6);
      myLean += (Math.max(-1, Math.min(1, myVel * 0.2)) - myLean) * Math.min(1, dt * 10);
      oppLean += (Math.max(-1, Math.min(1, oppVel * 0.2)) - oppLean) * Math.min(1, dt * 10);

      // Smash micro-shake & floating word burst
      if (snap.mySwing && snap.mySwing.at > lastHitAt && snap.phase === 'rally') {
        lastHitAt = snap.mySwing.at;
        if (snap.mySwing.stroke === 2) { shake = 6; burst = { u: snap.meU, y: 2.8, at: now, hard: true, label: 'ĐẬP!' }; }
      }
      shake *= Math.exp(-dt * 16);

      // Responsive court framing (portrait shows extra sky height; short landscape leaves breathing room above buttons)
      const portrait = h > w;
      const shortLand = !portrait && h <= 460;
      const spanU = portrait ? 16.4 : 18.4;
      const pxPerM = Math.min((w - 28) / spanU, (h * (portrait ? 0.56 : shortLand ? 0.60 : 0.68)) / 6.8);
      const midX = w / 2 + (Math.random() - 0.5) * shake;
      const floorY = h * (portrait ? 0.62 : shortLand ? 0.68 : 0.76) + (Math.random() - 0.5) * shake * 0.7;
      const sx = (u: number) => midX + u * pxPerM;
      const sy = (y: number) => floorY - y * pxPerM;

      // 1. Cozy sunlit park sky
      const sky = ctx.createLinearGradient(0, 0, 0, floorY);
      sky.addColorStop(0, '#9ad3ec');
      sky.addColorStop(0.58, '#dff2ee');
      sky.addColorStop(1, '#fff6dd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Warm sun & drifting clouds
      ctx.fillStyle = 'rgba(255, 241, 184, 0.85)';
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.16, Math.min(w, h) * 0.065, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * w * 0.31 + now * (8 + i * 2)) % (w + 180)) - 90;
        const cy = h * (0.12 + (i % 2) * 0.08);
        const cr = Math.min(w, h) * (0.04 + (i % 3) * 0.008);
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.arc(cx + cr * 0.9, cy - cr * 0.25, cr * 1.1, 0, Math.PI * 2);
        ctx.arc(cx + cr * 1.9, cy, cr * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Distant rolling park hills & rounded trees
      ctx.fillStyle = '#9ac48b';
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      for (let x = 0; x <= w; x += 40) ctx.lineTo(x, floorY - 38 - Math.sin(x * 0.006) * 20 - Math.cos(x * 0.013) * 9);
      ctx.lineTo(w, floorY);
      ctx.closePath();
      ctx.fill();

      const treeSpacing = Math.max(72, w / 9);
      for (let tx = 24; tx < w + 40; tx += treeSpacing) {
        const r = Math.min(34, treeSpacing * 0.34);
        const th = r * 1.2 + Math.sin(tx * 0.1) * 10;
        ctx.fillStyle = '#8b684a';
        ctx.fillRect(tx - r * 0.14, floorY - th, r * 0.28, th);
        ctx.fillStyle = (Math.floor(tx / treeSpacing) % 2 === 0) ? '#6ea66b' : '#5f945d';
        ctx.beginPath();
        ctx.arc(tx, floorY - th - r * 0.2, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Low cream/wood park fence
      ctx.fillStyle = '#e7d5b4';
      ctx.fillRect(0, floorY - 22, w, 6);
      ctx.fillStyle = '#d3ba8f';
      for (let fx = 0; fx < w; fx += 28) ctx.fillRect(fx, floorY - 28, 5, 28);

      // 3. Lower grass lawn with soft mown bands & neat side-view teal court apron
      const grassGrad = ctx.createLinearGradient(0, floorY - 4, 0, h);
      grassGrad.addColorStop(0, '#78b068');
      grassGrad.addColorStop(0.55, '#669d59');
      grassGrad.addColorStop(1, '#54894a');
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, floorY - 4, w, h - floorY + 4);
      // Soft vertical lawn stripes for grounded depth
      const stripeW = Math.max(48, pxPerM * 1.4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      for (let gx = 0; gx < w; gx += stripeW * 2) ctx.fillRect(gx, floorY - 4, stripeW, h - floorY + 4);

      const apronH = Math.max(30, Math.min(54, pxPerM * 0.95));
      const courtL = sx(-PARK.courtZ - 0.9);
      const courtR = sx(PARK.courtZ + 0.9);
      // Subtle grounded court base bevel
      ctx.fillStyle = '#1f645c';
      ctx.beginPath();
      ctx.roundRect(courtL, floorY - 3, courtR - courtL, apronH + 8, [0, 0, 14, 14]);
      ctx.fill();
      ctx.fillStyle = '#2d8b7f';
      ctx.beginPath();
      ctx.roundRect(courtL, floorY - 3, courtR - courtL, apronH, [0, 0, 12, 12]);
      ctx.fill();
      // Top lit strip & white court lines
      ctx.fillStyle = '#3aa496';
      ctx.fillRect(sx(-PARK.courtZ - 0.25), floorY - 3, (PARK.courtZ + 0.25) * 2 * pxPerM, Math.min(20, apronH * 0.5));
      ctx.fillStyle = '#fffdf5';
      const lineDepth = Math.min(18, apronH * 0.48);
      for (const uMark of [-PARK.courtZ, -1.98, 0, 1.98, PARK.courtZ]) {
        ctx.fillRect(sx(uMark) - 2, floorY - 3, 4, uMark === 0 ? lineDepth + 3 : lineDepth);
      }
      ctx.fillRect(sx(-PARK.courtZ), floorY + lineDepth - 6, PARK.courtZ * 2 * pxPerM, 3);

      // 4. Ground landing ring (pulses green when shuttle is inside hit reach!)
      if (snap.shuttle?.landsU !== null && snap.shuttle?.landsU !== undefined) {
        const lx = sx(snap.shuttle.landsU);
        const pulse = 1 + Math.sin(now * 10) * 0.1;
        const ok = snap.shuttle.inReach;
        ctx.save();
        ctx.fillStyle = ok ? 'rgba(93, 245, 155, 0.36)' : 'rgba(255, 226, 122, 0.30)';
        ctx.strokeStyle = ok ? '#6effa8' : '#ffe27a';
        ctx.lineWidth = ok ? 3.2 : 2.5;
        ctx.beginPath();
        ctx.ellipse(lx, floorY + 4, 0.72 * pxPerM * pulse, 0.19 * pxPerM * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const lblSize = Math.max(12, Math.min(19, Math.round(pxPerM * 0.42)));
        ctx.font = `800 ${lblSize}px "Baloo 2", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(20, 56, 48, 0.65)';
        ctx.fillStyle = ok ? '#7cffb2' : '#fff5c2';
        ctx.strokeText(ok ? 'ĐÁNH!' : 'Đứng đây', lx, floorY + apronH + 22);
        ctx.fillText(ok ? 'ĐÁNH!' : 'Đứng đây', lx, floorY + apronH + 22);
        ctx.restore();
      }

      // 5. Net & posts
      const netTopY = sy(PARK.middle);
      ctx.fillStyle = '#3f5f63';
      ctx.fillRect(sx(0) - 4, sy(PARK.post) - 2, 8, floorY - sy(PARK.post) + 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(sx(0) - 3, netTopY, 6, 8);
      // Mesh look
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let ny = netTopY + 8; ny < floorY - 12; ny += 9) { ctx.moveTo(sx(0) - 3, ny); ctx.lineTo(sx(0) + 3, ny); }
      ctx.stroke();

      // 6. Players (me on LEFT, opponent on RIGHT)
      const mySwingAge = snap.mySwing ? now - snap.mySwing.at : 99;
      const oppSwingAge = snap.oppSwing ? now - snap.oppSwing.at : 99;
      const myJump = snap.mySwing?.stroke === 2 && mySwingAge < 0.36 ? Math.sin((mySwingAge / 0.36) * Math.PI) * 0.72 : 0;
      const oppJump = snap.oppSwing?.stroke === 2 && oppSwingAge < 0.36 ? Math.sin((oppSwingAge / 0.36) * Math.PI) * 0.72 : 0;

      drawPlayer(
        sx(snap.oppU), floorY, pxPerM,
        -1, '#e46c56', '#334861', '#4a3528', hex(snap.oppColor),
        oppStride, oppLean, oppJump, oppSwingAge, snap.oppSwing?.stroke ?? 0,
        false, false,
      );
      drawPlayer(
        sx(snap.meU), floorY, pxPerM,
        1, '#f4bc4a', '#24665e', '#3b2b20', hex(snap.myColor),
        myStride, myLean, myJump, mySwingAge, snap.mySwing?.stroke ?? 0,
        true, !!snap.shuttle?.inReach,
      );

      // 7. Shuttlecock + tapered trail
      if (snap.shuttle) {
        const sh = snap.shuttle;
        if (sh.trail.length > 1) {
          ctx.save();
          ctx.lineCap = 'round';
          for (let i = 1; i < sh.trail.length; i++) {
            const a = sh.trail[i - 1], c = sh.trail[i];
            const alpha = (1 - i / sh.trail.length) * (sh.stroke === 2 ? 0.72 : 0.48);
            ctx.strokeStyle = sh.stroke === 2 ? `rgba(255, 168, 102, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
            ctx.lineWidth = Math.max(1.5, (1 - i / sh.trail.length) * (sh.stroke === 2 ? 9 : 5.5));
            ctx.beginPath();
            ctx.moveTo(sx(a.u), sy(a.y));
            ctx.lineTo(sx(c.u), sy(c.y));
            ctx.stroke();
          }
          ctx.restore();
        }
        // Subtle shadow directly below shuttle
        const shShadow = Math.max(0.35, 1 - sh.y * 0.14);
        ctx.fillStyle = 'rgba(20, 56, 48, 0.25)';
        ctx.beginPath();
        ctx.ellipse(sx(sh.u), floorY + 2, 0.26 * pxPerM * shShadow, 0.07 * pxPerM * shShadow, 0, 0, Math.PI * 2);
        ctx.fill();

        const ang = sh.moving ? Math.atan2(-sh.dy, sh.du) : (sh.y < 0.2 ? 0.6 : -0.35);
        const sScale = Math.max(0.75, Math.min(1.25, pxPerM / 46));
        // Glow halo for visibility against clouds
        ctx.fillStyle = sh.inReach ? 'rgba(93, 245, 155, 0.42)' : 'rgba(255, 250, 210, 0.35)';
        ctx.beginPath();
        ctx.arc(sx(sh.u), sy(sh.y), 14 * sScale, 0, Math.PI * 2);
        ctx.fill();
        drawShuttle(sx(sh.u), sy(sh.y), ang, sScale);
      }

      // 8. Floating Smash burst word (scaled to court size & floated clear of shuttle)
      if (burst && now - burst.at < 0.65) {
        const p = (now - burst.at) / 0.65;
        const bSize = Math.max(16, Math.min(34, Math.round(pxPerM * 0.68 + p * 6)));
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.font = `800 ${bSize}px "Baloo 2", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = Math.max(2.5, bSize * 0.14);
        ctx.strokeStyle = '#3b2f24';
        ctx.fillStyle = '#ffd66b';
        const bx = sx(burst.u - 0.9);
        const by = sy(burst.y + 0.9 + p * 1.1);
        ctx.strokeText(burst.label, bx, by);
        ctx.fillText(burst.label, bx, by);
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };

    // Keyboard controls for effortless PC 2D left/right + alternate J/K/L stroke keys
    const held = new Set<string>();
    const syncDir = () => {
      const b = game.badminton;
      if (!b) return;
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      b.moveDir = left === right ? 0 : right ? 1 : -1;
    };
    const onDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        held.add(e.code);
        syncDir();
      } else if (!e.repeat && e.code === 'KeyJ') {
        game.swing(1);
      } else if (!e.repeat && e.code === 'KeyK') {
        game.swing(0);
      } else if (!e.repeat && e.code === 'KeyL') {
        game.swing(2);
      }
    };
    const onUp = (e: KeyboardEvent) => { held.delete(e.code); syncDir(); };
    const onBlur = () => { held.clear(); syncDir(); };
    addEventListener('keydown', onDown);
    addEventListener('keyup', onUp);
    addEventListener('blur', onBlur);
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onDown);
      removeEventListener('keyup', onUp);
      removeEventListener('blur', onBlur);
      if (game.badminton) game.badminton.moveDir = 0;
    };
  }, [game]);

  return <canvas ref={ref} class="court2d-canvas" aria-label="Sân cầu lông 2D màn ngang" />;
}
