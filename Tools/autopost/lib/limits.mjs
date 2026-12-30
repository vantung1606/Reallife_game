import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { extname } from 'node:path';

export const LIMITS = {
  facebookCaption: 63206,
  tiktokCaption: 2200,
  tiktokMinChunk: 5_000_000,
  tiktokMaxSingle: 60_000_000,
  tiktokDefaultChunk: 10_000_000,
  tiktokMaxChunk: 64_000_000,
  tiktokMaxLastChunk: 128_000_000,
  tiktokMaxChunks: 1000,
  tiktokMaxDurationSec: 600,
};

const VIDEO_EXT = new Set(['.mp4', '.mov', '.webm']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export function mediaKindOf(filePath) {
  const ext = extname(filePath).toLowerCase();
  if (VIDEO_EXT.has(ext)) return 'video';
  if (IMAGE_EXT.has(ext)) return 'image';
  return 'unknown';
}

export function mimeOf(filePath) {
  switch (extname(filePath).toLowerCase()) {
    case '.mp4': return 'video/mp4';
    case '.mov': return 'video/quicktime';
    case '.webm': return 'video/webm';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.png': return 'image/png';
    case '.webp': return 'image/webp';
    default: return 'application/octet-stream';
  }
}

/**
 * Computes TikTok Content Posting API v2 chunk plan using floor division
 * so trailing bytes fold into the final chunk (<= 128 MB).
 */
export function planTikTokChunks(videoSize) {
  if (!Number.isFinite(videoSize) || videoSize <= 0) {
    throw new Error(`Invalid video size: ${videoSize}`);
  }
  if (videoSize <= LIMITS.tiktokMaxSingle) {
    return { chunkSize: videoSize, totalChunkCount: 1, ranges: [[0, videoSize - 1]] };
  }
  let chunkSize = LIMITS.tiktokDefaultChunk;
  while (Math.floor(videoSize / chunkSize) > LIMITS.tiktokMaxChunks) {
    chunkSize = Math.min(LIMITS.tiktokMaxChunk, chunkSize * 2);
    if (chunkSize === LIMITS.tiktokMaxChunk && Math.floor(videoSize / chunkSize) > LIMITS.tiktokMaxChunks) {
      throw new Error(`Video too large for TikTok chunk limits (${videoSize} bytes).`);
    }
  }
  const totalChunkCount = Math.floor(videoSize / chunkSize);
  const ranges = [];
  for (let i = 0; i < totalChunkCount; i++) {
    const start = i * chunkSize;
    const end = i === totalChunkCount - 1 ? videoSize - 1 : (i + 1) * chunkSize - 1;
    const len = end - start + 1;
    if (i === totalChunkCount - 1 && len > LIMITS.tiktokMaxLastChunk) {
      throw new Error(`TikTok final chunk exceeds 128 MB (${len} bytes).`);
    }
    ranges.push([start, end]);
  }
  return { chunkSize, totalChunkCount, ranges };
}

export function probeVideo(filePath) {
  try {
    const out = execFileSync('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-show_entries', 'format=duration',
      '-of', 'json',
      filePath,
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 8000 });
    const parsed = JSON.parse(out);
    const s = parsed.streams?.[0] ?? {};
    const duration = Number(parsed.format?.duration ?? 0);
    return {
      width: Number(s.width ?? 0),
      height: Number(s.height ?? 0),
      duration: Number.isFinite(duration) ? duration : 0,
    };
  } catch {
    return null;
  }
}

/** Validates caption and media strictly without truncating text. */
export function validatePostForPlatform(post, platform, mediaPath, options = {}) {
  const caption = post.caption?.[platform] ?? post.caption?.default ?? '';
  if (typeof caption !== 'string' || !caption.trim()) {
    throw new Error(`[${platform}] Post "${post.id}" has empty caption.`);
  }

  if (platform === 'facebook') {
    if (caption.length > LIMITS.facebookCaption) {
      throw new Error(`[facebook] Caption too long (${caption.length}/${LIMITS.facebookCaption}). Refusing to truncate.`);
    }
    if (mediaPath) {
      if (!existsSync(mediaPath)) throw new Error(`[facebook] Media not found: ${mediaPath}`);
      const kind = mediaKindOf(mediaPath);
      if (kind === 'unknown') throw new Error(`[facebook] Unsupported media format: ${mediaPath}`);
      return { caption, mediaKind: kind, size: statSync(mediaPath).size };
    }
    return { caption, mediaKind: 'text', size: 0 };
  }

  if (platform === 'tiktok') {
    if (caption.length > LIMITS.tiktokCaption) {
      throw new Error(`[tiktok] Caption too long (${caption.length}/${LIMITS.tiktokCaption}). Refusing to truncate.`);
    }
    if (!mediaPath) throw new Error(`[tiktok] Post "${post.id}" requires a video file.`);
    if (!existsSync(mediaPath)) throw new Error(`[tiktok] Video not found: ${mediaPath}`);
    const kind = mediaKindOf(mediaPath);
    if (kind !== 'video') throw new Error(`[tiktok] Only video files are supported (${mediaPath}).`);
    const size = statSync(mediaPath).size;
    const chunks = planTikTokChunks(size);
    const info = options.skipProbe ? null : probeVideo(mediaPath);
    if (info && info.duration > LIMITS.tiktokMaxDurationSec) {
      throw new Error(`[tiktok] Video too long (${info.duration.toFixed(1)}s > ${LIMITS.tiktokMaxDurationSec}s).`);
    }
    return { caption, mediaKind: 'video', size, chunks, video: info };
  }

  throw new Error(`Unsupported platform: ${platform}`);
}

