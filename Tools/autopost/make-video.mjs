#!/usr/bin/env node
import { loadConfig } from './lib/config.mjs';
import { generateHighlightVideo, readGeneratedLog, readTemplates, pickNextPlan, nextScheduleSlot } from './lib/video.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const has = flag => args.includes(flag);
const valueOf = flag => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};

const config = loadConfig(valueOf('--env') ?? undefined);
const count = Math.max(1, Number(valueOf('--count') ?? '1') || 1);
const duration = Math.max(10, Math.min(90, Number(valueOf('--duration') ?? '28') || 28));
const enqueue = has('--enqueue');
const dryRun = has('--dry-run');
const templateId = valueOf('--template');
const sourceFile = valueOf('--source');
const startSec = valueOf('--start') !== null ? Number(valueOf('--start')) : null;

if (has('--help') || has('-h')) {
  console.log(`REALM AutoPost Video Generator (FFmpeg 9:16 Highlight -> queue.json)

Commands:
  node Tools/autopost/make-video.mjs --dry-run                 Xem trước clip sẽ cắt (không render)
  node Tools/autopost/make-video.mjs --count 1 --enqueue       Tạo 1 video dọc 1080x1920 + tự thêm vào queue.json
  node Tools/autopost/make-video.mjs --count 3 --duration 30   Tạo 3 video khác nhau vào Tools/autopost/generated/
  node Tools/autopost/make-video.mjs --template free-racing --source REALM_Official_Demo_HoanChinh_1080p.mp4 --start 40 --enqueue`);
  process.exit(0);
}

if (dryRun) {
  const templatesData = readTemplates(join(config.toolDir, 'templates.json'));
  const previewUsed = [...readGeneratedLog(join(config.toolDir, 'generated-log.json')).items];
  const queueRaw = existsSync(config.queueFile) ? JSON.parse(readFileSync(config.queueFile, 'utf8')) : { posts: [] };
  const previewPosts = [...(Array.isArray(queueRaw) ? queueRaw : (queueRaw.posts ?? []))];
  for (let i = 0; i < count; i++) {
    const plan = pickNextPlan(config, { templatesData, usedItems: previewUsed, clipDuration: duration, templateId, sourceFile, startSec });
    const slug = `auto-${String(previewUsed.length + 1).padStart(3, '0')}-${plan.template.id}`;
    const runAt = nextScheduleSlot(previewPosts);
    console.log(`[DRY RUN VIDEO] ${slug}.mp4 | src=${plan.source} @${plan.startSec}s (${plan.durationSec}s) | hook="${plan.template.hook.replace(/\n/g, ' / ')}" | runAt=${runAt}`);
    previewUsed.push({ templateId: plan.template.id, source: plan.source, startSec: plan.startSec });
    previewPosts.push({ id: slug, runAt });
  }
} else {
  for (let i = 0; i < count; i++) {
    generateHighlightVideo(config, {
      clipDuration: duration,
      templateId,
      sourceFile,
      startSec,
      enqueue,
      dryRun: false,
      fontPath: config.fontPath,
    });
  }
}
