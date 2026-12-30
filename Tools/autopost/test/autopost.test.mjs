import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { LIMITS, planTikTokChunks, validatePostForPlatform } from '../lib/limits.mjs';
import { runQueue } from '../lib/runner.mjs';
import { claimEntry, finishEntry, readState } from '../lib/state.mjs';
import { candidateSegments, nextScheduleSlot, pickNextPlan } from '../lib/video.mjs';

let tmpDir;
let server;
let baseUrl;
let calls = [];
let mockBehavior = {};

function makeEnv(overrides = {}) {
  return {
    toolDir: tmpDir,
    repoRoot: tmpDir,
    queueFile: join(tmpDir, 'queue.json'),
    stateFile: join(tmpDir, 'state.json'),
    tokenFile: join(tmpDir, '.tokens.json'),
    pollSeconds: 60,
    graphVersion: 'v23.0',
    graphBase: baseUrl,
    graphVideoBase: baseUrl,
    fbPageId: '123456',
    fbPageToken: 'fake-fb-token',
    tiktokApiBase: baseUrl,
    tiktokClientKey: 'ck',
    tiktokClientSecret: 'cs',
    tiktokAccessToken: '',
    tiktokRefreshToken: 'rt-initial',
    tiktokPostMode: 'direct',
    tiktokPrivacyLevel: 'SELF_ONLY',
    telegramBotToken: '',
    telegramChatId: '',
    ...overrides,
  };
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

before(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), 'realm-autopost-'));
  writeFileSync(join(tmpDir, 'clip.mp4'), Buffer.alloc(1024, 0x41));
  writeFileSync(join(tmpDir, 'banner.jpg'), Buffer.alloc(512, 0x42));

  server = createServer(async (req, res) => {
    const body = await readBody(req);
    const url = req.url || '/';
    calls.push({ method: req.method, url, headers: req.headers, bodyLength: body.length, bodyText: body.length < 4096 ? body.toString('utf8') : '' });
    const json = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(obj));
    };

    // TikTok OAuth token refresh
    if (url === '/v2/oauth/token/') {
      return json(200, { access_token: 'tt-fresh', refresh_token: 'rt-next', expires_in: 86400 });
    }
    // TikTok Direct / Inbox init
    if (url === '/v2/post/publish/video/init/' || url === '/v2/post/publish/inbox/video/init/') {
      if (mockBehavior.tiktokInitFail) {
        return json(403, { error: { code: 'unaudited_client_can_only_post_to_private_accounts', message: 'Audit required' } });
      }
      return json(200, { data: { publish_id: 'pub_999', upload_url: `${baseUrl}/tt-upload` }, error: { code: 'ok', message: '' } });
    }
    // TikTok chunk PUT upload
    if (url === '/tt-upload' && req.method === 'PUT') {
      if (mockBehavior.tiktokPutTimeout) {
        res.destroy();
        return;
      }
      return json(201, {});
    }
    // TikTok status polling
    if (url === '/v2/post/publish/status/fetch/') {
      return json(200, { data: { status: mockBehavior.tiktokStatus ?? 'PUBLISH_COMPLETE', publicaly_available_post_id: ['777'] }, error: { code: 'ok', message: '' } });
    }
    // Facebook Feed
    if (url === '/v23.0/123456/feed') {
      return json(200, { id: '123456_111' });
    }
    // Facebook Photos
    if (url === '/v23.0/123456/photos') {
      return json(200, { id: 'img_1', post_id: '123456_222' });
    }
    // Facebook Reels
    if (url === '/v23.0/123456/video_reels') {
      const text = body.toString('utf8');
      if (text.includes('upload_phase=start')) return json(200, { video_id: 'reel_333', upload_url: `${baseUrl}/fb-rupload` });
      if (text.includes('upload_phase=finish')) return json(200, { success: true, post_id: '123456_reel_333' });
    }
    if (url === '/fb-rupload') {
      return json(200, { success: true });
    }
    // Facebook resumable video
    if (url === '/v23.0/123456/videos') {
      const text = body.toString('utf8');
      if (text.includes('upload_phase=start')) {
        return json(200, { upload_session_id: 'sess_1', video_id: 'vid_444', start_offset: '0', end_offset: '512' });
      }
      if (text.includes('transfer')) {
        if (text.includes('name="start_offset"\r\n\r\n0')) {
          return json(200, { start_offset: '512', end_offset: '1024' });
        }
        return json(200, { start_offset: '1024', end_offset: '1024' });
      }
      if (text.includes('upload_phase=finish')) {
        return json(200, { success: true });
      }
    }
    json(404, { error: { message: `Unhandled ${req.method} ${url}` } });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('TikTok chunk planner & limits', () => {
  it('uses single chunk for files <= 60 MB', () => {
    const p = planTikTokChunks(49_310_000);
    assert.equal(p.totalChunkCount, 1);
    assert.equal(p.chunkSize, 49_310_000);
    assert.deepEqual(p.ranges, [[0, 49_309_999]]);
  });

  it('uses floor division multi-chunk for 65.87 MB video (like REALM_TikTok_CauCa_DaBong.mp4)', () => {
    const size = 69_069_000;
    const p = planTikTokChunks(size);
    assert.equal(p.chunkSize, 10_000_000);
    assert.equal(p.totalChunkCount, 6);
    assert.equal(p.ranges.length, 6);
    assert.deepEqual(p.ranges[0], [0, 9_999_999]);
    assert.deepEqual(p.ranges[5], [50_000_000, size - 1]);
    const lastLen = p.ranges[5][1] - p.ranges[5][0] + 1;
    assert.ok(lastLen <= LIMITS.tiktokMaxLastChunk);
  });

  it('refuses captions over platform limits without truncating', () => {
    assert.throws(() => validatePostForPlatform(
      { id: 'x', caption: { default: 'a'.repeat(LIMITS.tiktokCaption + 1) } },
      'tiktok',
      join(tmpDir, 'clip.mp4'),
      { skipProbe: true },
    ), /Refusing to truncate/);
  });
});

