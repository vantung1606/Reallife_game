import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function readState(filePath) {
  if (!existsSync(filePath)) return { entries: {} };
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch {
    // Corrupted state must NOT silently allow double-posting; fail loudly.
    throw new Error(`Cannot parse state file: ${filePath}. Inspect or back it up before continuing.`);
  }
  return { entries: {} };
}

/** Atomic write via temp file + rename so crashes never leave half-written JSON. */
export function writeState(filePath, state) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  renameSync(tmp, filePath);
}

export function entryKey(postId, platform) {
  return `${postId}::${platform}`;
}

export function fingerprint(post, platform, caption, mediaPath) {
  return createHash('sha256')
    .update(JSON.stringify({ id: post.id, platform, caption, mediaPath: mediaPath ?? '' }))
    .digest('hex')
    .slice(0, 16);
}

/**
 * Atomically checks and claims a `(post.id, platform)` slot before calling the network.
 * - `ok`: already published -> skip (never double-post).
 * - `unknown` or `in_flight`: previous call may have posted -> refuse unless `allowDuplicate`.
 * - `failed`: provably never posted -> safe to retry.
 */
export function claimEntry(filePath, post, platform, caption, mediaPath, allowDuplicate = false) {
  const state = readState(filePath);
  const key = entryKey(post.id, platform);
  const existing = state.entries[key];

  if (existing && !allowDuplicate) {
    if (existing.status === 'ok') {
      return { action: 'skip', entry: existing };
    }
    if (existing.status === 'unknown' || existing.status === 'in_flight') {
      return { action: 'blocked_unknown', entry: existing };
    }
  }

  const now = new Date().toISOString();
  const next = {
    postId: post.id,
    platform,
    status: 'in_flight',
    attempts: (existing?.attempts ?? 0) + 1,
    fingerprint: fingerprint(post, platform, caption, mediaPath),
    startedAt: now,
    updatedAt: now,
    remoteId: existing?.remoteId ?? null,
    error: null,
  };
  state.entries[key] = next;
  writeState(filePath, state);
  return { action: 'run', entry: next };
}

export function finishEntry(filePath, postId, platform, status, extra = {}) {
  const state = readState(filePath);
  const key = entryKey(postId, platform);
  const prev = state.entries[key] ?? { postId, platform, attempts: 1 };
  state.entries[key] = {
    ...prev,
    ...extra,
    status,
    updatedAt: new Date().toISOString(),
  };
  writeState(filePath, state);
  return state.entries[key];
}

