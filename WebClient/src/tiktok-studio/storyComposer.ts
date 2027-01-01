import type { StoryScene } from './storyTypes';

export interface ComposerSceneInput {
  scene: StoryScene;
  imageUrl?: string | null;
  audioBlob?: Blob | null;
}

export interface ComposerOptions {
  seriesTitle: string;
  episodeNumber: number;
  episodeTitle: string;
  width: number;
  height: number;
  videoBps: number;
  bgmEnabled: boolean;
  bgmVolume: number; // 0..0.4
  ctaEnding: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  name: string;
  ext: 'mp4' | 'webm';
  durationSec: number;
}

interface PreparedScene {
  scene: StoryScene;
  img: HTMLImageElement | null;
  audioBuffer: AudioBuffer | null;
  startSec: number;
  endSec: number;
  durationSec: number;
  chunks: Array<{ text: string; startFrac: number; endFrac: number }>;
}

const MOOD_PALETTES: Record<string, [string, string, string]> = {
  amber: ['#1f140d', '#6e3d19', '#e5a95d'],
  rain: ['#0e1520', '#24364a', '#7da0be'],
  dusk: ['#1c1324', '#4d2d4a', '#d18c6f'],
  crimson: ['#1b0e10', '#5b1e23', '#cf6d55'],
  lantern: ['#1c130b', '#753d15', '#f2bd66'],
  mist: ['#121a1d', '#2b4247', '#8db0ac'],
  dawn: ['#171322', '#523447', '#e7a97e'],
  gold: ['#1b150c', '#6a4b1f', '#ebcf82'],
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function pickStoryMime(hasAudio: boolean): { mime: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = hasAudio
    ? [
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp9', ext: 'webm' },
        { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ]
    : [
        { mime: 'video/webm;codecs=vp9', ext: 'webm' },
        { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ];
  if (typeof MediaRecorder !== 'undefined') {
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      } catch { /* ignore */ }
    }
  }
  return { mime: 'video/webm', ext: 'webm' };
}

function splitSubtitleChunks(text: string): Array<{ text: string; startFrac: number; endFrac: number }> {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  if (words.length <= 12) return [{ text: clean, startFrac: 0, endFrac: 1 }];

  // Break cleanly into chunks of ~8-11 words so each caption stays readable on a phone screen
  const chunks: string[] = [];
  let buf: string[] = [];
  for (let i = 0; i < words.length; i++) {
    buf.push(words[i]);
    const endsPunct = /[.!?;,…]/.test(words[i].slice(-1));
    if ((buf.length >= 7 && endsPunct) || buf.length >= 11) {
      chunks.push(buf.join(' '));
      buf = [];
    }
  }
  if (buf.length) {
    if (buf.length <= 3 && chunks.length) chunks[chunks.length - 1] += ' ' + buf.join(' ');
    else chunks.push(buf.join(' '));
  }

  const totalChars = Math.max(1, chunks.reduce((s, c) => s + c.length, 0));
  let acc = 0;
  return chunks.map((c, idx) => {
    const startFrac = acc / totalChars;
    acc += c.length;
    const cleaned = idx < chunks.length - 1 ? c.replace(/[,;]\s*$/, '') : c;
    return { text: cleaned, startFrac, endFrac: acc / totalChars };
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Synthesizes a soft, copyright-free emotional minor-key piano/pad loop using Web Audio API. */
function synthesizeBgmBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const totalSamples = Math.max(sr, Math.ceil(durationSec * sr));
  const buffer = ctx.createBuffer(1, totalSamples, sr);
  const data = buffer.getChannelData(0);

  // Warm nostalgic progression: Am - F - C - G (each chord 4 seconds)
  const chords = [
    [220.0, 261.63, 329.63, 392.0], // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 261.63, 329.63, 392.0], // C/G
    [196.0, 246.94, 293.66, 392.0], // G
  ];
  const chordDur = 4.2;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const chordIdx = Math.floor(t / chordDur) % chords.length;
    const localT = t % chordDur;
    const chord = chords[chordIdx];

    // Gentle swell pad envelope
    const padEnv = Math.sin(clamp01(localT / chordDur) * Math.PI);
    let s = 0;
    for (let k = 0; k < chord.length; k++) {
      const f = chord[k];
      s += Math.sin(2 * Math.PI * f * t) * (k === 0 ? 0.34 : 0.14);
      // Soft octave harmonic shimmer
      if (k === 2 || k === 3) {
        s += Math.sin(2 * Math.PI * (f * 2) * t) * 0.03 * padEnv;
      }
    }
    // Delicate plucked note on beat 0 and beat 2.1
    const pluckT = localT < 2.1 ? localT : localT - 2.1;
    const pluckFreq = localT < 2.1 ? chord[3] * 2 : chord[2] * 2;
    const pluckEnv = Math.exp(-pluckT * 2.2) * clamp01(pluckT / 0.02);
    const pluck = Math.sin(2 * Math.PI * pluckFreq * t) * pluckEnv * 0.12;

    // Fade in first 1.2s and fade out last 2.2s
    const masterFade = clamp01(t / 1.2) * clamp01((durationSec - t) / 2.2);
    data[i] = (s * 0.25 * (0.55 + 0.45 * padEnv) + pluck) * masterFade;
  }
  return buffer;
}

export class StoryComposer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private prepared: PreparedScene[] = [];
  private options: ComposerOptions | null = null;
  private totalDuration = 0;
  private previewRaf = 0;
  private previewPlaying = false;
  private previewCtx: AudioContext | null = null;
  private previewNodes: AudioBufferSourceNode[] = [];
  private exportRecorder: MediaRecorder | null = null;
  private exportCancelFlag = false;
  private exportRaf = 0;
  private exportCtx: AudioContext | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
    this.ctx = ctx;
  }

  getTotalDuration(): number {
    return this.totalDuration;
  }

  getSceneStart(index: number): number {
    return this.prepared[index]?.startSec ?? 0;
  }

  async prepare(inputs: ComposerSceneInput[], options: ComposerOptions): Promise<number> {
    this.options = options;
    if (this.canvas.width !== options.width) this.canvas.width = options.width;
    if (this.canvas.height !== options.height) this.canvas.height = options.height;

    const hasAnyAudio = inputs.some(i => Boolean(i.audioBlob));
    const decodeCtx = hasAnyAudio && typeof AudioContext !== 'undefined' ? new AudioContext() : null;
    const list: PreparedScene[] = [];
    let cursor = 0;

    try {
      for (const item of inputs) {
        const img = item.imageUrl ? await loadImage(item.imageUrl) : null;
        let audioBuffer: AudioBuffer | null = null;
        if (item.audioBlob && decodeCtx) {
          try {
            const arr = await item.audioBlob.arrayBuffer();
            if (arr.byteLength >= 44) {
              audioBuffer = await decodeCtx.decodeAudioData(arr.slice(0));
            }
          } catch { /* fallback to estimated duration */ }
        }
        const safeEst = Number.isFinite(item.scene.durationSec) && item.scene.durationSec > 0 ? item.scene.durationSec : 7.5;
        const dur = audioBuffer && Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0
          ? Math.max(2.5, Math.min(60, Math.round((audioBuffer.duration + 0.45) * 100) / 100))
          : Math.max(3.5, Math.min(60, safeEst));
        list.push({
          scene: item.scene,
          img,
          audioBuffer,
          startSec: cursor,
          endSec: cursor + dur,
          durationSec: dur,
          chunks: splitSubtitleChunks(item.scene.subtitle || item.scene.narration),
        });
        cursor += dur;
      }
    } finally {
      if (decodeCtx) {
        try { await decodeCtx.close(); } catch { /* ignore */ }
      }
    }

    this.prepared = list;
    this.totalDuration = Math.max(0.1, cursor);
    return this.totalDuration;
  }

  drawAt(globalSec: number): void {
    const opts = this.options;
    const scenes = this.prepared;
    if (!opts || !scenes.length) return;

    const W = opts.width;
    const H = opts.height;
    const t = Math.max(0, Math.min(this.totalDuration - 0.001, globalSec));

    let curIdx = scenes.length - 1;
    for (let i = 0; i < scenes.length; i++) {
      if (t >= scenes[i].startSec && t < scenes[i].endSec) {
        curIdx = i;
        break;
      }
    }

    const cur = scenes[curIdx];
    const localSec = Math.max(0, t - cur.startSec);
    const localFrac = clamp01(localSec / Math.max(0.1, cur.durationSec));
    const fadeSec = 0.45;

    this.ctx.clearRect(0, 0, W, H);

    // Draw outgoing scene underneath during crossfade
    if (curIdx > 0 && localSec < fadeSec) {
      const prev = scenes[curIdx - 1];
      this.drawVisualLayer(prev, 1, t, W, H);
      const alpha = easeInOut(clamp01(localSec / fadeSec));
      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.drawVisualLayer(cur, localFrac, t, W, H);
      this.ctx.restore();
    } else {
      this.drawVisualLayer(cur, localFrac, t, W, H);
    }

    // Subtle atmospheric vignette top & bottom for readability
    const topGrad = this.ctx.createLinearGradient(0, 0, 0, H * 0.22);
    topGrad.addColorStop(0, 'rgba(10, 7, 5, 0.72)');
    topGrad.addColorStop(1, 'rgba(10, 7, 5, 0)');
    this.ctx.fillStyle = topGrad;
    this.ctx.fillRect(0, 0, W, H * 0.22);

    const botGrad = this.ctx.createLinearGradient(0, H * 0.52, 0, H);
    botGrad.addColorStop(0, 'rgba(10, 7, 5, 0)');
    botGrad.addColorStop(0.55, 'rgba(10, 7, 5, 0.54)');
    botGrad.addColorStop(1, 'rgba(10, 7, 5, 0.88)');
    this.ctx.fillStyle = botGrad;
    this.ctx.fillRect(0, H * 0.52, W, H * 0.48);

    // Top thin segmented progress bar
    const padX = Math.round(W * 0.055);
    const barY = Math.round(H * 0.026);
    const gap = Math.max(3, Math.round(W * 0.008));
    const totalBarW = W - padX * 2;
    const segW = (totalBarW - gap * (scenes.length - 1)) / scenes.length;
    const barH = Math.max(3, Math.round(H * 0.0038));
    for (let i = 0; i < scenes.length; i++) {
      const sx = padX + i * (segW + gap);
      this.ctx.fillStyle = 'rgba(255, 252, 245, 0.26)';
      drawRoundedRect(this.ctx, sx, barY, segW, barH, barH);
      this.ctx.fill();
      const fillFrac = i < curIdx ? 1 : i === curIdx ? localFrac : 0;
      if (fillFrac > 0) {
        this.ctx.fillStyle = '#f1cb77';
        drawRoundedRect(this.ctx, sx, barY, segW * fillFrac, barH, barH);
        this.ctx.fill();
      }
    }

    // Top episode pill badge
    const pillText = `TẬP ${opts.episodeNumber} · ${opts.seriesTitle.toUpperCase()}`;
    const pillFont = Math.round(W * 0.03);
    this.ctx.font = `700 ${pillFont}px "Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif`;
    const pillMaxW = W - padX * 2 - 20;
    let displayPill = pillText;
    while (this.ctx.measureText(displayPill).width > pillMaxW && displayPill.length > 10) {
      displayPill = displayPill.slice(0, -2).trimEnd() + '…';
    }
    const pillW = Math.min(W - padX * 2, this.ctx.measureText(displayPill).width + Math.round(W * 0.068));
    const pillH = Math.round(W * 0.072);
    const pillX = Math.round((W - pillW) / 2);
    const pillY = barY + barH + Math.round(H * 0.018);

    this.ctx.fillStyle = 'rgba(18, 12, 8, 0.72)';
    drawRoundedRect(this.ctx, pillX, pillY, pillW, pillH, pillH / 2);
    this.ctx.fill();
    this.ctx.strokeStyle = 'rgba(241, 203, 119, 0.58)';
    this.ctx.lineWidth = Math.max(1.5, W * 0.0025);
    this.ctx.stroke();

    this.ctx.fillStyle = '#f6dca0';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillText(displayPill, W / 2, pillY + pillH / 2 + 1);

    // Word-timed Vietnamese subtitle card kept above TikTok bottom UI (~22% margin)
    const activeChunk = cur.chunks.find(c => localFrac >= c.startFrac && localFrac <= c.endFrac) ?? cur.chunks[cur.chunks.length - 1];
    if (activeChunk) {
      const subFont = Math.round(W * 0.052);
      const lineH = Math.round(subFont * 1.32);
      this.ctx.font = `700 ${subFont}px "Inter Variable", system-ui, sans-serif`;
      const boxMaxW = Math.round(W * 0.86);
      const lines = wrapLines(this.ctx, activeChunk.text, boxMaxW - Math.round(W * 0.06));
      const padV = Math.round(W * 0.028);
      const cardH = lines.length * lineH + padV * 2;
      const cardW = Math.min(boxMaxW, Math.max(...lines.map(l => this.ctx.measureText(l).width)) + Math.round(W * 0.09));
      const cardX = Math.round((W - cardW) / 2);
      const safeBottom = Math.round(H * 0.78);
      const cardY = safeBottom - cardH;

      this.ctx.save();
      // Subtle gentle pop when chunk starts
      const chunkElapsed = (localFrac - activeChunk.startFrac) * cur.durationSec;
      const popAlpha = clamp01(chunkElapsed / 0.16);
      this.ctx.globalAlpha = 0.72 + 0.28 * popAlpha;

      this.ctx.fillStyle = 'rgba(14, 10, 7, 0.76)';
      drawRoundedRect(this.ctx, cardX, cardY, cardW, cardH, Math.round(W * 0.032));
      this.ctx.fill();
      this.ctx.strokeStyle = 'rgba(255, 240, 204, 0.2)';
      this.ctx.lineWidth = Math.max(1, W * 0.002);
      this.ctx.stroke();

      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      this.ctx.shadowBlur = 8;
      this.ctx.fillStyle = '#fffdf8';

      lines.forEach((line, idx) => {
        const ly = cardY + padV + lineH * idx + lineH / 2;
        this.ctx.fillText(line, W / 2, ly);
      });
      this.ctx.restore();
    }

    // Subtle cliffhanger CTA badge during last 2.8 seconds
    const rem = this.totalDuration - t;
    if (opts.ctaEnding && rem < 2.8) {
      const a = clamp01((2.8 - rem) / 0.45);
      this.ctx.save();
      this.ctx.globalAlpha = a;
      const ctaFont = Math.round(W * 0.034);
      this.ctx.font = `700 ${ctaFont}px "Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif`;
      const tw = Math.min(W * 0.82, this.ctx.measureText(opts.ctaEnding).width + Math.round(W * 0.08));
      const th = Math.round(W * 0.082);
      const tx = (W - tw) / 2;
      const ty = Math.round(H * 0.82);
      this.ctx.fillStyle = '#e5be6a';
      drawRoundedRect(this.ctx, tx, ty, tw, th, th / 2);
      this.ctx.fill();
      this.ctx.fillStyle = '#23180e';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(opts.ctaEnding, W / 2, ty + th / 2 + 1);
      this.ctx.restore();
    }

    // Subtle corner watermark
    const wmFont = Math.round(W * 0.023);
    this.ctx.font = `600 ${wmFont}px "Inter Variable", system-ui, sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = 'rgba(255, 250, 240, 0.46)';
    this.ctx.fillText(`Tập ${opts.episodeNumber} · ${opts.episodeTitle}`, W / 2, Math.round(H * 0.94));
  }

  private drawVisualLayer(ps: PreparedScene, localFrac: number, globalSec: number, W: number, H: number): void {
    const p = easeInOut(clamp01(localFrac));
    const motion = ps.scene.motion || 'zoom_in';

    let scale = 1.06;
    let tx = 0;
    let ty = 0;
    if (motion === 'zoom_in') {
      scale = 1.02 + 0.14 * p;
      ty = -H * 0.015 * p;
    } else if (motion === 'zoom_out') {
      scale = 1.16 - 0.14 * p;
      ty = H * 0.012 * (1 - p);
    } else if (motion === 'pan_left') {
      scale = 1.12;
      tx = W * 0.045 * (0.5 - p);
    } else {
      scale = 1.12;
      tx = -W * 0.045 * (0.5 - p);
    }

    if (ps.img && ps.img.naturalWidth > 0 && ps.img.naturalHeight > 0) {
      // Cover-crop onto 9:16 with Ken Burns scale & pan (zero black bars)
      const iw = ps.img.naturalWidth;
      const ih = ps.img.naturalHeight;
      const baseScale = Math.max(W / iw, H / ih) * scale;
      const dw = iw * baseScale;
      const dh = ih * baseScale;
      const dx = (W - dw) / 2 + tx;
      const dy = (H - dh) / 2 + ty;
      this.ctx.drawImage(ps.img, dx, dy, dw, dh);
      return;
    }

    // Atmospheric procedural cinema backdrop when AI image isn't generated yet
    const [deep, mid, glow] = MOOD_PALETTES[ps.scene.mood] ?? MOOD_PALETTES.amber;
    const grad = this.ctx.createLinearGradient(0, 0, W * 0.35, H);
    grad.addColorStop(0, deep);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(1, '#0d0907');
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, W, H);

    // Moving warm light shaft
    const lx = W * (0.5 + 0.22 * Math.sin(globalSec * 0.28 + ps.scene.index));
    const ly = H * (0.34 + 0.06 * Math.cos(globalSec * 0.21 + ps.scene.index * 1.4));
    const rad = this.ctx.createRadialGradient(lx, ly, W * 0.04, lx, ly, W * 0.72 * scale);
    rad.addColorStop(0, glow + '78');
    rad.addColorStop(0.45, glow + '24');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = rad;
    this.ctx.fillRect(0, 0, W, H);

    // Subtle rain streaks for rain mood, floating dust/lantern bokeh otherwise
    this.ctx.save();
    const seed = ps.scene.index * 97;
    if (ps.scene.mood === 'rain') {
      this.ctx.strokeStyle = 'rgba(220, 235, 250, 0.2)';
      this.ctx.lineWidth = Math.max(1, W * 0.0022);
      for (let i = 0; i < 38; i++) {
        const px = ((seed + i * 73) % 100) / 100 * W;
        const py = (((globalSec * 460 + i * 119) % (H + 140)) - 70);
        this.ctx.beginPath();
        this.ctx.moveTo(px + tx * 0.4, py);
        this.ctx.lineTo(px - W * 0.018 + tx * 0.4, py + H * 0.045);
        this.ctx.stroke();
      }
    } else {
      for (let i = 0; i < 20; i++) {
        const bx = ((seed + i * 47) % 100) / 100 * W + Math.sin(globalSec * 0.5 + i) * 18;
        const by = (((H - (globalSec * (12 + (i % 5) * 6) + i * 97)) % H) + H) % H;
        const br = (W * 0.006) + ((i % 4) * W * 0.008);
        this.ctx.fillStyle = i % 3 === 0 ? glow + '3a' : 'rgba(255, 244, 222, 0.14)';
        this.ctx.beginPath();
        this.ctx.arc(bx, by, br, 0, Math.PI * 2);
        this.ctx.fill();
      }
    }
    this.ctx.restore();

    // Subtle scene number emblem when using mood backdrop so preview feels intentional
    this.ctx.save();
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = 'rgba(255, 245, 225, 0.18)';
    this.ctx.font = `700 ${Math.round(W * 0.24)}px "Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif`;
    this.ctx.fillText(String(ps.scene.index).padStart(2, '0'), W / 2 + tx * 0.35, H * 0.4 + ty * 0.35);

    this.ctx.fillStyle = 'rgba(255, 245, 225, 0.5)';
    this.ctx.font = `500 ${Math.round(W * 0.026)}px "Inter Variable", system-ui, sans-serif`;
    this.ctx.fillText('Chưa có ảnh AI — đang xem khung nền minh họa', W / 2, H * 0.5);
    this.ctx.restore();
  }

  startPreview(startAtSec: number, onTick: (sec: number) => void, onEnd: () => void): void {
    this.stopPreview();
    if (!this.options || !this.prepared.length) return;

    this.previewPlaying = true;
    const clampedStart = Math.max(0, Math.min(this.totalDuration - 0.1, startAtSec));

    let ctxStart = 0;
    const wallStart = performance.now();

    if (typeof AudioContext !== 'undefined') {
      try {
        const ac = new AudioContext();
        this.previewCtx = ac;
        void ac.resume();
        ctxStart = ac.currentTime;

        // Schedule remaining voice clips from clampedStart
        for (const ps of this.prepared) {
          if (!ps.audioBuffer || ps.endSec <= clampedStart) continue;
          const src = ac.createBufferSource();
          src.buffer = ps.audioBuffer;
          src.connect(ac.destination);
          if (ps.startSec >= clampedStart) {
            src.start(ctxStart + (ps.startSec - clampedStart));
          } else {
            src.start(ctxStart, clampedStart - ps.startSec);
          }
          this.previewNodes.push(src);
        }

        // Schedule ambient BGM if enabled
        if (this.options.bgmEnabled && this.options.bgmVolume > 0.005) {
          const rem = Math.max(1, this.totalDuration - clampedStart);
          const bgmBuf = synthesizeBgmBuffer(ac, rem);
          const bgmSrc = ac.createBufferSource();
          bgmSrc.buffer = bgmBuf;
          const gain = ac.createGain();
          gain.gain.value = this.options.bgmVolume;
          bgmSrc.connect(gain);
          gain.connect(ac.destination);
          bgmSrc.start(ctxStart);
          this.previewNodes.push(bgmSrc);
        }
      } catch { /* silent fallback */ }
    }

    const tick = () => {
      if (!this.previewPlaying) return;
      const elapsed = (performance.now() - wallStart) / 1000;
      const t = clampedStart + elapsed;
      if (t >= this.totalDuration) {
        this.drawAt(this.totalDuration - 0.001);
        onTick(this.totalDuration);
        this.stopPreview();
        onEnd();
        return;
      }
      this.drawAt(t);
      onTick(t);
      this.previewRaf = requestAnimationFrame(tick);
    };
    this.previewRaf = requestAnimationFrame(tick);
  }

  stopPreview(): void {
    this.previewPlaying = false;
    cancelAnimationFrame(this.previewRaf);
    for (const n of this.previewNodes) {
      try { n.stop(); } catch { /* ignore */ }
    }
    this.previewNodes = [];
    if (this.previewCtx) {
      try { void this.previewCtx.close(); } catch { /* ignore */ }
      this.previewCtx = null;
    }
  }

  stopExport(): void {
    this.exportCancelFlag = true;
    const mr = this.exportRecorder;
    if (mr && mr.state !== 'inactive') {
      try { mr.stop(); } catch { /* ignore */ }
    }
  }

  async exportVideo(onProgress: (elapsed: number, total: number) => void): Promise<ExportResult | null> {
    this.stopPreview();
    const opts = this.options;
    if (!opts || !this.prepared.length) throw new Error('Chưa có cảnh nào để xuất video.');
    if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) {
      throw new Error('Trình duyệt này chưa hỗ trợ xuất video trực tiếp. Hãy mở bằng Chrome/Edge/Safari mới.');
    }

    this.exportCancelFlag = false;
    const total = this.totalDuration;
    const canvasStream = this.canvas.captureStream(30);
    const hasVoiceOrBgm = this.prepared.some(p => Boolean(p.audioBuffer)) || (opts.bgmEnabled && opts.bgmVolume > 0.005);

    let ac: AudioContext | null = null;
    let stream: MediaStream | null = null;
    let startCtxTime = 0;

    const cleanupResources = () => {
      cancelAnimationFrame(this.exportRaf);
      this.exportRecorder = null;
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
      } else {
        canvasStream.getTracks().forEach(t => t.stop());
      }
      if (ac) {
        try { void ac.close(); } catch { /* ignore */ }
        if (this.exportCtx === ac) this.exportCtx = null;
        ac = null;
      }
    };

    let mr: MediaRecorder;
    let usedMime = 'video/webm';
    let usedExt: 'mp4' | 'webm' = 'webm';

    try {
      let combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      if (hasVoiceOrBgm && typeof AudioContext !== 'undefined') {
        ac = new AudioContext();
        this.exportCtx = ac;
        await ac.resume().catch(() => {});
        const dest = ac.createMediaStreamDestination();
        combinedTracks = [...combinedTracks, ...dest.stream.getAudioTracks()];
        startCtxTime = ac.currentTime + 0.05;

        for (const ps of this.prepared) {
          if (!ps.audioBuffer) continue;
          const src = ac.createBufferSource();
          src.buffer = ps.audioBuffer;
          src.connect(dest);
          src.start(startCtxTime + ps.startSec);
        }

        if (opts.bgmEnabled && opts.bgmVolume > 0.005) {
          const bgmBuf = synthesizeBgmBuffer(ac, total + 0.4);
          const bgmSrc = ac.createBufferSource();
          bgmSrc.buffer = bgmBuf;
          const gain = ac.createGain();
          gain.gain.value = opts.bgmVolume;
          bgmSrc.connect(gain);
          gain.connect(dest);
          bgmSrc.start(startCtxTime);
        }
      }

      stream = new MediaStream(combinedTracks);
      const audioIncluded = stream.getAudioTracks().length > 0;
      const picked = pickStoryMime(audioIncluded);
      try {
        mr = new MediaRecorder(stream, {
          mimeType: picked.mime,
          videoBitsPerSecond: opts.videoBps,
          ...(audioIncluded ? { audioBitsPerSecond: 96_000 } : {}),
        });
      } catch {
        mr = new MediaRecorder(stream);
      }

      usedMime = (mr.mimeType || picked.mime).split(';')[0];
      usedExt = usedMime.includes('mp4') ? 'mp4' : picked.ext;
      this.exportRecorder = mr;
    } catch (err) {
      cleanupResources();
      throw err;
    }

    const chunks: BlobPart[] = [];

    return new Promise((resolve, reject) => {
      let finished = false;
      const cleanup = cleanupResources;

      mr.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      mr.onerror = () => {
        if (finished) return;
        finished = true;
        cleanup();
        reject(new Error('Lỗi MediaRecorder khi xuất video.'));
      };
      mr.onstop = () => {
        if (finished) return;
        finished = true;
        cleanup();
        if (this.exportCancelFlag) {
          resolve(null);
          return;
        }
        const totalSize = chunks.reduce((n, p) => n + (p instanceof Blob ? p.size : (p as ArrayBuffer).byteLength || 0), 0);
        if (!chunks.length || totalSize < 4096) {
          reject(new Error('Không ghi được dữ liệu video (0 byte) — hãy thử chuyển sang 720p hoặc trình duyệt Chrome mới.'));
          return;
        }
        const blob = new Blob(chunks, { type: usedMime });
        const url = URL.createObjectURL(blob);
        const safeSlug = opts.seriesTitle.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'story';
        resolve({
          blob,
          url,
          name: `realm-${safeSlug}-tap${opts.episodeNumber}-${Date.now()}.${usedExt}`,
          ext: usedExt,
          durationSec: Math.round(total * 10) / 10,
        });
      };

      // Draw frame 0 first so the stream starts cleanly with real image pixels
      this.drawAt(0);
      mr.start();

      const wallStart = performance.now();
      let lastUiBucket = -1;
      const tick = () => {
        if (finished) return;
        const elapsed = ac
          ? Math.max(0, ac.currentTime - startCtxTime)
          : Math.max(0, (performance.now() - wallStart) / 1000);

        if (this.exportCancelFlag || elapsed >= total) {
          this.drawAt(Math.min(total - 0.001, elapsed));
          onProgress(total, total);
          if (mr.state !== 'inactive') {
            try { mr.stop(); } catch { /* ignore */ }
          }
          return;
        }

        this.drawAt(elapsed);
        const bucket = Math.floor(elapsed * 4);
        if (bucket !== lastUiBucket) {
          lastUiBucket = bucket;
          onProgress(elapsed, total);
        }
        this.exportRaf = requestAnimationFrame(tick);
      };
      this.exportRaf = requestAnimationFrame(tick);
    });
  }

  dispose(): void {
    this.stopPreview();
    this.stopExport();
  }
}