describe('State idempotency', () => {
  it('never allows double-posting ok entries and blocks auto-retry of unknown entries', () => {
    const file = join(tmpDir, 'idem-state.json');
    const post = { id: 'p1' };
    assert.equal(claimEntry(file, post, 'facebook', 'hi', '').action, 'run');
    finishEntry(file, 'p1', 'facebook', 'ok', { remoteId: 'abc' });
    assert.equal(claimEntry(file, post, 'facebook', 'hi', '').action, 'skip');
    assert.equal(claimEntry(file, post, 'facebook', 'hi', '', true).action, 'run');

    finishEntry(file, 'p1', 'facebook', 'unknown', { error: 'timeout' });
    assert.equal(claimEntry(file, post, 'facebook', 'hi', '').action, 'blocked_unknown');
    assert.equal(claimEntry(file, post, 'facebook', 'hi', '', true).action, 'run');
  });
});

describe('Facebook & TikTok mocked publishing', () => {
  it('publishes text, photo, resumable video (multi-offset), and Reel via one Page Token', async () => {
    calls = []; mockBehavior = {};
    const cfg = makeEnv({ stateFile: join(tmpDir, 'fb-state.json') });
    writeFileSync(cfg.queueFile, JSON.stringify({
      posts: [
        { id: 'fb-text', runAt: '2026-01-01T00:00:00Z', platforms: ['facebook'], caption: { default: 'Hello REALM' } },
        { id: 'fb-photo', runAt: '2026-01-01T00:00:00Z', platforms: ['facebook'], media: 'banner.jpg', caption: { default: 'New banner' } },
        { id: 'fb-vid', runAt: '2026-01-01T00:00:00Z', platforms: ['facebook'], facebookMode: 'video', media: 'clip.mp4', title: 'Demo', caption: { default: 'Video test' } },
        { id: 'fb-reel', runAt: '2026-01-01T00:00:00Z', platforms: ['facebook'], facebookMode: 'reel', media: 'clip.mp4', caption: { default: 'Reel test' } },
      ],
    }));

    const res = await runQueue(cfg, { now: new Date('2026-12-30T00:00:00Z'), pollMs: 0, skipProbe: true, logger: { log() {}, warn() {}, error() {} } });
    assert.deepEqual(res.map(r => [r.postId, r.status, r.mode]), [
      ['fb-text', 'ok', 'feed'],
      ['fb-photo', 'ok', 'photo'],
      ['fb-vid', 'ok', 'video'],
      ['fb-reel', 'ok', 'reel'],
    ]);
    // Verify video transfer ran two offset slices (0..512 and 512..1024).
    const transfers = calls.filter(c => c.url === '/v23.0/123456/videos' && c.bodyText.includes('transfer'));
    assert.equal(transfers.length, 2);

    // Re-running skips all four posts (zero duplicate API calls).
    const beforeCount = calls.length;
    const retry = await runQueue(cfg, { now: new Date('2026-12-30T00:00:00Z'), pollMs: 0, skipProbe: true, logger: { log() {}, warn() {}, error() {} } });
    assert.ok(retry.every(r => r.status === 'skipped_already_ok'));
    assert.equal(calls.length, beforeCount);
  });

  it('refreshes TikTok token, uploads video, polls status, and retries only failed platform', async () => {
    calls = []; mockBehavior = { tiktokInitFail: true };
    const cfg = makeEnv({ stateFile: join(tmpDir, 'partial-state.json') });
    writeFileSync(cfg.queueFile, JSON.stringify({
      posts: [
        { id: 'both-1', runAt: '2026-01-01T00:00:00Z', platforms: ['facebook', 'tiktok'], facebookMode: 'reel', media: 'clip.mp4', caption: { default: 'Cross post' } },
      ],
    }));

    const r1 = await runQueue(cfg, { now: new Date('2026-12-30T00:00:00Z'), pollMs: 0, skipProbe: true, logger: { log() {}, warn() {}, error() {} } });
    assert.equal(r1[0].status, 'ok');
    assert.equal(r1[1].status, 'failed');
    assert.ok(JSON.parse(readFileSync(cfg.tokenFile, 'utf8')).refresh_token === 'rt-next');

    // Second run: Facebook MUST be skipped; only TikTok retries and succeeds!
    calls = []; mockBehavior = { tiktokInitFail: false };
    const r2 = await runQueue(cfg, { now: new Date('2026-12-30T00:00:00Z'), pollMs: 0, skipProbe: true, logger: { log() {}, warn() {}, error() {} } });
    assert.equal(r2[0].status, 'skipped_already_ok');
    assert.equal(r2[1].status, 'ok');
    assert.ok(!calls.some(c => c.url.includes('/video_reels')));
    const put = calls.find(c => c.url === '/tt-upload');
    assert.equal(put.headers['content-range'], 'bytes 0-1023/1024');
    assert.equal(readState(cfg.stateFile).entries['both-1::tiktok'].remoteId, 'pub_999');
  });

  it('marks final-chunk upload timeout as unknown and refuses auto-retry', async () => {
    calls = []; mockBehavior = { tiktokPutTimeout: true };
    const cfg = makeEnv({ stateFile: join(tmpDir, 'unk-state.json'), tiktokPostMode: 'inbox' });
    writeFileSync(cfg.queueFile, JSON.stringify({
      posts: [
        { id: 'tt-unk', runAt: '2026-01-01T00:00:00Z', platforms: ['tiktok'], media: 'clip.mp4', caption: { default: 'Draft test' } },
      ],
    }));

    const r1 = await runQueue(cfg, { now: new Date('2026-12-30T00:00:00Z'), pollMs: 0, skipProbe: true, logger: { log() {}, warn() {}, error() {} } });
    assert.equal(r1[0].status, 'unknown');
    assert.ok(calls.some(c => c.url === '/v2/post/publish/inbox/video/init/'));

    const r2 = await runQueue(cfg, { now: new Date('2026-12-30T00:00:00Z'), pollMs: 0, skipProbe: true, logger: { log() {}, warn() {}, error() {} } });
    assert.equal(r2[0].status, 'blocked_unknown');
  });
});

