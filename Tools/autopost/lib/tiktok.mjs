import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PublishError } from './facebook.mjs';

async function readJson(res) {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

function readSavedTokens(filePath) {
  if (!existsSync(filePath)) return null;
  try { return JSON.parse(readFileSync(filePath, 'utf8')); } catch { return null; }
}

function saveTokens(filePath, tokens) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(tokens, null, 2) + '\n', 'utf8');
  renameSync(tmp, filePath);
}

/** Refreshes TikTok OAuth access token using the stored or .env refresh token. */
export async function refreshTikTokToken(config, fetchImpl = fetch) {
  const saved = readSavedTokens(config.tokenFile);
  const refreshToken = saved?.refresh_token || config.tiktokRefreshToken;
  if (!refreshToken || !config.tiktokClientKey || !config.tiktokClientSecret) {
    throw new PublishError('Missing TIKTOK_REFRESH_TOKEN, TIKTOK_CLIENT_KEY, or TIKTOK_CLIENT_SECRET.', { outcome: 'failed', code: 'not_configured' });
  }
  const body = new URLSearchParams({
    client_key: config.tiktokClientKey,
    client_secret: config.tiktokClientSecret,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  const res = await fetchImpl(`${config.tiktokApiBase}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await readJson(res);
  if (!res.ok || data?.error || !data?.access_token) {
    throw new PublishError(data?.error_description || data?.error || `TikTok token refresh HTTP ${res.status}`, {
      outcome: 'failed',
      status: res.status,
      code: String(data?.error ?? ''),
    });
  }
  const record = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken,
    expires_at: Date.now() + Math.max(60, Number(data.expires_in ?? 86400) - 120) * 1000,
    updated_at: new Date().toISOString(),
  };
  saveTokens(config.tokenFile, record);
  return record.access_token;
}

export async function getTikTokAccessToken(config, fetchImpl = fetch) {
  const saved = readSavedTokens(config.tokenFile);
  if (saved?.access_token && Number(saved.expires_at ?? 0) > Date.now()) {
    return saved.access_token;
  }
  if (saved?.refresh_token || (config.tiktokRefreshToken && config.tiktokClientKey && config.tiktokClientSecret)) {
    return refreshTikTokToken(config, fetchImpl);
  }
  if (config.tiktokAccessToken) return config.tiktokAccessToken;
  throw new PublishError('Missing TikTok credentials.', { outcome: 'failed', code: 'not_configured' });
}

function ttError(data, fallback) {
  const code = data?.error?.code;
  const msg = data?.error?.message;
  if (code && code !== 'ok') return `${msg || code} (${code})`;
  return fallback;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function queryTikTokCreatorInfo(config, fetchImpl = fetch) {
  let token = await getTikTokAccessToken(config, fetchImpl);
  const doQuery = () => fetchImpl(`${config.tiktokApiBase}/v2/post/publish/creator_info/query/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: '{}',
  });
  let res = await doQuery();
  let data = await readJson(res);
  if (res.status === 401 && config.tiktokClientKey && config.tiktokClientSecret && (config.tiktokRefreshToken || existsSync(config.tokenFile))) {
    token = await refreshTikTokToken(config, fetchImpl);
    res = await doQuery();
    data = await readJson(res);
  }
  if (!res.ok || (data?.error?.code && data.error.code !== 'ok') || !data?.data) {
    throw new PublishError(ttError(data, `creator_info HTTP ${res.status}`), { outcome: 'failed', status: res.status });
  }
  return data.data;
}

/**
 * Publishes a video to TikTok using Content Posting API v2 (`FILE_UPLOAD`).
 * Supports `direct` (Direct Post) and `inbox` (drafts in creator inbox before audit).
 */
export async function publishTikTok(config, post, validated, mediaPath, { fetchImpl = fetch, pollMs = 5000, maxPolls = 36 } = {}) {
  let token = await getTikTokAccessToken(config, fetchImpl);
  const buf = readFileSync(mediaPath);
  const { chunkSize, totalChunkCount, ranges } = validated.chunks;
  const mode = post.tiktokMode === 'inbox' || config.tiktokPostMode === 'inbox' ? 'inbox' : 'direct';
  const initPath = mode === 'inbox'
    ? '/v2/post/publish/inbox/video/init/'
    : '/v2/post/publish/video/init/';

  const initPayload = mode === 'inbox'
    ? {
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: buf.length,
          chunk_size: chunkSize,
          total_chunk_count: totalChunkCount,
        },
      }
    : {
        post_info: {
          title: validated.caption,
          privacy_level: post.tiktokPrivacyLevel || config.tiktokPrivacyLevel || 'SELF_ONLY',
          disable_comment: Boolean(post.disableComment),
          disable_duet: Boolean(post.disableDuet),
          disable_stitch: Boolean(post.disableStitch),
        },
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: buf.length,
          chunk_size: chunkSize,
          total_chunk_count: totalChunkCount,
        },
      };

  const doInit = async () => fetchImpl(`${config.tiktokApiBase}${initPath}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(initPayload),
  });

  let initRes = await doInit();
  let initData = await readJson(initRes);
  if (initRes.status === 401 && config.tiktokClientKey && config.tiktokClientSecret && (config.tiktokRefreshToken || existsSync(config.tokenFile))) {
    token = await refreshTikTokToken(config, fetchImpl);
    initRes = await doInit();
    initData = await readJson(initRes);
  }
  if (!initRes.ok || (initData?.error?.code && initData.error.code !== 'ok') || !initData?.data?.upload_url || !initData?.data?.publish_id) {
    throw new PublishError(ttError(initData, `TikTok init HTTP ${initRes.status}`), {
      outcome: 'failed',
      status: initRes.status,
      code: String(initData?.error?.code ?? ''),
    });
  }

  const { upload_url: uploadUrl, publish_id: publishId } = initData.data;

  // Sequential chunk PUT upload with exact byte ranges.
  for (let i = 0; i < ranges.length; i++) {
    const [start, end] = ranges[i];
    const slice = buf.subarray(start, end + 1);
    let putRes;
    try {
      putRes = await fetchImpl(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(slice.length),
          'Content-Range': `bytes ${start}-${end}/${buf.length}`,
        },
        body: slice,
      });
    } catch (e) {
      throw new PublishError(`TikTok chunk ${i + 1}/${ranges.length} upload error: ${e.message}`, {
        outcome: i === ranges.length - 1 ? 'unknown' : 'failed',
      });
    }
    if (![200, 201, 206].includes(putRes.status)) {
      const errBody = await putRes.text().catch(() => '');
      throw new PublishError(`TikTok chunk ${i + 1}/${ranges.length} HTTP ${putRes.status}: ${errBody.slice(0, 200)}`, {
        outcome: i === ranges.length - 1 && putRes.status >= 500 ? 'unknown' : 'failed',
        status: putRes.status,
      });
    }
  }

  // Poll publish status on the same publish_id (never re-uploads!).
  for (let attempt = 0; attempt < maxPolls; attempt++) {
    if (pollMs > 0) await sleep(pollMs);
    let stRes;
    try {
      stRes = await fetchImpl(`${config.tiktokApiBase}/v2/post/publish/status/fetch/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify({ publish_id: publishId }),
      });
    } catch (e) {
      throw new PublishError(`TikTok status check error after upload: ${e.message} (publish_id=${publishId})`, { outcome: 'unknown' });
    }
    const stData = await readJson(stRes);
    if (!stRes.ok || (stData?.error?.code && stData.error.code !== 'ok')) {
      throw new PublishError(ttError(stData, `TikTok status HTTP ${stRes.status} (publish_id=${publishId})`), { outcome: 'unknown', status: stRes.status });
    }
    const status = stData?.data?.status;
    if (status === 'PUBLISH_COMPLETE' || status === 'SEND_TO_USER_INBOX') {
      return { remoteId: String(publishId), mode, status, postId: stData?.data?.publicaly_available_post_id?.[0] ?? null };
    }
    if (status === 'FAILED') {
      throw new PublishError(`TikTok processing failed: ${stData?.data?.fail_reason || 'unknown'}`, {
        outcome: 'failed',
        code: String(stData?.data?.fail_reason ?? ''),
      });
    }
  }

  throw new PublishError(`TikTok still processing after polling (publish_id=${publishId}). Check account before retrying.`, { outcome: 'unknown' });
}

