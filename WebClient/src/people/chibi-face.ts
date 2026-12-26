import { EYE_COLORS, type ChibiExpression } from './chibi-style';

export interface ChibiFaceParams {
  expression: ChibiExpression;
  blink: boolean;
  talking: boolean;
  blush: number; // 0..1
  eyeColorIndex: number;
  appearance: Record<string, number>;
  skinHex: string;
}

/**
 * Draws an ultra-crisp 1024×1024 Storybook Anime face texture onto the PLANAR-UV
 * face patch extracted straight from `chibi_base_body.glb`!
 * ZERO equirectangular distortion — every circle, highlight, eyelash, brow,
 * freckle, blush, and smile is 100% geometrically true!
 */
export function drawChibiFaceCanvas(ctx: CanvasRenderingContext2D, p: ChibiFaceParams): void {
  const W = 1024;
  const H = 1024;
  ctx.clearRect(0, 0, W, H);

  const a = p.appearance;
  const eyeColor = EYE_COLORS[Math.max(0, Math.min(EYE_COLORS.length - 1, p.eyeColorIndex))]!;

  // Map backend appearance_parameters cleanly to visual Chibi sliders!
  const eyeScale = 1 + (a['face.eye_size'] ?? 0) * 0.22;
  const eyeOpenScale = 1 + (a['face.eye_height'] ?? 0) * 0.16;
  const eyeGap = 188 + (a['face.eye_spacing'] ?? 0) * 40; // half-spacing from center 512
  const eyeTilt = (a['face.eye_tilt'] ?? 0) * 0.2;
  const eyelidMood = a['face.eyelid'] ?? 0; // <0 droopy sweet, >0 sharp cat
  const browH = (a['face.brow_height'] ?? 0) * 34;
  const browThick = 1 + (a['face.brow_thickness'] ?? 0) * 0.42;
  const browAngle = (a['face.brow_angle'] ?? 0) * 20;
  const mouthW = 1 + (a['face.mouth_width'] ?? 0) * 0.28;
  const mouthCorner = (a['face.mouth_corner'] ?? 0) * 18;
  const freckles = Math.max(0, Math.min(1, a['skin.freckles'] ?? 0));
  const noseW = 1 + (a['face.nose_width'] ?? 0) * 0.35;

  // Soft blush cheeks (radial airbrush + cute diagonal anime lines on shy/happy/laugh)
  const exprBlush = p.expression === 'shy' ? 0.35 : p.expression === 'happy' || p.expression === 'laugh' || p.expression === 'wink' ? 0.18 : 0;
  const blushAlpha = Math.min(0.68, p.blush * 0.42 + exprBlush);
  if (blushAlpha > 0.02) {
    for (const cx of [512 - eyeGap - 45, 512 + eyeGap + 45]) {
      const bg = ctx.createRadialGradient(cx, 668, 12, cx, 668, 108);
      bg.addColorStop(0, `rgba(255,108,136,${blushAlpha})`);
      bg.addColorStop(0.55, `rgba(255,134,158,${blushAlpha * 0.48})`);
      bg.addColorStop(1, 'rgba(255,134,158,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(cx, 668, 112, 58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.expression === 'shy' || p.expression === 'laugh') {
      ctx.strokeStyle = 'rgba(255,96,128,0.45)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (const cx of [512 - eyeGap - 45, 512 + eyeGap + 45]) {
        for (const ox of [-28, 0, 28]) {
          ctx.beginPath();
          ctx.moveTo(cx + ox - 8, 678);
          ctx.lineTo(cx + ox + 8, 654);
          ctx.stroke();
        }
      }
    }
  }

  // Cute freckles across cheeks & nose bridge when enabled
  if (freckles > 0.05) {
    ctx.fillStyle = `rgba(168,98,74,${0.25 + freckles * 0.45})`;
    const spots: [number, number, number][] = [
      [340, 646, 5], [312, 658, 4], [362, 664, 4.5], [295, 640, 3.5], [335, 676, 3.5],
      [684, 646, 5], [712, 658, 4], [662, 664, 4.5], [729, 640, 3.5], [689, 676, 3.5],
      [486, 616, 3.5], [538, 616, 3.5], [512, 622, 3],
    ];
    for (const [fx, fy, fr] of spots) {
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Tiny soft warm tint accent directly under the GLB's real sculpted 3D nose
  const noseGlow = ctx.createRadialGradient(512, 646, 2, 512, 646, 22 * noseW);
  noseGlow.addColorStop(0, 'rgba(220,126,108,0.22)');
  noseGlow.addColorStop(1, 'rgba(220,126,108,0)');
  ctx.fillStyle = noseGlow;
  ctx.beginPath();
  ctx.ellipse(512, 648, 20 * noseW, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw eyes (left = false, right = true)
  const eyeY = 538;
  const drawEye = (cx: number, isRight: boolean): void => {
    const s = isRight ? 1 : -1;
    const isWinkEye = p.expression === 'wink' && isRight;
    const closed = p.blink || p.expression === 'asleep' || p.expression === 'laugh' || isWinkEye;
    const happyArc = p.expression === 'happy' || p.expression === 'laugh' || isWinkEye;

    ctx.save();
    ctx.translate(cx, eyeY);
    ctx.rotate(s * eyeTilt);

    if (closed) {
      ctx.strokeStyle = '#2d1710';
      ctx.lineWidth = 22 * Math.sqrt(eyeScale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (happyArc) {
        ctx.arc(0, 32, 92 * eyeScale, Math.PI * 1.15, Math.PI * 1.85);
      } else {
        ctx.arc(0, -18, 86 * eyeScale, Math.PI * 0.16, Math.PI * 0.84);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    const rx = 108 * eyeScale;
    const ry = (p.expression === 'surprised' ? 126 : 114) * eyeScale * eyeOpenScale;

    // 1. Crisp sclera base with subtle outer shadow
    ctx.fillStyle = '#fffdfd';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clip inner eye interior
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    // Soft upper eyelid ambient occlusion shadow across sclera
    const lidGrad = ctx.createLinearGradient(0, -ry, 0, -ry + 72 * eyeScale);
    lidGrad.addColorStop(0, 'rgba(65,36,44,0.32)');
    lidGrad.addColorStop(1, 'rgba(65,36,44,0)');
    ctx.fillStyle = lidGrad;
    ctx.fillRect(-rx - 10, -ry - 10, rx * 2 + 20, 86 * eyeScale);

    // 2. Multi-layer jewel anime iris
    const irx = rx * 0.78;
    const iry = ry * 0.82;
    const iy = 6 * eyeScale;
    const irisGrad = ctx.createLinearGradient(0, iy - iry, 0, iy + iry);
    irisGrad.addColorStop(0, eyeColor.dark);
    irisGrad.addColorStop(0.45, eyeColor.mid);
    irisGrad.addColorStop(0.78, eyeColor.light);
    irisGrad.addColorStop(1, eyeColor.glow);
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(0, iy, irx, iry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle iris radial star lines for depth
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * irx * 0.45, iy + Math.sin(ang) * iry * 0.45);
      ctx.lineTo(Math.cos(ang) * irx * 0.92, iy + Math.sin(ang) * iry * 0.92);
      ctx.stroke();
    }

    // Crisp outer iris rim ring
    ctx.strokeStyle = eyeColor.dark;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, iy, irx, iry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Deep glossy pupil
    ctx.fillStyle = '#120706';
    ctx.beginPath();
    ctx.ellipse(0, iy - 4, irx * 0.5, iry * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. Luminous bottom crescent bounce light
    ctx.fillStyle = eyeColor.glow;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(0, iy + iry * 0.62, irx * 0.52, iry * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 5. Storybook white sparkle catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-irx * 0.36, iy - iry * 0.42, 26 * eyeScale, 32 * eyeScale, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(irx * 0.42, iy + iry * 0.32, 13 * eyeScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(-irx * 0.55, iy + iry * 0.14, 7 * eyeScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.restore(); // end sclera clip

    // 6. Sculpted thick curved upper eyelash arch (+ optional cat wing via eyelidMood)
    ctx.strokeStyle = '#21100b';
    ctx.lineWidth = (22 + (eyelidMood > 0 ? 4 : 0)) * Math.sqrt(eyeScale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-rx * 0.92, -ry * (0.28 - s * eyelidMood * 0.12));
    ctx.quadraticCurveTo(0, -ry * 1.18, rx * 0.92, -ry * (0.28 + s * eyelidMood * 0.12));
    ctx.stroke();

    // Cute outer lash flicks
    ctx.lineWidth = 13 * Math.sqrt(eyeScale);
    ctx.beginPath();
    ctx.moveTo(s * rx * 0.86, -ry * 0.35);
    ctx.lineTo(s * rx * 1.09, -ry * 0.56);
    ctx.stroke();
    ctx.lineWidth = 9 * Math.sqrt(eyeScale);
    ctx.beginPath();
    ctx.moveTo(s * rx * 0.78, -ry * 0.52);
    ctx.lineTo(s * rx * 0.98, -ry * 0.74);
    ctx.stroke();

    // Soft subtle double eyelid crease line
    ctx.strokeStyle = 'rgba(130,72,62,0.42)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -ry * 0.2, rx * 0.74, Math.PI * 1.24, Math.PI * 1.76);
    ctx.stroke();

    // Delicate lower lash rim
    ctx.strokeStyle = 'rgba(54,28,22,0.42)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, ry * 0.08, rx * 0.82, Math.PI * 0.26, Math.PI * 0.74);
    ctx.stroke();

    ctx.restore();
  };

  drawEye(512 - eyeGap, false);
  drawEye(512 + eyeGap, true);

  // Expressive curved eyebrows
  ctx.strokeStyle = '#533528';
  ctx.lineWidth = 13 * browThick;
  ctx.lineCap = 'round';
  const exprBrowY = p.expression === 'surprised' ? -30 : p.expression === 'angry' ? 28 : p.expression === 'sad' ? -8 : 0;
  const exprBrowTilt = p.expression === 'angry' ? 32 : p.expression === 'sad' || p.expression === 'shy' ? -24 : 0;
  for (const [cx, s] of [[512 - eyeGap, -1], [512 + eyeGap, 1]] as const) {
    const by = 358 - browH + exprBrowY;
    const tilt = browAngle + exprBrowTilt;
    ctx.beginPath();
    ctx.moveTo(cx - s * 62, by - tilt * 0.45);
    ctx.quadraticCurveTo(cx, by - 22, cx + s * 62, by + tilt * 0.45);
    ctx.stroke();
  }

  // Expressive mouth
  const my = 696;
  ctx.lineCap = 'round';
  const mw = 74 * mouthW;
  if (p.expression === 'happy' || p.expression === 'laugh' || (p.talking && p.expression !== 'sad' && p.expression !== 'angry')) {
    const depth = p.expression === 'laugh' ? 92 : 72;
    ctx.fillStyle = '#cf5266';
    ctx.beginPath();
    ctx.moveTo(512 - mw, my - 10);
    ctx.quadraticCurveTo(512, my + depth, 512 + mw, my - 10);
    ctx.quadraticCurveTo(512, my + 4, 512 - mw, my - 10);
    ctx.closePath();
    ctx.fill();
    // Soft pink tongue
    ctx.fillStyle = '#ff98aa';
    ctx.beginPath();
    ctx.ellipse(512, my + depth * 0.4, mw * 0.46, depth * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    // Crisp cute tooth highlight strip
    ctx.fillStyle = '#fffdfd';
    ctx.fillRect(512 - mw * 0.56, my - 4, mw * 1.12, 12);
    ctx.strokeStyle = '#6c262d';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(512 - mw, my - 10);
    ctx.quadraticCurveTo(512, my + depth, 512 + mw, my - 10);
    ctx.stroke();
  } else if (p.expression === 'surprised') {
    ctx.fillStyle = '#cf5266';
    ctx.beginPath();
    ctx.ellipse(512, my + 12, 34 * mouthW, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6c262d';
    ctx.lineWidth = 7.5;
    ctx.stroke();
  } else if (p.expression === 'sad' || p.expression === 'angry') {
    ctx.strokeStyle = '#6c262d';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(512 - mw * 0.72, my + 24);
    ctx.quadraticCurveTo(512, my - 18, 512 + mw * 0.72, my + 24);
    ctx.stroke();
  } else if (p.expression === 'shy' || p.expression === 'wink') {
    // Cute cat-like ":3" smile
    ctx.strokeStyle = '#6c262d';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(512 - mw * 0.68, my);
    ctx.quadraticCurveTo(512 - mw * 0.34, my + 30, 512, my + 2);
    ctx.quadraticCurveTo(512 + mw * 0.34, my + 30, 512 + mw * 0.68, my);
    ctx.stroke();
  } else {
    // Sweet warm smile with soft rosy lip fill
    ctx.fillStyle = 'rgba(229,111,128,0.62)';
    ctx.beginPath();
    ctx.moveTo(512 - mw * 0.65, my - mouthCorner);
    ctx.quadraticCurveTo(512, my + 42, 512 + mw * 0.65, my - mouthCorner);
    ctx.quadraticCurveTo(512, my + 12, 512 - mw * 0.65, my - mouthCorner);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6c262d';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(512 - mw * 0.65, my - mouthCorner);
    ctx.quadraticCurveTo(512, my + 42, 512 + mw * 0.65, my - mouthCorner);
    ctx.stroke();
  }
}
