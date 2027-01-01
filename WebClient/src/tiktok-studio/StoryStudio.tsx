import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { StoryComposer, type ExportResult } from './storyComposer';
import {
  base64ToBlob,
  buildCaption,
  DEFAULT_VOICES,
  deleteMedia,
  estimateSpeechSec,
  GENRE_PRESETS,
  getMedia,
  loadStoryStore,
  mediaKey,
  newId,
  parseImportedStore,
  putMedia,
  saveStoryStore,
  SCENE_MOODS,
  STARTER_IDEAS,
  STYLE_PRESETS,
  type StoryConfig,
  type StoryEpisode,
  type StoryMotion,
  type StoryScene,
  type StorySeries,
  type StoryStudioStore,
} from './storyTypes';

interface CreatorInfo {
  creatorAvatarUrl: string;
  creatorUsername: string;
  creatorNickname: string;
  privacyLevelOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number;
}

interface MeData {
  connected: boolean;
  config: { configured: boolean; redirectUri: string; scopes: string; missingConfig: string[] };
  profile: { openId: string; displayName: string; avatarUrl: string; username: string } | null;
  creatorInfo: CreatorInfo | null;
  scopes: string[];
  warning: string | null;
}

interface SceneMediaEntry {
  imgUrl?: string;
  audioBlob?: Blob;
  audioUrl?: string;
}

type StudioTab = 'auto' | 'scenes' | 'publish';
type AutoPhase = 'idle' | 'script' | 'images' | 'audio' | 'export' | 'publish' | 'done';

const MAX_SCENE_IMAGE_BYTES = 10 * 1024 * 1024;
const NON_RETRYABLE_CODES = new Set([
  'cf_quota_exhausted',
  'cf_rate_limited',
  'cf_nsfw_blocked',
  'cf_auth_error',
  'cf_model_not_found',
  'cf_circuit_open',
  'cf_bad_request',
  'gemini_quota_exhausted',
  'gemini_rate_limited',
  'gemini_auth_error',
  'gemini_model_not_found',
  'gemini_not_configured',
  'gemini_blocked',
  'gemini_bad_request',
  'not_connected',
  'missing_idea',
  'missing_prompt',
  'missing_text',
  'invalid_json',
  'invalid_request',
]);

class StoryApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function formatResetVn(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '07:00 sáng (giờ VN)';
  try {
    const dt = new Date(isoUtc);
    if (Number.isNaN(dt.getTime())) return '07:00 sáng (giờ VN)';
    return dt.toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '07:00 sáng (giờ VN)';
  }
}

const PREFS_KEY = 'realm.storyStudio.prefs.v2';

interface SavedPrefs {
  sceneCount: 6 | 8 | 9 | 10;
  quality: '720' | '1080';
  bgmEnabled: boolean;
  bgmVolume: number;
  postMode: 'direct' | 'inbox';
  autoPublishAfterBuild: boolean;
  autoLoopMins: 60 | 120 | 180 | 360;
  autoLoopKind: 'episode' | 'idea';
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedPrefs>;
      return {
        sceneCount: p.sceneCount === 6 || p.sceneCount === 8 || p.sceneCount === 9 || p.sceneCount === 10 ? p.sceneCount : 9,
        quality: p.quality === '1080' ? '1080' : '720',
        bgmEnabled: p.bgmEnabled !== false,
        bgmVolume: typeof p.bgmVolume === 'number' ? Math.max(0, Math.min(0.4, p.bgmVolume)) : 0.14,
        postMode: p.postMode === 'inbox' ? 'inbox' : 'direct',
        autoPublishAfterBuild: Boolean(p.autoPublishAfterBuild),
        autoLoopMins: p.autoLoopMins === 60 || p.autoLoopMins === 120 || p.autoLoopMins === 180 || p.autoLoopMins === 360 ? p.autoLoopMins : 120,
        autoLoopKind: p.autoLoopKind === 'idea' ? 'idea' : 'episode',
      };
    }
  } catch { /* ignore */ }
  return {
    sceneCount: 9,
    quality: '720',
    bgmEnabled: true,
    bgmVolume: 0.14,
    postMode: 'direct',
    autoPublishAfterBuild: false,
    autoLoopMins: 120,
    autoLoopKind: 'episode',
  };
}

const PRIVACY_LABELS: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Công khai (Mọi người)',
  MUTUAL_FOLLOW_FRIENDS: 'Bạn bè',
  FOLLOWER_OF_CREATOR: 'Người theo dõi',
  SELF_ONLY: 'Chỉ mình tôi (Riêng tư)',
};