describe('Highlight video planner', () => {
  it('picks non-repeating templates and segments and schedules the next day at 19:00 +07:00', () => {
    const segs = candidateSegments(180, 28, 6, 8);
    assert.ok(segs.length >= 6);
    assert.ok(segs[0] === 6 && segs[segs.length - 1] <= 180 - 8 - 28);

    const cfg = makeEnv({ repoRoot: tmpDir });
    const data = {
      sources: [{ file: 'clip.mp4', label: 'Test', skipStartSec: 0, skipEndSec: 0 }],
      templates: [
        { id: 't1', tag: 'A', hook: 'Hook 1', cta: 'CTA 1', title: 'T1', caption: 'C1' },
        { id: 't2', tag: 'B', hook: 'Hook 2', cta: 'CTA 2', title: 'T2', caption: 'C2' },
      ],
    };
    const fakeProbe = () => ({ width: 1920, height: 1080, duration: 120 });
    const p1 = pickNextPlan(cfg, { templatesData: data, usedItems: [], clipDuration: 28, probeImpl: fakeProbe });
    const p2 = pickNextPlan(cfg, {
      templatesData: data,
      usedItems: [{ templateId: p1.template.id, source: p1.source, startSec: p1.startSec }],
      clipDuration: 28,
      probeImpl: fakeProbe,
    });
    assert.notEqual(p1.template.id, p2.template.id);
    assert.notEqual(p1.startSec, p2.startSec);

    const slot = nextScheduleSlot([{ id: 'x', runAt: '2027-01-06T12:00:00+07:00' }], new Date('2026-12-30T00:00:00Z'), [12, 19]);
    assert.equal(slot, '2027-01-06T19:00:00+07:00');
    const slot2 = nextScheduleSlot([{ id: 'x', runAt: '2027-01-06T19:00:00+07:00' }], new Date('2026-12-30T00:00:00Z'), [12, 19]);
    assert.equal(slot2, '2027-01-07T12:00:00+07:00');
  });
});

