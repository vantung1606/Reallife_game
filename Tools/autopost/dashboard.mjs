#!/usr/bin/env node
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { facebookConfigured, loadConfig, resolveMediaPath, tiktokConfigured } from './lib/config.mjs';
import { mimeOf } from './lib/limits.mjs';
import { buildStatusReport, readQueue, runQueue } from './lib/runner.mjs';
import { entryKey, readState } from './lib/state.mjs';
import { generateHighlightVideo, readGeneratedLog, readTemplates } from './lib/video.mjs';
import { queryTikTokCreatorInfo } from './lib/tiktok.mjs';

const args = process.argv.slice(2);
const valueOf = flag => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};

const PORT = Math.max(1024, Math.min(65535, Number(valueOf('--port') ?? process.env.AUTOPOST_PORT ?? '4177') || 4177));
const HOST = '127.0.0.1';
const config = loadConfig(valueOf('--env') ?? undefined);
const publicDir = join(config.toolDir, 'public');
const ALLOWED_MEDIA = new Set(['.mp4', '.mov', '.webm', '.jpg', '.jpeg', '.png', '.webp']);

const logs = [];
let busy = false;
let busyLabel = '';

function pushLog(level, message) {
  logs.unshift({ at: new Date().toISOString(), level, message: String(message) });
  if (logs.length > 80) logs.length = 80;
}

const uiLogger = {
  log: m => pushLog('info', m),
  warn: m => pushLog('warn', m),
  error: m => pushLog('error', m),
};