const MOTION_LABELS: Record<StoryMotion, string> = {
  zoom_in: 'Phóng vào nhẹ',
  zoom_out: 'Lùi ra nhẹ',
  pan_left: 'Lia trái',
  pan_right: 'Lia phải',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function StoryStudio() {
  const initialPrefs = useMemo(loadPrefs, []);

  // Auth & AI state
  const [me, setMe] = useState<MeData | null>(null);
  const [aiConfig, setAiConfig] = useState<StoryConfig | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: 'ok' | 'err' | 'warn' } | null>(null);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<StudioTab>('auto');
  const [expandedSceneId, setExpandedSceneId] = useState<string | null>(null);

  // Story data
  const [store, setStore] = useState<StoryStudioStore>(() => loadStoryStore());
  const [mediaMap, setMediaMap] = useState<Record<string, SceneMediaEntry>>({});
  const [mediaLoadedFor, setMediaLoadedFor] = useState<string>('');

  // Generation & Auto prefs
  const [sceneCount, setSceneCount] = useState<6 | 8 | 9 | 10>(initialPrefs.sceneCount);
  const [quality, setQuality] = useState<'720' | '1080'>(initialPrefs.quality);
  const [bgmEnabled, setBgmEnabled] = useState(initialPrefs.bgmEnabled);
  const [bgmVolume, setBgmVolume] = useState(initialPrefs.bgmVolume);
  const [autoPublish, setAutoPublish] = useState(initialPrefs.autoPublishAfterBuild);
  const [autoLoopOn, setAutoLoopOn] = useState(false);
  const [autoLoopMins, setAutoLoopMins] = useState<60 | 120 | 180 | 360>(initialPrefs.autoLoopMins);
  const [autoLoopKind, setAutoLoopKind] = useState<'episode' | 'idea'>(initialPrefs.autoLoopKind);
  const [nextRunAt, setNextRunAt] = useState<number | null>(null);
  const [countdownSec, setCountdownSec] = useState(0);

  // Pipeline state
  const [autoPhase, setAutoPhase] = useState<AutoPhase>('idle');
  const [autoMessage, setAutoMessage] = useState('');
  const [autoPct, setAutoPct] = useState(0);
  const [batchBusy, setBatchBusy] = useState(false);
  const [sceneBusy, setSceneBusy] = useState<Record<string, 'img' | 'tts' | undefined>>({});
  const stopRef = useRef(false);

  // Stage state
  const [viewMode, setViewMode] = useState<'preview' | 'exported'>('preview');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSec, setPlaySec] = useState(0);
  const [totalSec, setTotalSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportElapsed, setExportElapsed] = useState(0);
  const [exportTotal, setExportTotal] = useState(0);
  const [exported, setExported] = useState<ExportResult | null>(null);
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  // TikTok publish options
  const [postMode, setPostMode] = useState<'direct' | 'inbox'>(initialPrefs.postMode);
  const [privacyLevel, setPrivacyLevel] = useState('');
  const [allowComment, setAllowComment] = useState(true);
  const [allowDuet, setAllowDuet] = useState(false);
  const [allowStitch, setAllowStitch] = useState(false);
  const [discloseOn, setDiscloseOn] = useState(false);
  const [brandOrganic, setBrandOrganic] = useState(false);
  const [brandContent, setBrandContent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ title: string; detail: string; linkUrl?: string; linkLabel?: string } | null>(null);
  const [playingAudioScene, setPlayingAudioScene] = useState<string | null>(null);
  const [voiceVolume, setVoiceVolume] = useState(1);
  const [showJsonTools, setShowJsonTools] = useState(false);

  // Refs for fresh async auto-pipeline state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const composerRef = useRef<StoryComposer | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const pollRef = useRef<number | null>(null);
  const mediaUrlsRef = useRef<Set<string>>(new Set());
  const activeAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const storeRef = useRef(store);
  const mediaMapRef = useRef(mediaMap);
  const runningRef = useRef(false);
  const ideaRotateRef = useRef(0);

  storeRef.current = store;
  mediaMapRef.current = mediaMap;

  const activeSeries: StorySeries = useMemo(() => {
    return store.series.find(s => s.id === store.activeSeriesId) ?? store.series[0];
  }, [store]);

  const activeEpisode: StoryEpisode = useMemo(() => {
    return activeSeries.episodes.find(e => e.id === store.activeEpisodeId) ?? activeSeries.episodes[activeSeries.episodes.length - 1];
  }, [activeSeries, store.activeEpisodeId]);

  const previousEpisode: StoryEpisode | null = useMemo(() => {
    const idx = activeSeries.episodes.findIndex(e => e.id === activeEpisode.id);
    return idx > 0 ? activeSeries.episodes[idx - 1] : null;
  }, [activeSeries, activeEpisode]);

  const voices = aiConfig?.voices?.length ? aiConfig.voices : DEFAULT_VOICES;
  const dims = quality === '1080' ? { w: 1080, h: 1920, bps: 3_800_000 } : { w: 720, h: 1280, bps: 2_200_000 };
  const canExport = typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

  const isAutoRunning = autoPhase !== 'idle' && autoPhase !== 'done';
  const anyBusy = isAutoRunning || batchBusy || exporting || uploading;
  runningRef.current = anyBusy;

  // Persist store & prefs
  useEffect(() => { saveStoryStore(store); }, [store]);
  useEffect(() => {
    try {
      const p: SavedPrefs = {
        sceneCount,
        quality,
        bgmEnabled,
        bgmVolume,
        postMode,
        autoPublishAfterBuild: autoPublish,
        autoLoopMins,
        autoLoopKind,
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(p));
    } catch { /* ignore */ }
  }, [sceneCount, quality, bgmEnabled, bgmVolume, postMode, autoPublish, autoLoopMins, autoLoopKind]);

  // Helper updaters
  const updateActiveSeries = (fn: (s: StorySeries) => StorySeries) => {
    setStore(prev => ({
      ...prev,
      series: prev.series.map(s => (s.id === activeSeries.id ? { ...fn(s), updatedAt: Date.now() } : s)),
    }));
  };

  const updateActiveEpisode = (fn: (ep: StoryEpisode) => StoryEpisode) => {
    updateActiveSeries(s => ({
      ...s,
      episodes: s.episodes.map(e => (e.id === activeEpisode.id ? fn(e) : e)),
    }));
  };

  const updateScene = (episodeId: string, sceneId: string, fn: (sc: StoryScene) => StoryScene) => {
    setStore(prev => ({
      ...prev,
      series: prev.series.map(s => ({
        ...s,
        episodes: s.episodes.map(e =>
          e.id !== episodeId ? e : { ...e, scenes: e.scenes.map(sc => (sc.id === sceneId ? fn(sc) : sc)) },
        ),
      })),
    }));
  };

  const refreshAiConfig = async () => {
    try {
      const r = await fetch('/api/tiktok-studio/story/config', { cache: 'no-store' });
      const json = await r.json();
      const c = json?.data as StoryConfig | undefined;
      if (mountedRef.current && c) setAiConfig(c);
    } catch { /* ignore */ }
  };

  // Load auth & config on mount
  useEffect(() => {
    mountedRef.current = true;
    const params = new URLSearchParams(location.search);
    if (params.get('error')) setBanner({ text: params.get('error')!, kind: 'err' });
    else if (params.get('connected') === '1') setBanner({ text: 'Đã kết nối TikTok thành công!', kind: 'ok' });

    fetch('/api/tiktok-studio/me', { cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        if (!mountedRef.current) return;
        const d = json?.data as MeData | undefined;
        if (!d) { setBanner({ text: 'Không kết nối được máy chủ.', kind: 'err' }); return; }
        setMe(d);
        if (d.warning) setBanner({ text: `Lưu ý: ${d.warning}`, kind: 'warn' });
      })
      .catch(() => { if (mountedRef.current) setBanner({ text: 'Không kết nối được máy chủ.', kind: 'err' }); });

    void refreshAiConfig();

    return () => {
      mountedRef.current = false;
      activeAbortRef.current?.abort();
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      composerRef.current?.dispose();
      composerRef.current = null;
      audioElRef.current?.pause();
      for (const u of mediaUrlsRef.current) URL.revokeObjectURL(u);
      mediaUrlsRef.current.clear();
    };
  }, []);

  // Load IndexedDB media for active episode
  useEffect(() => {
    let cancelled = false;
    const epId = activeEpisode.id;
    const scenes = activeEpisode.scenes;

    const load = async () => {
      for (const u of mediaUrlsRef.current) URL.revokeObjectURL(u);
      mediaUrlsRef.current.clear();
      const next: Record<string, SceneMediaEntry> = {};
      for (const sc of scenes) {
        const entry: SceneMediaEntry = {};
        const imgBlob = await getMedia(mediaKey(epId, sc.id, 'img'));
        if (imgBlob) {
          const u = URL.createObjectURL(imgBlob);
          entry.imgUrl = u;
          mediaUrlsRef.current.add(u);
        }
        const audioBlob = await getMedia(mediaKey(epId, sc.id, 'audio'));
        if (audioBlob) {
          const u = URL.createObjectURL(audioBlob);
          entry.audioBlob = audioBlob;
          entry.audioUrl = u;
          mediaUrlsRef.current.add(u);
        }
        next[sc.id] = entry;
      }
      if (!cancelled && mountedRef.current) {
        setMediaMap(next);
        setMediaLoadedFor(epId);
        setPlaySec(0);
        setIsPlaying(false);
      } else {
        for (const e of Object.values(next)) {
          if (e.imgUrl) { URL.revokeObjectURL(e.imgUrl); mediaUrlsRef.current.delete(e.imgUrl); }
          if (e.audioUrl) { URL.revokeObjectURL(e.audioUrl); mediaUrlsRef.current.delete(e.audioUrl); }
        }
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [activeEpisode.id, activeEpisode.scenes.length]);

  useEffect(() => () => { if (exported?.url) URL.revokeObjectURL(exported.url); }, [exported]);
  useEffect(() => {
    if (!manualFile) { setManualUrl(null); return; }
    const u = URL.createObjectURL(manualFile);
    setManualUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [manualFile]);
  useEffect(() => {
    if (discloseOn && brandContent && privacyLevel === 'SELF_ONLY') setPrivacyLevel('');
  }, [discloseOn, brandContent, privacyLevel]);
  useEffect(() => {
    if (audioElRef.current) audioElRef.current.volume = voiceVolume;
  }, [voiceVolume]);

  // Keep canvas preview synchronized (debounced so typing never thrashes AudioContext/Canvas)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mediaLoadedFor !== activeEpisode.id || exporting || isAutoRunning) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (!composerRef.current) composerRef.current = new StoryComposer(canvas);
        const composer = composerRef.current;
        composer.stopPreview();
        setIsPlaying(false);
        const total = await composer.prepare(
          activeEpisode.scenes.map(sc => ({
            scene: sc,
            imageUrl: mediaMap[sc.id]?.imgUrl ?? null,
            audioBlob: mediaMap[sc.id]?.audioBlob ?? null,
          })),
          {
            seriesTitle: activeSeries.title,
            episodeNumber: activeEpisode.number,
            episodeTitle: activeEpisode.title,
            width: dims.w,
            height: dims.h,
            videoBps: dims.bps,
            bgmEnabled,
            bgmVolume,
            ctaEnding: `Theo dõi để xem Tập ${activeEpisode.number + 1} →`,
          },
        );
        if (!cancelled && mountedRef.current) {
          setTotalSec(total);
          composer.drawAt(Math.min(Math.max(0, playSec), Math.max(0, total - 0.05)));
        }
      } catch (err) {
        if (!cancelled && mountedRef.current) setBanner({ text: `Lỗi khung xem trước: ${err instanceof Error ? err.message : String(err)}`, kind: 'err' });
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeEpisode, activeSeries.title, mediaMap, mediaLoadedFor, dims.w, dims.h, dims.bps, bgmEnabled, bgmVolume, exporting, isAutoRunning]);

  const togglePlayPreview = () => {
    const composer = composerRef.current;
    if (!composer || anyBusy) return;
    if (isPlaying) { composer.stopPreview(); setIsPlaying(false); return; }
    setViewMode('preview');
    const startAt = playSec >= totalSec - 0.2 ? 0 : playSec;
    setIsPlaying(true);
    composer.startPreview(startAt, sec => setPlaySec(sec), () => setIsPlaying(false));
  };

  const jumpToScene = (index: number) => {
    const composer = composerRef.current;
    if (!composer || exporting || isAutoRunning) return;
    composer.stopPreview();
    setIsPlaying(false);
    setViewMode('preview');
    const sec = Math.min(composer.getTotalDuration() - 0.1, composer.getSceneStart(index) + 0.52);
    setPlaySec(sec);
    composer.drawAt(sec);
  };

  const fullCaptionText = useMemo(() => buildCaption(activeEpisode.caption, activeEpisode.hashtags), [activeEpisode.caption, activeEpisode.hashtags]);
  const estimatedTotalSec = useMemo(
    () => totalSec > 0 ? totalSec : activeEpisode.scenes.reduce((n, sc) => n + (sc.durationSec || estimateSpeechSec(sc.narration)), 0),
    [totalSec, activeEpisode.scenes],
  );
  const readyImageCount = activeEpisode.scenes.filter(sc => Boolean(mediaMap[sc.id]?.imgUrl)).length;
  const readyAudioCount = activeEpisode.scenes.filter(sc => Boolean(mediaMap[sc.id]?.audioBlob)).length;
  const sceneCountActual = activeEpisode.scenes.length;
  const hasRealScript = sceneCountActual >= 2;
  const allImagesReady = sceneCountActual > 0 && readyImageCount === sceneCountActual;
  const allAudioReady = sceneCountActual > 0 && readyAudioCount === sceneCountActual;
  const hitsCreatorRewards = estimatedTotalSec >= 60;

  const aiReady = Boolean(aiConfig?.configured);
  const imageQuotaExhausted = Boolean(aiConfig?.quota?.cfQuotaExhausted);
  const imageQuotaResetLabel = formatResetVn(aiConfig?.quota?.cfResetAtUtc);
  const canCallAi = Boolean(me?.connected && aiReady);
  const canGenerateImages = canCallAi && !imageQuotaExhausted;
  const isDirect = postMode === 'direct';
  const privacyOk = !isDirect || Boolean(privacyLevel);
  const discloseOk = !isDirect || !discloseOn || brandOrganic || brandContent;
  const readyToPublish = Boolean(me?.connected) && privacyOk && discloseOk;

  // ---------- Series / Episode Creation ----------

  const createNewSeries = (customIdea?: string): { series: StorySeries; ep: StoryEpisode } => {
    const sId = newId('series');
    const eId = newId('ep');
    const freshEp: StoryEpisode = {
      id: eId,
      number: 1,
      title: 'Tập 1',
      hook: '',
      cliffhanger: '',
      summary: '',
      caption: '',
      hashtags: ['truyentamly', 'nhanqua', 'ketcauchuyen', 'tap1'],
      idea: customIdea ?? STARTER_IDEAS[ideaRotateRef.current++ % STARTER_IDEAS.length].text,
      scenes: [
        {
          id: newId('sc'),
          index: 1,
          narration: 'Nhập ý tưởng phía trên rồi bấm "Tự làm trọn bộ" để AI tự viết, vẽ ảnh, đọc giọng và dựng video.',
          subtitle: 'Bấm "Tự làm trọn bộ" để AI làm hết từ A–Z.',
          imagePrompt: 'Atmospheric warm Vietnamese evening street scene, vertical storytelling frame',
          motion: 'zoom_in',
          mood: 'amber',
          durationSec: 7.5,
          hasImage: false,
          hasAudio: false,
        },
      ],
      createdAt: Date.now(),
    };
    const freshSeries: StorySeries = {
      id: sId,
      title: 'Truyện Mới',
      genreId: activeSeries.genreId,
      styleId: activeSeries.styleId,
      voiceId: activeSeries.voiceId,
      characterBible: '',
      episodes: [freshEp],
      updatedAt: Date.now(),
    };
    setStore(prev => ({
      version: 1,
      activeSeriesId: sId,
      activeEpisodeId: eId,
      series: [freshSeries, ...prev.series],
    }));
    setExported(null);
    setViewMode('preview');
    return { series: freshSeries, ep: freshEp };
  };

  const createNextEpisode = (targetSeries?: StorySeries): { series: StorySeries; ep: StoryEpisode; prev: StoryEpisode } => {
    const s = targetSeries ?? activeSeries;
    const prev = s.episodes[s.episodes.length - 1];
    const nextNum = Math.max(...s.episodes.map(e => e.number)) + 1;
    const eId = newId('ep');
    const freshEp: StoryEpisode = {
      id: eId,
      number: nextNum,
      title: `Tập ${nextNum}`,
      hook: prev.cliffhanger || '',
      cliffhanger: '',
      summary: '',
      caption: `Tập ${nextNum} — Tiếp nối "${s.title}"! Theo dõi để xem tập kế tiếp.`,
      hashtags: [...new Set([...prev.hashtags.filter(t => !/^tap\d+$/i.test(t)), `tap${nextNum}`])],
      idea: prev.cliffhanger
        ? `Tiếp nối trực tiếp nút thắt cuối Tập ${prev.number}: "${prev.cliffhanger}". Đẩy căng thẳng và hé lộ bí mật mới.`
        : `Tiếp nối Tập ${prev.number} của truyện "${s.title}".`,
      scenes: [
        {
          id: newId('sc'),
          index: 1,
          narration: `Sẵn sàng viết Tập ${nextNum} tiếp nối Tập ${prev.number}, giữ nguyên nhân vật.`,
          subtitle: `Sẵn sàng tạo Tập ${nextNum}.`,
          imagePrompt: 'Dramatic continuation scene, warm cinematic Vietnamese storytelling',
          motion: 'zoom_in',
          mood: 'dusk',
          durationSec: 7.5,
          hasImage: false,
          hasAudio: false,
        },
      ],
      createdAt: Date.now(),
    };
    const updatedSeries: StorySeries = { ...s, episodes: [...s.episodes, freshEp], updatedAt: Date.now() };
    setStore(st => ({
      ...st,
      activeSeriesId: s.id,
      activeEpisodeId: eId,
      series: st.series.map(item => (item.id === s.id ? updatedSeries : item)),
    }));
    setExported(null);
    setViewMode('preview');
    return { series: updatedSeries, ep: freshEp, prev };
  };

  // ---------- API Calls ----------

  const revokeUrl = (u: string | undefined) => {
    if (!u) return;
    URL.revokeObjectURL(u);
    mediaUrlsRef.current.delete(u);
  };

  const trackUrl = (u: string): string => {
    mediaUrlsRef.current.add(u);
    return u;
  };

  const postStoryJson = async <T,>(url: string, payload: unknown, maxRetries = 0): Promise<T> => {
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      activeAbortRef.current = controller;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json?.success) {
          const code = String(json?.error?.code || '');
          const msg = String(json?.error?.message || `Lỗi máy chủ (HTTP ${res.status})`);
          const err = new StoryApiError(msg, res.status, code);

          if (code === 'cf_quota_exhausted') {
            setAutoLoopOn(false);
            void refreshAiConfig();
          } else if (code === 'gemini_quota_exhausted' || code === 'not_connected' || code === 'cf_auth_error' || code === 'gemini_auth_error') {
            setAutoLoopOn(false);
            void refreshAiConfig();
          }

          if (NON_RETRYABLE_CODES.has(code) || res.status < 500 || attempt >= maxRetries) {
            throw err;
          }
          lastErr = err;
          await new Promise(r => window.setTimeout(r, 1500));
          continue;
        }
        return json.data as T;
      } catch (err) {
        if (controller.signal.aborted) {
          throw new Error('__STOP__');
        }
        if (err instanceof StoryApiError) throw err;
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt < maxRetries) {
          await new Promise(r => window.setTimeout(r, 1500));
          continue;
        }
        throw new Error('Không thể kết nối đến máy chủ. Hãy kiểm tra mạng rồi thử lại.');
      } finally {
        if (activeAbortRef.current === controller) activeAbortRef.current = null;
      }
    }
    throw lastErr ?? new Error('Không gọi được máy chủ.');
  };

  const callScriptFor = async (
    series: StorySeries,
    ep: StoryEpisode,
    prevEp: StoryEpisode | null,
    count: number,
  ): Promise<{ series: StorySeries; episode: StoryEpisode }> => {
    const genre = GENRE_PRESETS.find(g => g.id === series.genreId) ?? GENRE_PRESETS[0];
    const style = STYLE_PRESETS.find(g => g.id === series.styleId) ?? STYLE_PRESETS[0];
    const data = await postStoryJson<{
      seriesTitle: string;
      episodeNumber: number;
      episodeTitle: string;
      hook: string;
      characterBible: string;
      cliffhanger: string;
      episodeSummary: string;
      tiktokCaption: string;
      hashtags: string[];
      scenes: Array<{ index: number; narration: string; subtitle: string; imagePrompt: string; motion: StoryMotion }>;
    }>('/api/tiktok-studio/story/script', {
      idea: ep.idea,
      genre: genre.prompt,
      visualStyle: style.prompt,
      sceneCount: count,
      seriesTitle: series.title,
      episodeNumber: ep.number,
      previousSummary: prevEp?.summary || '',
      previousCliffhanger: prevEp?.cliffhanger || '',
      characterBible: series.characterBible || '',
    });

    for (const oldSc of ep.scenes) {
      await deleteMedia(mediaKey(ep.id, oldSc.id, 'img'));
      await deleteMedia(mediaKey(ep.id, oldSc.id, 'audio'));
    }
    for (const u of mediaUrlsRef.current) URL.revokeObjectURL(u);
    mediaUrlsRef.current.clear();
    setMediaMap({});

    const newScenes: StoryScene[] = data.scenes.map((sc, i) => ({
      id: newId(`sc${i + 1}`),
      index: i + 1,
      narration: sc.narration,
      subtitle: sc.subtitle,
      imagePrompt: sc.imagePrompt,
      motion: sc.motion,
      mood: SCENE_MOODS[i % SCENE_MOODS.length],
      durationSec: estimateSpeechSec(sc.narration),
      hasImage: false,
      hasAudio: false,
    }));

    const nextEp: StoryEpisode = {
      ...ep,
      title: data.episodeTitle || ep.title,
      hook: data.hook || ep.hook,
      cliffhanger: data.cliffhanger || ep.cliffhanger,
      summary: data.episodeSummary || ep.summary,
      caption: data.tiktokCaption || ep.caption,
      hashtags: data.hashtags?.length ? data.hashtags : ep.hashtags,
      scenes: newScenes,
    };

    const nextSeries: StorySeries = {
      ...series,
      title: ep.number === 1 && data.seriesTitle ? data.seriesTitle : series.title,
      characterBible: data.characterBible || series.characterBible,
      updatedAt: Date.now(),
      episodes: series.episodes.map(e => (e.id === ep.id ? nextEp : e)),
    };

    setStore(prev => ({
      ...prev,
      activeSeriesId: nextSeries.id,
      activeEpisodeId: nextEp.id,
      series: prev.series.map(s => (s.id === nextSeries.id ? nextSeries : s)),
    }));
    setExported(null);
    return { series: nextSeries, episode: nextEp };
  };

  const callImageFor = async (series: StorySeries, epId: string, sc: StoryScene): Promise<string> => {
    const style = STYLE_PRESETS.find(g => g.id === series.styleId) ?? STYLE_PRESETS[0];
    const res = await postStoryJson<{ mimeType: string; dataBase64: string }>(
      '/api/tiktok-studio/story/image',
      { prompt: sc.imagePrompt, stylePrompt: style.prompt, characterBible: series.characterBible },
      0,
    );
    const blob = base64ToBlob(res.dataBase64, res.mimeType || 'image/jpeg');
    await putMedia(mediaKey(epId, sc.id, 'img'), blob);
    const url = trackUrl(URL.createObjectURL(blob));
    setMediaMap(prev => {
      const old = prev[sc.id]?.imgUrl;
      if (old && old !== url) revokeUrl(old);
      return { ...prev, [sc.id]: { ...prev[sc.id], imgUrl: url } };
    });
    updateScene(epId, sc.id, s => ({ ...s, hasImage: true }));
    return url;
  };

  const callTtsFor = async (series: StorySeries, epId: string, sc: StoryScene): Promise<{ blob: Blob; url: string; durationSec: number }> => {
    const res = await postStoryJson<{ mimeType: string; dataBase64: string; durationSec: number }>(
      '/api/tiktok-studio/story/tts',
      { text: sc.narration, voice: series.voiceId },
      0,
    );
    const blob = base64ToBlob(res.dataBase64, res.mimeType || 'audio/wav');
    await putMedia(mediaKey(epId, sc.id, 'audio'), blob);
    const url = trackUrl(URL.createObjectURL(blob));
    setMediaMap(prev => {
      const old = prev[sc.id]?.audioUrl;
      if (old && old !== url) revokeUrl(old);
      return { ...prev, [sc.id]: { ...prev[sc.id], audioBlob: blob, audioUrl: url } };
    });
    const dur = res.durationSec || sc.durationSec;
    updateScene(epId, sc.id, s => ({ ...s, hasAudio: true, durationSec: dur }));
    return { blob, url, durationSec: dur };
  };

  // ---------- TikTok Upload & Poll ----------

  const pollStatus = async (publishId: string, mode: 'direct' | 'inbox') => {
    if (pollRef.current !== null) window.clearInterval(pollRef.current);
    let tries = 0;
    const uname = me?.creatorInfo?.creatorUsername;

    const tick = async () => {
      tries++;
      try {
        const res = await fetch(`/api/tiktok-studio/status/${encodeURIComponent(publishId)}`, { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setStatus({ title: 'Lỗi kiểm tra trạng thái', detail: json?.error?.message || `HTTP ${res.status}` });
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          return;
        }
        const s = json.data;
        if (s.status === 'PUBLISH_COMPLETE') {
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          const postId = s.publicPostIds?.[0];
          const url = uname && postId
            ? `https://www.tiktok.com/@${encodeURIComponent(uname)}/video/${encodeURIComponent(postId)}`
            : (uname ? `https://www.tiktok.com/@${encodeURIComponent(uname)}` : 'https://www.tiktok.com/');
          setStatus({ title: 'Đã đăng công khai lên TikTok!', detail: `publish_id: ${publishId}`, linkUrl: url, linkLabel: 'Xem trên TikTok' });
          setBanner({ text: 'Video đã lên sóng TikTok!', kind: 'ok' });
          return;
        }
        if (s.status === 'SEND_TO_USER_INBOX') {
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          setStatus({
            title: 'Đã gửi vào Hộp thư TikTok!',
            detail: `Mở app TikTok → Hộp thư để hoàn tất đăng. (${publishId})`,
            linkUrl: 'https://www.tiktok.com/',
            linkLabel: 'Mở TikTok',
          });
          setBanner({ text: 'Đã gửi bản nháp vào Hộp thư TikTok!', kind: 'ok' });
          return;
        }
        if (s.status === 'FAILED') {
          if (pollRef.current !== null) window.clearInterval(pollRef.current);
          setStatus({ title: 'TikTok xử lý thất bại', detail: `${s.failReason || 'FAILED'} (${publishId})` });
          setBanner({ text: `TikTok từ chối video: ${s.failReason || 'FAILED'}`, kind: 'err' });
          return;
        }
        setStatus({
          title: mode === 'inbox' ? `Đang lưu bản nháp (${s.status})…` : `TikTok đang xử lý (${s.status})…`,
          detail: `publish_id: ${publishId} · Lần ${tries}`,
        });
      } catch {
        if (tries >= 36 && pollRef.current !== null) window.clearInterval(pollRef.current);
      }
      if (tries >= 36 && pollRef.current !== null) window.clearInterval(pollRef.current);
    };
    await tick();
    pollRef.current = window.setInterval(tick, 3000);
  };

  const publishBlob = async (fileBlob: Blob, fileName: string, capText: string): Promise<boolean> => {
    setUploading(true);
    setStatus({ title: 'Đang gửi video lên TikTok…', detail: `${(fileBlob.size / 1e6).toFixed(2)} MB — giữ màn hình mở.` });
    try {
      const fd = new FormData();
      fd.append('video', fileBlob, fileName);
      fd.append('mode', postMode);
      fd.append('caption', capText);
      fd.append('privacyLevel', privacyLevel);
      fd.append('allowComment', String(allowComment));
      fd.append('allowDuet', String(allowDuet));
      fd.append('allowStitch', String(allowStitch));
      fd.append('brandContentToggle', String(discloseOn && brandContent));
      fd.append('brandOrganicToggle', String(discloseOn && brandOrganic));

      const res = await fetch('/api/tiktok-studio/publish', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json?.error?.message || `Upload failed (HTTP ${res.status})`;
        setStatus({ title: 'Lỗi đăng TikTok', detail: msg });
        setBanner({ text: msg, kind: 'err' });
        return false;
      }
      await pollStatus(json.data.publishId, json.data.mode);
      return true;
    } catch (err) {
      const msg = String(err);
      setStatus({ title: 'Lỗi mạng', detail: msg });
      setBanner({ text: msg, kind: 'err' });
      return false;
    } finally {
      setUploading(false);
    }
  };

  // ---------- 1-CLICK FULL AUTO PIPELINE ----------

  const runFullAuto = async (mode: 'current' | 'fresh' | 'loop-next') => {
    if (!canCallAi || runningRef.current) return;
    if (!canExport) {
      setBanner({ text: 'Trình duyệt này chưa hỗ trợ dựng video (hãy dùng Chrome/Edge/Safari mới).', kind: 'err' });
      return;
    }

    stopRef.current = false;
    setBanner(null);
    setViewMode('preview');
    setAutoPct(4);

    try {
      let workSeries = storeRef.current.series.find(s => s.id === storeRef.current.activeSeriesId) ?? storeRef.current.series[0];
      let workEp = workSeries.episodes.find(e => e.id === storeRef.current.activeEpisodeId) ?? workSeries.episodes[workSeries.episodes.length - 1];
      let prevEp: StoryEpisode | null = null;
      const idx = workSeries.episodes.findIndex(e => e.id === workEp.id);
      if (idx > 0) prevEp = workSeries.episodes[idx - 1];

      if (mode === 'loop-next') {
        if (autoLoopKind === 'episode') {
          const next = createNextEpisode(workSeries);
          workSeries = next.series;
          workEp = next.ep;
          prevEp = next.prev;
        } else {
          const fresh = createNewSeries();
          workSeries = fresh.series;
          workEp = fresh.ep;
          prevEp = null;
        }
      }

      if (!workEp.idea.trim()) {
        workEp = { ...workEp, idea: STARTER_IDEAS[ideaRotateRef.current++ % STARTER_IDEAS.length].text };
      }

      // Step 1: Script (rewrite if fresh, loop-next, or episode doesn't have real multi-scene script yet)
      let localMedia: Record<string, SceneMediaEntry> = (mode === 'loop-next' || mode === 'fresh') ? {} : { ...mediaMapRef.current };
      if (mode === 'loop-next' || mode === 'fresh' || workEp.scenes.length < 2) {
        setAutoPhase('script');
        setAutoMessage('Bước 1/4: AI đang viết kịch bản…');
        setAutoPct(8);
        const built = await callScriptFor(workSeries, workEp, prevEp, sceneCount);
        workSeries = built.series;
        workEp = built.episode;
        localMedia = {};
      }
      if (stopRef.current) throw new Error('__STOP__');

      const totalScenes = workEp.scenes.length;

      // Step 2: Images (skip calling Cloudflare when daily quota is exhausted — never waste requests!)
      setAutoPhase('images');
      const missingImages = workEp.scenes.some(sc => !localMedia[sc.id]?.imgUrl);
      if (missingImages && imageQuotaExhausted) {
        throw new StoryApiError(
          `Hết hạn mức tạo ảnh miễn phí hôm nay — mở lại lúc ${imageQuotaResetLabel}. Tạm thời hãy dùng "Up ảnh máy" ở tab Từng cảnh.`,
          429,
          'cf_quota_exhausted',
        );
      }
      for (let i = 0; i < totalScenes; i++) {
        if (stopRef.current) throw new Error('__STOP__');
        const sc = workEp.scenes[i];
        if (localMedia[sc.id]?.imgUrl) continue;
        setAutoMessage(`Bước 2/4: Đang vẽ ảnh cảnh ${i + 1}/${totalScenes}…`);
        setAutoPct(15 + Math.round((i / totalScenes) * 35));
        const url = await callImageFor(workSeries, workEp.id, sc);
        localMedia[sc.id] = { ...localMedia[sc.id], imgUrl: url };
      }

      // Step 3: Voice TTS
      setAutoPhase('audio');
      const updatedScenes = [...workEp.scenes];
      for (let i = 0; i < totalScenes; i++) {
        if (stopRef.current) throw new Error('__STOP__');
        const sc = updatedScenes[i];
        if (localMedia[sc.id]?.audioBlob) continue;
        setAutoMessage(`Bước 3/4: Đang đọc giọng cảnh ${i + 1}/${totalScenes}…`);
        setAutoPct(50 + Math.round((i / totalScenes) * 28));
        const aud = await callTtsFor(workSeries, workEp.id, sc);
        localMedia[sc.id] = { ...localMedia[sc.id], audioBlob: aud.blob, audioUrl: aud.url };
        updatedScenes[i] = { ...sc, hasAudio: true, durationSec: aud.durationSec };
      }
      if (stopRef.current) throw new Error('__STOP__');

      // Step 4: Compose & export 9:16 video
      setAutoPhase('export');
      setAutoMessage('Bước 4/4: Đang ghép ảnh, giọng đọc & nhạc nền thành video…');
      setAutoPct(80);
      const canvas = canvasRef.current;
      if (!canvas) throw new Error('Không tìm thấy khung video.');
      if (!composerRef.current) composerRef.current = new StoryComposer(canvas);
      const composer = composerRef.current;
      composer.stopPreview();

      const total = await composer.prepare(
        updatedScenes.map(sc => ({
          scene: sc,
          imageUrl: localMedia[sc.id]?.imgUrl ?? null,
          audioBlob: localMedia[sc.id]?.audioBlob ?? null,
        })),
        {
          seriesTitle: workSeries.title,
          episodeNumber: workEp.number,
          episodeTitle: workEp.title,
          width: dims.w,
          height: dims.h,
          videoBps: dims.bps,
          bgmEnabled,
          bgmVolume,
          ctaEnding: `Theo dõi để xem Tập ${workEp.number + 1} →`,
        },
      );
      setTotalSec(total);
      setExporting(true);
      setExportElapsed(0);
      setExportTotal(total);

      const res = await composer.exportVideo((el, tot) => {
        setExportElapsed(el);
        setExportTotal(tot);
        setAutoPct(80 + Math.round((el / Math.max(1, tot)) * 16));
      });
      setExporting(false);
      if (!res || stopRef.current) throw new Error('__STOP__');

      setExported(prev => { if (prev?.url) URL.revokeObjectURL(prev.url); return res; });
      setViewMode('exported');

      // Step 5: Optional Auto Publish
      if (autoPublish && readyToPublish) {
        setAutoPhase('publish');
        setAutoMessage('Đang gửi video lên TikTok…');
        setAutoPct(97);
        if (res.blob.size <= 50 * 1024 * 1024) {
          await publishBlob(res.blob, res.name, buildCaption(workEp.caption, workEp.hashtags));
        } else {
          setBanner({ text: 'Video vượt 50 MB — hãy chuyển chất lượng sang 720p.', kind: 'err' });
        }
      }

      setAutoPhase('done');
      setAutoPct(100);
      setAutoMessage(
        autoPublish && readyToPublish
          ? `Xong trọn bộ! Tập ${workEp.number} (${res.durationSec}s) đã gửi lên TikTok.`
          : `Xong video Tập ${workEp.number} (${res.durationSec}s, ${(res.blob.size / 1e6).toFixed(1)} MB) — bấm xem thử hoặc đăng TikTok!`,
      );
      setBanner({
        text: autoPublish && readyToPublish
          ? `Hoàn tất tự động Tập ${workEp.number} & gửi lên TikTok!`
          : `Video Tập ${workEp.number} đã sẵn sàng (${res.durationSec}s)!`,
        kind: 'ok',
      });
    } catch (err) {
      setExporting(false);
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === '__STOP__') {
        setAutoPhase('idle');
        setAutoMessage('');
        setAutoPct(0);
        setBanner({ text: 'Đã dừng tiến trình tự động — các cảnh đã tạo vẫn được lưu an toàn.', kind: 'warn' });
      } else if (err instanceof StoryApiError && err.code === 'cf_quota_exhausted') {
        setAutoPhase('idle');
        setAutoMessage('');
        setAutoPct(0);
        setBanner(null);
      } else {
        setAutoPhase('idle');
        setAutoMessage('');
        setAutoPct(0);
        setBanner({ text: msg, kind: 'err' });
      }
    }
  };

  const stopAuto = () => {
    stopRef.current = true;
    activeAbortRef.current?.abort();
    composerRef.current?.stopExport();
  };

  // Auto-loop scheduler (runs while tab stays open, pauses automatically if quota exhausted)
  const autoLoopRunnerRef = useRef(runFullAuto);
  autoLoopRunnerRef.current = runFullAuto;

  useEffect(() => {
    if (!autoLoopOn || !canGenerateImages) {
      setNextRunAt(null);
      setCountdownSec(0);
      return;
    }
    setNextRunAt(Date.now() + autoLoopMins * 60_000);
  }, [autoLoopOn, autoLoopMins, canGenerateImages]);

  useEffect(() => {
    if (!autoLoopOn || !nextRunAt) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((nextRunAt - Date.now()) / 1000));
      setCountdownSec(left);
      if (left === 0 && !runningRef.current) {
        setNextRunAt(Date.now() + autoLoopMins * 60_000);
        void autoLoopRunnerRef.current('loop-next');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoLoopOn, nextRunAt, autoLoopMins]);

  // ---------- Individual Actions (Tab "Chi tiết cảnh" & Export) ----------

  const getCurrentPair = () => {
    const s = storeRef.current.series.find(x => x.id === storeRef.current.activeSeriesId) ?? storeRef.current.series[0];
    const ep = s.episodes.find(e => e.id === storeRef.current.activeEpisodeId) ?? s.episodes[s.episodes.length - 1];
    return { s, ep };
  };

  const handleGenerateMissing = async () => {
    if (!canCallAi || anyBusy) return;
    const { s, ep } = getCurrentPair();
    setBatchBusy(true);
    stopRef.current = false;
    setBanner(null);
    let skippedImages = 0;
    try {
      for (const sc of ep.scenes) {
        if (stopRef.current) break;
        if (!mediaMapRef.current[sc.id]?.imgUrl) {
          if (imageQuotaExhausted) {
            skippedImages++;
          } else {
            setSceneBusy(p => ({ ...p, [sc.id]: 'img' }));
            await callImageFor(s, ep.id, sc);
            setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
          }
        }
        if (stopRef.current) break;
        if (!mediaMapRef.current[sc.id]?.audioBlob) {
          setSceneBusy(p => ({ ...p, [sc.id]: 'tts' }));
          await callTtsFor(s, ep.id, sc);
          setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
        }
      }
      if (stopRef.current) {
        setBanner({ text: 'Đã tạm dừng.', kind: 'warn' });
      } else if (skippedImages > 0) {
        setBanner({ text: `Đã tạo xong giọng đọc. Bỏ qua ${skippedImages} ảnh vì hết hạn mức hôm nay (mở lại lúc ${imageQuotaResetLabel}).`, kind: 'warn' });
      } else {
        setBanner({ text: 'Đã tạo đủ ảnh & giọng đọc cho tất cả cảnh!', kind: 'ok' });
      }
    } catch (err) {
      setSceneBusy({});
      const msg = err instanceof Error ? err.message : String(err);
      setBanner({ text: msg === '__STOP__' ? 'Đã tạm dừng.' : msg, kind: msg === '__STOP__' ? 'warn' : 'err' });
    } finally {
      setBatchBusy(false);
    }
  };

  const handleRegenSceneImage = async (sc: StoryScene) => {
    if (!canGenerateImages || anyBusy) return;
    const { s, ep } = getCurrentPair();
    setSceneBusy(p => ({ ...p, [sc.id]: 'img' }));
    try {
      await callImageFor(s, ep.id, sc);
      setBanner({ text: `Đã vẽ ảnh cảnh ${sc.index}!`, kind: 'ok' });
    } catch (err) {
      setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
      if (err instanceof StoryApiError && err.code === 'cf_quota_exhausted') {
        setBanner(null);
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg !== '__STOP__') setBanner({ text: `Cảnh ${sc.index}: ${msg}`, kind: 'err' });
      }
    } finally {
      setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
    }
  };

  const handleRegenSceneTts = async (sc: StoryScene) => {
    if (!canCallAi || anyBusy) return;
    const { s, ep } = getCurrentPair();
    setSceneBusy(p => ({ ...p, [sc.id]: 'tts' }));
    try {
      await callTtsFor(s, ep.id, sc);
      setBanner({ text: `Đã tạo giọng cảnh ${sc.index}!`, kind: 'ok' });
    } catch (err) {
      setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
      if (err instanceof StoryApiError && err.code === 'cf_quota_exhausted') {
        setBanner(null);
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg !== '__STOP__') setBanner({ text: `Cảnh ${sc.index}: ${msg}`, kind: 'err' });
      }
    } finally {
      setSceneBusy(p => ({ ...p, [sc.id]: undefined }));
    }
  };

  const handleUploadSceneImage = async (sc: StoryScene, file: File) => {
    if (!file.type.startsWith('image/')) {
      setBanner({ text: 'Chỉ chấp nhận file ảnh (.jpg, .png, .webp).', kind: 'err' });
      return;
    }
    if (file.size === 0 || file.size > MAX_SCENE_IMAGE_BYTES) {
      setBanner({ text: 'File ảnh phải nhỏ hơn 10 MB.', kind: 'err' });
      return;
    }
    const { ep } = getCurrentPair();
    await putMedia(mediaKey(ep.id, sc.id, 'img'), file);
    const url = trackUrl(URL.createObjectURL(file));
    setMediaMap(prev => {
      const old = prev[sc.id]?.imgUrl;
      if (old && old !== url) revokeUrl(old);
      return { ...prev, [sc.id]: { ...prev[sc.id], imgUrl: url } };
    });
    updateScene(ep.id, sc.id, s => ({ ...s, hasImage: true }));
    setBanner({ text: `Đã thay ảnh cảnh ${sc.index}.`, kind: 'ok' });
  };

  const playSceneVoice = (sceneId: string) => {
    const url = mediaMap[sceneId]?.audioUrl;
    if (!url) return;
    if (audioElRef.current) {
      audioElRef.current.pause();
      if (playingAudioScene === sceneId) { setPlayingAudioScene(null); return; }
    }
    const a = new Audio(url);
    a.volume = voiceVolume;
    audioElRef.current = a;
    setPlayingAudioScene(sceneId);
    a.onended = () => setPlayingAudioScene(null);
    a.onerror = () => {
      setPlayingAudioScene(null);
      setBanner({ text: 'Không phát được file âm thanh này — hãy thử bấm Đọc lại.', kind: 'err' });
    };
    void a.play().catch(() => {
      setPlayingAudioScene(null);
      setBanner({ text: 'Trình duyệt chặn tự phát âm thanh — hãy bấm lại nút Nghe thử.', kind: 'warn' });
    });
  };

  const handleDownloadSceneAudio = (sc: StoryScene) => {
    const url = mediaMap[sc.id]?.audioUrl;
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `canh-${sc.index}-tap${activeEpisode.number}.wav`;
    a.click();
  };

  const handleExportOnly = async () => {
    const composer = composerRef.current;
    if (!composer || anyBusy || !canExport) return;
    setManualFile(null);
    setViewMode('preview');
    setIsPlaying(false);
    setExporting(true);
    setExportElapsed(0);
    setExportTotal(composer.getTotalDuration() || estimatedTotalSec);
    try {
      const res = await composer.exportVideo((el, tot) => { setExportElapsed(el); setExportTotal(tot); });
      if (res) {
        setExported(prev => { if (prev?.url) URL.revokeObjectURL(prev.url); return res; });
        setViewMode('exported');
        setBanner({ text: `Đã xuất xong video ${res.durationSec}s (${(res.blob.size / 1e6).toFixed(1)} MB)!`, kind: 'ok' });
      }
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : String(err), kind: 'err' });
    } finally {
      setExporting(false);
    }
  };

  const handlePublishExisting = async () => {
    if (anyBusy || !readyToPublish) return;
    const blob = manualFile ?? exported?.blob;
    const name = manualFile?.name ?? exported?.name;
    if (!blob || !name) return;
    await publishBlob(blob, name, fullCaptionText);
  };

  const handleDownload = () => {
    if (!exported) return;
    const a = document.createElement('a');
    a.href = exported.url;
    a.download = exported.name;
    a.click();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `realm-story-${Date.now()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportJson = async (file: File) => {
    const parsed = parseImportedStore(await file.text());
    if (!parsed) { setBanner({ text: 'File JSON không đúng định dạng.', kind: 'err' }); return; }
    setStore(parsed);
    setShowJsonTools(false);
    setBanner({ text: 'Đã nhập bộ truyện JSON!', kind: 'ok' });
  };

  const creatorInfo = me?.creatorInfo ?? null;
  const profile = me?.profile ?? null;
  const displayName = profile?.displayName || creatorInfo?.creatorNickname || creatorInfo?.creatorUsername || 'TikTok';
  const username = creatorInfo?.creatorUsername || profile?.username || '';
  const avatarUrl = profile?.avatarUrl || creatorInfo?.creatorAvatarUrl || '';
  const avatarInitial = ([...(displayName || username || 'T').trim()][0] || 'T').toUpperCase();
  const privacyOpts = creatorInfo?.privacyLevelOptions?.length ? creatorInfo.privacyLevelOptions : ['SELF_ONLY'];
  const hasVideoReady = Boolean(manualFile || exported);
  const exportPct = Math.min(100, (exportElapsed / Math.max(1, exportTotal)) * 100);

  return (
    <div class="wrap studio-app">
      {/* Full-Width Compact Studio Header */}
      <header class="topbar">
        <div class="brand">
          <div class="logo" aria-hidden="true">R</div>
          <div class="min-w-0">
            <h1>REALM Story Studio</h1>
            <p class="sub">Kể chuyện AI · Đăng TikTok</p>
          </div>
        </div>

        {/* Inline compact stepper inside topbar on wide desktop */}
        <nav class="stepper stepper-inline" aria-label="Tiến độ tập hiện tại">
          <button type="button" class={`step-item ${hasRealScript ? 'done' : 'now'}`} onClick={() => setActiveTab('auto')}>
            <span class="step-num">{hasRealScript ? '✓' : '1'}</span>
            <span class="step-text">
              <strong>Kịch bản</strong>
              <small>{hasRealScript ? `${sceneCountActual} cảnh` : 'Chưa viết'}</small>
            </span>
          </button>
          <button type="button" class={`step-item ${allImagesReady ? 'done' : hasRealScript ? 'now' : ''}`} onClick={() => setActiveTab('scenes')}>
            <span class="step-num">{allImagesReady ? '✓' : '2'}</span>
            <span class="step-text">
              <strong>Ảnh 9:16</strong>
              <small>{readyImageCount}/{sceneCountActual} cảnh</small>
            </span>
          </button>
          <button type="button" class={`step-item ${allAudioReady ? 'done' : allImagesReady ? 'now' : ''}`} onClick={() => setActiveTab('scenes')}>
            <span class="step-num">{allAudioReady ? '✓' : '3'}</span>
            <span class="step-text">
              <strong>Giọng đọc</strong>
              <small>{readyAudioCount}/{sceneCountActual} cảnh</small>
            </span>
          </button>
          <button type="button" class={`step-item ${hasVideoReady ? 'done' : allImagesReady && allAudioReady ? 'now' : ''}`} onClick={() => setActiveTab('publish')}>
            <span class="step-num">{hasVideoReady ? '✓' : '4'}</span>
            <span class="step-text">
              <strong>Đăng bài</strong>
              <small>{hasVideoReady ? 'Đã có video' : 'Chưa xuất'}</small>
            </span>
          </button>
        </nav>

        <div class="header-right">
          {!aiReady ? (
            <span class="pill warn">Chưa có AI key</span>
          ) : imageQuotaExhausted ? (
            <span class="pill warn" title="Ảnh Cloudflare tạm hết hạn mức ngày; kịch bản và giọng Gemini vẫn chạy bình thường">
              Ảnh hết hạn mức
            </span>
          ) : (
            <span class="pill" title={`Kịch bản: ${aiConfig?.textModel} · Ảnh: ${aiConfig?.imageModel} · Giọng: ${aiConfig?.ttsModel}`}>
              AI sẵn sàng
            </span>
          )}
          {!me?.connected ? (
            <a class="btn primary sm" href="/tiktok-studio/auth">Đăng nhập TikTok</a>
          ) : (
            <div class="acct-chip">
              {avatarUrl ? (
                <img src={avatarUrl} alt="" />
              ) : (
                <span class="acct-avatar-fallback" aria-hidden="true">{avatarInitial}</span>
              )}
              <span class="acct-name">{username ? `@${username}` : displayName}</span>
              <button
                type="button"
                class="acct-out"
                title="Ngắt kết nối TikTok"
                aria-label="Ngắt kết nối TikTok"
                onClick={async () => {
                  await fetch('/api/tiktok-studio/logout', { method: 'POST' });
                  location.href = '/tiktok-studio';
                }}
              >
                Thoát
              </button>
            </div>
          )}
        </div>
      </header>

      <div class="alerts-strip">
        {banner && <div class={`banner ${banner.kind}`} role={banner.kind === 'err' ? 'alert' : 'status'} aria-live="polite">{banner.text}</div>}

        {imageQuotaExhausted && (
          <div class="banner warn quota-alert" role="status">
            <span>
              <strong>Hết hạn mức tạo ảnh miễn phí hôm nay (10.000 neurons).</strong> Mở lại lúc <strong>{imageQuotaResetLabel}</strong> — tạm thời bạn vẫn tạo kịch bản, giọng đọc &amp; dùng nút <em>Up ảnh máy</em> bình thường.
            </span>
            <button type="button" class="act sm" onClick={() => void refreshAiConfig()}>Kiểm tra lại</button>
          </div>
        )}

        {/* Holistic 4-Step Overview Bar (mobile & tablet; inline in header on wide desktop) */}
        <nav class="stepper stepper-row" aria-label="Tiến độ tập hiện tại">
          <button type="button" class={`step-item ${hasRealScript ? 'done' : 'now'}`} onClick={() => setActiveTab('auto')}>
            <span class="step-num">{hasRealScript ? '✓' : '1'}</span>
            <span class="step-text">
              <strong>Kịch bản</strong>
              <small>{hasRealScript ? `${sceneCountActual} cảnh` : 'Chưa viết'}</small>
            </span>
          </button>
          <button type="button" class={`step-item ${allImagesReady ? 'done' : hasRealScript ? 'now' : ''}`} onClick={() => setActiveTab('scenes')}>
            <span class="step-num">{allImagesReady ? '✓' : '2'}</span>
            <span class="step-text">
              <strong>Ảnh 9:16</strong>
              <small>{readyImageCount}/{sceneCountActual} cảnh</small>
            </span>
          </button>
          <button type="button" class={`step-item ${allAudioReady ? 'done' : allImagesReady ? 'now' : ''}`} onClick={() => setActiveTab('scenes')}>
            <span class="step-num">{allAudioReady ? '✓' : '3'}</span>
            <span class="step-text">
              <strong>Giọng đọc</strong>
              <small>{readyAudioCount}/{sceneCountActual} cảnh</small>
            </span>
          </button>
          <button type="button" class={`step-item ${hasVideoReady ? 'done' : allImagesReady && allAudioReady ? 'now' : ''}`} onClick={() => setActiveTab('publish')}>
            <span class="step-num">{hasVideoReady ? '✓' : '4'}</span>
            <span class="step-text">
              <strong>Đăng bài</strong>
              <small>{hasVideoReady ? 'Đã có video' : 'Chưa xuất'}</small>
            </span>
          </button>
        </nav>
      </div>

      {/* Main 2-column Workspace */}
      <div class="studio-grid">
        {/* LEFT (Top on mobile): Clean 9:16 Preview */}
        <aside class="stage-col">
          <div class="card stage-card">
            <div class="mode-tabs" role="tablist" aria-label="Chế độ xem khung video">
              <button type="button" role="tab" aria-selected={viewMode === 'preview'} class={viewMode === 'preview' ? 'on' : ''} onClick={() => setViewMode('preview')}>
                Xem trước
              </button>
              <button type="button" role="tab" aria-selected={viewMode === 'exported'} class={viewMode === 'exported' ? 'on' : ''} disabled={!hasVideoReady} onClick={() => setViewMode('exported')}>
                Video đã xuất
              </button>
            </div>

            <div class="stage-meta-row">
              <span class={`pill ${hitsCreatorRewards ? '' : 'warn'}`}>
                {Math.round(estimatedTotalSec)}s {hitsCreatorRewards ? '· Đủ ≥60s kiếm tiền' : '· Dưới 60s'}
              </span>
              <span class="meta-label">Tập {activeEpisode.number} · {activeSeries.title}</span>
            </div>

            <div class={`stage-shell ${exporting || isAutoRunning ? 'recording' : ''}`}>
              <canvas
                ref={canvasRef}
                class="stage-canvas"
                style={{ display: viewMode === 'preview' ? 'block' : 'none' }}
              />
              {viewMode === 'exported' && (manualUrl || exported) && (
                <video class="stage-video" src={manualUrl ?? exported!.url} controls playsInline />
              )}
              {isAutoRunning && (
                <div class="stage-auto-overlay">
                  <div class="auto-spinner" />
                  <strong>{autoMessage}</strong>
                  <div class="rec-bar" style="width:82%"><span style={{ width: `${autoPct}%` }} /></div>
                  <button type="button" class="act danger sm" onClick={stopAuto}>Dừng lại</button>
                </div>
              )}
            </div>

            {viewMode === 'preview' && !isAutoRunning && (
              <>
                <div class="preview-controls">
                  <button type="button" class="act sm" disabled={exporting} onClick={togglePlayPreview}>
                    {isPlaying ? 'Tạm dừng' : playSec > 0.2 && playSec < totalSec - 0.2 ? 'Phát tiếp' : 'Phát thử'}
                  </button>
                  <span class="note" style="font-weight:700">{formatClock(playSec)} / {formatClock(estimatedTotalSec)}</span>
                </div>
                {activeEpisode.scenes.length > 1 && (
                  <div class="scene-jump-row" aria-label="Chuyển cảnh nhanh">
                    {activeEpisode.scenes.map((sc, i) => (
                      <button
                        key={sc.id}
                        type="button"
                        class={`jump-dot ${mediaMap[sc.id]?.imgUrl ? 'has-img' : ''}`}
                        title={`Cảnh ${sc.index}`}
                        onClick={() => jumpToScene(i)}
                      >
                        {sc.index}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {exporting && !isAutoRunning && (
              <div class="rec-progress">
                <div class="row-inline" style="font-size:0.8rem;font-weight:700">
                  <span>Đang dựng video…</span>
                  <span>{formatClock(exportElapsed)} / {formatClock(exportTotal)}</span>
                </div>
                <div class="rec-bar"><span style={{ width: `${exportPct}%` }} /></div>
              </div>
            )}

            <div class="stage-cta-group">
              <button
                type="button"
                class="act gold btn-block"
                disabled={anyBusy || !canExport}
                onClick={hasVideoReady ? () => setActiveTab('publish') : handleExportOnly}
              >
                {hasVideoReady ? 'Sang bước đăng TikTok →' : 'Xuất video xem thử'}
              </button>
              {exported && (
                <button type="button" class="act btn-block sm" disabled={anyBusy} onClick={handleDownload}>
                  Tải video về máy ({(exported.blob.size / 1e6).toFixed(1)} MB)
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT: Clean 3-Tab Panel */}
        <main class="controls-col">
          <div class="workspace-tabs" role="tablist" aria-label="Các bước làm video">
            <button type="button" role="tab" aria-selected={activeTab === 'auto'} class={activeTab === 'auto' ? 'on' : ''} onClick={() => setActiveTab('auto')}>
              Tự động
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'scenes'} class={activeTab === 'scenes' ? 'on' : ''} onClick={() => setActiveTab('scenes')}>
              <span class="tab-label-short">Cảnh ({readyImageCount}/{sceneCountActual})</span>
              <span class="tab-label-full">Từng cảnh ({readyImageCount}/{sceneCountActual})</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'publish'} class={activeTab === 'publish' ? 'on' : ''} onClick={() => setActiveTab('publish')}>
              <span class="tab-label-short">Đăng</span>
              <span class="tab-label-full">Đăng TikTok</span>
            </button>
          </div>

          {/* ===== TAB 1: TỰ ĐỘNG (FULL-SCREEN 2-COL COCKPIT ON WIDE DESKTOP) ===== */}
          {activeTab === 'auto' && (
            <div class="auto-cockpit">
              <section class="card auto-main">
                <div class="series-mini-row">
                  <select
                    aria-label="Chọn bộ truyện"
                    value={activeSeries.id}
                    onChange={e => {
                      const sid = (e.target as HTMLSelectElement).value;
                      const found = store.series.find(s => s.id === sid);
                      if (!found) return;
                      setStore(prev => ({ ...prev, activeSeriesId: sid, activeEpisodeId: found.episodes[found.episodes.length - 1].id }));
                      setExported(null);
                    }}
                  >
                    {store.series.map(s => <option key={s.id} value={s.id}>{s.title} ({s.episodes.length} tập)</option>)}
                  </select>
                  <div class="series-mini-btns">
                    <button type="button" class="act sm" disabled={anyBusy} onClick={() => createNextEpisode()}>+ Tập {activeSeries.episodes.length + 1}</button>
                    <button type="button" class="act sm" disabled={anyBusy} onClick={() => createNewSeries()}>+ Mới</button>
                  </div>
                </div>

                {activeSeries.episodes.length > 1 && (
                  <div class="chip-row">
                    {activeSeries.episodes.map(ep => (
                      <button
                        key={ep.id}
                        type="button"
                        class={`chip ${ep.id === activeEpisode.id ? 'on' : ''}`}
                        onClick={() => { setStore(prev => ({ ...prev, activeEpisodeId: ep.id })); setExported(null); setViewMode('preview'); }}
                      >
                        Tập {ep.number}
                      </button>
                    ))}
                  </div>
                )}

                <div class="field">
                  <label class="title" for="ideaBox">Bạn muốn kể chuyện gì? (Tập {activeEpisode.number})</label>
                  <textarea
                    id="ideaBox"
                    class="idea-textarea"
                    maxLength={800}
                    placeholder="Nhập 1 câu ý tưởng, hoặc bấm 1 gợi ý nhanh bên dưới…"
                    value={activeEpisode.idea}
                    onInput={e => updateActiveEpisode(ep => ({ ...ep, idea: (e.target as HTMLTextAreaElement).value }))}
                  />
                  <div class="chip-row">
                    {STARTER_IDEAS.map(s => (
                      <button key={s.label} type="button" class="chip idea-chip" onClick={() => updateActiveEpisode(ep => ({ ...ep, idea: s.text }))}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div class="quick-grid">
                  <div class="field">
                    <label class="mini-label" for="genreSel">Thể loại</label>
                    <select id="genreSel" value={activeSeries.genreId} onChange={e => updateActiveSeries(s => ({ ...s, genreId: (e.target as HTMLSelectElement).value }))}>
                      {GENRE_PRESETS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                    </select>
                  </div>
                  <div class="field">
                    <label class="mini-label" for="styleSel">Phong cách ảnh</label>
                    <select id="styleSel" value={activeSeries.styleId} onChange={e => updateActiveSeries(s => ({ ...s, styleId: (e.target as HTMLSelectElement).value }))}>
                      {STYLE_PRESETS.map(st => <option key={st.id} value={st.id}>{st.label}</option>)}
                    </select>
                  </div>
                  <div class="field">
                    <label class="mini-label" for="voiceSel">Giọng đọc</label>
                    <select id="voiceSel" value={activeSeries.voiceId} onChange={e => updateActiveSeries(s => ({ ...s, voiceId: (e.target as HTMLSelectElement).value }))}>
                      {voices.map(v => <option key={v.id} value={v.id}>{v.id} ({v.gender})</option>)}
                    </select>
                  </div>
                  <div class="field">
                    <label class="mini-label" for="lenSel">Độ dài tập</label>
                    <select id="lenSel" value={String(sceneCount)} onChange={e => setSceneCount(Number((e.target as HTMLSelectElement).value) as 6 | 8 | 9 | 10)}>
                      <option value="6">6 cảnh (~45s)</option>
                      <option value="8">8 cảnh (~60s)</option>
                      <option value="9">9 cảnh (~70s · khuyên)</option>
                      <option value="10">10 cảnh (~80s)</option>
                    </select>
                  </div>
                </div>

                <label class="check auto-pub-toggle">
                  <input type="checkbox" checked={autoPublish} onChange={e => setAutoPublish((e.target as HTMLInputElement).checked)} />
                  <span>Tự động gửi lên TikTok ngay sau khi dựng xong</span>
                </label>

                {autoPublish && isDirect && !privacyLevel && (
                  <div class="banner warn" style="font-size:0.86rem">
                    Chọn quyền riêng tư ở tab <strong>Đăng TikTok</strong> (hoặc chuyển sang <em>Lưu bản nháp</em>) để bật tự đăng.
                  </div>
                )}

                {!isAutoRunning ? (
                  <div class="stage-cta-group">
                    <button
                      type="button"
                      class="act gold hero-btn btn-block"
                      disabled={!canCallAi || anyBusy || !canExport}
                      onClick={() => void runFullAuto('current')}
                    >
                      {hasRealScript && (!allImagesReady || !allAudioReady)
                        ? 'Tự làm nốt ảnh, giọng & dựng video'
                        : 'Tự làm trọn bộ (1 bấm)'}
                    </button>
                    {hasRealScript && (
                      <button
                        type="button"
                        class="act sm btn-block"
                        disabled={!canCallAi || anyBusy || !canExport}
                        onClick={() => void runFullAuto('fresh')}
                      >
                        Viết lại kịch bản mới từ ý tưởng trên rồi tự làm hết
                      </button>
                    )}
                  </div>
                ) : (
                  <div class="auto-progress-box">
                    <div class="row-inline">
                      <strong>{autoMessage}</strong>
                      <button type="button" class="act danger sm" onClick={stopAuto}>Dừng</button>
                    </div>
                    <div class="rec-bar"><span style={{ width: `${autoPct}%` }} /></div>
                    <div class="auto-steps-inline">
                      <span class={autoPhase === 'script' ? 'on' : ['images', 'audio', 'export', 'publish', 'done'].includes(autoPhase) ? 'ok' : ''}>1. Kịch bản</span>
                      <span class={autoPhase === 'images' ? 'on' : ['audio', 'export', 'publish', 'done'].includes(autoPhase) ? 'ok' : ''}>2. Ảnh</span>
                      <span class={autoPhase === 'audio' ? 'on' : ['export', 'publish', 'done'].includes(autoPhase) ? 'ok' : ''}>3. Giọng</span>
                      <span class={autoPhase === 'export' ? 'on' : ['publish', 'done'].includes(autoPhase) ? 'ok' : ''}>4. Dựng video</span>
                    </div>
                  </div>
                )}

                {!me?.connected && (
                  <p class="note" style="text-align:center">Bấm <strong>Đăng nhập TikTok</strong> ở góc trên để bật AI tự động làm video.</p>
                )}
              </section>

              <aside class="auto-side">
                {/* Scheduled Auto-Loop Card */}
                <section class="card loop-card-full">
                  <div class="loop-head">
                    <div>
                      <h2>Tự động làm tập mới theo lịch</h2>
                      <p class="note">Giữ tab này mở → hết giờ tự làm tập mới, vẽ ảnh, đọc giọng &amp; dựng video.</p>
                    </div>
                    <label class="switch">
                      <input
                        type="checkbox"
                        checked={autoLoopOn}
                        disabled={!canGenerateImages}
                        onChange={e => setAutoLoopOn((e.target as HTMLInputElement).checked)}
                      />
                      <span class="slider" />
                    </label>
                  </div>

                  <div class="field">
                    <label class="mini-label" for="loopEvery">Tần suất</label>
                    <select id="loopEvery" value={String(autoLoopMins)} onChange={e => setAutoLoopMins(Number((e.target as HTMLSelectElement).value) as 60 | 120 | 180 | 360)}>
                      <option value="60">Mỗi 1 giờ</option>
                      <option value="120">Mỗi 2 giờ</option>
                      <option value="180">Mỗi 3 giờ</option>
                      <option value="360">Mỗi 6 giờ</option>
                    </select>
                  </div>
                  <div class="field">
                    <label class="mini-label" for="loopKind">Nội dung mỗi lần</label>
                    <select id="loopKind" value={autoLoopKind} onChange={e => setAutoLoopKind((e.target as HTMLSelectElement).value as 'episode' | 'idea')}>
                      <option value="episode">Nối tiếp Tập mới (giữ nhân vật)</option>
                      <option value="idea">Truyện mới hoàn toàn</option>
                    </select>
                  </div>

                  {autoLoopOn && countdownSec > 0 && (
                    <div class="loop-timer">
                      Lần tự chạy tiếp theo sau: <strong>{formatClock(countdownSec)}</strong>
                      {autoPublish && readyToPublish ? ' · Sẽ tự đăng TikTok' : ' · Chỉ dựng sẵn chờ bạn duyệt'}
                    </div>
                  )}
                </section>

                {/* Live Episode Snapshot */}
                <section class="card episode-overview-card">
                  <h2>Tình trạng Tập {activeEpisode.number}</h2>
                  <div class="kpi-mini-grid">
                    <div class="kpi-mini"><span>Số cảnh</span><strong>{sceneCountActual}</strong></div>
                    <div class="kpi-mini"><span>Ảnh sẵn</span><strong>{readyImageCount}/{sceneCountActual}</strong></div>
                    <div class="kpi-mini"><span>Giọng đọc</span><strong>{readyAudioCount}/{sceneCountActual}</strong></div>
                    <div class="kpi-mini"><span>Thời lượng</span><strong>{Math.round(estimatedTotalSec)}s</strong></div>
                  </div>
                  <p class="note">
                    {aiReady
                      ? `Kịch bản & giọng: Gemini · Ảnh: ${aiConfig?.imageProvider === 'cloudflare' ? 'Cloudflare Flux 2 Klein 4B (~95 ảnh/ngày miễn phí)' : 'AI'}`
                      : 'Chưa cấu hình AI key trên máy chủ.'}
                  </p>
                  <button type="button" class="act sm btn-block" onClick={() => setActiveTab('scenes')}>
                    Mở bảng phân cảnh ({readyImageCount}/{sceneCountActual}) →
                  </button>
                </section>
              </aside>
            </div>
          )}

          {/* ===== TAB 2: TỪNG CẢNH (CLEAN COMPACT CARDS, EXPAND ON TAP) ===== */}
          {activeTab === 'scenes' && (
            <section class="card">
              <div class="row-inline">
                <h2>Từng cảnh — Tập {activeEpisode.number}</h2>
                <div class="row-inline">
                  <button type="button" class="act sm" onClick={() => setShowJsonTools(v => !v)}>Sao lưu</button>
                  <button type="button" class="act gold sm" disabled={!canCallAi || anyBusy} onClick={handleGenerateMissing}>
                    Tạo nốt phần thiếu
                  </button>
                </div>
              </div>

              {showJsonTools && (
                <div class="sync-box">
                  <p class="note">Tải file kịch bản JSON để chuyển qua điện thoại / máy tính khác.</p>
                  <div class="btn-pair">
                    <button type="button" class="act sm" onClick={handleExportJson}>Tải JSON</button>
                    <label class="btn sm" style="cursor:pointer">
                      Nhập JSON
                      <input type="file" accept="application/json,.json" style="display:none" onChange={e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void handleImportJson(f); }} />
                    </label>
                  </div>
                </div>
              )}

              <div class="compact-scene-list">
                {activeEpisode.scenes.map((sc, idx) => {
                  const entry = mediaMap[sc.id];
                  const isOpen = expandedSceneId === sc.id;
                  const busy = sceneBusy[sc.id];
                  return (
                    <article class={`c-scene ${isOpen ? 'open' : ''}`} key={sc.id}>
                      <div class="c-scene-header">
                        <button
                          type="button"
                          class="c-thumb-btn"
                          onClick={() => jumpToScene(idx)}
                          title={`Xem cảnh ${sc.index} trên khung dọc`}
                          aria-label={`Xem cảnh ${sc.index} trên khung dọc`}
                        >
                          {entry?.imgUrl ? (
                            <img src={entry.imgUrl} alt={`Cảnh ${sc.index}`} />
                          ) : (
                            <div class={`c-thumb-ph mood-${sc.mood}`}>{String(sc.index).padStart(2, '0')}</div>
                          )}
                        </button>
                        <button
                          type="button"
                          class="c-scene-toggle"
                          aria-expanded={isOpen}
                          onClick={() => setExpandedSceneId(isOpen ? null : sc.id)}
                        >
                          <div class="c-scene-summary">
                            <div class="c-scene-top">
                              <strong>Cảnh {sc.index} · {Math.round(sc.durationSec)}s</strong>
                              <div class="scene-badges">
                                <span class={`mini-pill ${entry?.imgUrl ? 'ok' : ''}`}>{entry?.imgUrl ? 'Ảnh ✓' : 'Chưa ảnh'}</span>
                                <span class={`mini-pill ${entry?.audioBlob ? 'ok' : ''}`}>{entry?.audioBlob ? 'Giọng ✓' : 'Chưa giọng'}</span>
                              </div>
                            </div>
                            <p class="c-nar-preview">{sc.narration}</p>
                          </div>
                          <span class="c-caret" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                        </button>
                      </div>

                      {isOpen && (
                        <div class="c-scene-body">
                          <div class="field">
                            <label class="mini-label" for={`nar-${sc.id}`}>Lời kể</label>
                            <textarea
                              id={`nar-${sc.id}`}
                              class="scene-textarea"
                              value={sc.narration}
                              onInput={e => {
                                const val = (e.target as HTMLTextAreaElement).value;
                                updateScene(activeEpisode.id, sc.id, s => ({ ...s, narration: val, durationSec: entry?.audioBlob ? s.durationSec : estimateSpeechSec(val) }));
                              }}
                            />
                          </div>
                          <div class="field">
                            <label class="mini-label" for={`sub-${sc.id}`}>Phụ đề hiện trên video</label>
                            <input
                              id={`sub-${sc.id}`}
                              type="text"
                              value={sc.subtitle}
                              onInput={e => updateScene(activeEpisode.id, sc.id, s => ({ ...s, subtitle: (e.target as HTMLInputElement).value }))}
                            />
                          </div>
                          <div class="scene-actions">
                            <button type="button" class="act sm" disabled={!canGenerateImages || Boolean(busy) || anyBusy} onClick={() => void handleRegenSceneImage(sc)}>
                              {busy === 'img' ? 'Đang vẽ…' : imageQuotaExhausted ? 'Hết hạn mức ảnh' : entry?.imgUrl ? 'Vẽ lại ảnh' : 'Tạo ảnh'}
                            </button>
                            <button type="button" class="act sm" disabled={!canCallAi || Boolean(busy) || anyBusy} onClick={() => void handleRegenSceneTts(sc)}>
                              {busy === 'tts' ? 'Đang đọc…' : entry?.audioBlob ? 'Đọc lại' : 'Tạo giọng'}
                            </button>
                            <label class="btn sm" style="cursor:pointer">
                              Up ảnh máy
                              <input type="file" accept="image/*" style="display:none" onChange={e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void handleUploadSceneImage(sc, f); }} />
                            </label>
                          </div>
                          {entry?.audioUrl && (
                            <div class="audio-preview-row">
                              <button type="button" class="act sm" onClick={() => playSceneVoice(sc.id)}>
                                {playingAudioScene === sc.id ? 'Dừng' : 'Nghe thử'}
                              </button>
                              <input
                                type="range"
                                aria-label={`Âm lượng giọng cảnh ${sc.index}`}
                                min="0"
                                max="100"
                                value={Math.round(voiceVolume * 100)}
                                onInput={e => setVoiceVolume(Number((e.target as HTMLInputElement).value) / 100)}
                              />
                              <button type="button" class="act sm" onClick={() => handleDownloadSceneAudio(sc)}>
                                Tải .wav
                              </button>
                            </div>
                          )}
                          <details class="fold-inner">
                            <summary>Chỉnh nâng cao (mô tả ảnh &amp; chuyển động)</summary>
                            <div class="fold-inner-body">
                              <textarea
                                class="scene-textarea"
                                value={sc.imagePrompt}
                                onInput={e => updateScene(activeEpisode.id, sc.id, s => ({ ...s, imagePrompt: (e.target as HTMLTextAreaElement).value }))}
                              />
                              <select
                                value={sc.motion}
                                onChange={e => updateScene(activeEpisode.id, sc.id, s => ({ ...s, motion: (e.target as HTMLSelectElement).value as StoryMotion }))}
                              >
                                {(Object.keys(MOTION_LABELS) as StoryMotion[]).map(m => <option key={m} value={m}>{MOTION_LABELS[m]}</option>)}
                              </select>
                            </div>
                          </details>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              <details class="fold-inner">
                <summary>Hồ sơ nhân vật &amp; nút thắt (cho Tập {activeEpisode.number + 1})</summary>
                <div class="fold-inner-body">
                  {previousEpisode && (
                    <p class="note"><strong>Tóm tắt Tập {previousEpisode.number}:</strong> {previousEpisode.summary || '(trống)'}</p>
                  )}
                  <textarea
                    class="scene-textarea"
                    placeholder="Mô tả ngoại hình nhân vật bằng tiếng Anh để ảnh các tập giống nhau…"
                    value={activeSeries.characterBible}
                    onInput={e => updateActiveSeries(s => ({ ...s, characterBible: (e.target as HTMLTextAreaElement).value }))}
                  />
                  <input
                    type="text"
                    placeholder="Nút thắt cuối tập"
                    value={activeEpisode.cliffhanger}
                    onInput={e => updateActiveEpisode(ep => ({ ...ep, cliffhanger: (e.target as HTMLInputElement).value }))}
                  />
                </div>
              </details>
            </section>
          )}

          {/* ===== TAB 3: ĐĂNG TIKTOK (FULL-SCREEN 2-COL DECK ON WIDE DESKTOP) ===== */}
          {activeTab === 'publish' && (
            <div class="publish-cockpit">
              <section class="card">
                <h2>Nội dung &amp; Chất lượng xuất</h2>

                <div class="quick-grid">
                  <div class="field">
                    <label class="mini-label" for="qualSel">Chất lượng video</label>
                    <select id="qualSel" value={quality} onChange={e => setQuality((e.target as HTMLSelectElement).value as '720' | '1080')}>
                      <option value="720">720p (Nhanh, gọn)</option>
                      <option value="1080">1080p (Sắc nét)</option>
                    </select>
                  </div>
                  <div class="field">
                    <label class="mini-label" for="postModeSel">Chế độ đăng</label>
                    <select id="postModeSel" value={postMode} onChange={e => setPostMode((e.target as HTMLSelectElement).value as 'direct' | 'inbox')}>
                      <option value="direct">Đăng thẳng lên kênh</option>
                      <option value="inbox">Lưu nháp Hộp thư TikTok</option>
                    </select>
                  </div>
                </div>

                <div class="bgm-box">
                  <label class="check">
                    <input type="checkbox" checked={bgmEnabled} onChange={e => setBgmEnabled((e.target as HTMLInputElement).checked)} />
                    Nhạc nền piano trầm không bản quyền
                  </label>
                  {bgmEnabled && (
                    <div class="field">
                      <label class="mini-label" for="bgmVol">Âm lượng nhạc: {Math.round(bgmVolume * 100)}%</label>
                      <input id="bgmVol" type="range" min="0" max="40" value={Math.round(bgmVolume * 100)} onInput={e => setBgmVolume(Number((e.target as HTMLInputElement).value) / 100)} />
                    </div>
                  )}
                </div>

                <div class="field">
                  <label class="title" for="captionBox">Caption &amp; Hashtags ({fullCaptionText.length}/2200)</label>
                  <textarea id="captionBox" maxLength={2200} value={activeEpisode.caption} onInput={e => updateActiveEpisode(ep => ({ ...ep, caption: (e.target as HTMLTextAreaElement).value }))} />
                  <input
                    type="text"
                    placeholder="truyentamly, nhanqua, tap1"
                    value={activeEpisode.hashtags.join(', ')}
                    onInput={e => {
                      const arr = (e.target as HTMLInputElement).value.split(/[\s,]+/).map(t => t.replace(/^#+/, '').trim()).filter(Boolean);
                      updateActiveEpisode(ep => ({ ...ep, hashtags: arr }));
                    }}
                  />
                </div>
              </section>

              <section class="card">
                <h2>Quyền riêng tư &amp; Đăng TikTok</h2>

                {isDirect && (
                  <>
                    <div class="field">
                      <label class="title" for="privacySel">Ai xem được video? *</label>
                      <select id="privacySel" value={privacyLevel} onChange={e => setPrivacyLevel((e.target as HTMLSelectElement).value)}>
                        <option value="">-- Chọn quyền riêng tư --</option>
                        {privacyOpts.map(code => {
                          const dis = discloseOn && brandContent && code === 'SELF_ONLY';
                          return <option key={code} value={code} disabled={dis}>{PRIVACY_LABELS[code] || code}</option>;
                        })}
                      </select>
                    </div>

                    <div class="row-inline" style="justify-content:flex-start;gap:14px">
                      <label class={`check ${creatorInfo?.commentDisabled ? 'disabled' : ''}`}>
                        <input type="checkbox" checked={allowComment} disabled={Boolean(creatorInfo?.commentDisabled)} onChange={e => setAllowComment((e.target as HTMLInputElement).checked)} />
                        Bình luận
                      </label>
                      <label class={`check ${creatorInfo?.duetDisabled ? 'disabled' : ''}`}>
                        <input type="checkbox" checked={allowDuet} disabled={Boolean(creatorInfo?.duetDisabled)} onChange={e => setAllowDuet((e.target as HTMLInputElement).checked)} />
                        Duet
                      </label>
                      <label class={`check ${creatorInfo?.stitchDisabled ? 'disabled' : ''}`}>
                        <input type="checkbox" checked={allowStitch} disabled={Boolean(creatorInfo?.stitchDisabled)} onChange={e => setAllowStitch((e.target as HTMLInputElement).checked)} />
                        Stitch
                      </label>
                    </div>

                    <details class="fold-inner">
                      <summary>Nhãn nội dung thương mại (tùy chọn)</summary>
                      <div class="fold-inner-body">
                        <label class="check"><input type="checkbox" checked={discloseOn} onChange={e => setDiscloseOn((e.target as HTMLInputElement).checked)} /> Gắn nhãn thương mại</label>
                        {discloseOn && (
                          <>
                            <label class="check"><input type="checkbox" checked={brandOrganic} onChange={e => setBrandOrganic((e.target as HTMLInputElement).checked)} /> Thương hiệu của bạn</label>
                            <label class="check"><input type="checkbox" checked={brandContent} onChange={e => setBrandContent((e.target as HTMLInputElement).checked)} /> Nội dung tài trợ (không để Riêng tư)</label>
                          </>
                        )}
                      </div>
                    </details>
                  </>
                )}

                <p class="note">
                  {isDirect
                    ? <>Khi đăng, bạn đồng ý với <strong>Music Usage Confirmation</strong> của TikTok.</>
                    : 'Video sẽ gửi vào Hộp thư TikTok để bạn kiểm tra lại trên app rồi đăng.'}
                </p>

                <button
                  type="button"
                  class="act gold hero-btn btn-block"
                  disabled={!readyToPublish || anyBusy || !hasVideoReady}
                  onClick={handlePublishExisting}
                >
                  {uploading ? 'Đang gửi lên TikTok…' : hasVideoReady ? 'Đăng video lên TikTok ngay' : 'Hãy xuất video trước ở cột bên trái'}
                </button>

                {status && (
                  <div class="status-box" role="status">
                    <strong>{status.title}</strong>
                    <div class="note">{status.detail}</div>
                    {status.linkUrl && (
                      <a class="btn gold sm" href={status.linkUrl} target="_blank" rel="noopener noreferrer" style="width:fit-content">
                        {status.linkLabel || 'Mở TikTok'}
                      </a>
                    )}
                  </div>
                )}

                <details class="fold-inner">
                  <summary>Hoặc chọn video có sẵn từ máy</summary>
                  <div class="fold-inner-body">
                    <input
                      type="file"
                      accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                      onChange={e => {
                        const f = (e.target as HTMLInputElement).files?.[0] ?? null;
                        setManualFile(f);
                        if (f) setViewMode('exported');
                      }}
                    />
                  </div>
                </details>
              </section>
            </div>
          )}
        </main>
      </div>

      <footer class="studio-footer">
        <a href="/">Vào game REALM</a>
        <span>·</span>
        <a href="/terms">Điều khoản</a>
        <span>·</span>
        <a href="/privacy">Bảo mật</a>
        <span>·</span>
        <span>Tự lưu trên trình duyệt</span>
      </footer>
    </div>
  );
}
