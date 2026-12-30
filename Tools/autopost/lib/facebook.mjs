import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { mimeOf } from './limits.mjs';

export class PublishError extends Error {
  constructor(message, { outcome = 'failed', status = 0, code = '' } = {}) {
    super(message);
    this.outcome = outcome; // 'failed' (provably not posted) | 'unknown' (may have posted)
    this.status = status;
    this.code = code;
  }
}

async function readJson(res) {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

function fbErrorMessage(data, fallback) {
  const err = data?.error;
  if (!err) return fallback;
  const user = err.error_user_msg || err.message || fallback;
  return `${user}${err.code ? ` (code ${err.code})` : ''}`;
}

/**
 * Publishes text, photo, feed video (resumable upload), or Reel to a Facebook Page
 * using a single Page Access Token (`FB_PAGE_ACCESS_TOKEN`).
 */
export async function publishFacebook(config, post, validated, mediaPath, fetchImpl = fetch) {
  const { graphBase, graphVideoBase, graphVersion, fbPageId, fbPageToken } = config;
  if (!fbPageId || !fbPageToken) {
    throw new PublishError('Missing FB_PAGE_ID or FB_PAGE_ACCESS_TOKEN.', { outcome: 'failed', code: 'not_configured' });
  }

  const caption = validated.caption;
  const base = `${graphBase}/${graphVersion}/${encodeURIComponent(fbPageId)}`;
  const videoBase = `${graphVideoBase}/${graphVersion}/${encodeURIComponent(fbPageId)}`;

  // 1) Text / link post
  if (validated.mediaKind === 'text') {
    const body = new URLSearchParams({ message: caption, access_token: fbPageToken });
    if (post.link) body.set('link', post.link);
    let res;
    try {
      res = await fetchImpl(`${base}/feed`, { method: 'POST', body });
    } catch (e) {
      throw new PublishError(`Facebook feed request error: ${e.message}`, { outcome: 'unknown' });
    }
    const data = await readJson(res);
    if (!res.ok || data?.error || !data?.id) {
      throw new PublishError(fbErrorMessage(data, `HTTP ${res.status}`), {
        outcome: res.status >= 500 ? 'unknown' : 'failed',
        status: res.status,
      });
    }
    return { remoteId: String(data.id), mode: 'feed' };
  }

  const buf = readFileSync(mediaPath);
  const name = basename(mediaPath);
  const mime = mimeOf(mediaPath);

  // 2) Photo post
  if (validated.mediaKind === 'image') {
    const form = new FormData();
    form.set('message', caption);
    form.set('access_token', fbPageToken);
    form.set('source', new Blob([buf], { type: mime }), name);
    let res;
    try {
      res = await fetchImpl(`${base}/photos`, { method: 'POST', body: form });
    } catch (e) {
      throw new PublishError(`Facebook photo request error: ${e.message}`, { outcome: 'unknown' });
    }
    const data = await readJson(res);
    if (!res.ok || data?.error || !(data?.post_id || data?.id)) {
      throw new PublishError(fbErrorMessage(data, `HTTP ${res.status}`), {
        outcome: res.status >= 500 ? 'unknown' : 'failed',
        status: res.status,
      });
    }
    return { remoteId: String(data.post_id || data.id), mode: 'photo' };
  }

  // 3) Vertical Reel (`/{pageId}/video_reels`)
  if (post.facebookMode === 'reel') {
    const startBody = new URLSearchParams({ upload_phase: 'start', access_token: fbPageToken });
    const startRes = await fetchImpl(`${base}/video_reels`, { method: 'POST', body: startBody });
    const startData = await readJson(startRes);
    if (!startRes.ok || startData?.error || !startData?.video_id || !startData?.upload_url) {
      throw new PublishError(fbErrorMessage(startData, `Reel start HTTP ${startRes.status}`), { outcome: 'failed', status: startRes.status });
    }
    const upRes = await fetchImpl(startData.upload_url, {
      method: 'POST',
      headers: {
        Authorization: `OAuth ${fbPageToken}`,
        offset: '0',
        file_size: String(buf.length),
      },
      body: buf,
    });
    const upData = await readJson(upRes);
    if (!upRes.ok || upData?.success === false) {
      throw new PublishError(fbErrorMessage(upData, `Reel upload HTTP ${upRes.status}`), { outcome: 'failed', status: upRes.status });
    }

    const finishBody = new URLSearchParams({
      upload_phase: 'finish',
      video_id: String(startData.video_id),
      video_state: 'PUBLISHED',
      description: caption,
      access_token: fbPageToken,
    });
    if (post.title) finishBody.set('title', post.title);
    let finRes;
    try {
      finRes = await fetchImpl(`${base}/video_reels`, { method: 'POST', body: finishBody });
    } catch (e) {
      throw new PublishError(`Facebook reel finish error: ${e.message}`, { outcome: 'unknown' });
    }
    const finData = await readJson(finRes);
    if (!finRes.ok || finData?.error || finData?.success === false) {
      throw new PublishError(fbErrorMessage(finData, `Reel finish HTTP ${finRes.status}`), {
        outcome: finRes.status >= 500 ? 'unknown' : 'failed',
        status: finRes.status,
      });
    }
    return { remoteId: String(finData.post_id || startData.video_id), mode: 'reel' };
  }

  // 4) Feed video (resumable upload on graph-video.facebook.com)
  const startBody = new URLSearchParams({
    upload_phase: 'start',
    file_size: String(buf.length),
    access_token: fbPageToken,
  });
  const startRes = await fetchImpl(`${videoBase}/videos`, { method: 'POST', body: startBody });
  const startData = await readJson(startRes);
  if (!startRes.ok || startData?.error || !startData?.upload_session_id || !startData?.video_id) {
    throw new PublishError(fbErrorMessage(startData, `Video start HTTP ${startRes.status}`), { outcome: 'failed', status: startRes.status });
  }

  let startOffset = Number(startData.start_offset ?? 0);
  let endOffset = Number(startData.end_offset ?? buf.length);
  let guard = 0;
  while (startOffset < buf.length && guard++ < 200) {
    if (endOffset <= startOffset) endOffset = buf.length;
    const slice = buf.subarray(startOffset, endOffset);
    const form = new FormData();
    form.set('upload_phase', 'transfer');
    form.set('upload_session_id', String(startData.upload_session_id));
    form.set('start_offset', String(startOffset));
    form.set('access_token', fbPageToken);
    form.set('video_file_chunk', new Blob([slice], { type: mime }), name);

    const trRes = await fetchImpl(`${videoBase}/videos`, { method: 'POST', body: form });
    const trData = await readJson(trRes);
    if (!trRes.ok || trData?.error) {
      throw new PublishError(fbErrorMessage(trData, `Video transfer HTTP ${trRes.status}`), { outcome: 'failed', status: trRes.status });
    }
    const nextStart = Number(trData.start_offset);
    const nextEnd = Number(trData.end_offset);
    if (!Number.isFinite(nextStart) || nextStart <= startOffset) {
      if (endOffset >= buf.length) break;
      throw new PublishError('Facebook transfer stalled without advancing offset.', { outcome: 'failed' });
    }
    startOffset = nextStart;
    endOffset = Number.isFinite(nextEnd) ? nextEnd : buf.length;
  }

  const finBody = new URLSearchParams({
    upload_phase: 'finish',
    upload_session_id: String(startData.upload_session_id),
    description: caption,
    published: 'true',
    access_token: fbPageToken,
  });
  if (post.title) finBody.set('title', post.title);
  let finRes;
  try {
    finRes = await fetchImpl(`${videoBase}/videos`, { method: 'POST', body: finBody });
  } catch (e) {
    throw new PublishError(`Facebook video finish error: ${e.message}`, { outcome: 'unknown' });
  }
  const finData = await readJson(finRes);
  if (!finRes.ok || finData?.error || finData?.success === false) {
    throw new PublishError(fbErrorMessage(finData, `Video finish HTTP ${finRes.status}`), {
      outcome: finRes.status >= 500 ? 'unknown' : 'failed',
      status: finRes.status,
    });
  }
  return { remoteId: String(startData.video_id), mode: 'video' };
}

