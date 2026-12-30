import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { probeVideo } from './limits.mjs';

const DEFAULT_FONTS = [
  'C:\\Windows\\Fonts\\segoeuib.ttf',
  'C:\\Windows\\Fonts\\arialbd.ttf',
  'C:\\Windows\\Fonts\\tahomabd.ttf',
  '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
];

export function findBoldFont(customPath = '') {
  if (customPath && existsSync(customPath)) return customPath;
  for (const p of DEFAULT_FONTS) {
    if (existsSync(p)) return p;
  }
  throw new Error('No bold TTF font found for drawtext overlay. Set AUTOPOST_FONT in .env.');
}

export function escapeFilterPath(p) {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

export function readTemplates(templatesFile) {
  if (!existsSync(templatesFile)) throw new Error(`Templates file not found: ${templatesFile}`);
  const data = JSON.parse(readFileSync(templatesFile, 'utf8'));
  if (!Array.isArray(data?.sources) || data.sources.length === 0) throw new Error('templates.json needs at least one source.');
  if (!Array.isArray(data?.templates) || data.templates.length === 0) throw new Error('templates.json needs at least one template.');
  return data;
}

export function readGeneratedLog(logFile) {
  if (!existsSync(logFile)) return { items: [] };
  try {
    const parsed = JSON.parse(readFileSync(logFile, 'utf8'));
    return Array.isArray(parsed?.items) ? parsed : { items: [] };
  } catch {
    return { items: [] };
  }
}

function writeJsonAtomic(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  renameSync(tmp, filePath);
}

/** Splits a source video into non-overlapping candidate start times. */
export function candidateSegments(duration, clipDuration, skipStart = 6, skipEnd = 8) {
  const usableStart = Math.max(0, skipStart);
  const usableEnd = Math.max(usableStart, duration - skipEnd - clipDuration);
  if (usableEnd < usableStart) {
    return duration >= clipDuration ? [0] : [];
  }
  const step = Math.max(10, Math.floor(clipDuration * 0.75));
  const starts = [];
  for (let s = usableStart; s <= usableEnd; s += step) {
    starts.push(Math.round(s));
  }
  if (starts.length === 0) starts.push(Math.round(usableStart));
  return starts;
}

/** Picks the next fresh (template, source, startSec) combination without repeating recent clips. */
export function pickNextPlan(config, {
  templatesData,
  usedItems = [],
  clipDuration = 28,
  templateId = null,
  sourceFile = null,
  startSec = null,
  probeImpl = probeVideo,
} = {}) {
  const sources = sourceFile
    ? templatesData.sources.filter(s => s.file === sourceFile)
    : templatesData.sources;
  if (sources.length === 0) throw new Error(`Source not found: ${sourceFile}`);

  const templates = templateId
    ? templatesData.templates.filter(t => t.id === templateId)
    : templatesData.templates;
  if (templates.length === 0) throw new Error(`Template not found: ${templateId}`);

  // Pick least-recently-used template first.
  const tplCount = new Map(templates.map(t => [t.id, 0]));
  for (const item of usedItems) {
    if (tplCount.has(item.templateId)) tplCount.set(item.templateId, tplCount.get(item.templateId) + 1);
  }
  const template = [...templates].sort((a, b) => tplCount.get(a.id) - tplCount.get(b.id))[0];

  const validSources = [];
  for (const src of sources) {
    const mediaRoot = config.mediaDir || config.repoRoot;
    const fromMedia = resolve(mediaRoot, src.file);
    const abs = existsSync(fromMedia) ? fromMedia : resolve(config.repoRoot, src.file);
    if (!existsSync(abs)) continue;
    const info = probeImpl(abs);
    if (!info || info.duration < clipDuration) continue;
    const starts = startSec !== null
      ? [Math.max(0, Math.min(Math.floor(info.duration - clipDuration), Number(startSec)))]
      : candidateSegments(info.duration, clipDuration, src.skipStartSec ?? 6, src.skipEndSec ?? 8);
    for (const s of starts) {
      validSources.push({ src, abs, info, startSec: s });
    }
  }
  if (validSources.length === 0) {
    throw new Error('No source video long enough for highlight generation was found.');
  }

  // Prefer unused (file, startSec) pairs; cycle gracefully once all segments have been used.
  const segCount = new Map(validSources.map(v => [`${v.src.file}@${v.startSec}`, 0]));
  for (const item of usedItems) {
    const k = `${item.source}@${item.startSec}`;
    if (segCount.has(k)) segCount.set(k, segCount.get(k) + 1);
  }
  const chosen = [...validSources].sort((a, b) => segCount.get(`${a.src.file}@${a.startSec}`) - segCount.get(`${b.src.file}@${b.startSec}`))[0];

  return {
    template,
    source: chosen.src.file,
    sourcePath: chosen.abs,
    sourceInfo: chosen.info,
    startSec: chosen.startSec,
    durationSec: clipDuration,
  };
}

/** Builds a clean 1080x1920 vertical FFmpeg filtergraph using UTF-8 textfile inputs (safe for Vietnamese!). */
export function buildVerticalFilter({ fontPath, tagFile, hookFile, ctaFile, durationSec }) {
  const f = escapeFilterPath(fontPath);
  const tag = escapeFilterPath(tagFile);
  const hook = escapeFilterPath(hookFile);
  const cta = escapeFilterPath(ctaFile);
  const ctaStart = Math.max(0, durationSec - 6).toFixed(1);

  return [
    '[0:v]split=2[bg0][fg0]',
    '[bg0]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=26,eq=brightness=-0.18:saturation=0.9[bg]',
    '[fg0]scale=-2:740:force_original_aspect_ratio=increase,crop=1080:740[fg]',
    '[bg][fg]overlay=0:590[v1]',
    // Thin champagne-gold accent rails framing the sharp gameplay window.
    '[v1]drawbox=x=0:y=586:w=1080:h=4:color=0xd9b366@0.95:t=fill,drawbox=x=0:y=1330:w=1080:h=4:color=0xd9b366@0.95:t=fill[v2]',
    // Top badge (tag + hook, centered safely away from TikTok edges).
    `[v2]drawtext=fontfile='${f}':textfile='${tag}':fontsize=34:fontcolor=0xf4d38c:x=(w-text_w)/2:y=230:box=1:boxcolor=0x1e1812@0.82:boxborderw=16:line_spacing=8,` +
    `drawtext=fontfile='${f}':textfile='${hook}':fontsize=54:fontcolor=white:x=(w-text_w)/2:y=320:box=1:boxcolor=0x14100c@0.78:boxborderw=26:line_spacing=18:text_align=C,` +
    // Subtle watermark at bottom right inside safe area.
    `drawtext=fontfile='${f}':text='REALM 3D':fontsize=28:fontcolor=white@0.65:x=48:y=1360,` +
    // CTA badge appears in the last 6 seconds above TikTok caption bar.
    `drawtext=fontfile='${f}':textfile='${cta}':fontsize=42:fontcolor=0x1a140e:x=(w-text_w)/2:y=1470:box=1:boxcolor=0xf0cb76@0.96:boxborderw=24:enable='gte(t,${ctaStart})'[outv]`,
  ].join(';');
}

/** Computes next daily slot (e.g. 12:00 & 19:00 +07:00) strictly after the latest scheduled post in queue.json. */
export function nextScheduleSlot(queuePosts, now = new Date(), hoursLocal = [12, 19], offsetHours = 7) {
  const hours = Array.isArray(hoursLocal) ? hoursLocal.filter(h => h >= 0 && h <= 23).sort((a, b) => a - b) : [Number(hoursLocal) || 19];
  const slots = hours.length > 0 ? hours : [19];
  let latestMs = now.getTime();
  for (const p of queuePosts) {
    const ms = Date.parse(p.runAt);
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
  }
  const base = new Date(latestMs + offsetHours * 3600_000);
  const sign = offsetHours >= 0 ? '+' : '-';
  const off = String(Math.abs(offsetHours)).padStart(2, '0');
  for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
    for (const hour of slots) {
      const cand = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + dayOffset, hour, 0, 0));
      if (cand.getTime() - offsetHours * 3600_000 > latestMs) {
        const y = cand.getUTCFullYear();
        const m = String(cand.getUTCMonth() + 1).padStart(2, '0');
        const d = String(cand.getUTCDate()).padStart(2, '0');
        const h = String(hour).padStart(2, '0');
        return `${y}-${m}-${d}T${h}:00:00${sign}${off}:00`;
      }
    }
  }
  return new Date(latestMs + 12 * 3600_000).toISOString();
}