function writeJsonAtomic(filePath, data) {
  mkdirSync(resolve(filePath, '..'), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  renameSync(tmp, filePath);
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

async function readJsonBody(req) {
  const chunks = [];
  let len = 0;
  for await (const c of req) {
    len += c.length;
    if (len > 1_000_000) throw new Error('Request body too large');
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function safeMediaPath(rel) {
  if (!rel || typeof rel !== 'string' || rel.includes('\0')) return null;
  const ext = extname(rel).toLowerCase();
  if (!ALLOWED_MEDIA.has(ext)) return null;
  const full = resolveMediaPath(rel, config);
  if (!full || !existsSync(full)) return null;
  const inRepo = full.startsWith(config.repoRoot);
  const inTool = full.startsWith(config.toolDir);
  if (!inRepo && !inTool) return null;
  return full;
}

function buildOverview() {
  const report = buildStatusReport(config);
  const posts = readQueue(config.queueFile);
  const state = readState(config.stateFile);
  const tplPath = join(config.toolDir, 'templates.json');
  const templatesData = existsSync(tplPath) ? readTemplates(tplPath) : { sources: [], templates: [] };
  const genLog = readGeneratedLog(join(config.toolDir, 'generated-log.json'));

  const counts = { totalPosts: posts.length, pending: 0, ok: 0, failed: 0, unknown: 0, disabled: 0, due: 0 };
  const enriched = posts.map(p => {
    const abs = safeMediaPath(p.media);
    const sizeMB = abs ? Number((statSync(abs).size / 1e6).toFixed(2)) : null;
    const isEnabled = p.enabled !== false;
    const isDueNow = isEnabled && Date.parse(p.runAt) <= Date.now();
    if (!isEnabled) counts.disabled++;
    else if (isDueNow) counts.due++;

    const platformDetails = p.platforms.map(pl => {
      const e = state.entries[entryKey(p.id, pl)];
      const st = e?.status ?? 'pending';
      if (st === 'ok') counts.ok++;
      else if (st === 'failed') counts.failed++;
      else if (st === 'unknown' || st === 'in_flight') counts.unknown++;
      else if (isEnabled) counts.pending++;
      return {
        platform: pl,
        status: st,
        attempts: e?.attempts ?? 0,
        remoteId: e?.remoteId ?? null,
        error: e?.error ?? null,
        publishedAt: e?.publishedAt ?? null,
      };
    });

    return {
      id: p.id,
      title: p.title ?? p.id,
      runAt: p.runAt,
      enabled: isEnabled,
      due: isDueNow,
      facebookMode: p.facebookMode ?? null,
      media: p.media ?? null,
      mediaKind: p.media ? (['.mp4', '.mov', '.webm'].includes(extname(p.media).toLowerCase()) ? 'video' : 'image') : 'text',
      mediaExists: Boolean(abs),
      mediaSizeMB: sizeMB,
      previewUrl: abs ? `/media?file=${encodeURIComponent(p.media)}` : null,
      caption: p.caption?.default ?? p.caption?.facebook ?? p.caption?.tiktok ?? '',
      platforms: platformDetails,
    };
  });

  const sourcesAvailable = templatesData.sources.filter(s => Boolean(safeMediaPath(s.file))).length;

  return {
    now: report.now,
    busy,
    busyLabel,
    configured: {
      ...report.configured,
      tiktokPostMode: config.tiktokPostMode,
      tiktokPrivacyLevel: config.tiktokPrivacyLevel,
      platformsFilter: config.platformsFilter,
      autoGenerateMinQueue: config.autoGenerateMinQueue,
      autoGenerateDuration: config.autoGenerateDuration,
    },
    pipeline: {
      sourcesAvailable,
      sourcesTotal: templatesData.sources.length,
      templatesTotal: templatesData.templates.length,
      generatedTotal: genLog.items.length,
      queuePending: counts.pending,
      queueDue: counts.due,
      queueDisabled: counts.disabled,
      publishedOk: counts.ok,
      publishedFailed: counts.failed,
      publishedUnknown: counts.unknown,
    },
    posts: enriched,
    templates: templatesData.templates.map(t => ({
      id: t.id,
      tag: t.tag,
      hook: t.hook,
      cta: t.cta,
      title: t.title,
    })),
    logs,
  };
}

function sameOriginOk(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const u = new URL(origin);
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && Number(u.port || '80') === PORT;
  } catch {
    return false;
  }
}

async function runExclusive(label, fn) {
  if (busy) return { conflict: true, message: `Đang bận: ${busyLabel}` };
  busy = true;
  busyLabel = label;
  try {
    return { conflict: false, data: await fn() };
  } finally {
    busy = false;
    busyLabel = '';
  }
}

pushLog('info', `Dashboard sẵn sàng tại http://${HOST}:${PORT}`);

const server = createServer(async (req, res) => {
  const u = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
    const html = readFileSync(join(publicDir, 'index.html'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return;
  }

  if (req.method === 'GET' && u.pathname === '/api/overview') {
    try {
      return sendJson(res, 200, { ok: true, data: buildOverview() });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: e.message });
    }
  }

  if (req.method === 'GET' && u.pathname === '/api/tiktok/creator-info') {
    try {
      if (!tiktokConfigured(config)) {
        return sendJson(res, 400, { ok: false, error: 'Chưa kết nối tài khoản TikTok.' });
      }
      const info = await queryTikTokCreatorInfo(config);
      return sendJson(res, 200, { ok: true, data: info });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }
  }

  if (req.method === 'GET' && u.pathname === '/media') {
    const full = safeMediaPath(u.searchParams.get('file'));
    if (!full) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const stat = statSync(full);
    const mime = mimeOf(full);
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(stat.size - 1, Number(m[2])) : stat.size - 1;
        if (start <= end && start < stat.size) {
          res.writeHead(206, {
            'Content-Type': mime,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
          });
          createReadStream(full, { start, end }).pipe(res);
          return;
        }
      }
    }
    res.writeHead(200, { 'Content-Type': mime, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
    createReadStream(full).pipe(res);
    return;
  }

  if (req.method === 'POST' && !sameOriginOk(req)) {
    return sendJson(res, 403, { ok: false, error: 'Blocked cross-origin request' });
  }

  try {
    if (req.method === 'POST' && u.pathname === '/api/dry-run') {
      const out = await runExclusive('Đang kiểm tra hàng đợi (Dry-run)', () => runQueue(config, { dryRun: true, logger: uiLogger }));
      if (out.conflict) return sendJson(res, 409, { ok: false, error: out.message });
      return sendJson(res, 200, { ok: true, results: out.data });
    }

    if (req.method === 'POST' && u.pathname === '/api/generate') {
      const body = await readJsonBody(req);
      const out = await runExclusive('Đang dựng video dọc 9:16 bằng FFmpeg', () =>
        generateHighlightVideo(config, {
          clipDuration: Math.max(10, Math.min(90, Number(body.duration ?? config.autoGenerateDuration) || 28)),
          templateId: body.templateId || null,
          enqueue: true,
          fontPath: config.fontPath,
          logger: uiLogger,
        })
      );
      if (out.conflict) return sendJson(res, 409, { ok: false, error: out.message });
      return sendJson(res, 200, { ok: true, id: out.data.id, media: out.data.relMedia, runAt: out.data.runAt });
    }

    if (req.method === 'POST' && u.pathname === '/api/run-due') {
      if (!facebookConfigured(config) && !tiktokConfigured(config)) {
        pushLog('warn', 'Chưa cấu hình token Facebook/TikTok trong .env — chưa thể đăng thật.');
        return sendJson(res, 400, { ok: false, error: 'Chưa điền token Facebook/TikTok trong Tools/autopost/.env.' });
      }
      const out = await runExclusive('Đang chạy các bài đến giờ', () => runQueue(config, { logger: uiLogger }));
      if (out.conflict) return sendJson(res, 409, { ok: false, error: out.message });
      return sendJson(res, 200, { ok: true, results: out.data });
    }

    if (req.method === 'POST' && u.pathname === '/api/post-now') {
      const body = await readJsonBody(req);
      if (!body.id) return sendJson(res, 400, { ok: false, error: 'Thiếu id bài viết' });
      const override = body.tiktokOptions && typeof body.tiktokOptions === 'object' ? body.tiktokOptions : null;
      const runCfg = override?.mode
        ? { ...config, tiktokPostMode: override.mode === 'inbox' ? 'inbox' : 'direct' }
        : config;
      const out = await runExclusive(`Đang đăng bài ${body.id}`, async () => {
        if (!override) {
          return runQueue(runCfg, { postNowId: String(body.id), allowDuplicate: Boolean(body.allowDuplicate), logger: uiLogger });
        }
        // Apply per-post TikTok audit UX choices strictly to this run without mutating queue.json permanently.
        const posts = readQueue(config.queueFile);
        const target = posts.find(p => p.id === String(body.id));
        if (!target) throw new Error(`Không tìm thấy bài: ${body.id}`);
        const orig = {
          tiktokPrivacyLevel: target.tiktokPrivacyLevel,
          disableComment: target.disableComment,
          disableDuet: target.disableDuet,
          disableStitch: target.disableStitch,
        };
        if (override.privacyLevel) target.tiktokPrivacyLevel = String(override.privacyLevel);
        if (typeof override.disableComment === 'boolean') target.disableComment = override.disableComment;
        if (typeof override.disableDuet === 'boolean') target.disableDuet = override.disableDuet;
        if (typeof override.disableStitch === 'boolean') target.disableStitch = override.disableStitch;
        const raw = JSON.parse(readFileSync(config.queueFile, 'utf8'));
        const list = Array.isArray(raw) ? raw : raw.posts;
        const idx = list.findIndex(p => p.id === target.id);
        if (idx >= 0) list[idx] = target;
        writeJsonAtomic(config.queueFile, Array.isArray(raw) ? list : { ...raw, posts: list });
        try {
          return await runQueue(runCfg, { postNowId: String(body.id), allowDuplicate: Boolean(body.allowDuplicate), logger: uiLogger });
        } finally {
          const cur = JSON.parse(readFileSync(config.queueFile, 'utf8'));
          const cl = Array.isArray(cur) ? cur : cur.posts;
          const ci = cl.findIndex(p => p.id === target.id);
          if (ci >= 0) {
            for (const [k, v] of Object.entries(orig)) {
              if (v === undefined) delete cl[ci][k];
              else cl[ci][k] = v;
            }
            writeJsonAtomic(config.queueFile, Array.isArray(cur) ? cl : { ...cur, posts: cl });
          }
        }
      });
      if (out.conflict) return sendJson(res, 409, { ok: false, error: out.message });
      if (!out.data || out.data.length === 0) {
        const msg = config.platformsFilter.length > 0
          ? `Bài "${body.id}" không thuộc kênh đang bật (${config.platformsFilter.join(', ')}). Hiện đang chỉ bật TikTok nên bài Facebook-only sẽ tạm bỏ qua.`
          : `Không có kênh nào được chạy cho bài "${body.id}".`;
        pushLog('warn', msg);
        return sendJson(res, 400, { ok: false, error: msg });
      }
      const bad = out.data.find(r => r.status === 'failed' || r.status === 'unknown' || r.status === 'invalid' || r.status === 'blocked_unknown');
      if (bad) return sendJson(res, 400, { ok: false, error: bad.error || bad.status, results: out.data });
      const skipped = out.data.every(r => r.status === 'skipped_already_ok');
      if (skipped) {
        const msg = `Bài "${body.id}" đã được đăng trước đó rồi (chống đăng trùng).`;
        pushLog('info', msg);
        return sendJson(res, 200, { ok: true, message: msg, results: out.data });
      }
      return sendJson(res, 200, { ok: true, message: `Đã đăng xong bài "${body.id}"!`, results: out.data });
    }

    if (req.method === 'POST' && u.pathname === '/api/toggle') {
      const body = await readJsonBody(req);
      const raw = JSON.parse(readFileSync(config.queueFile, 'utf8'));
      const posts = Array.isArray(raw) ? raw : raw.posts;
      const target = posts.find(p => p.id === body.id);
      if (!target) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy bài' });
      target.enabled = Boolean(body.enabled);
      writeJsonAtomic(config.queueFile, Array.isArray(raw) ? posts : { ...raw, posts });
      pushLog('info', `${target.enabled ? 'Đã bật' : 'Đã tạm tắt'} lịch bài "${target.id}"`);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && u.pathname === '/api/delete') {
      const body = await readJsonBody(req);
      const raw = JSON.parse(readFileSync(config.queueFile, 'utf8'));
      const posts = Array.isArray(raw) ? raw : raw.posts;
      const next = posts.filter(p => p.id !== body.id);
      if (next.length === posts.length) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy bài' });
      writeJsonAtomic(config.queueFile, Array.isArray(raw) ? next : { ...raw, posts: next });
      pushLog('warn', `Đã xoá bài "${body.id}" khỏi queue.json`);
      return sendJson(res, 200, { ok: true });
    }
  } catch (e) {
    pushLog('error', e.message);
    return sendJson(res, 500, { ok: false, error: e.message });
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, HOST, () => {
  console.log(`REALM AutoPost Dashboard đang chạy tại: http://${HOST}:${PORT}`);
});

