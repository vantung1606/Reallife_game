import { existsSync, readFileSync } from 'node:fs';
import { facebookConfigured, resolveMediaPath, tiktokConfigured } from './config.mjs';
import { publishFacebook } from './facebook.mjs';
import { validatePostForPlatform } from './limits.mjs';
import { claimEntry, entryKey, finishEntry, readState } from './state.mjs';
import { publishTikTok } from './tiktok.mjs';

export function readQueue(queueFile) {
  if (!existsSync(queueFile)) {
    throw new Error(`Queue file not found: ${queueFile}`);
  }
  const parsed = JSON.parse(readFileSync(queueFile, 'utf8'));
  const posts = Array.isArray(parsed) ? parsed : parsed?.posts;
  if (!Array.isArray(posts)) {
    throw new Error(`Queue file must contain a JSON array or { "posts": [...] }: ${queueFile}`);
  }
  const seen = new Set();
  for (const p of posts) {
    if (!p?.id || typeof p.id !== 'string') throw new Error('Every post must have a string "id".');
    if (seen.has(p.id)) throw new Error(`Duplicate post id in queue: ${p.id}`);
    seen.add(p.id);
    if (!Array.isArray(p.platforms) || p.platforms.length === 0) {
      throw new Error(`Post "${p.id}" must specify at least one platform in "platforms".`);
    }
    if (!p.runAt || Number.isNaN(Date.parse(p.runAt))) {
      throw new Error(`Post "${p.id}" has invalid "runAt" timestamp: ${p.runAt}`);
    }
  }
  return posts;
}

export async function notifyTelegram(config, text, fetchImpl = fetch) {
  if (!config.telegramBotToken || !config.telegramChatId) return false;
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: config.telegramChatId, text, disable_web_page_preview: true }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function isDue(post, now = new Date()) {
  if (post.enabled === false) return false;
  return Date.parse(post.runAt) <= now.getTime();
}

export function buildStatusReport(config, now = new Date()) {
  const posts = readQueue(config.queueFile);
  const state = readState(config.stateFile);
  return {
    now: now.toISOString(),
    configured: {
      facebook: facebookConfigured(config),
      tiktok: tiktokConfigured(config),
      telegramAlerts: Boolean(config.telegramBotToken && config.telegramChatId),
    },
    posts: posts.map(p => ({
      id: p.id,
      runAt: p.runAt,
      enabled: p.enabled !== false,
      due: isDue(p, now),
      media: p.media ?? null,
      platforms: Object.fromEntries(p.platforms.map(pl => [pl, state.entries[entryKey(p.id, pl)]?.status ?? 'pending'])),
    })),
  };
}

export async function runQueue(config, {
  dryRun = false,
  postNowId = null,
  allowDuplicate = false,
  now = new Date(),
  fetchImpl = fetch,
  pollMs = 5000,
  maxPolls = 36,
  skipProbe = false,
  logger = console,
} = {}) {
  const posts = readQueue(config.queueFile);
  const targets = postNowId
    ? posts.filter(p => p.id === postNowId)
    : dryRun
      ? posts.filter(p => p.enabled !== false)
      : posts.filter(p => isDue(p, now));

  if (postNowId && targets.length === 0) {
    throw new Error(`Post id not found in queue: ${postNowId}`);
  }

  const results = [];

  for (const post of targets) {
    const mediaPath = resolveMediaPath(post.media, config);
    const activePlatforms = Array.isArray(config.platformsFilter) && config.platformsFilter.length > 0
      ? post.platforms.filter(pl => config.platformsFilter.includes(pl))
      : post.platforms;
    for (const platform of activePlatforms) {
      let validated;
      try {
        validated = validatePostForPlatform(post, platform, mediaPath, { skipProbe });
      } catch (e) {
        logger.error(`[VALIDATE ERROR] ${post.id} (${platform}): ${e.message}`);
        results.push({ postId: post.id, platform, status: 'invalid', error: e.message });
        continue;
      }

      if (dryRun) {
        const extra = platform === 'tiktok'
          ? ` | chunks=${validated.chunks.totalChunkCount} (${(validated.size / 1e6).toFixed(2)} MB)${validated.video ? ` | ${validated.video.width}x${validated.video.height} ${validated.video.duration.toFixed(1)}s` : ''}`
          : ` | mode=${post.facebookMode === 'reel' && validated.mediaKind === 'video' ? 'reel' : validated.mediaKind} (${(validated.size / 1e6).toFixed(2)} MB)`;
        logger.log(`[DRY RUN OK] ${post.id} -> ${platform}${extra} | runAt=${post.runAt}`);
        results.push({ postId: post.id, platform, status: 'dry_run_ok', chunks: validated.chunks?.totalChunkCount ?? 0 });
        continue;
      }

      const claim = claimEntry(config.stateFile, post, platform, validated.caption, mediaPath, allowDuplicate);
      if (claim.action === 'skip') {
        results.push({ postId: post.id, platform, status: 'skipped_already_ok', remoteId: claim.entry.remoteId });
        continue;
      }
      if (claim.action === 'blocked_unknown') {
        const msg = `Blocked auto-retry because previous attempt is "${claim.entry.status}". Check ${platform} first, then re-run with --allow-duplicate if not posted.`;
        logger.warn(`[BLOCKED] ${post.id} (${platform}): ${msg}`);
        results.push({ postId: post.id, platform, status: 'blocked_unknown', error: msg });
        continue;
      }

      try {
        const res = platform === 'facebook'
          ? await publishFacebook(config, post, validated, mediaPath, fetchImpl)
          : await publishTikTok(config, post, validated, mediaPath, { fetchImpl, pollMs, maxPolls });

        finishEntry(config.stateFile, post.id, platform, 'ok', {
          remoteId: res.remoteId,
          mode: res.mode,
          error: null,
          publishedAt: new Date().toISOString(),
        });
        logger.log(`[PUBLISHED] ${post.id} -> ${platform} (${res.mode}) id=${res.remoteId}`);
        await notifyTelegram(config, `[REALM AutoPost] Đã đăng ${post.id} lên ${platform} (${res.mode}). ID: ${res.remoteId}`, fetchImpl);
        results.push({ postId: post.id, platform, status: 'ok', remoteId: res.remoteId, mode: res.mode });
      } catch (e) {
        const outcome = e.outcome === 'unknown' ? 'unknown' : 'failed';
        finishEntry(config.stateFile, post.id, platform, outcome, { error: e.message });
        logger.error(`[${outcome.toUpperCase()}] ${post.id} -> ${platform}: ${e.message}`);
        await notifyTelegram(config, `[REALM AutoPost] Lỗi (${outcome}) khi đăng ${post.id} lên ${platform}: ${e.message}`, fetchImpl);
        results.push({ postId: post.id, platform, status: outcome, error: e.message });
      }
    }
  }

  return results;
}