/** Renders a 1080x1920 highlight MP4 using FFmpeg and optionally appends it to queue.json. */
export function generateHighlightVideo(config, {
  templatesFile = config.templatesFile || join(config.toolDir, 'templates.json'),
  outDir = config.generatedDir || join(config.toolDir, 'generated'),
  logFile = config.generatedLogFile || join(config.toolDir, 'generated-log.json'),
  clipDuration = 28,
  templateId = null,
  sourceFile = null,
  startSec = null,
  enqueue = false,
  dryRun = false,
  fontPath = process.env.AUTOPOST_FONT || '',
  now = new Date(),
  platforms = ['tiktok', 'facebook'],
  logger = console,
} = {}) {
  const templatesData = readTemplates(templatesFile);
  const log = readGeneratedLog(logFile);
  const plan = pickNextPlan(config, {
    templatesData,
    usedItems: log.items,
    clipDuration,
    templateId,
    sourceFile,
    startSec,
  });

  const seq = log.items.length + 1;
  const slug = `auto-${String(seq).padStart(3, '0')}-${plan.template.id}`;
  const outPath = join(outDir, `${slug}.mp4`);
  const baseRoot = config.dataDir && resolve(outPath).startsWith(resolve(config.dataDir))
    ? resolve(config.dataDir)
    : resolve(config.repoRoot);
  const relMedia = resolve(outPath).startsWith(baseRoot)
    ? resolve(outPath).slice(baseRoot.length + 1).replace(/\\/g, '/')
    : outPath;

  const queueRaw = existsSync(config.queueFile) ? JSON.parse(readFileSync(config.queueFile, 'utf8')) : { posts: [] };
  const posts = Array.isArray(queueRaw) ? queueRaw : (queueRaw.posts ?? []);
  const runAt = nextScheduleSlot(posts, now, config.autoGenerateHours?.length ? config.autoGenerateHours : [12, 19]);

  if (dryRun) {
    logger.log(`[DRY RUN VIDEO] ${slug}.mp4 | src=${plan.source} @${plan.startSec}s (${plan.durationSec}s) | hook="${plan.template.hook.replace(/\n/g, ' / ')}" | runAt=${runAt}`);
    return { id: slug, outPath, relMedia, plan, runAt, dryRun: true };
  }

  mkdirSync(outDir, { recursive: true });
  const font = findBoldFont(fontPath);
  const txtDir = join(outDir, `.tmp-${slug}`);
  mkdirSync(txtDir, { recursive: true });
  const tagFile = join(txtDir, 'tag.txt');
  const hookFile = join(txtDir, 'hook.txt');
  const ctaFile = join(txtDir, 'cta.txt');

  try {
    writeFileSync(tagFile, plan.template.tag, 'utf8');
    writeFileSync(hookFile, plan.template.hook, 'utf8');
    writeFileSync(ctaFile, plan.template.cta, 'utf8');

    const filterComplex = buildVerticalFilter({ fontPath: font, tagFile, hookFile, ctaFile, durationSec: plan.durationSec });
    const args = [
      '-y',
      '-ss', String(plan.startSec),
      '-t', String(plan.durationSec),
      '-i', plan.sourcePath,
      '-filter_complex', filterComplex,
      '-map', '[outv]',
      '-map', '0:a?',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '19',
      '-maxrate', '8M',
      '-bufsize', '16M',
      '-pix_fmt', 'yuv420p',
      '-fps_mode', 'cfr',
      '-r', '30',
      '-movflags', '+faststart',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-shortest',
      outPath,
    ];
    execFileSync('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'], timeout: 180_000 });
  } finally {
    rmSync(txtDir, { recursive: true, force: true });
  }

  log.items.push({
    id: slug,
    templateId: plan.template.id,
    source: plan.source,
    startSec: plan.startSec,
    durationSec: plan.durationSec,
    file: relMedia,
    createdAt: now.toISOString(),
  });
  writeJsonAtomic(logFile, log);

  if (enqueue) {
    const newPost = {
      id: slug,
      enabled: true,
      runAt,
      platforms,
      facebookMode: 'reel',
      media: relMedia,
      title: plan.template.title,
      caption: { default: plan.template.caption },
    };
    const nextQueue = Array.isArray(queueRaw) ? [...queueRaw, newPost] : { ...queueRaw, posts: [...posts, newPost] };
    writeJsonAtomic(config.queueFile, nextQueue);
    logger.log(`[ENQUEUED] ${slug} -> ${relMedia} | runAt=${runAt}`);
  } else {
    logger.log(`[GENERATED] ${outPath}`);
  }

  return { id: slug, outPath, relMedia, plan, runAt, dryRun: false };
}
